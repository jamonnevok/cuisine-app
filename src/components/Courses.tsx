import { useEffect, useState } from 'react';
import type { Recipe, Shop, ShopZone } from '../types';
import { formatQuantity } from '../data/portions';
import {
  addGrocery, clearCheckedGroceries, clearPlanning, defaultZoneOrder, getPlanning, getZoneOrder,
  mergeGroceries, removePlannedMeal, saveZoneOrder, setGroceriesChecked, subscribeStore
} from '../data/store';
import { zoneLabels } from './shared';

const shops: (Shop | 'Tout')[] = ['Tout', 'Barn', 'Färm', 'Épicerie asiatique'];
const zoneIcons: Record<ShopZone, string> = {
  'fruits-legumes': '🥕', boulangerie: '🍞', frais: '🥛', 'epicerie-seche': '🥫',
  epices: '🧂', asiatique: '🥢', surgeles: '❄️'
};

export default function Courses({ recipes }: { recipes: Recipe[] }) {
  const [planning, setPlanning] = useState(getPlanning);
  const [shop, setShop] = useState<Shop | 'Tout'>('Tout');
  const [editingOrder, setEditingOrder] = useState(false);
  const [order, setOrder] = useState<ShopZone[]>(defaultZoneOrder);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [zone, setZone] = useState<ShopZone>('fruits-legumes');
  const refresh = () => setPlanning(getPlanning());
  useEffect(() => subscribeStore(() => setPlanning(getPlanning())), []);
  const items = mergeGroceries(planning.groceries).filter((item) =>
    shop === 'Tout' || (shop === 'Épicerie asiatique' ? item.zone === 'asiatique' : item.zone !== 'asiatique')
  );
  const checked = items.filter((item) => item.checked).length;
  const zones = shop === 'Tout' ? defaultZoneOrder : getZoneOrder(shop);

  function moveZone(index: number, direction: -1 | 1) {
    if (shop === 'Tout') return;
    const next = [...order];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    setOrder(next);
    saveZoneOrder(shop, next);
  }

  if (editingOrder && shop !== 'Tout') {
    return <section className="detail-card">
      <h2>Ordre des rayons — {shop}</h2>
      <p>Adaptez l’ordre à votre magasin.</p>
      <ol className="zone-order">
        {order.map((item, index) => <li key={item}>
          <span>{zoneIcons[item]} {zoneLabels[item]}</span>
          <span className="zone-order-buttons">
            <button type="button" className="secondary-button" disabled={index === 0}
              aria-label={`Monter ${zoneLabels[item]}`} onClick={() => moveZone(index, -1)}>↑</button>
            <button type="button" className="secondary-button" disabled={index === order.length - 1}
              aria-label={`Descendre ${zoneLabels[item]}`} onClick={() => moveZone(index, 1)}>↓</button>
          </span>
        </li>)}
      </ol>
      <button type="button" className="primary-button" onClick={() => setEditingOrder(false)}>Terminer</button>
    </section>;
  }

  return <div className="courses">
    <div className="shop-selector" role="group" aria-label="Choisir un magasin">
      {shops.map((item) => <button key={item} type="button" className="filter-chip"
        aria-pressed={shop === item} onClick={() => setShop(item)}>{item}</button>)}
    </div>
    <div className="grocery-progress">
      <strong>{checked} / {items.length} articles</strong>
      <progress value={checked} max={items.length || 1} aria-label="Articles cochés" />
    </div>
    {shop !== 'Tout' && <button type="button" className="secondary-button" onClick={() => {
      setOrder(getZoneOrder(shop));
      setEditingOrder(true);
    }}>Modifier l’ordre des rayons</button>}

    <details className="detail-card planned-meals">
      <summary>Repas prévus ({planning.meals.length})</summary>
      {planning.meals.length === 0 ? <p>Aucun repas prévu.</p> : <ul>
        {planning.meals.map((meal) => <li key={meal.id}>
          <span>{recipes.find((recipe) => recipe.id === meal.recipeId)?.name ?? meal.recipeId}
            {' '}— {meal.servings} portion{meal.servings > 1 ? 's' : ''}</span>
          <button type="button" className="secondary-button"
            aria-label={`Retirer ${recipes.find((recipe) => recipe.id === meal.recipeId)?.name ?? meal.recipeId}`}
            onClick={() => { removePlannedMeal(meal.id); refresh(); }}>Retirer</button>
        </li>)}
      </ul>}
    </details>

    {items.length === 0 && <p>La liste est vide pour ce magasin.</p>}
    {zones.map((itemZone) => {
      const zoneItems = items.filter((item) => item.zone === itemZone)
        .sort((a, b) => Number(a.checked) - Number(b.checked));
      return zoneItems.length > 0 && <section key={itemZone} className="detail-card grocery-zone">
        <h2><span aria-hidden="true">{zoneIcons[itemZone]}</span> {zoneLabels[itemZone]}</h2>
        <ul className="grocery-list">
          {zoneItems.map((item) => <li key={item.sourceIds.join('|')}>
            <label className={item.checked ? 'grocery-checked' : undefined}>
              <input type="checkbox" checked={item.checked} onChange={(event) => {
                setGroceriesChecked(item.sourceIds, event.target.checked);
                refresh();
              }} />
              <span className="grocery-text">
                <span>{item.name}{item.unit && <> — {formatQuantity(item)}</>}</span>
                {item.recipeIds.length > 0 && <small>{item.recipeIds.map((id) =>
                  recipes.find((recipe) => recipe.id === id)?.name ?? id).join(', ')}</small>}
              </span>
            </label>
          </li>)}
        </ul>
      </section>;
    })}

    {adding ? <form className="detail-card grocery-form" onSubmit={(event) => {
      event.preventDefault();
      if (!name.trim()) return;
      addGrocery(name, zone);
      setName('');
      setAdding(false);
      refresh();
    }}>
      <h2>Ajouter un article</h2>
      <label htmlFor="grocery-name">Article</label>
      <input id="grocery-name" className="search" value={name} onChange={(event) => setName(event.target.value)} required />
      <label htmlFor="grocery-zone">Rayon</label>
      <select id="grocery-zone" value={zone} onChange={(event) => setZone(event.target.value as ShopZone)}>
        {defaultZoneOrder.map((item) => <option key={item} value={item}>{zoneLabels[item]}</option>)}
      </select>
      <div className="grocery-actions">
        <button type="submit" className="primary-button">Ajouter</button>
        <button type="button" className="secondary-button" onClick={() => setAdding(false)}>Annuler</button>
      </div>
    </form> : <button type="button" className="primary-button grocery-add" onClick={() => setAdding(true)}>Ajouter un article</button>}

    <div className="grocery-actions">
      <button type="button" className="secondary-button" disabled={!mergeGroceries(planning.groceries).some((item) => item.checked)}
        onClick={() => { clearCheckedGroceries(); refresh(); }}>Vider les articles cochés</button>
      <button type="button" className="secondary-button" disabled={!planning.groceries.length && !planning.meals.length}
        onClick={() => {
          if (window.confirm('Tout vider ? Les articles et les repas prévus seront supprimés.')) {
            clearPlanning();
            refresh();
          }
        }}>Tout vider</button>
    </div>
    <p className="note">Ces actions concernent tous les magasins.</p>
  </div>;
}
