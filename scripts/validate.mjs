// Vérifie les recettes : types (src/types.ts), règles de cuisine et macros CIQUAL.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const recipesDir = `${root}src/data/recipes`;
const substitutionsDir = `${root}src/data/substitutions`;
const checkDir = `${root}node_modules/.tmp/validate`;

const BURNERS = ['XS', 'M1', 'M2', 'L', 'XL'];
const TM6_MAX_LITERS = 2.2;
const OVEN_LEVELS = 3;

const errors = [];

function fail(messages) {
  console.error(messages.join('\n'));
  console.error('\n❌ Validation des recettes échouée.');
  process.exit(1);
}

const files = readdirSync(recipesDir).filter((file) => file.endsWith('.json'));
if (files.length === 0) fail(['Aucune recette trouvée dans src/data/recipes.']);

// 1. Types : chaque fichier JSON est copié tel quel dans un fichier TypeScript,
// puis vérifié par le compilateur (les numéros de ligne restent identiques).
rmSync(checkDir, { recursive: true, force: true });
mkdirSync(checkDir, { recursive: true });
const recipes = [];
const checkFiles = [];
for (const file of files) {
  const source = readFileSync(`${recipesDir}/${file}`, 'utf8');
  try {
    recipes.push({ file, recipe: JSON.parse(source) });
  } catch (error) {
    errors.push(`${file} : JSON invalide (${error.message})`);
    continue;
  }
  const checkFile = `${checkDir}/${file.replace(/\.json$/, '')}.ts`;
  writeFileSync(
    checkFile,
    `import type { Recipe } from '../../../src/types'; export const recipe: Recipe = ${source}`
  );
  checkFiles.push(checkFile);
}
if (errors.length) fail(errors);

const tsc = spawnSync(
  process.execPath,
  [
    `${root}node_modules/typescript/bin/tsc`,
    '--ignoreConfig', '--noEmit', '--strict',
    '--target', 'ES2022', '--module', 'ESNext', '--moduleResolution', 'bundler',
    ...checkFiles
  ],
  { cwd: checkDir, encoding: 'utf8' }
);
if (tsc.status !== 0) {
  fail(['Les types ne correspondent pas à src/types.ts :', tsc.stdout, tsc.stderr, String(tsc.error ?? '')]);
}

// 2. Règles que les types ne peuvent pas exprimer.
const { foods } = JSON.parse(readFileSync(`${root}src/data/ciqual.json`, 'utf8'));
const isPositive = (value) => Number.isFinite(value) && value > 0;
const isWhole = (value) => Number.isInteger(value) && value >= 0;

function checkProduct(product, report) {
  if (!product.name.trim() || !product.unit.trim()) report('nom ou unité vide');
  if (!isPositive(product.quantity)) report(`quantité invalide pour « ${product.name} »`);
  if ((product.shop === 'Épicerie asiatique') !== (product.zone === 'asiatique')) {
    report(`« ${product.name} » : la zone « asiatique » va avec le magasin « Épicerie asiatique »`);
  }
}

function checkMacros(recipe, report) {
  const totals = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const ingredient of recipe.ingredients) {
    const food = foods[ingredient.ciqualCode];
    if (!food) return report(`code CIQUAL ${ingredient.ciqualCode} absent de src/data/ciqual.json`);
    for (const key of Object.keys(totals)) totals[key] += (food[key] * ingredient.grams) / 100;
  }
  for (const [key, total] of Object.entries(totals)) {
    const expected = Math.round(total / recipe.baseServings);
    if (Math.abs(recipe.macrosPerServing[key] - expected) > 1) {
      report(`macros : ${key} vaut ${recipe.macrosPerServing[key]}, le calcul CIQUAL donne ${expected}`);
    }
  }
}

