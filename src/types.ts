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

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  shop: 'Barn' | 'Färm' | 'Épicerie asiatique';
  zone: ShopZone;
}

export interface RecipeTimelineStep {
  description: string;
  equipment: KitchenEquipment[];
  startMinute: number;
  durationMinutes: number;
  active: boolean;
}

export interface Recipe {
  id: string;
  name: string;
  cuisine: string;
  mealType: MealType;
  complexity: 1 | 2 | 3;
  totalTimeMinutes: number;
  baseServings: number;
  ingredients: RecipeIngredient[];
  macrosPerServing: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  sourceUrl: string;
  timeline: RecipeTimelineStep[];
}
