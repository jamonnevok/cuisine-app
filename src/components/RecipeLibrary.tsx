import { useState } from 'react';
import type { MealType, Recipe } from '../types';
import { Complexity, CuisineImage, capitalize, formatTime } from './shared';

const filters: { id: MealType | 'tout'; label: string }[] = [
  { id: 'tout', label: 'Tout' },
  { id: 'dejeuner-recup', label: 'Déjeuner récup’' },
  { id: 'diner-leger', label: 'Dîner léger' }
];

/** Minuscules, sans accents ni ligature « œ », pour comparer les textes. */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('’', "'")
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

interface Props {
  recipes: Recipe[];
  onOpen: (id: string) => void;
}

export default function RecipeLibrary({ recipes, onOpen }: Props) {
  const [filter, setFilter] = useState<MealType | 'tout'>('tout');
  const [search, setSearch] = useState('');

  const words = normalize(search).split(/\s+/).filter(Boolean);
  const matches = recipes.filter((recipe) => {
    if (filter !== 'tout' && recipe.mealType !== filter) return false;
    const text = normalize([recipe.name, ...recipe.ingredients.map((ingredient) => ingredient.name)].join(' '));
    return words.every((word) => text.includes(word));
  });
  const cuisineRecipes = matches.filter((recipe) => !recipe.inspiration);
  const cuisines = [...new Set(cuisineRecipes.map((recipe) => recipe.cuisine))].sort((a, b) => a.localeCompare(b, 'fr'));
  const inspirations = [...new Set(matches.flatMap((recipe) => recipe.inspiration ? [recipe.inspiration] : []))]
    .sort((a, b) => a.localeCompare(b, 'fr'));

  return (
    <>
      <div className="meal-toggle" role="group" aria-label="Type de repas">
        {filters.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>

      <input
        className="search"
        type="search"
        enterKeyHint="search"
        placeholder="Plat ou ingrédient…"
        aria-label="Rechercher une recette ou un ingrédient"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {cuisines.length === 0 && <p className="no-result">Aucune recette trouvée.</p>}

      {cuisines.map((cuisine) => (
        <section key={cuisine} className="cuisine-section">
          <h2>{capitalize(cuisine)}</h2>
          <div className="recipe-row">
            {cuisineRecipes
              .filter((recipe) => recipe.cuisine === cuisine)
              .map((recipe) => (
                <button key={recipe.id} type="button" className="recipe-card" onClick={() => onOpen(recipe.id)}>
                  <CuisineImage cuisine={recipe.cuisine} />
                  <span className="card-body">
                    <span className="card-name">{recipe.name}</span>
                    <span className="card-meta">
                      <span>⏱ {formatTime(recipe.totalTimeMinutes)}</span>
                      <Complexity level={recipe.complexity} />
                    </span>
                    <span>{recipe.macrosPerServing.protein} g de protéines</span>
                    <span className="stars" role="img" aria-label="Pas encore de note">☆☆☆☆☆</span>
                  </span>
                </button>
              ))}
          </div>
        </section>
      ))}

      {inspirations.map((inspiration) => (
        <section key={inspiration} className="cuisine-section">
          <h2>Inspiration : {inspiration}</h2>
          <div className="recipe-row">
            {matches
              .filter((recipe) => recipe.inspiration === inspiration)
              .map((recipe) => (
                <button key={recipe.id} type="button" className="recipe-card" onClick={() => onOpen(recipe.id)}>
                  <CuisineImage cuisine={recipe.cuisine} />
                  <span className="card-body">
                    <span className="card-name">{recipe.name}</span>
                    <span className="card-meta">
                      <span>⏱ {formatTime(recipe.totalTimeMinutes)}</span>
                      <Complexity level={recipe.complexity} />
                    </span>
                    <span>{recipe.macrosPerServing.protein} g de protéines</span>
                    <span className="stars" role="img" aria-label="Pas encore de note">☆☆☆☆☆</span>
                  </span>
                </button>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}
