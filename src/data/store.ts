import type { Recipe } from '../types';

const RECIPES_KEY = 'cuisine-recipes';

export function getRecipes(): Recipe[] {
  const savedRecipes = localStorage.getItem(RECIPES_KEY);
  return savedRecipes ? (JSON.parse(savedRecipes) as Recipe[]) : [];
}

export function saveRecipes(recipes: Recipe[]): void {
  localStorage.setItem(RECIPES_KEY, JSON.stringify(recipes));
}
