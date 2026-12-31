import type { CookingHistoryEntry, GroceryItem, IngredientSubstitutions, InspirationFilters, PlannedMeal, Recipe, Review, Shop, ShopZone } from '../types';
import { scaleProduct } from './portions';
import { signInAnonymously } from 'firebase/auth';
import { collection, doc, getDoc, getDocsFromServer, onSnapshot, runTransaction, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';

const RECIPES_KEY = 'cuisine-recipes';
const FILTERS_KEY = 'cuisine-inspiration-filters';
const PLANNING_KEY = 'cuisine-planning';
const ZONE_ORDER_KEY = 'cuisine-zone-order';
const HOUSEHOLD_KEY = 'cuisine-household';
const HOUSEHOLD_CODE_KEY = 'cuisine-household-code-';
const MIGRATED_KEY = 'cuisine-migrated';
const MIGRATION_ID_KEY = 'cuisine-migration-id';

type SharedCollection = 'meals' | 'groceries' | 'history' | 'reviews' | 'recipes' | 'zones';
type SharedData = {
  meals: PlannedMeal[];
  groceries: GroceryItem[];
  history: CookingHistoryEntry[];
  reviews: Review[];
  recipes: Recipe[];
  zones: { shop: Shop; order: ShopZone[] }[];
};
const shared: SharedData = { meals: [], groceries: [], history: [], reviews: [], recipes: [], zones: [] };
const listeners = new Set<() => void>();
let householdId = '';
let householdCode = '';
let startPromise: Promise<boolean> | undefined;
let syncError = '';
let unsubscribeCollections: (() => void)[] = [];

const householdPattern = /^[a-f0-9]{48}$/;
const codePattern = /^[2-9A-HJ-NP-Z]{6}$/;
const codeAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function notify() {
  listeners.forEach((listener) => listener());
}

export function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getSyncError(): string {
  return syncError;
}

function failSync() {
  syncError = 'La synchronisation a échoué. Vérifiez votre connexion et la configuration Firebase, puis rechargez la page.';
  notify();
}

function householdCollection(name: SharedCollection) {
  return collection(db, 'households', householdId, name);
}

function itemRef(name: SharedCollection, id: string) {
  return doc(householdCollection(name), id);
}

function randomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function migrateLocalData(id: string) {
  if (localStorage.getItem(MIGRATED_KEY)) return;
  const planning = readStored<Planning>(PLANNING_KEY, { meals: [], groceries: [] });
  const history = readStored<CookingHistoryEntry[]>('cuisine-cooking-history', []);
  const reviews = readStored<Review[]>('cuisine-reviews', []);
  const recipes = readStored<Recipe[]>(RECIPES_KEY, []);
  const zones = readStored<Partial<Record<Shop, ShopZone[]>>>(ZONE_ORDER_KEY, {});
  const migrationId = localStorage.getItem(MIGRATION_ID_KEY) || randomCode();
  localStorage.setItem(MIGRATION_ID_KEY, migrationId);
  const writes: { name: SharedCollection; id: string; value: object }[] = [
    ...(planning.meals ?? []).map((value) => ({ name: 'meals' as const, id: value.id, value })),
    ...(planning.groceries ?? []).map((value) => ({ name: 'groceries' as const, id: value.id, value })),
    ...history.map((value, index) => ({ name: 'history' as const, id: `${migrationId}-${index}`, value })),
    ...reviews.map((value) => ({ name: 'reviews' as const, id: value.id, value })),
    ...recipes.map((value) => ({ name: 'recipes' as const, id: value.id, value })),
    ...Object.entries(zones).map(([shop, order]) => ({ name: 'zones' as const, id: shop, value: { shop, order } }))
  ];
  if (!writes.length) {
    localStorage.setItem(MIGRATED_KEY, '1');
    return;
  }
  const commits: Promise<void>[] = [];
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    for (const entry of writes.slice(i, i + 400)) {
      batch.set(doc(db, 'households', id, entry.name, entry.id), entry.value);
    }
    commits.push(batch.commit());
  }
  await Promise.all(commits);
  localStorage.setItem(MIGRATED_KEY, '1');
  [PLANNING_KEY, 'cuisine-cooking-history', 'cuisine-reviews', RECIPES_KEY, ZONE_ORDER_KEY]
    .forEach((key) => localStorage.removeItem(key));
}

async function ensureAuth() {
    await auth.authStateReady();
    if (!auth.currentUser) await signInAnonymously(auth);
}

function generateJoinCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => codeAlphabet[byte % codeAlphabet.length]).join('');
}

async function ensureJoinCode(id: string): Promise<string> {
  const household = doc(db, 'households', id);
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = generateJoinCode();
    const code = await runTransaction(db, async (transaction) => {
      const current = await transaction.get(household);
      const existing = current.data()?.joinCode;
      if (typeof existing === 'string' && codePattern.test(existing)) return existing;
      const mapping = doc(db, 'joinCodes', candidate);
      if ((await transaction.get(mapping)).exists()) return '';
      transaction.set(mapping, { householdId: id });
      transaction.set(household, { joinCode: candidate }, { merge: true });
      return candidate;
    });
    if (code) return code;
  }
  throw new Error('Impossible de créer un code de foyer. Réessayez.');
}

