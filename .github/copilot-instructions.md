# Project: "Cuisine" — a shared family cooking PWA
## Tech
- Vite + React + TypeScript, installable PWA (vite-plugin-pwa), deployed to GitHub Pages via GitHub Actions.
- All UI text in French. Metric units.
- Data access goes through a single src/data/store.ts layer (localStorage first, Firebase Firestore later). Components never call storage directly.
- Mobile-first: must work well on iPhone Safari and Android Chrome. Big touch targets.
- No paid APIs, no runtime AI. Everything "smart" is precomputed in JSON data files.
## Domain rules
- Recipes are strictly vegetarian. Eggs allowed. Prefer plant-based alternatives to dairy (keep dairy as an optional variant).
- Recipes live in src/data/recipes/*.json and follow the Recipe type in src/types.ts.
- Every recipe has: cuisine, meal type ("dejeuner-recup" or "diner-leger"), complexity (1-3), total time, base portions, ingredients (with shop zone), macros per portion (kcal, protein, carbs, fat, computed from CIQUAL), a source URL, and a cooking timeline.
- Kitchen equipment: Thermomix TM6 (max 2.2 L bowl), oven with 3 levels, burners: XS, M1, M2, L, XL. The XL burner blocks all other burners when used.
- Cooking timeline = steps for ONE cook, optimised for minimum total time, each step tagged with equipment, start time, duration, and "active" (hands busy) or "passive" (waiting). Never schedule two active steps at the same time, never use more equipment than available.
- Shops: "Barn", "Färm", "Épicerie asiatique". Each ingredient has a zone (fruits-legumes, frais, epicerie-seche, epices, surgeles, asiatique, boulangerie).
## Workflow
- Keep changes small and focused. Explain what you did in the PR description in simple terms: the owner is a beginner.
