import { useState } from 'react';
import type { Recipe, ShopZone } from '../types';
import { formatQuantity, scaleProduct, scaleTimeline } from '../data/portions';
import { getIngredientSubstitutions, getPlanning, ingredientSubstitutionId, planRecipe } from '../data/store';
import { Complexity, CuisineImage, capitalize, formatTime, zoneLabels } from './shared';

export default function RecipeDetail({ recipe, onBack, onCourses }: { recipe: Recipe; onBack: () => void; onCourses: () => void }) {
  const [servings, setServings] = useState(recipe.baseServings);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [added, setAdded] = useState(false);
  const { kcal, protein, carbs, fat } = recipe.macrosPerServing;
  // Part de chaque macro dans l’énergie (4 kcal/g, 9 kcal/g pour les lipides).
  const energy = protein * 4 + carbs * 4 + fat * 9;
  const macros = [
    { id: 'protein', label: 'Protéines', grams: protein, share: (protein * 4) / energy },
    { id: 'carbs', label: 'Glucides', grams: carbs, share: (carbs * 4) / energy },
    { id: 'fat', label: 'Lipides', grams: fat, share: (fat * 9) / energy }
  ];
  const { steps, batches, totalTime } = scaleTimeline(recipe, servings);
  const ratio = servings / recipe.baseServings;
  const dairy = recipe.ingredients.flatMap((ingredient) =>
    ingredient.dairyVariant ? [{ original: ingredient.name, variant: ingredient.dairyVariant }] : []
  );
  const substitutions = recipe.ingredients.flatMap((ingredient) => {
    const id = ingredient.substitutionId ?? ingredientSubstitutionId(ingredient.name);
    const data = getIngredientSubstitutions(id);
    return data ? [{ name: ingredient.name, alternatives: data.alternatives }] : [];
  });

  function addRecipe(replace: boolean) {
    planRecipe(recipe, servings, replace);
    setConfirmDuplicate(false);
    setAdded(true);
  }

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
        <span>⏱ {formatTime(totalTime)}</span>
        <Complexity level={recipe.complexity} />
      </p>
      {recipe.inspiration && <p className="eyebrow">Inspiration : {recipe.inspiration}</p>}

      <section className="detail-card">
        <h2>Par portion</h2>
        <p className="kcal">
          <strong>{kcal}</strong> kcal
        </p>
        <p>Total pour {servings} portions : {kcal * servings} kcal</p>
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
        <h2>Ingrédients</h2>
        <div className="portion-selector" aria-label="Nombre de portions">
          <button type="button" className="secondary-button" aria-label="Moins de portions" disabled={servings <= 1}
            onClick={() => setServings((value) => value - 1)}>−</button>
          <strong aria-live="polite">{servings} portion{servings > 1 ? 's' : ''}</strong>
          <button type="button" className="secondary-button" aria-label="Plus de portions" disabled={servings >= 12}
            onClick={() => setServings((value) => value + 1)}>+</button>
        </div>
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
                      <span>{formatQuantity(scaleProduct(ingredient, ratio))}</span>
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
        {batches > 1 && <p className="tm6-warning" role="status">
          Le bol du TM6 est limité à 2,2 L : cette étape sera faite en {batches} fois.
          Préparez toute la recette en {batches} fournées successives, avec une part égale des ingrédients à chaque fois.
        </p>}
        <ol className="steps">
          {steps.map((step, index) => (
            <li key={index}>
              {batches > 1 && <strong>Fournée {step.batch}/{batches} : </strong>}
              {step.description} <small>(à {formatTime(step.startMinute)} · {formatTime(step.durationMinutes)} · {step.active ? 'actif' : 'passif'}
                {step.equipment.length > 0 ? ` · ${step.equipment.map((item) => item === 'thermomix' ? 'TM6' : item === 'four' ? 'four' : `feu ${item}`).join(', ')}` : ''})</small>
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
                <span>{formatQuantity(scaleProduct(variant, ratio))}</span>
              </li>
            ))}
          </ul>
          <p className="note">Les macros affichées sont calculées sans cette variante.</p>
        </section>
      )}

      {substitutions.length > 0 && (
        <section className="detail-card">
          <h2>Remplacements possibles</h2>
          <ul className="ingredients">
            {substitutions.map(({ name, alternatives }) => (
              <li key={name}>
                <span>{name}</span>
                <span>{alternatives.join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" className="primary-button validate-recipe" onClick={() => {
        setAdded(false);
        if (getPlanning().meals.some((meal) => meal.recipeId === recipe.id)) setConfirmDuplicate(true);
        else addRecipe(false);
      }}>Valider</button>
      {confirmDuplicate && <div className="detail-card" role="group" aria-label="Recette déjà prévue">
        <p>Cette recette est déjà prévue. Que souhaitez-vous faire ?</p>
        <div className="duplicate-actions">
          <button type="button" className="secondary-button" onClick={() => addRecipe(true)}>Remplacer les portions</button>
          <button type="button" className="secondary-button" onClick={() => addRecipe(false)}>Ajouter une fournée</button>
          <button type="button" className="secondary-button" onClick={() => setConfirmDuplicate(false)}>Annuler</button>
        </div>
      </div>}
      {added && <p className="confirmation-toast" role="status">Ajouté à la liste de courses.{' '}
        <button type="button" onClick={onCourses}>Voir les courses</button>
      </p>}
      <a className="source-link" href={recipe.sourceUrl} target="_blank" rel="noreferrer">
        {recipe.inspiration ? 'Voir la recette originale' : 'Source d’inspiration'}
      </a>
    </article>
  );
}