function updateInvitation(code: string) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('foyer')) return;
  if (window.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)) {
    url.searchParams.delete('foyer');
  } else {
    url.searchParams.set('foyer', formatHouseholdCode(code));
  }
  history.replaceState(history.state, '', url);
}

async function connectHousehold(id: string, migrate = true, allowOffline = false) {
    let code: string;
    try {
      code = await ensureJoinCode(id);
      localStorage.setItem(HOUSEHOLD_CODE_KEY + id, code);
    } catch (error) {
      if (!allowOffline || navigator.onLine) throw error;
      const cached = localStorage.getItem(HOUSEHOLD_CODE_KEY + id) ?? '';
      code = codePattern.test(cached) ? cached : '';
    }
    if (migrate) await migrateLocalData(id);
    const names: SharedCollection[] = ['meals', 'groceries', 'history', 'reviews', 'recipes', 'zones'];
    const nextUnsubscribes: (() => void)[] = [];
    const nextData = {} as SharedData;
    try {
      await Promise.all(names.map((name) => new Promise<void>((resolve, reject) => {
      let first = true;
      const unsubscribe = onSnapshot(collection(db, 'households', id, name), (snapshot) => {
        // Chaque collection est associée à son type dans SharedData.
        (nextData[name] as object[]) = snapshot.docs.map((item) => item.data());
        if (householdId === id) {
          (shared[name] as object[]) = nextData[name];
          notify();
        }
        if (first) { first = false; resolve(); }
      }, (error) => {
        failSync();
        if (first) reject(error);
      });
      nextUnsubscribes.push(unsubscribe);
    })));
    } catch (error) {
      nextUnsubscribes.forEach((unsubscribe) => unsubscribe());
      throw error;
    }
    unsubscribeCollections.forEach((unsubscribe) => unsubscribe());
    unsubscribeCollections = nextUnsubscribes;
    householdId = id;
    householdCode = code;
    Object.assign(shared, nextData);
    localStorage.setItem(HOUSEHOLD_KEY, id);
    if (!migrate) localStorage.setItem(MIGRATED_KEY, '1');
    syncError = '';
    notify();
}

export function startStore(): Promise<boolean> {
  if (startPromise) return startPromise;
  startPromise = (async () => {
    const saved = localStorage.getItem(HOUSEHOLD_KEY);
    if (!saved || !householdPattern.test(saved)) return false;
    await ensureAuth();
    await connectHousehold(saved, true, true);
    const invitation = getInvitation();
    if (invitation === saved || invitation.replace(/[\s-]/g, '').toUpperCase() === householdCode) {
      updateInvitation(householdCode);
    }
    return true;
  })().catch((error: unknown) => {
    startPromise = undefined;
    failSync();
    throw error;
  });
  return startPromise;
}

export function getInvitation(): string {
  return new URL(window.location.href).searchParams.get('foyer') ?? '';
}

export function formatHouseholdCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

export function getHouseholdCode(): string {
  return householdCode ? formatHouseholdCode(householdCode) : '';
}

export function hasLocalPlanning(): boolean {
  if (localStorage.getItem(MIGRATED_KEY)) return false;
  const planning = readStored<Planning>(PLANNING_KEY, { meals: [], groceries: [] });
  return Boolean(planning.meals?.length || planning.groceries?.length);
}

export function hasDifferentInvitation(): boolean {
  const invitation = getInvitation();
  return Boolean(invitation && invitation !== householdId &&
    invitation.replace(/[\s-]/g, '').toUpperCase() !== householdCode);
}

export async function createHousehold(): Promise<void> {
  await ensureAuth();
  await connectHousehold(randomCode());
  updateInvitation(householdCode);
}

export async function joinHousehold(input: string, merge: boolean): Promise<void> {
  let value = input.trim();
  try {
    const url = new URL(value);
    value = url.searchParams.get('foyer') ?? '';
  } catch {
    // Une saisie qui n'est pas une URL est interprétée comme un code.
  }
  const compact = value.replace(/[\s-]/g, '').toUpperCase();
  if (!householdPattern.test(value) && !codePattern.test(compact)) throw new Error('Code ou lien de foyer invalide.');
  await ensureAuth();
  let target: string;
  if (householdPattern.test(value)) {
    target = value;
  } else {
    const mapping = await getDoc(doc(db, 'joinCodes', compact));
    const id = mapping.data()?.householdId;
    if (typeof id !== 'string' || !householdPattern.test(id)) throw new Error('Ce code de foyer est introuvable.');
    target = id;
  }
  if (target === householdId) {
    updateInvitation(householdCode);
    return;
  }
  if (merge && householdId) {
    const names = ['meals', 'groceries'];
    const collections = await Promise.all(names.map((name) =>
      getDocsFromServer(collection(db, 'households', householdId, name))));
    const entries = collections.flatMap((snapshot, index) => snapshot.docs.map((item) => ({
      name: names[index], id: item.id, value: item.data()
    })));
    for (let i = 0; i < entries.length; i += 400) {
      const batch = writeBatch(db);
      for (const entry of entries.slice(i, i + 400)) {
        batch.set(doc(db, 'households', target, entry.name, entry.id), entry.value);
      }
      await batch.commit();
    }
  }
  await connectHousehold(target, Boolean(householdId) || merge || !hasLocalPlanning());
  updateInvitation(householdCode);
}

