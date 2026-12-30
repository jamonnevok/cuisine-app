import { useState } from 'react';

const tabs = [
  { id: 'recettes', label: 'Recettes', icon: 'book' },
  { id: 'inspiration', label: 'Inspiration', icon: 'dice' },
  { id: 'courses', label: 'Courses', icon: 'basket' },
  { id: 'cuisiner', label: 'Cuisiner', icon: 'cook' }
] as const;

type TabId = (typeof tabs)[number]['id'];

const tabContent: Record<TabId, { title: string; description: string }> = {
  recettes: {
    title: 'Nos recettes',
    description: 'Les bons petits plats de la famille, réunis au même endroit.'
  },
  inspiration: {
    title: 'Un peu d’inspiration',
    description: 'Lancez les dés pour trouver votre prochaine idée de repas.'
  },
  courses: {
    title: 'Liste de courses',
    description: 'Retrouvez ici les ingrédients à acheter pour vos repas.'
  },
  cuisiner: {
    title: 'On cuisine !',
    description: 'Choisissez une recette pour suivre ses étapes en cuisine.'
  }
};

function TabIcon({ icon }: { icon: (typeof tabs)[number]['icon'] }) {
  if (icon === 'dice') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
        <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" />
        <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" />
        <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" />
      </svg>
    );
  }

  const paths: Record<Exclude<(typeof tabs)[number]['icon'], 'dice'>, string> = {
    book: 'M5 5.5A2.5 2.5 0 0 1 7.5 3H20v16H7.5A2.5 2.5 0 0 0 5 21.5zm0 0v16M9 7h7m-7 4h7',
    basket: 'M3 10h18l-2 10H5zm3 0 4-6m8 6-4-6m-4 9v4m4-4v4',
    cook: 'M4 13h16v7H4zm2-4h12v4H6zm2-5h8v5H8z'
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path d={paths[icon]} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('recettes');
  const content = tabContent[activeTab];

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand-mark" aria-hidden="true">C</span>
        <span>Cuisine</span>
      </header>

      <main className="main-content">
        <p className="eyebrow">À table ensemble</p>
        <h1>{content.title}</h1>
        <p className="intro">{content.description}</p>
        <section className="welcome-card" aria-live="polite">
          <span className="welcome-icon" aria-hidden="true">🌿</span>
          <div>
            <h2>Bienvenue dans votre cuisine</h2>
            <p>Votre espace famille est prêt. Les recettes arrivent bientôt !</p>
          </div>
        </section>
      </main>

      <nav className="bottom-nav" aria-label="Navigation principale">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`nav-item${activeTab === tab.id ? ' active' : ''}`}
            type="button"
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
          >
            <TabIcon icon={tab.icon} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
