import type { CookingHistoryEntry, InspirationFilters, Recipe, Review } from '../types';

const RECIPES_KEY = 'cuisine-recipes';
const FILTERS_KEY = 'cuisine-inspiration-filters';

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