export function getHouseholdLink(): string {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set('foyer', getHouseholdCode());
  return url.toString();
}

function commit(batch: ReturnType<typeof writeBatch>) {
  void batch.commit().catch(failSync);
}

export const defaultZoneOrder: ShopZone[] = [
  'fruits-legumes', 'boulangerie', 'frais', 'epicerie-seche', 'epices', 'asiatique', 'surgeles'
];

interface Planning {
  meals: PlannedMeal[];
  groceries: GroceryItem[];
}

export function getPlanning(): Planning {
  return { meals: shared.meals, groceries: shared.groceries };
}

export function planRecipe(recipe: Recipe, servings: number, replace: boolean): void {
  const planning = getPlanning();
  const removedIds = new Set(replace ? planning.meals.filter((meal) => meal.recipeId === recipe.id).map((meal) => meal.id) : []);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const groceries = recipe.ingredients.map((ingredient, index) => {
    const { name, quantity, unit, shop, zone } = scaleProduct(ingredient, servings / recipe.baseServings);
    return { id: `${id}-${index}`, plannedMealId: id, recipeIds: [recipe.id], name, quantity, unit, shop, zone, checked: false };
  });
  const batch = writeBatch(db);
  for (const removedId of removedIds) batch.delete(itemRef('meals', removedId));
  for (const item of planning.groceries) {
    if (item.plannedMealId && removedIds.has(item.plannedMealId)) batch.delete(itemRef('groceries', item.id));
  }
  batch.set(itemRef('meals', id), { id, recipeId: recipe.id, servings });
  for (const item of groceries) batch.set(itemRef('groceries', item.id), item);
  commit(batch);
}

export function setGroceryChecked(id: string, checked: boolean): void {
  setGroceriesChecked([id], checked);
}

export function setGroceriesChecked(ids: string[], checked: boolean): void {
  const batch = writeBatch(db);
  for (const id of ids) batch.update(itemRef('groceries', id), { checked });
  commit(batch);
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
  const batch = writeBatch(db);
  batch.delete(itemRef('meals', id));
  for (const item of planning.groceries) {
    if (item.plannedMealId === id) batch.delete(itemRef('groceries', item.id));
  }
  commit(batch);
}

export function markMealCooked(meal: PlannedMeal): void {
  const batch = writeBatch(db);
  batch.set(itemRef('history', meal.id), { recipeId: meal.recipeId, cookedAt: new Date().toISOString() });
  batch.delete(itemRef('meals', meal.id));
  commit(batch);
}

export function addGrocery(name: string, zone: ShopZone): void {
  const item: GroceryItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: name.trim(), quantity: 1, unit: '', zone,
    shop: zone === 'asiatique' ? 'Épicerie asiatique' : 'Barn',
    recipeIds: [], checked: false
  };
  const batch = writeBatch(db);
  batch.set(itemRef('groceries', item.id), item);
  commit(batch);
}

export function clearCheckedGroceries(): void {
  const planning = getPlanning();
  const ids = new Set(mergeGroceries(planning.groceries).filter((item) => item.checked).flatMap((item) => item.sourceIds));
  const batch = writeBatch(db);
  for (const id of ids) batch.delete(itemRef('groceries', id));
  commit(batch);
}

export function clearPlanning(): void {
  const batch = writeBatch(db);
  for (const meal of shared.meals) batch.delete(itemRef('meals', meal.id));
  for (const item of shared.groceries) batch.delete(itemRef('groceries', item.id));
  commit(batch);
}

export function getZoneOrder(shop: Shop): ShopZone[] {
  const saved = shared.zones.find((entry) => entry.shop === shop)?.order;
  if (!Array.isArray(saved)) return [...defaultZoneOrder];
  return [...new Set(saved.filter((zone) => defaultZoneOrder.includes(zone))), ...defaultZoneOrder.filter((zone) => !saved.includes(zone))];
}

export function saveZoneOrder(shop: Shop, order: ShopZone[]): void {
  const batch = writeBatch(db);
  batch.set(itemRef('zones', shop), { shop, order });
  commit(batch);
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
  return shared.history;
}

export function getReviews(): Review[] {
  return shared.reviews;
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
  return [...new Map([...bundledRecipes, ...shared.recipes].map((recipe) => [recipe.id, recipe])).values()];
}

export function saveRecipes(recipes: Recipe[]): void {
  const batch = writeBatch(db);
  for (const recipe of shared.recipes) batch.delete(itemRef('recipes', recipe.id));
  for (const recipe of recipes) batch.set(itemRef('recipes', recipe.id), recipe);
  commit(batch);
}