function checkTimeline({ timeline, totalTimeMinutes }, report) {
  if (timeline.length === 0) return report('timeline vide');

  for (const [index, step] of timeline.entries()) {
    const label = `étape ${index + 1}`;
    const { equipment } = step;
    if (!step.description.trim()) report(`${label} : description vide`);
    if (!isWhole(step.startMinute) || !isWhole(step.durationMinutes) || step.durationMinutes === 0) {
      report(`${label} : début ou durée invalide`);
    }
    if (new Set(equipment).size !== equipment.length) report(`${label} : équipement répété`);
    if (equipment.includes('thermomix')) {
      if (!isPositive(step.tm6VolumeLiters)) report(`${label} : indiquer tm6VolumeLiters`);
      else if (step.tm6VolumeLiters > TM6_MAX_LITERS) {
        report(`${label} : ${step.tm6VolumeLiters} L dépasse le bol TM6 (${TM6_MAX_LITERS} L)`);
      }
    }
    if (step.ovenLevels !== undefined && !equipment.includes('four')) {
      report(`${label} : ovenLevels sans four`);
    }
  }

  const end = Math.max(...timeline.map((step) => step.startMinute + step.durationMinutes));
  if (totalTimeMinutes !== end) {
    report(`totalTimeMinutes vaut ${totalTimeMinutes}, la timeline finit à ${end}`);
  }

  // Les conflits ne peuvent apparaître qu'au début d'une étape.
  for (const minute of new Set(timeline.map((step) => step.startMinute))) {
    const running = timeline.filter(
      (step) => step.startMinute <= minute && minute < step.startMinute + step.durationMinutes
    );
    const used = running.flatMap((step) => step.equipment);
    const at = `minute ${minute}`;

    if (running.filter((step) => step.active).length > 1) report(`${at} : deux étapes actives en même temps`);
    for (const item of ['thermomix', ...BURNERS]) {
      if (used.filter((name) => name === item).length > 1) report(`${at} : « ${item} » utilisé deux fois`);
    }
    if (used.includes('XL') && used.filter((name) => BURNERS.includes(name)).length > 1) {
      report(`${at} : le feu XL bloque tous les autres feux`);
    }
    const levels = running
      .filter((step) => step.equipment.includes('four'))
      .reduce((sum, step) => sum + (step.ovenLevels ?? 1), 0);
    if (levels > OVEN_LEVELS) report(`${at} : plus de ${OVEN_LEVELS} niveaux de four utilisés`);
  }
}

for (const { file, recipe } of recipes) {
  const report = (message) => errors.push(`${file} : ${message}`);

  if (file !== `${recipe.id}.json`) report(`le fichier doit s’appeler ${recipe.id}.json`);
  if (!recipe.name.trim() || !recipe.description.trim() || !recipe.cuisine.trim()) report('nom, description ou cuisine vide');
  if (!Number.isInteger(recipe.baseServings) || recipe.baseServings < 1) report('baseServings invalide');
  if (!URL.canParse(recipe.sourceUrl) || !recipe.sourceUrl.startsWith('https://')) {
    report('sourceUrl doit être une adresse https://');
  }
  if (recipe.ingredients.length === 0) report('aucun ingrédient');
  for (const ingredient of recipe.ingredients) {
    checkProduct(ingredient, report);
    if (ingredient.dairyVariant) checkProduct(ingredient.dairyVariant, report);
    if (!Number.isFinite(ingredient.grams) || ingredient.grams < 0) report(`poids invalide pour « ${ingredient.name} »`);
  }
  checkMacros(recipe, report);
  checkTimeline(recipe, report);
}

// 3. Lots 2A et 2D : inspirations, cuisine, nutrition et substitutions.
const lot2a = recipes.filter(({ recipe }) => recipe.id.startsWith('2a-'));
const lot2aReport = (message) => errors.push(`Lot 2A : ${message}`);
if (lot2a.length !== 25) lot2aReport(`25 recettes attendues, ${lot2a.length} trouvées`);
const lot2d = recipes.filter(({ recipe }) => recipe.id.startsWith('2d-'));
const lot2dReport = (message) => errors.push(`Lot 2D : ${message}`);
if (lot2d.length !== 25) lot2dReport(`25 recettes attendues, ${lot2d.length} trouvées`);
const ottolenghi = lot2a.filter(({ recipe }) => recipe.inspiration === 'Ottolenghi');
if (ottolenghi.length !== 15) lot2aReport(`15 recettes Ottolenghi attendues, ${ottolenghi.length} trouvées`);
const frenchBelgian = lot2a.filter(({ recipe }) => ['Française', 'Belge'].includes(recipe.cuisine));
if (frenchBelgian.length !== 10) lot2aReport(`10 recettes françaises ou belges attendues, ${frenchBelgian.length} trouvées`);

