import type { CookingHistoryEntry, GroceryItem, InspirationFilters, PlannedMeal, Recipe, Review } from '../types';
import { scaleProduct } from './portions';

const RECIPES_KEY = 'cuisine-recipes';
const FILTERS_KEY = 'cuisine-inspiration-filters';
const PLANNING_KEY = 'cuisine-planning';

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
  const planning = getPlanning();
  localStorage.setItem(PLANNING_KEY, JSON.stringify({
    ...planning, groceries: planning.groceries.map((item) => item.id === id ? { ...item, checked } : item)
  }));
}

export const defaultInspirationFilters: InspirationFilters = {
  mealType: 'tous',
  cuisines: [],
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

/** Recettes fournies avec l’application, remplacées par la version enregistrée de même id. */
export function getRecipes(): Recipe[] {
  const savedRecipes = localStorage.getItem(RECIPES_KEY);
  const saved = savedRecipes ? (JSON.parse(savedRecipes) as Recipe[]) : [];
  return [...new Map([...bundledRecipes, ...saved].map((recipe) => [recipe.id, recipe])).values()];
}

export function saveRecipes(recipes: Recipe[]): void {
  localStorage.setItem(RECIPES_KEY, JSON.stringify(recipes));
}
