import type { Recipe, ShopZone } from '../types';

export const zoneLabels: Record<ShopZone, string> = {
  'fruits-legumes': 'Fruits et légumes',
  frais: 'Frais',
  boulangerie: 'Boulangerie',
  'epicerie-seche': 'Épicerie sèche',
  epices: 'Épices',
  asiatique: 'Épicerie asiatique',
  surgeles: 'Surgelés'
};

const cuisineEmojis: Record<string, string> = {
  chinoise: '🥢',
  indienne: '🍛',
  italienne: '🍝',
  japonaise: '🍱',
  marocaine: '🍲',
  thaïlandaise: '🍜'
};

export function capitalize(text: string) {
  return text.charAt(0).toLocaleUpperCase('fr') + text.slice(1);
}

export function formatTime(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}

export function CuisineImage({ cuisine }: { cuisine: string }) {
  return (
    <span className={`cuisine-image cuisine-${cuisine}`} aria-hidden="true">
      {cuisineEmojis[cuisine] ?? '🍽️'}
    </span>
  );
}

export function Complexity({ level }: { level: Recipe['complexity'] }) {
  return (
    <span className="complexity" role="img" aria-label={`Complexité ${level} sur 3`}>
      {[1, 2, 3].map((hat) => (
        <svg key={hat} aria-hidden="true" viewBox="0 0 24 24" className={hat <= level ? 'filled' : undefined}>
          <path d="M7 14a4.5 4.5 0 1 1 1-8.9 4.5 4.5 0 0 1 8 0A4.5 4.5 0 1 1 17 14v7H7z" />
        </svg>
      ))}
    </span>
  );
}
