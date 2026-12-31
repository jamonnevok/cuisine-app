# Cuisine

Cuisine est l’espace de cuisine partagé de la famille. L’application est conçue pour les téléphones et peut être installée sur l’écran d’accueil.

## Activer le site sur GitHub Pages

1. Ouvrez le dépôt GitHub **cuisine-app**, puis **Settings**.
2. Dans le menu de gauche, ouvrez **Pages**.
3. Sous **Build and deployment**, choisissez **GitHub Actions** comme source.
4. Envoyez vos changements sur la branche `main`. L’action **Déployer sur GitHub Pages** publiera ensuite le site.
5. Quand l’action a terminé, ouvrez l’adresse indiquée dans **Settings > Pages**. Elle ressemble à `https://jamonnevok.github.io/cuisine-app/`.

## Installer sur un téléphone

Le site doit d’abord être publié et ouvert avec son adresse `https://`.

### iPhone ou iPad

1. Ouvrez le site dans **Safari**.
2. Touchez le bouton **Partager** (le carré avec une flèche vers le haut).
3. Faites défiler puis choisissez **Sur l’écran d’accueil**.
4. Touchez **Ajouter**.

### Android

1. Ouvrez le site dans **Chrome**.
2. Touchez le menu **⋮** en haut à droite.
3. Choisissez **Installer l’application** ou **Ajouter à l’écran d’accueil**.
4. Confirmez avec **Installer** ou **Ajouter**.

## Ajouter ou modifier une recette

Chaque recette est un fichier dans `src/data/recipes/`, qui suit le type `Recipe` de `src/types.ts`. Les macros sont calculées à partir de `src/data/ciqual.json` (extrait de la [table Ciqual 2025 de l’Anses](https://ciqual.anses.fr), Licence Ouverte) : poids de chaque ingrédient en grammes, divisé par le nombre de portions.

Avant d’envoyer vos changements, vérifiez les recettes :

```sh
npm run validate
```

Le site n’est pas publié si une recette est invalide.

## Activer le partage du foyer

Dans la console Firebase du projet, créez une base **Cloud Firestore** et activez le fournisseur **Anonyme** dans **Authentication > Sign-in method**. Ensuite, dans **Firestore Database > Règles**, remplacez les règles affichées par le contenu du fichier `firestore.rules` à la racine du dépôt, puis cliquez sur **Publier**.

Dans l’application, ouvrez les paramètres (⚙), puis « Partager avec ma femme » pour envoyer le lien à l’autre téléphone. Toute personne possédant ce lien peut accéder au foyer : ne le partagez qu’avec une personne de confiance. Lors de la première connexion, les anciennes données locales sont envoyées vers le foyer ; ensuite, les modifications sont synchronisées, y compris après un passage hors connexion. Une connexion est nécessaire pour la première authentification sur un appareil.

## Lancer le projet sur votre ordinateur

Installez Node.js, puis ouvrez un terminal dans le dossier du projet et lancez :

```sh
npm install
npm run dev
```

Le terminal affiche l’adresse locale à ouvrir dans votre navigateur. Pour vérifier la version publiée :

```sh
npm run build
npm run preview
```
