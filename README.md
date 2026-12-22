# MAPelure 🍊

**▶ [w3cdotorg.github.io/MAPelure](https://w3cdotorg.github.io/MAPelure/)**

![MAPelure](public/og-image.png)

**FR** · Un voyage en 3D pour les petits (dès 4 ans, avec un adulte) : de la carte plate au globe,
puis à la Lune et au système solaire. Sans tricher sur les choses importantes : éclairage réel du
jour, vraie position de la Lune et des planètes, vraie échelle Terre-Lune, cartes qui déforment
(Mercator) et pourquoi.

**EN** · A 3D journey for young children (4+, with an adult): from a flat map to the globe, then to
the Moon and the solar system. Real sunlight for today, real Moon and planet positions, true
Earth-Moon scale, and why flat maps distort.

## Démo / Demo
[![Démo de MAPelure : on trouve son pays, on touche le Luxembourg à la loupe, la carte s'enroule en globe, on compte les Terres jusqu'à la Lune, on visite Saturne](docs/media/demo-fr.gif)](https://w3cdotorg.github.io/MAPelure/media/mapelure-demo-fr.mp4)

🎬 La visite complète en vidéo, avec la voix de Pélu (2 min) : [en français](https://w3cdotorg.github.io/MAPelure/media/mapelure-demo-fr.mp4) · [in English](https://w3cdotorg.github.io/MAPelure/media/mapelure-demo-en.mp4)

## Les 5 étapes / The 5 stations
Sur l'écran d'accueil, on choisit **son pays** (« Notre pays ») : Pélu demande ensuite à l'enfant de le retrouver sur la carte.

1. 🗺️ **La carte** : toucher un pays pour entendre son nom, retrouver le sien, la loupe pour les petits pays, « ronds » de Tissot, carte Mercator.
2. 🍊 **On enroule** : la carte s'enroule en cylindre puis en globe (et se déroule) ; bouton Photo pour la vraie Terre vue de l'espace.
3. 🌍 **Jour et nuit** : la vraie Terre, la vraie limite jour/nuit à l'instant présent, les lumières des villes la nuit, accélération du temps, « Chez nous » pour savoir s'il fait jour ou nuit à la maison, la loupe.
4. 🌙 **La Lune** : à la vraie échelle et à sa vraie place, « Combien de Terres jusqu'à la Lune ? », phase du jour, « Voir la Lune » pour s'en approcher.
5. ☀️ **Les planètes** : positions réelles, toucher une planète (ou son rond dans la rangée du bas) pour y aller, « Tout voir » pour revenir, bouton « Vraie taille ».

Pélu, la mascotte, parle à l'enfant (synthèse vocale). Le **Guide adulte** (📖, ou touche `g`)
donne pour chaque étape l'idée, les chiffres, les questions à poser et l'idée reçue à éviter.

## Lancer / Run
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```
Options d'URL : `?lang=fr|en`, `?home=be` (pays de la maison, code à deux lettres), `?og` (carte de partage social), `#map|wrap|day|moon|sun` pour ouvrir une étape, `?skip` pour sauter l'écran d'accueil.
Raccourcis clavier : ← → pour changer d'étape, `g` pour le guide.

## Technique
three.js (WebGL2, depth buffer logarithmique, bloom), TypeScript, Vite.
Le morph carte → globe est fait dans le vertex shader : chaque sommet connaît sa (longitude, latitude)
et le shader calcule sa position plane (équirectangulaire ou Mercator), cylindrique ou sphérique.
Positions astronomiques : [astronomy-engine](https://github.com/cosinekitty/astronomy).
Carte : [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth), dessinée avec d3-geo.
Noms de pays localisés : i18n-iso-countries, complétés dans `src/countries.ts` par les articles français
(« la France », « l'Algérie », « les États-Unis ») et des noms courts pour la voix.
Polices : Fredoka et Inter (OFL), auto-hébergées.

## Crédits images
- Planètes, Lune, Soleil, Voie lactée, Terre (jour, nuit, nuages) : [Solar System Scope](https://www.solarsystemscope.com/textures/), licence CC BY 4.0, d'après des données NASA. Terre 4K via les exemples de [three.js](https://github.com/mrdoob/three.js) (MIT).
- Carte dessinée : Natural Earth via world-atlas (domaine public).

## Vidéo de démo
Les vidéos de `public/media/` et l'aperçu de `docs/media/` sont produits par `scripts/demo-video/record.mjs` :
le site tourne sur une horloge simulée, avancée image par image, et la voix de Pélu est refaite avec la
commande `say` de macOS (sans elle, la vidéo est muette). À relancer après un changement visible :
```bash
npm run build && npx vite preview --port 4173   # dans un premier terminal
cd scripts/demo-video && npm install && npx playwright install chromium
node record.mjs --lang fr && node record.mjs --lang en   # → scripts/demo-video/out/
```
Il faut ffmpeg. L'aperçu animé du README est un montage de six passages de la vidéo française.

## Déploiement
Chaque push sur `main` publie le site sur GitHub Pages (`.github/workflows/deploy.yml`).

Notes de conception : [`docs/`](docs/).

## Licence
Code MIT. Données Natural Earth : domaine public.
