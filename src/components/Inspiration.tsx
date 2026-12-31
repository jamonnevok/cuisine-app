import { useEffect, useRef, useState } from 'react';
import {
  defaultInspirationFilters, getCookingHistory, getInspirationFilters, getReviews, saveInspirationFilters
} from '../data/store';
import type { InspirationFilters, Recipe } from '../types';
import { capitalize, Complexity, CuisineImage, formatTime } from './shared';

type FilterKey = keyof InspirationFilters;

const filterLabels: Record<FilterKey, string> = {
  mealType: 'le moment',
  cuisines: 'les cuisines',
  inspirations: 'les inspirations',
  maxTime: 'le temps maximum',
  maxComplexity: 'la complexité',
  includeIngredients: 'les ingrédients souhaités',
  excludeIngredients: 'les ingrédients exclus',
  noSoup: 'le filtre sans soupe',
  cooked: 'les recettes déjà cuisinées',
  minRating: 'les étoiles minimum'
};

function normalize(text: string) {
  return text.toLocaleLowerCase('fr').replaceAll('œ', 'oe').replaceAll('’', "'")
    .normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function IngredientPicker({ label, ingredients, selected, onChange }: {
  label: string;
  ingredients: string[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const visible = ingredients.filter((ingredient) =>
    selected.includes(ingredient) || normalize(ingredient).includes(normalize(search))
  );
  return (
    <fieldset>
      <legend>{label}</legend>
      <input className="search" type="search" aria-label={`Rechercher : ${label}`} placeholder="Chercher un ingrédient…"
        value={search} onChange={(event) => setSearch(event.target.value)} />
      <div className="ingredient-options">
        {visible.map((ingredient) => (
          <button key={ingredient} type="button" className="filter-chip" aria-pressed={selected.includes(ingredient)}
            onClick={() => onChange(toggle(selected, ingredient))}>{ingredient}</button>
        ))}
        {visible.length === 0 && <p className="note">Aucun ingrédient trouvé.</p>}
      </div>
    </fieldset>
  );
}

export default function Inspiration({ recipes, onOpen }: { recipes: Recipe[]; onOpen: (id: string) => void }) {
  const [filters, setFilters] = useState(getInspirationFilters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rolling, setRolling] = useState(false);
  const previousId = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const history = getCookingHistory();
  const reviews = getReviews();

  useEffect(() => {
    saveInspirationFilters(filters);
  }, [filters]);

  useEffect(() => {
    if (sheetOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [sheetOpen]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const cuisines = [...new Set(recipes.map((recipe) => recipe.cuisine))].sort((a, b) => a.localeCompare(b, 'fr'));
  const inspirations = [...new Set(recipes.flatMap((recipe) => recipe.inspiration ? [recipe.inspiration] : []))]
    .sort((a, b) => a.localeCompare(b, 'fr'));
  const ingredients = [...new Set(recipes.flatMap((recipe) => recipe.ingredients.map((item) => item.name)))]
    .sort((a, b) => a.localeCompare(b, 'fr'));
  const activeKeys = (Object.keys(filterLabels) as FilterKey[]).filter((key) => {
    const value = filters[key];
    return Array.isArray(value) ? value.length > 0 : value !== defaultInspirationFilters[key];
  });

  function matches(recipe: Recipe, current: InspirationFilters) {
    const names = recipe.ingredients.map((ingredient) => normalize(ingredient.name));
    const ratings = reviews.filter((review) => review.recipeId === recipe.id);
    const average = ratings.reduce((sum, review) => sum + review.rating, 0) / ratings.length;
    const cooked = history.some((entry) => entry.recipeId === recipe.id);
    return (current.mealType === 'tous' || recipe.mealType === current.mealType)
      && (current.cuisines.length === 0 || current.cuisines.includes(recipe.cuisine))
      && (current.inspirations.length === 0 || (recipe.inspiration !== undefined && current.inspirations.includes(recipe.inspiration)))
      && recipe.totalTimeMinutes <= current.maxTime
      && recipe.complexity <= current.maxComplexity
      && current.includeIngredients.every((ingredient) => names.includes(normalize(ingredient)))
      && current.excludeIngredients.every((ingredient) => !names.includes(normalize(ingredient)))
      && (!current.noSoup || !recipe.tags?.includes('soupe'))
      && (current.cooked === 'tous' || cooked === (current.cooked === 'oui'))
      && (current.minRating === 0 || (ratings.length > 0 && average >= current.minRating));
  }

  const matching = recipes.filter((recipe) => matches(recipe, filters));
  const selected = matching.find((recipe) => recipe.id === selectedId);
  const suggestion = activeKeys.map((key) => ({
    key,
    count: recipes.filter((recipe) => matches(recipe, { ...filters, [key]: defaultInspirationFilters[key] })).length
  })).sort((a, b) => b.count - a.count)[0];

  function cancelRoll() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setRolling(false);
  }

  function update<K extends FilterKey>(key: K, value: InspirationFilters[K]) {
    cancelRoll();
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function roll() {
    const choices = matching.length > 1 ? matching.filter((recipe) => recipe.id !== previousId.current) : matching;
    if (!choices.length || rolling) return;
    const next = choices[Math.floor(Math.random() * choices.length)];
    setRolling(true);
    setSelectedId(null);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer.current = setTimeout(() => {
      previousId.current = next.id;
      setSelectedId(next.id);
      setRolling(false);
      timer.current = null;
    }, reducedMotion ? 0 : 800);
  }

  return (
    <section className="inspiration">
      <div className="inspiration-toolbar">
        <button type="button" className="secondary-button" onClick={() => setSheetOpen(true)}>
          Filtres {activeKeys.length > 0 && <span className="filter-count">{activeKeys.length}</span>}
        </button>
        <span aria-live="polite">{matching.length} recette{matching.length !== 1 ? 's' : ''} possible{matching.length !== 1 ? 's' : ''}</span>
      </div>

      {matching.length === 0 ? (
        <div className="inspiration-empty" role="status">
          <p>Oups, aucune recette ne correspond à ces envies !</p>
          {suggestion && (suggestion.count > 0
            ? <p>Essayez d’assouplir {filterLabels[suggestion.key]} : {suggestion.count} recette{suggestion.count > 1 ? 's' : ''} en plus.</p>
            : <p>Essayez d’assouplir plusieurs filtres pour retrouver des recettes.</p>)}
          <button type="button" className="secondary-button" onClick={() => setSheetOpen(true)}>Modifier les filtres</button>
        </div>
      ) : (
        <>
          <div className="dice-area">
            <button type="button" className="roll-button" onClick={roll} disabled={rolling}>
              <span className={`dice${rolling ? ' rolling' : ''}`} aria-hidden="true">⚄</span>
              {rolling ? 'Le dé roule…' : selected ? 'Relancer' : 'Lancer le dé'}
            </button>
          </div>
          {selected && (
            <article className="inspiration-card" aria-live="polite">
              <CuisineImage cuisine={selected.cuisine} />
              <div className="inspiration-card-body">
                <p className="eyebrow">{capitalize(selected.cuisine)}</p>
                <h2>{selected.name}</h2>
                <p className="detail-meta"><span>⏱ {formatTime(selected.totalTimeMinutes)}</span><Complexity level={selected.complexity} /></p>
                <p>{selected.macrosPerServing.protein} g de protéines par portion</p>
                <div className="inspiration-actions">
                  <button type="button" className="primary-button" onClick={() => onOpen(selected.id)}>Voir la recette</button>
                  <button type="button" className="secondary-button" onClick={roll}>Relancer</button>
                </div>
              </div>
            </article>
          )}
        </>
      )}

      <dialog ref={dialog} className="filter-sheet" aria-labelledby="filter-title" onClose={() => setSheetOpen(false)}
        onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}>
        <div className="sheet-content">
          <div className="sheet-heading">
            <h2 id="filter-title">Filtres</h2>
            <button type="button" className="secondary-button" onClick={() => setSheetOpen(false)}>Fermer</button>
          </div>
          <fieldset>
            <legend>Moment</legend>
            <div className="filter-options">
              {([['tous', 'Tous'], ['dejeuner-recup', 'Déjeuner récup’'], ['diner-leger', 'Dîner léger']] as const).map(([id, label]) => (
                <button key={id} type="button" className="filter-chip" aria-pressed={filters.mealType === id} onClick={() => update('mealType', id)}>{label}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Cuisines</legend>
            <div className="filter-options">{cuisines.map((cuisine) => (
              <button key={cuisine} type="button" className="filter-chip" aria-pressed={filters.cuisines.includes(cuisine)}
                onClick={() => update('cuisines', toggle(filters.cuisines, cuisine))}>{capitalize(cuisine)}</button>
            ))}</div>
          </fieldset>
          {inspirations.length > 0 && <fieldset>
            <legend>Inspiration</legend>
            <div className="filter-options">{inspirations.map((inspiration) => (
              <button key={inspiration} type="button" className="filter-chip" aria-pressed={filters.inspirations.includes(inspiration)}
                onClick={() => update('inspirations', toggle(filters.inspirations, inspiration))}>{inspiration}</button>
            ))}</div>
          </fieldset>}
          <fieldset>
            <legend>Temps max : {filters.maxTime} min</legend>
            <input type="range" min="15" max="120" step="5" aria-label="Temps maximum en minutes"
              value={filters.maxTime} onChange={(event) => update('maxTime', Number(event.target.value))} />
          </fieldset>
          <fieldset>
            <legend>Complexité max</legend>
            <div className="filter-options">{([1, 2, 3] as const).map((level) => (
              <button key={level} type="button" className="filter-chip" aria-pressed={filters.maxComplexity === level}
                aria-label={`${level} toque${level > 1 ? 's' : ''} maximum`} onClick={() => update('maxComplexity', level)}>
                <Complexity level={level} />
              </button>
            ))}</div>
          </fieldset>
          <IngredientPicker label="Avec ingrédient" ingredients={ingredients} selected={filters.includeIngredients}
            onChange={(values) => update('includeIngredients', values)} />
          <IngredientPicker label="Sans ingrédient" ingredients={ingredients} selected={filters.excludeIngredients}
            onChange={(values) => update('excludeIngredients', values)} />
          <label className="soup-toggle"><input type="checkbox" checked={filters.noSoup}
            onChange={(event) => update('noSoup', event.target.checked)} /> Pas de soupe</label>
          <fieldset>
            <legend>Déjà cuisinée</legend>
            <div className="filter-options">{([['tous', 'Peu importe'], ['oui', 'Oui'], ['non', 'Non']] as const).map(([id, label]) => (
              <button key={id} type="button" className="filter-chip" aria-pressed={filters.cooked === id} onClick={() => update('cooked', id)}>{label}</button>
            ))}</div>
          </fieldset>
          <fieldset>
            <legend>Étoiles minimum</legend>
            <div className="filter-options">{[0, 1, 2, 3, 4, 5].map((rating) => (
              <button key={rating} type="button" className="filter-chip" aria-pressed={filters.minRating === rating}
                onClick={() => update('minRating', rating)}>{rating === 0 ? 'Toutes' : `${rating} ★`}</button>
            ))}</div>
          </fieldset>
          <button type="button" className="secondary-button reset-filters" onClick={() => {
            cancelRoll();
            setFilters(defaultInspirationFilters);
          }}>Réinitialiser</button>
        </div>
      </dialog>
    </section>
  );
}
