# MAPelure 🍊

**FR** · Un voyage en 3D pour les petits (dès 4 ans, avec un adulte) : de la carte plate au globe,
puis à la Lune et au système solaire. Sans tricher sur les choses importantes : éclairage réel du
jour, vraie position de la Lune et des planètes, vraie échelle Terre-Lune, cartes qui déforment
(Mercator) et pourquoi.

**EN** · A 3D journey for young children (4+, with an adult): from a flat map to the globe, then to
the Moon and the solar system. Real sunlight for today, real Moon and planet positions, true
Earth-Moon scale, and why flat maps distort.

## Les 5 étapes / The 5 stations
1. 🗺️ **La carte** : toucher un pays pour entendre son nom, « ronds » de Tissot, carte Mercator.
2. 🍊 **On enroule** : la carte s'enroule en cylindre puis en globe (et se déroule).
3. 🌗 **Jour et nuit** : la vraie limite jour/nuit à l'instant présent, accélération du temps.
4. 🌙 **La Lune** : à la vraie échelle et à sa vraie place, « Combien de Terres jusqu'à la Lune ? », phase du jour.
5. ☀️ **Les planètes** : positions réelles, toucher une planète pour y aller, bouton « Vraie taille ».

Pélu, la mascotte, parle à l'enfant (synthèse vocale). Le **Guide adulte** (📖, ou touche `g`)
donne pour chaque étape l'idée, les chiffres, les questions à poser et l'idée reçue à éviter.

## Lancer / Run
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```
Options d'URL : `?lang=fr|en`, `#map|wrap|day|moon|sun` pour ouvrir une étape, `?skip` pour sauter l'écran d'accueil.
Raccourcis clavier : ← → pour changer d'étape, `g` pour le guide.

## Technique
three.js (WebGL2, depth buffer logarithmique, bloom), TypeScript, Vite.
Le morph carte → globe est fait dans le vertex shader : chaque sommet connaît sa (longitude, latitude)
et le shader calcule sa position plane (équirectangulaire ou Mercator), cylindrique ou sphérique.
Positions astronomiques : [astronomy-engine](https://github.com/cosinekitty/astronomy).
Carte : [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth), dessinée avec d3-geo.
Noms de pays localisés : i18n-iso-countries. Aucune image externe : textures générées dans le navigateur.

Notes de conception : [`docs/`](docs/).

## Licence
Code MIT. Données Natural Earth : domaine public.
