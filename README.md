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

## Cuisiner un repas prévu

Validez une recette pour l’ajouter aux repas prévus, puis ouvrez **Cuisiner**. Les ingrédients sont adaptés aux portions choisies et les minuteurs des étapes peuvent fonctionner en parallèle. Ils restent visibles en changeant d’onglet, mais une alerte en arrière-plan n’est pas garantie ; quitter ou recharger l’application les efface. L’écran reste allumé pendant la cuisson lorsque le navigateur le permet. Marquer un repas comme cuisiné l’ajoute à l’historique et le retire des repas prévus, sans supprimer les courses.

## Activer le partage du foyer

Dans la console Firebase du projet, créez une base **Cloud Firestore** et activez le fournisseur **Anonyme** dans **Authentication > Sign-in method**. Ensuite, dans **Firestore Database > Règles**, remplacez les règles affichées par le contenu du fichier `firestore.rules` à la racine du dépôt, puis cliquez sur **Publier**.

Dans l’application, créez un foyer ou rejoignez-en un avec son code ou son lien. Dans les paramètres (⚙), « Partager » permet d’envoyer le code à un autre téléphone. Toute personne possédant ce code peut accéder au foyer : ne le partagez qu’avec une personne de confiance. Sur iPhone, ouvrez le lien dans Safari avant de choisir « Sur l’écran d’accueil », puis rejoignez le foyer dans l’application installée. Les anciens foyers sont conservés ; lors d’un changement, vous pouvez copier vos repas prévus et vos courses vers le nouveau foyer. Une connexion est nécessaire pour créer ou rejoindre un foyer.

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
