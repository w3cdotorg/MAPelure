# 01 · Veille : ce qui existe en open source (et à côté)

Constat principal : **personne ne fait le voyage complet carte → globe → système solaire
comme un seul récit continu.** Il existe d'excellentes briques isolées (morphing de
projections, globes 3D, orreries), mais pas de parcours pédagogique qui les relie. C'est
notre créneau.

## 1. Carte plate ↔ globe (projections)

| Projet | Licence | Ce qu'on en retient |
|---|---|---|
| [d3 « Orthographic to equirectangular »](https://observablehq.com/@d3/orthographic-to-equirectangular) (Mike Bostock) | ISC | La référence du morph 2D animé entre projections. Technique : interpolation de projections `d3.geoProjection`. |
| [d3-geo / d3-geo-projection](https://github.com/d3/d3-geo-projection) | ISC | Plus de 100 projections (Mercator, Robinson, Mollweide, Goode, Peirce…). Idéal pour **calculer** les positions des sommets de nos maillages 3D. |
| [NASA SVS « Map Projections Morph »](https://svs.gsfc.nasa.gov/5090) | NASA (crédit requis) | Vidéo de 10 projections qui se transforment les unes dans les autres, **avec indicatrices de Tissot** (cercles de 1 M km²). C'est exactement l'esprit visuel visé, mais en vidéo figée : nous on le rend manipulable. |
| [Stretching globe (Observable)](https://observablehq.com/@3sam3/stretching-globe) | — | Démo de globe qui « s'étire » en carte. Bonne preuve de concept. |
| [Map to Globe (forum three.js)](https://discourse.threejs.org/t/map-to-globe-wrap-any-equirectangular-map-around-a-3d-globe-and-export-a-transparent-png/97060) | — | Enroulage d'une carte équirectangulaire sur une sphère dans three.js. |
| [The True Size Of](https://thetruesize.com/) | propriétaire | Le classique « glisse le Groenland sur l'Afrique ». Pas open source, mais **le mini-jeu à reproduire**. |
| [Map toy (normalesup)](https://www.normalesup.org/~george/comp/map_toy/) | — | Jouet de projections, bonne inspiration d'interaction. |

## 2. Globes 3D web

| Projet | Licence | Notes |
|---|---|---|
| [three-globe](https://npmjs.com/package/three-globe) / [globe.gl](https://github.com/vasturiano/globe.gl) | MIT | Globe three.js très mûr (points, arcs, polygones GeoJSON, atmosphère). Utile comme référence ou pour les couches de données, mais il ne fait pas le morph plat ↔ sphère. |
| [THREEJS-GEOJSON](https://github.com/Jerald-Golden/THREEJS-GEOJSON) | — | Rendu GeoJSON sur sphère three.js. |
| [lithosphere](https://npmjs.com/package/lithosphere) | — | Globe à tuiles (zoom profond façon Google Earth) en three.js. Piste si on veut zoomer jusqu'à la maison de l'enfant. |
| CesiumJS | Apache 2.0 | Globe géospatial pro, très lourd. Trop « SIG » pour notre récit, à écarter sauf besoin de zoom rue. |

## 3. Système solaire / orreries

| Projet | Licence | Notes |
|---|---|---|
| [NASA's Eyes on the Solar System](https://solarsystem.nasa.gov/eyes/) | NASA, non open source | La référence de qualité (positions réelles, missions). À montrer comme « niveau visé » en rendu. |
| [Solar System Scope](https://www.solarsystemscope.com/) | propriétaire ; **textures CC BY 4.0** | Leurs textures planétaires sont réutilisables avec crédit : précieux. |
| [OpenSpace](https://www.openspaceproject.com/) | MIT | Logiciel de planétarium natif (C++), utilisé en dômes. Pas web, mais modèle pour la gestion des échelles extrêmes. |
| [Celestia](https://celestiaproject.space/) / [Stellarium Web](https://stellarium-web.org/) | GPL / AGPL | Références astronomiques. Licences copyleft : inspiration, pas de copie de code. |
| [spacekit.js](https://github.com/typpo/spacekit) | MIT | Lib web d'orbites képlériennes (astéroïdes, planètes). Bonne base de calcul/affichage d'orbites. |
| [jsorrery](https://github.com/mgvez/jsorrery) | MIT | Orrerie three.js avec vraie gravitation (n-corps). |
| [solar-system-threejs (dumitrux)](https://github.com/dumitrux/solar-system-threejs), [KyleGough/solar-system](https://github.com/KyleGough/solar-system), [jarvisar/solar-system](https://github.com/jarvisar/solar-system), [solar.three](https://github.com/kdouda/solar.three) | variées (souvent MIT) | Nombreux projets étudiants : bons exemples de code, mais échelle et pédagogie très simplifiées (planètes collées, tailles fausses). C'est justement ce qu'on veut **éviter**. |
| [system-viewer](https://github.com/1danielcoelho/system-viewer) | — | Visualiseur à échelle réelle (WebGL/Rust), gère les grandes distances. |
| [WWT Solar System Explorer](https://github.com/wwt-ambassadors/solar-system-explorer) | — | Projet éducatif basé sur WorldWide Telescope, angle pédagogique intéressant. |
| [If the Moon Were Only 1 Pixel](https://joshworth.com/dev/pixelspace/pixelspace_solarsystem.html) ([article](https://www.universetoday.com/articles/if-the-moon-were-only-one-pixel-a-scale-model-of-the-solar-system)) | — | Le meilleur outil pour **ressentir** le vide spatial à l'échelle. Idée à reprendre en mode « voyage à la vitesse de la lumière ». |

## 4. Calcul astronomique (pour ne pas simplifier)

- **[astronomy-engine](https://github.com/cosinekitty/astronomy)** (MIT, JS/TS) : positions réelles du Soleil, de la Lune et des planètes à n'importe quelle date, phases, éclipses, saisons. Précision ±1 arcminute, léger, sans dépendance. **Notre moteur d'éphémérides.**
- [solaris-js](https://github.com/skepticalimagination/solaris-js) : alternative plus simple (éléments orbitaux).

## 5. Données libres

| Donnée | Source | Licence |
|---|---|---|
| Image de la Terre (jour) | NASA Blue Marble Next Generation | Domaine public (crédit NASA) |
| Terre de nuit (lumières) | NASA Black Marble | Domaine public |
| Frontières, côtes, villes | [Natural Earth](https://www.naturalearthdata.com/) | Domaine public |
| Relief (bump/normal map) | NASA GTOPO30 / ETOPO (NOAA) | Domaine public |
| Textures des planètes | Solar System Scope | CC BY 4.0 |
| Lune | NASA LRO / SVS CGI Moon Kit | Domaine public |

## Ce qu'on en tire

1. Le morph de projections existe en 2D (d3) et en vidéo (NASA), **jamais en 3D manipulable par un enfant** : c'est notre scène-signature.
2. Les orreries open source trichent presque toutes sur l'échelle. Nous on montre les deux : « lisible » et « vraie », avec la transition entre les deux comme moment pédagogique.
3. Les briques (d3-geo, astronomy-engine, textures NASA) sont libres et solides : on peut viser haut sans tout réinventer.
