import type { IngredientProduct, KitchenEquipment, Recipe, TimelineStep } from '../types';

const wholeUnits = ['pièce', 'gousse', 'brin'];
const pluralUnits = [...wholeUnits, 'cube', 'pincée', 'tasse'];

export function scaleProduct<T extends IngredientProduct>(product: T, ratio: number): T {
  const amount = product.quantity * ratio;
  let quantity: number;
  let unit = product.unit;
  if (wholeUnits.includes(unit)) quantity = Math.max(1, Math.ceil(amount));
  else if (unit === 'g') quantity = Math.max(1, amount > 50 ? Math.round(amount / 5) * 5 : Math.round(amount));
  else if (unit === 'ml') {
    quantity = Math.max(1, Math.round(amount));
    if (quantity > 1000) {
      quantity = Math.round(quantity / 10) / 100;
      unit = 'L';
    }
  } else if (['pincée', 'c. à café', 'c. à soupe', 'cube'].includes(unit)) {
    quantity = Math.max(0.5, Math.round(amount * 2) / 2);
  } else quantity = Math.round(amount * 100) / 100;
  return { ...product, quantity, unit };
}

export function formatQuantity({ quantity, unit }: Pick<IngredientProduct, 'quantity' | 'unit'>): string {
  return `${quantity.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${unit}${quantity >= 2 && pluralUnits.includes(unit) ? 's' : ''}`;
}

function scaleDescription(description: string, ratio: number): string {
  return description
    .replace(/(\d+(?:[.,]\d+)?)\s+à\s+(\d+(?:[.,]\d+)?)\s+(tasses?)/gi, (_, low: string, high: string) => {
      const start = Math.max(1, Math.ceil(Number(low.replace(',', '.')) * ratio));
      const end = Math.max(start, Math.ceil(Number(high.replace(',', '.')) * ratio));
      return `${start} à ${end} tasses`;
    })
    .replace(/(\d+(?:[.,]\d+)?)\s+(ml|g|c\. à soupe|c\. à café|pincées?)(?![\p{L}])/giu,
      (_, number: string, rawUnit: string) => formatQuantity(scaleProduct({
        name: '', quantity: Number(number.replace(',', '.')), unit: rawUnit.replace(/s$/, ''),
        shop: 'Barn', zone: 'epicerie-seche'
      }, ratio)))
    .replace(/\bune pincée(?![\p{L}])/giu, () => formatQuantity(scaleProduct({
      name: '', quantity: 1, unit: 'pincée', shop: 'Barn', zone: 'epicerie-seche'
    }, ratio)));
}

const burners: KitchenEquipment[] = ['XS', 'M1', 'M2', 'L', 'XL'];

function conflicts(a: TimelineStep, b: TimelineStep): boolean {
  if (a.active && b.active) return true;
  if (a.equipment.some((equipment) => b.equipment.includes(equipment))) return true;
  return (a.equipment.includes('XL') && b.equipment.some((equipment) => burners.includes(equipment)))
    || (b.equipment.includes('XL') && a.equipment.some((equipment) => burners.includes(equipment)));
}

export interface ScaledStep extends TimelineStep {
  batch: number;
}

export function scaleTimeline(recipe: Recipe, servings: number): { steps: ScaledStep[]; batches: number; totalTime: number } {
  const ratio = servings / recipe.baseServings;
  const batches = Math.max(1, ...recipe.timeline.map((step) =>
    step.equipment.includes('thermomix') ? Math.ceil(((step.tm6VolumeLiters ?? 0) * ratio - 1e-9) / 2.2) : 1
  ));
  const batchRatio = ratio / batches;
  const original = [...recipe.timeline].sort((a, b) => a.startMinute - b.startMinute);
  const steps: ScaledStep[] = [];
  let offset = 0;
  for (let batch = 1; batch <= batches; batch++) {
    const scheduled: ScaledStep[] = [];
    original.forEach((step, index) => {
      const completed = original.slice(0, index).filter((previous) =>
        previous.startMinute + previous.durationMinutes <= step.startMinute
      );
      const latestEnd = Math.max(0, ...completed.map((previous) => previous.startMinute + previous.durationMinutes));
      const idleGap = step.startMinute - latestEnd;
      let start = completed.length === 0 && !original.slice(0, index).some((previous) =>
        previous.startMinute + previous.durationMinutes > step.startMinute
      ) ? step.startMinute : 0;
      for (let i = 0; i < index; i++) {
        const previous = original[i];
        if (previous.startMinute + previous.durationMinutes <= step.startMinute || conflicts(previous, step)) {
          const gap = previous.startMinute + previous.durationMinutes === latestEnd ? idleGap : 0;
          start = Math.max(start, scheduled[i].startMinute + scheduled[i].durationMinutes + gap);
        }
      }
      scheduled.push({
        ...step,
        description: scaleDescription(step.description, batchRatio),
        startMinute: start,
        durationMinutes: step.active ? Math.max(1, Math.round(step.durationMinutes * Math.sqrt(batchRatio))) : step.durationMinutes,
        tm6VolumeLiters: step.tm6VolumeLiters === undefined ? undefined : step.tm6VolumeLiters * batchRatio,
        batch
      });
    });
    steps.push(...scheduled.map((step) => ({ ...step, startMinute: step.startMinute + offset })));
    offset += Math.max(...scheduled.map((step) => step.startMinute + step.durationMinutes), 0);
  }
  return { steps, batches, totalTime: offset };
}
