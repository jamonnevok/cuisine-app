// Vérifie les recettes : types (src/types.ts), règles de cuisine et macros CIQUAL.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const recipesDir = `${root}src/data/recipes`;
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

if (errors.length) fail(errors);
console.log(`✅ ${recipes.length} recettes valides.`);
