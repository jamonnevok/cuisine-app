import type { IngredientProduct, Recipe, ShopZone } from '../types';
import { Complexity, CuisineImage, capitalize, formatTime } from './shared';

const SERVINGS = 2;

const zoneLabels: Record<ShopZone, string> = {
  'fruits-legumes': 'Fruits et légumes',
  frais: 'Frais',
  boulangerie: 'Boulangerie',
  'epicerie-seche': 'Épicerie sèche',
  epices: 'Épices',
  asiatique: 'Épicerie asiatique',
  surgeles: 'Surgelés'
};

const countableUnits = ['pièce', 'gousse', 'brin', 'cube', 'pincée'];

function formatQuantity({ quantity, unit }: IngredientProduct, baseServings: number) {
  const amount = (quantity * SERVINGS) / baseServings;
  const plural = amount >= 2 && countableUnits.includes(unit) ? 's' : '';
  return `${amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${unit}${plural}`;
}

export default function RecipeDetail({ recipe, onBack }: { recipe: Recipe; onBack: () => void }) {
  const { kcal, protein, carbs, fat } = recipe.macrosPerServing;
  // Part de chaque macro dans l’énergie (4 kcal/g, 9 kcal/g pour les lipides).
  const energy = protein * 4 + carbs * 4 + fat * 9;
  const macros = [
    { id: 'protein', label: 'Protéines', grams: protein, share: (protein * 4) / energy },
    { id: 'carbs', label: 'Glucides', grams: carbs, share: (carbs * 4) / energy },
    { id: 'fat', label: 'Lipides', grams: fat, share: (fat * 9) / energy }
  ];
  const steps = [...recipe.timeline].sort((a, b) => a.startMinute - b.startMinute);
  const dairy = recipe.ingredients.flatMap((ingredient) =>
    ingredient.dairyVariant ? [{ original: ingredient.name, variant: ingredient.dairyVariant }] : []
  );

  return (
    <article className="recipe-detail">
      <button type="button" className="back-button" onClick={onBack}>
        ← Retour
      </button>
      <CuisineImage cuisine={recipe.cuisine} />
      <p className="eyebrow">{capitalize(recipe.cuisine)}</p>
      <h1>{recipe.name}</h1>
      <p className="intro">{recipe.description}</p>
      <p className="detail-meta">
        <span>⏱ {formatTime(recipe.totalTimeMinutes)}</span>
        <Complexity level={recipe.complexity} />
      </p>

      <section className="detail-card">
        <h2>Par portion</h2>
        <p className="kcal">
          <strong>{kcal}</strong> kcal
        </p>
        {macros.map((macro) => (
          <div key={macro.id} className="macro">
            <span>{macro.label}</span>
            <span className="macro-track" aria-hidden="true">
              <span className={`macro-${macro.id}`} style={{ width: `${macro.share * 100}%` }} />
            </span>
            <span>{macro.grams} g</span>
          </div>
        ))}
        <p className="note">Les barres montrent la part de chacun dans l’énergie du plat.</p>
      </section>

      <section className="detail-card">
        <h2>Ingrédients pour {SERVINGS} portions</h2>
        {(Object.keys(zoneLabels) as ShopZone[]).map((zone) => {
          const ingredients = recipe.ingredients.filter((ingredient) => ingredient.zone === zone);
          return (
            ingredients.length > 0 && (
              <div key={zone}>
                <h3>{zoneLabels[zone]}</h3>
                <ul className="ingredients">
                  {ingredients.map((ingredient) => (
                    <li key={ingredient.name}>
                      <span>{ingredient.name}</span>
                      <span>{formatQuantity(ingredient, recipe.baseServings)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          );
        })}
      </section>

      <section className="detail-card">
        <h2>Préparation</h2>
        <ol className="steps">
          {steps.map((step, index) => (
            <li key={index}>
              {step.description} <small>({formatTime(step.durationMinutes)})</small>
            </li>
          ))}
        </ol>
      </section>

      {dairy.length > 0 && (
        <section className="detail-card">
          <h2>Variante avec produits laitiers</h2>
          <ul className="ingredients">
            {dairy.map(({ original, variant }) => (
              <li key={original}>
                <span>
                  {variant.name} <small>à la place de : {original}</small>
                </span>
                <span>{formatQuantity(variant, recipe.baseServings)}</span>
              </li>
            ))}
          </ul>
          <p className="note">Les macros affichées sont calculées sans cette variante.</p>
        </section>
      )}

      <a className="source-link" href={recipe.sourceUrl} target="_blank" rel="noreferrer">
        Source d’inspiration
      </a>
    </article>
  );
}
