import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import RecipeDetail from './components/RecipeDetail';
import RecipeLibrary from './components/RecipeLibrary';
import Inspiration from './components/Inspiration';
import Courses from './components/Courses';
import { getHouseholdLink, getRecipes, getSyncError, startStore, subscribeStore } from './data/store';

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

const RECIPE_HASH = '#/recette/';

function recipeIdFromUrl() {
  return location.hash.startsWith(RECIPE_HASH) ? location.hash.slice(RECIPE_HASH.length) : null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('recettes');
  const [ready, setReady] = useState(false);
  const [, setVersion] = useState(0);
  const [settings, setSettings] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const recipes = getRecipes();
  const [recipeId, setRecipeId] = useState(recipeIdFromUrl);
  const content = tabContent[activeTab];
  const recipe = recipes.find((item) => item.id === recipeId);
  const showLibrary = activeTab === 'recettes' && !recipe && !settings;

  useEffect(() => {
    const unsubscribe = subscribeStore(() => setVersion((version) => version + 1));
    void startStore().then(() => setReady(true)).catch(() => setReady(false));
    return unsubscribe;
  }, []);

  // La liste reste montée (filtres et recherche conservés) ; on mémorise les défilements avant de la masquer.
  const libraryRef = useRef<HTMLDivElement>(null);
  const scroll = useRef({ page: 0, rows: [] as number[] });
  const recipeOrigin = useRef<TabId>('recettes');

  function saveScroll() {
    const library = libraryRef.current;
    if (!library || library.hidden) return;
    const rows = [...library.querySelectorAll('.recipe-row')].map((row) => row.scrollLeft);
    scroll.current = { page: window.scrollY, rows };
  }

  useLayoutEffect(() => {
    if (!showLibrary) {
      window.scrollTo(0, 0);
      return;
    }
    libraryRef.current?.querySelectorAll('.recipe-row').forEach((row, index) => {
      row.scrollLeft = scroll.current.rows[index] ?? 0;
    });
    window.scrollTo(0, scroll.current.page);
  }, [showLibrary, recipeId]);

  // Le bouton retour du téléphone fonctionne aussi.
  useEffect(() => {
    history.scrollRestoration = 'manual';
    function onPopState() {
      saveScroll();
      setActiveTab(recipeOrigin.current);
      setRecipeId(recipeIdFromUrl());
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function openRecipe(id: string) {
    saveScroll();
    recipeOrigin.current = activeTab;
    history.pushState({ fromList: true }, '', RECIPE_HASH + id);
    setRecipeId(id);
  }

  function closeRecipe() {
    history.replaceState(null, '', location.pathname + location.search);
    setRecipeId(null);
  }

  function goBack() {
    if (history.state?.fromList) history.back();
    else closeRecipe();
  }

  function selectTab(tab: TabId) {
    saveScroll();
    if (recipeId) closeRecipe();
    setSettings(false);
    setActiveTab(tab);
  }

  async function shareHousehold() {
    const url = getHouseholdLink();
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Notre foyer Cuisine', url });
        setShareMessage('');
      } else {
        await navigator.clipboard.writeText(url);
        setShareMessage('Lien copié !');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setShareMessage(`Impossible de partager automatiquement. Copiez ce lien : ${url}`);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand-mark" aria-hidden="true">C</span>
        <span>Cuisine</span>
        <button className="settings-button" type="button" aria-label="Paramètres"
          onClick={() => { saveScroll(); setSettings(true); }}>⚙</button>
      </header>

      <main className="main-content">
        {getSyncError() && <p role="alert">{getSyncError()}</p>}
        {!ready ? (
          <p>Connexion à votre foyer…</p>
        ) : settings ? (
          <section>
            <h1>Paramètres</h1>
            <p className="intro">Partagez votre foyer pour retrouver vos repas et vos courses sur un autre téléphone.</p>
            <button type="button" className="primary-button" onClick={() => void shareHousehold()}>Partager avec ma femme</button>
            <p className="note" role="status">{shareMessage}</p>
            <p className="note">Toute personne possédant ce lien peut accéder aux données de votre foyer. Partagez-le uniquement avec une personne de confiance.</p>
            <button type="button" className="secondary-button" onClick={() => setSettings(false)}>Retour</button>
          </section>
        ) : <>
        {recipe ? (
          <RecipeDetail key={recipe.id} recipe={recipe} onBack={goBack} onCourses={() => selectTab('courses')} />
        ) : (
          <>
            <p className="eyebrow">À table ensemble</p>
            <h1>{content.title}</h1>
            <p className="intro">{content.description}</p>
          </>
        )}
        <div ref={libraryRef} hidden={!showLibrary}>
          <RecipeLibrary recipes={recipes} onOpen={openRecipe} />
        </div>
        <div hidden={activeTab !== 'inspiration' || Boolean(recipe)}>
          <Inspiration recipes={recipes} onOpen={openRecipe} />
        </div>
        {activeTab === 'courses' && !recipe && <Courses recipes={recipes} />}
        {activeTab === 'cuisiner' && !recipe && (
          <section className="welcome-card" aria-live="polite">
            <span className="welcome-icon" aria-hidden="true">🌿</span>
            <div>
              <h2>Bienvenue dans votre cuisine</h2>
              <p>Votre espace famille est prêt. Cette page arrive bientôt !</p>
            </div>
          </section>
        )}
        </>}
      </main>

      <nav className="bottom-nav" aria-label="Navigation principale">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`nav-item${activeTab === tab.id ? ' active' : ''}`}
            type="button"
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => selectTab(tab.id)}
          >
            <TabIcon icon={tab.icon} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