for (const { file, recipe } of ottolenghi) {
  const report = (message) => errors.push(`${file} : ${message}`);
  if (!URL.canParse(recipe.sourceUrl) || !new URL(recipe.sourceUrl).hostname.endsWith('ottolenghi.co.uk')) {
    report('sourceUrl doit pointer vers le site officiel Ottolenghi');
  }
}

for (const { file, recipe } of lot2a) {
  const report = (message) => errors.push(`${file} : ${message}`);
  if (recipe.mealType === 'dejeuner-recup' && recipe.macrosPerServing.protein < 25) {
    report('un déjeuner récup doit apporter au moins 25 g de protéines par portion');
  }
  if (recipe.mealType === 'diner-leger' && recipe.macrosPerServing.kcal > 550) {
    report('un dîner léger ne doit pas dépasser 550 kcal par portion');
  }
}

const duplicateNames = new Set();
for (const { recipe } of recipes) {
  const name = recipe.name.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '');
  if (duplicateNames.has(name)) lot2aReport(`nom de recette en double : « ${recipe.name} »`);
  duplicateNames.add(name);
}

// 4. Lot 2C : recettes libanaises, indiennes et turques.
const lot2c = recipes.filter(({ recipe }) => recipe.id.startsWith('2c-'));
const lot2cReport = (message) => errors.push(`Lot 2C : ${message}`);
if (lot2c.length !== 25) lot2cReport(`25 recettes attendues, ${lot2c.length} trouvées`);

for (const [cuisine, expected] of [['Libanaise', 14], ['Indienne', 10], ['Turque', 1]]) {
  const count = lot2c.filter(({ recipe }) => recipe.cuisine === cuisine).length;
  if (count !== expected) {
    lot2cReport(`${expected} recettes « ${cuisine} » attendues, ${count} trouvées`);
  }
}

const lot2cLunches = lot2c.filter(({ recipe }) => recipe.mealType === 'dejeuner-recup');
const lot2cDinners = lot2c.filter(({ recipe }) => recipe.mealType === 'diner-leger');
if (Math.abs(lot2cLunches.length - lot2cDinners.length) > 1) {
  lot2cReport(`répartition presque égale des repas attendue, ${lot2cLunches.length} déjeuners et ${lot2cDinners.length} dîners trouvés`);
}
for (const { file, recipe } of lot2c) {
  const report = (message) => errors.push(`${file} : ${message}`);
  if (recipe.mealType === 'dejeuner-recup' && recipe.macrosPerServing.protein < 25) {
    report('un déjeuner récup doit apporter au moins 25 g de protéines par portion');
  }
  if (recipe.mealType === 'diner-leger' && recipe.macrosPerServing.kcal > 550) {
    report('un dîner léger ne doit pas dépasser 550 kcal par portion');
  }
}

const lot2cTm6Recipes = lot2c.filter(({ recipe }) => recipe.timeline.some(
  (step) => step.equipment.includes('thermomix')
));
if (lot2cTm6Recipes.length < 6 || lot2cTm6Recipes.length > 10) {
  lot2cReport(`6 à 10 recettes TM6 attendues pour environ un tiers, ${lot2cTm6Recipes.length} trouvées`);
}
const lot2cFancyRecipes = lot2c.filter(({ recipe }) => recipe.complexity === 3);
if (lot2cFancyRecipes.length < 6 || lot2cFancyRecipes.length > 10) {
  lot2cReport(`6 à 10 recettes un peu élaborées attendues, ${lot2cFancyRecipes.length} trouvées`);
}
const lot2cSoups = lot2c.filter(({ recipe }) => recipe.tags?.includes('soupe'));
if (lot2cSoups.length > Math.floor(lot2c.length * 0.1)) {
  lot2cReport('les soupes ne doivent pas dépasser 10 % du lot');
}

