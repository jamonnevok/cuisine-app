import type { Recipe } from '../types';

const RECIPES_KEY = 'cuisine-recipes';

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
