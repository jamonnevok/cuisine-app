import { useEffect, useRef, useState } from 'react';
import { formatQuantity, scaleProduct, scaleTimeline } from '../data/portions';
import { getPlanning, markMealCooked } from '../data/store';
import type { Recipe } from '../types';
import { formatTime } from './shared';

type Timer = { end: number; label: string };

function timerTime(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function Cooking({ recipes, active, onRecipes, onInspiration }: {
  recipes: Recipe[];
  active: boolean;
  onRecipes: () => void;
  onInspiration: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<number[]>([]);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [timers, setTimers] = useState<Record<number, Timer>>({});
  const [now, setNow] = useState(Date.now);
  const [announcement, setAnnouncement] = useState('');
  const [message, setMessage] = useState('');
  const [wakeStatus, setWakeStatus] = useState('');
  const announced = useRef(new Set<string>());
  const meals = getPlanning().meals;
  const meal = meals.find((item) => item.id === selectedId);
  const recipe = recipes.find((item) => item.id === meal?.recipeId);

  useEffect(() => {
    if (!Object.keys(timers).length) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      for (const [index, timer] of Object.entries(timers)) {
        const key = `${index}-${timer.end}`;
        if (timer.end <= current && !announced.current.has(key)) {
          announced.current.add(key);
          setAnnouncement(`Minuteur terminé : ${timer.label}.`);
          navigator.vibrate?.([200, 100, 200]);
        }
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [timers]);

  useEffect(() => {
    if (!active || !meal || !recipe) return;
    if (!('wakeLock' in navigator)) {
      setWakeStatus('Le maintien de l’écran allumé n’est pas disponible sur cet appareil.');
      return;
    }
    let disposed = false;
    let pending = false;
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      if (disposed || pending || lock || document.visibilityState !== 'visible') return;
      pending = true;
      let retry = false;
      try {
        const acquired = await navigator.wakeLock.request('screen');
        if (disposed || document.visibilityState !== 'visible') {
          await acquired.release();
          retry = !disposed && document.visibilityState === 'visible';
          return;
        }
        lock = acquired;
        setWakeStatus('Écran maintenu allumé pendant la cuisson.');
        acquired.addEventListener('release', () => {
          if (lock === acquired) lock = null;
          if (!disposed) setWakeStatus('Le maintien de l’écran allumé a été interrompu.');
        });
      } catch {
        if (!disposed) setWakeStatus('Impossible de maintenir l’écran allumé sur cet appareil.');
      } finally {
        pending = false;
        if (retry) void acquire();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (lock) void lock.release();
    };
  }, [active, meal?.id, recipe?.id]);

  function chooseMeal(id: string) {
    setSelectedId(id);
    setChecked([]);
    setCheckedSteps([]);
    setTimers({});
    announced.current.clear();
    setAnnouncement('');
    setMessage('');
  }

  if (!meal || !recipe) {
    return <section aria-label="Repas à cuisiner">
      {selectedId && <p role="status">Ce repas n’est plus disponible dans les repas prévus.</p>}
      {message && <p className="confirmation-toast" role="status">{message}</p>}
      {meals.length === 0 ? <div className="welcome-card">
        <span className="welcome-icon" aria-hidden="true">🌿</span>
        <div>
          <h2>Aucun repas prévu</h2>
          <p>Choisissez une recette et validez-la pour la retrouver ici.</p>
          <div className="cooking-actions">
            <button type="button" className="primary-button" onClick={onRecipes}>Choisir une recette</button>
            <button type="button" className="secondary-button" onClick={onInspiration}>Lancer le dé</button>
          </div>
        </div>
      </div> : <div className="detail-card">
        <h2>Repas prévus</h2>
        <ul className="cooking-meals">
          {meals.map((item) => {
            const plannedRecipe = recipes.find((candidate) => candidate.id === item.recipeId);
            return <li key={item.id}>
              <span>{plannedRecipe?.name ?? item.recipeId} — {item.servings} portion{item.servings > 1 ? 's' : ''}</span>
              {plannedRecipe ? <button type="button" className="secondary-button" onClick={() => chooseMeal(item.id)}>
                Cuisiner<span className="visually-hidden"> {plannedRecipe.name}, {item.servings} portions</span>
              </button> : <span>Recette indisponible</span>}
            </li>;
          })}
        </ul>
      </div>}
    </section>;
  }

  const { steps, batches, totalTime } = scaleTimeline(recipe, meal.servings);
  const ratio = meal.servings / recipe.baseServings;

  return <article className="cooking">
    <button type="button" className="back-button" onClick={() => {
      chooseMeal('');
      setSelectedId(null);
    }}>← Repas prévus</button>
    <h2>{recipe.name}</h2>
    <p>{meal.servings} portion{meal.servings > 1 ? 's' : ''} · {formatTime(totalTime)}</p>
    <p className="note" role="status">{wakeStatus}</p>
    <section className="detail-card">
      <h2>Ingrédients</h2>
      <ul className="grocery-list">
        {recipe.ingredients.map((ingredient, index) => <li key={index}>
          <label className={checked.includes(index) ? 'grocery-checked' : undefined}>
            <input type="checkbox" checked={checked.includes(index)} onChange={(event) => {
              setChecked((items) => event.target.checked ? [...items, index] : items.filter((item) => item !== index));
            }} />
            <span className="grocery-text">{ingredient.name} — {formatQuantity(scaleProduct(ingredient, ratio))}</span>
          </label>
        </li>)}
      </ul>
    </section>
    <section className="detail-card">
      <h2>Étapes</h2>
      {batches > 1 && <p className="tm6-warning">Le bol du TM6 est limité à 2,2 L : préparez la recette en {batches} fournées successives, avec une part égale des ingrédients à chaque fois.</p>}
      <p className="note">Vous pouvez lancer plusieurs minuteurs. Ils restent visibles pendant la navigation, mais ne garantissent pas une alerte lorsque l’application est en arrière-plan.</p>
      <p className="visually-hidden" role="status" aria-live="polite">{announcement}</p>
      <ol className="cooking-steps">
        {steps.map((step, index) => {
          const timer = timers[index];
          return <li key={index}>
            <label className={`cooking-step-label${checkedSteps.includes(index) ? ' cooking-step-checked' : ''}`}>
              <input type="checkbox" checked={checkedSteps.includes(index)} onChange={(event) => {
                setCheckedSteps((items) => event.target.checked ? [...items, index] : items.filter((item) => item !== index));
              }} />
              <span>{batches > 1 && <strong>Fournée {step.batch}/{batches} : </strong>}{step.description}</span>
            </label>
            <p className="note">À {formatTime(step.startMinute)} · {formatTime(step.durationMinutes)} · {step.active ? 'Actif' : 'Passif'} · {step.equipment.length
              ? step.equipment.map((item) => item === 'thermomix' ? 'TM6' : item === 'four' ? 'Four' : `Feu ${item}`).join(', ')
              : 'Sans équipement'}</p>
            <div className="cooking-actions">
              <button type="button" className="secondary-button" onClick={() => {
                setNow(Date.now());
                setTimers((items) => ({ ...items, [index]: { end: Date.now() + step.durationMinutes * 60000, label: `étape ${index + 1}` } }));
              }}>{timer ? 'Relancer' : 'Lancer le minuteur'}<span className="visually-hidden"> de l’étape {index + 1}</span></button>
              {timer && <>
                <strong aria-label={`Minuteur étape ${index + 1}`}>{timer.end <= now ? 'Terminé' : timerTime(timer.end - now)}</strong>
                <button type="button" className="secondary-button" onClick={() => setTimers((items) => {
                  const next = { ...items };
                  delete next[index];
                  return next;
                })}>Arrêter<span className="visually-hidden"> le minuteur de l’étape {index + 1}</span></button>
              </>}
            </div>
          </li>;
        })}
      </ol>
    </section>
    <button type="button" className="primary-button validate-recipe" onClick={() => {
      markMealCooked(meal);
      chooseMeal('');
      setSelectedId(null);
      setMessage(`${recipe.name} marqué comme cuisiné.`);
    }}>Marquer comme cuisiné</button>
    <p className="note">Le repas sera retiré des repas prévus ; les courses restent dans votre liste.</p>
  </article>;
}