const lot2aOvenRecipes = lot2a.filter(({ recipe }) => recipe.timeline.some(
  (step) => step.equipment.includes('four') && step.ovenLevels === OVEN_LEVELS
));
if (lot2aOvenRecipes.length < 5) lot2aReport('au moins 5 recettes doivent occuper les 3 niveaux du four');
const lot2aTm6Recipes = lot2a.filter(({ recipe }) => recipe.timeline.some((step) => step.equipment.includes('thermomix')));
if (lot2aTm6Recipes.length < 6 || lot2aTm6Recipes.length > 10) {
  lot2aReport(`6 à 10 recettes TM6 attendues pour environ un tiers, ${lot2aTm6Recipes.length} trouvées`);
}
const lot2aFancyRecipes = lot2a.filter(({ recipe }) => recipe.complexity === 3);
if (lot2aFancyRecipes.length < 6 || lot2aFancyRecipes.length > 10) {
  lot2aReport(`6 à 10 recettes un peu élaborées attendues, ${lot2aFancyRecipes.length} trouvées`);
}
const lot2aSoups = lot2a.filter(({ recipe }) => recipe.tags?.includes('soupe'));
if (lot2aSoups.length > Math.floor(lot2a.length * 0.1)) lot2aReport('les soupes ne doivent pas dépasser 10 % du lot');
for (const cuisine of ['Française', 'Belge', 'Libanaise', 'Turque']) {
  if (!lot2a.some(({ recipe }) => recipe.cuisine === cuisine)) {
    lot2aReport(`la cuisine « ${cuisine} » doit être représentée`);
  }
}

const lot2dCuisineCounts = [
  ['FrenchBelgian', lot2d.filter(({ recipe }) => ['Française', 'Belge'].includes(recipe.cuisine)).length],
  ['chinoise', lot2d.filter(({ recipe }) => recipe.cuisine === 'chinoise').length],
  ['thaïlandaise', lot2d.filter(({ recipe }) => recipe.cuisine === 'thaïlandaise').length],
  ['japonaise', lot2d.filter(({ recipe }) => recipe.cuisine === 'japonaise').length],
  ['Turque', lot2d.filter(({ recipe }) => recipe.cuisine === 'Turque').length]
];
for (const [cuisine, expected] of [
  ['FrenchBelgian', 8], ['chinoise', 7], ['thaïlandaise', 5], ['japonaise', 4], ['Turque', 1]
]) {
  const found = lot2dCuisineCounts.find(([name]) => name === cuisine)[1];
  if (found !== expected) {
    lot2dReport(`${expected} recettes ${cuisine === 'FrenchBelgian' ? 'françaises ou belges' : `de cuisine ${cuisine}`} attendues, ${found} trouvées`);
  }
}
const lot2dLunches = lot2d.filter(({ recipe }) => recipe.mealType === 'dejeuner-recup');
const lot2dDinners = lot2d.filter(({ recipe }) => recipe.mealType === 'diner-leger');
if (lot2dLunches.length !== 13 || lot2dDinners.length !== 12) {
  lot2dReport(`13 déjeuners et 12 dîners attendus, ${lot2dLunches.length} et ${lot2dDinners.length} trouvés`);
}
for (const { file, recipe } of lot2dLunches) {
  if (recipe.macrosPerServing.protein < 25) errors.push(`${file} : un déjeuner récup doit apporter au moins 25 g de protéines par portion`);
}
for (const { file, recipe } of lot2dDinners) {
  if (recipe.macrosPerServing.kcal > 550) errors.push(`${file} : un dîner léger ne doit pas dépasser 550 kcal par portion`);
}
const lot2dTm6Recipes = lot2d.filter(({ recipe }) => recipe.timeline.some((step) => step.equipment.includes('thermomix')));
if (lot2dTm6Recipes.length < 6 || lot2dTm6Recipes.length > 10) {
  lot2dReport(`6 à 10 recettes TM6 attendues, ${lot2dTm6Recipes.length} trouvées`);
}
const lot2dFancyRecipes = lot2d.filter(({ recipe }) => recipe.complexity === 3);
if (lot2dFancyRecipes.length < 6 || lot2dFancyRecipes.length > 10) {
  lot2dReport(`6 à 10 recettes de complexité 3 attendues, ${lot2dFancyRecipes.length} trouvées`);
}
const lot2dSoups = lot2d.filter(({ recipe }) => recipe.tags?.includes('soupe'));
if (lot2dSoups.length > 2) lot2dReport(`2 soupes maximum, ${lot2dSoups.length} trouvées`);

