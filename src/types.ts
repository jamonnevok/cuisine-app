export type MealType = 'dejeuner-recup' | 'diner-leger';

export type ShopZone =
  | 'fruits-legumes'
  | 'frais'
  | 'epicerie-seche'
  | 'epices'
  | 'surgeles'
  | 'asiatique'
  | 'boulangerie';

export type KitchenEquipment =
  | 'thermomix'
  | 'four'
  | 'XS'
  | 'M1'
  | 'M2'
  | 'L'
  | 'XL';

export type Shop = 'Barn' | 'Färm' | 'Épicerie asiatique';

export interface IngredientProduct {
  name: string;
  quantity: number;
  unit: string;
  shop: Shop;
  zone: ShopZone;
}

export interface Ingredient extends IngredientProduct {
  /** Poids comestible en grammes, utilisé pour calculer les macros. */
  grams: number;
  /** Code de l’aliment dans src/data/ciqual.json. */
  ciqualCode: string;
  /** Identifiant du fichier de substitution facultatif. */
  substitutionId?: string;
  /** Version laitière facultative, non comptée dans les macros. */
  dairyVariant?: IngredientProduct;
}

export interface IngredientSubstitutions {
  id: string;
  ingredientName: string;
  alternatives: string[];
}

export interface TimelineStep {
  description: string;
  equipment: KitchenEquipment[];
  startMinute: number;
  durationMinutes: number;
  active: boolean;
  /** Obligatoire avec le Thermomix : volume dans le bol (2,2 L maximum). */
  tm6VolumeLiters?: number;
  /** Nombre de niveaux du four occupés (1 par défaut). */
  ovenLevels?: 1 | 2 | 3;
}

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  cuisine: string;
  inspiration?: string;
  tags?: string[];
  mealType: MealType;
  complexity: 1 | 2 | 3;
  totalTimeMinutes: number;
  baseServings: number;
  ingredients: Ingredient[];
  macrosPerServing: Macros;
  sourceUrl: string;
  timeline: TimelineStep[];
}

export interface InspirationFilters {
  mealType: MealType | 'tous';
  cuisines: string[];
  inspirations: string[];
  maxTime: number;
  maxComplexity: 1 | 2 | 3;
  includeIngredients: string[];
  excludeIngredients: string[];
  noSoup: boolean;
  cooked: 'tous' | 'oui' | 'non';
  minRating: number;
}

export interface CookingHistoryEntry {
  recipeId: string;
  cookedAt: string;
}

export interface Review {
  id: string;
  recipeId: string;
  author: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  /** Date au format ISO 8601. */
  createdAt: string;
}

export interface GroceryItem extends IngredientProduct {
  id: string;
  recipeIds: string[];
  checked: boolean;
  plannedMealId?: string;
}

export interface PlannedMeal {
  id: string;
  recipeId: string;
  servings: number;
}
