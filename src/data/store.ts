import type { CookingHistoryEntry, GroceryItem, IngredientSubstitutions, InspirationFilters, PlannedMeal, Recipe, Review, Shop, ShopZone } from '../types';
import { scaleProduct } from './portions';

const RECIPES_KEY = 'cuisine-recipes';
const FILTERS_KEY = 'cuisine-inspiration-filters';
const PLANNING_KEY = 'cuisine-planning';
const ZONE_ORDER_KEY = 'cuisine-zone-order';

export const defaultZoneOrder: ShopZone[] = [
  'fruits-legumes', 'boulangerie', 'frais', 'epicerie-seche', 'epices', 'asiatique', 'surgeles'
];

interface Planning {
  meals: PlannedMeal[];
  groceries: GroceryItem[];
}

export function getPlanning(): Planning {
  return readStored<Planning>(PLANNING_KEY, { meals: [], groceries: [] });
}

export function planRecipe(recipe: Recipe, servings: number, replace: boolean): void {
  const planning = getPlanning();
  const removedIds = new Set(replace ? planning.meals.filter((meal) => meal.recipeId === recipe.id).map((meal) => meal.id) : []);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const groceries = recipe.ingredients.map((ingredient, index) => {
    const { name, quantity, unit, shop, zone } = scaleProduct(ingredient, servings / recipe.baseServings);
    return { id: `${id}-${index}`, plannedMealId: id, recipeIds: [recipe.id], name, quantity, unit, shop, zone, checked: false };
  });
  localStorage.setItem(PLANNING_KEY, JSON.stringify({
    meals: [...planning.meals.filter((meal) => !removedIds.has(meal.id)), { id, recipeId: recipe.id, servings }],
    groceries: [...planning.groceries.filter((item) => !item.plannedMealId || !removedIds.has(item.plannedMealId)), ...groceries]
  }));
}

export function setGroceryChecked(id: string, checked: boolean): void {
  setGroceriesChecked([id], checked);
}

export function setGroceriesChecked(ids: string[], checked: boolean): void {
  const planning = getPlanning();
  localStorage.setItem(PLANNING_KEY, JSON.stringify({
    ...planning, groceries: planning.groceries.map((item) => ids.includes(item.id) ? { ...item, checked } : item)
  }));
}

export interface MergedGrocery extends GroceryItem {
  sourceIds: string[];
}

export function mergeGroceries(items: GroceryItem[]): MergedGrocery[] {
  const groups = new Map<string, MergedGrocery>();
  for (const item of items) {
    const unit = item.unit.trim().toLocaleLowerCase('fr');
    const baseUnit = unit === 'kg' ? 'g' : unit === 'l' ? 'ml' : unit;
    const quantity = item.quantity * (unit === 'kg' || unit === 'l' ? 1000 : 1);
    const name = item.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
    // Les articles libres restent indépendants des ingrédients des recettes.
    const key = item.recipeIds.length ? JSON.stringify([name, baseUnit]) : item.id;
    const group = groups.get(key);
    if (group) {
      group.quantity += quantity;
      group.sourceIds.push(item.id);
      group.recipeIds = [...new Set([...group.recipeIds, ...item.recipeIds])];
      group.checked = group.checked && item.checked;
    } else {
      groups.set(key, { ...item, quantity, unit: baseUnit, recipeIds: [...item.recipeIds], sourceIds: [item.id] });
    }
  }
  return [...groups.values()];
}

export function removePlannedMeal(id: string): void {
  const planning = getPlanning();
  localStorage.setItem(PLANNING_KEY, JSON.stringify({
    meals: planning.meals.filter((meal) => meal.id !== id),
    groceries: planning.groceries.filter((item) => item.plannedMealId !== id)
  }));
}

export function addGrocery(name: string, zone: ShopZone): void {
  const planning = getPlanning();
  const item: GroceryItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: name.trim(), quantity: 1, unit: '', zone,
    shop: zone === 'asiatique' ? 'Épicerie asiatique' : 'Barn',
    recipeIds: [], checked: false
  };
  localStorage.setItem(PLANNING_KEY, JSON.stringify({ ...planning, groceries: [...planning.groceries, item] }));
}

export function clearCheckedGroceries(): void {
  const planning = getPlanning();
  const ids = new Set(mergeGroceries(planning.groceries).filter((item) => item.checked).flatMap((item) => item.sourceIds));
  localStorage.setItem(PLANNING_KEY, JSON.stringify({
    ...planning, groceries: planning.groceries.filter((item) => !ids.has(item.id))
  }));
}

export function clearPlanning(): void {
  localStorage.setItem(PLANNING_KEY, JSON.stringify({ meals: [], groceries: [] }));
}

export function getZoneOrder(shop: Shop): ShopZone[] {
  const saved = readStored<Partial<Record<Shop, ShopZone[]>>>(ZONE_ORDER_KEY, {})[shop];
  if (!Array.isArray(saved)) return [...defaultZoneOrder];
  return [...new Set(saved.filter((zone) => defaultZoneOrder.includes(zone))), ...defaultZoneOrder.filter((zone) => !saved.includes(zone))];
}

export function saveZoneOrder(shop: Shop, order: ShopZone[]): void {
  const saved = readStored<Partial<Record<Shop, ShopZone[]>>>(ZONE_ORDER_KEY, {});
  localStorage.setItem(ZONE_ORDER_KEY, JSON.stringify({ ...saved, [shop]: order }));
}

export const defaultInspirationFilters: InspirationFilters = {
  mealType: 'tous',
  cuisines: [],
  inspirations: [],
  maxTime: 120,
  maxComplexity: 3,
  includeIngredients: [],
  excludeIngredients: [],
  noSoup: false,
  cooked: 'tous',
  minRating: 0
};

function readStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getInspirationFilters(): InspirationFilters {
  const saved = readStored<Partial<InspirationFilters>>(FILTERS_KEY, {});
  return { ...defaultInspirationFilters, ...saved };
}

export function saveInspirationFilters(filters: InspirationFilters): void {
  localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
}

export function getCookingHistory(): CookingHistoryEntry[] {
  return readStored<CookingHistoryEntry[]>('cuisine-cooking-history', []);
}

export function getReviews(): Review[] {
  return readStored<Review[]>('cuisine-reviews', []);
}

const bundledRecipes = Object.values(
  import.meta.glob<Recipe>('./recipes/*.json', { eager: true, import: 'default' })
);

const bundledSubstitutions = Object.values(
  import.meta.glob<IngredientSubstitutions>('./substitutions/*.json', { eager: true, import: 'default' })
);

function ingredientSubstitutionId(name: string): string {
  return name.toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('œ', 'oe')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getIngredientSubstitutions(id: string): IngredientSubstitutions | undefined {
  return bundledSubstitutions.find((item) => item.id === id);
}

export { ingredientSubstitutionId };

/** Recettes fournies avec l’application, remplacées par la version enregistrée de même id. */
export function getRecipes(): Recipe[] {
  const savedRecipes = localStorage.getItem(RECIPES_KEY);
  const saved = savedRecipes ? (JSON.parse(savedRecipes) as Recipe[]) : [];
  return [...new Map([...bundledRecipes, ...saved].map((recipe) => [recipe.id, recipe])).values()];
}

export function saveRecipes(recipes: Recipe[]): void {
  localStorage.setItem(RECIPES_KEY, JSON.stringify(recipes));
}