const substitutionFiles = readdirSync(substitutionsDir).filter((file) => file.endsWith('.json'));
const substitutions = new Map();
for (const file of substitutionFiles) {
  try {
    const substitution = JSON.parse(readFileSync(`${substitutionsDir}/${file}`, 'utf8'));
    if (file !== `${substitution.id}.json`) errors.push(`${file} : le fichier doit s’appeler ${substitution.id}.json`);
    if (!substitution.ingredientName?.trim() || !Array.isArray(substitution.alternatives)
      || substitution.alternatives.length === 0 || substitution.alternatives.some((item) => !item.trim())) {
      errors.push(`${file} : fournir un ingrédient et au moins un remplacement`);
    }
    if (substitutions.has(substitution.id)) errors.push(`${file} : identifiant de substitution en double`);
    substitutions.set(substitution.id, substitution);
  } catch (error) {
    errors.push(`${file} : JSON de substitution invalide (${error.message})`);
  }
}

const existingIngredientNames = new Set(recipes
  .filter(({ recipe }) => !recipe.id.startsWith('2a-') && !recipe.id.startsWith('2d-'))
  .flatMap(({ recipe }) => recipe.ingredients.map((ingredient) => ingredient.name)));
for (const { file, recipe } of lot2a) {
  for (const ingredient of recipe.ingredients) {
    if (existingIngredientNames.has(ingredient.name)) continue;
    if (!ingredient.substitutionId) {
      errors.push(`${file} : ajouter un fichier de substitution pour « ${ingredient.name} »`);
      continue;
    }
    const substitution = substitutions.get(ingredient.substitutionId);
    if (!substitution) errors.push(`${file} : substitution « ${ingredient.substitutionId} » absente`);
    else if (substitution.ingredientName !== ingredient.name) {
      errors.push(`${file} : la substitution « ${ingredient.substitutionId} » ne correspond pas à « ${ingredient.name} »`);
    }
  }
}
for (const { file, recipe } of lot2d) {
  for (const ingredient of recipe.ingredients) {
    if (existingIngredientNames.has(ingredient.name)) continue;
    if (!ingredient.substitutionId) {
      errors.push(`${file} : ajouter un fichier de substitution pour « ${ingredient.name} »`);
      continue;
    }
    const substitution = substitutions.get(ingredient.substitutionId);
    if (!substitution) errors.push(`${file} : substitution « ${ingredient.substitutionId} » absente`);
    else if (substitution.ingredientName !== ingredient.name) {
      errors.push(`${file} : la substitution « ${ingredient.substitutionId} » ne correspond pas à « ${ingredient.name} »`);
    }
  }
}

const existing2cIngredientNames = new Set(recipes
  .filter(({ recipe }) => !recipe.id.startsWith('2c-'))
  .flatMap(({ recipe }) => recipe.ingredients.map((ingredient) => ingredient.name)));
for (const { file, recipe } of lot2c) {
  for (const ingredient of recipe.ingredients) {
    if (existing2cIngredientNames.has(ingredient.name)) continue;
    if (!ingredient.substitutionId) {
      errors.push(`${file} : ajouter un fichier de substitution pour « ${ingredient.name} »`);
      continue;
    }
    const substitution = substitutions.get(ingredient.substitutionId);
    if (!substitution) errors.push(`${file} : substitution « ${ingredient.substitutionId} » absente`);
    else if (substitution.ingredientName !== ingredient.name) {
      errors.push(`${file} : la substitution « ${ingredient.substitutionId} » ne correspond pas à « ${ingredient.name} »`);
    }
  }
}

if (errors.length) fail(errors);
console.log(`✅ ${recipes.length} recettes valides.`);
