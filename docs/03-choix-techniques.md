# 03 · Choix techniques

## Stack recommandée

| Brique | Choix | Pourquoi |
|---|---|---|
| Rendu 3D | **three.js** (r17x+), `WebGPURenderer` avec repli WebGL2 automatique, shaders en TSL | Écosystème le plus riche, nombreux exemples globe/orrerie, WebGPU désormais stable dans les navigateurs principaux. |
| Langage / build | **TypeScript + Vite** | Rapide, simple, déploiement statique. |
| UI | Svelte 5 (ou vanilla + Web Components) au-dessus du canvas | UI légère (panneau Guide, curseurs, carnet). React Three Fiber possible mais plus lourd pour un récit très « caméra ». |
| Animations / récit | **GSAP** (timelines) ou Theatre.js pour régler les plans caméra | Les transitions sont le cœur de l'expérience : il faut un outil de mise en scène. |
| Projections | **d3-geo + d3-geo-projection** | Calcul des positions 2D de chaque sommet pour chaque projection. |
| Éphémérides | **astronomy-engine** | Positions réelles Soleil/Lune/planètes, phases, éclipses. |
| Contrôles caméra | camera-controls (yomotsu) | Contrôles fluides souris/tactile, transitions programmables. |
| i18n | **Bilingue FR/EN dès le départ** (exigence de Clément) : fichiers de contenu par langue, sélecteur de langue visible, langue détectée depuis le navigateur, URL `/fr/` et `/en/` | Tous les textes (enfant + Guide adulte) écrits dans les deux langues ; aucun texte dans les textures. |
| Hébergement | Statique (GitHub Pages / Netlify / Cloudflare Pages), PWA hors ligne pour la classe | |

Alternatives écartées : Babylon.js (très bien mais moins d'exemples dans ce créneau), CesiumJS (trop lourd et orienté SIG), Unity WebGL (lourd, moins « web »).

## Techniques clés

### Le morph carte ↔ globe (scène-signature)
- Un maillage en grille (ex. 512 × 256 sommets) avec une **coordonnée (lon, lat) par sommet**.
- Pour chaque projection, on pré-calcule en JS (d3-geo-projection) la position plane `(x, y)` et on la stocke comme **attribut de sommet** (`posMercator`, `posRobinson`, `posMollweide`, …). La position sphérique est calculée dans le shader depuis (lon, lat).
- Le vertex shader mélange : `mix(posProjA, posProjB, t1)` puis `mix(plan, sphère, t2)`. Morphing 60 fps, aucun recalcul CPU.
- Pour l'enroulement, interpoler sur le rayon de courbure (cylindre → sphère) donne un effet « la feuille se courbe » plus naturel qu'un simple lerp linéaire.
- Projections interrompues (Goode) et déchirures en fuseaux : découpage du maillage par fuseaux, chaque fuseau a son propre pivot.
- Cercles de Tissot : générés en coordonnées géographiques (petits cercles de rayon fixe sur la sphère), projetés avec le même attribut ⇒ ils se déforment exactement comme la carte.

### Échelles extrêmes (de la rue à Neptune)
- **Logarithmic depth buffer** (ou reversed-Z en WebGPU) pour éviter le z-fighting.
- **Origine flottante** : la caméra reste près de (0,0,0), on déplace le monde, pour garder la précision float32.
- Unités : une scène par niveau d'échelle, avec passages en fondu de caméra imperceptibles (technique Powers of Ten), plutôt qu'une seule scène géante.
- Mode « Lisible » = facteurs d'exagération animés (taille des planètes ×N, distances compressées log), mode « Vrai » = facteurs à 1. L'animation entre les deux est un moment pédagogique.

### Lumière et rendu Terre
- Shader Terre : jour/nuit (Blue Marble / Black Marble) mélangés selon l'angle au Soleil, spéculaire sur les océans, nuages animés, atmosphère (diffusion Rayleigh simplifiée).
- Bloom léger, tone mapping ACES/AgX, ciel étoilé (catalogue HYG ou Gaia réduit, position réelle des constellations).

### Performance / cible matérielle
- Cible principale : **tablette** (iPad récent) et ordinateur portable. Budget 60 fps, ~20 Mo de textures au premier chargement, le reste en streaming (KTX2/Basis).
- Textures progressives : 2K au départ, 8K chargées à la demande quand on zoome.

### Accessibilité
- Textes lisibles, contrastes, sous-titres pour tout son, contrôle clavier, option « réduire les animations ».

## Structure de dépôt envisagée
```
src/
  core/        renderer, boucle, caméra, origine flottante
  scenes/      00-ici, 01-projections, 02-sphere, 03-rotation, 04-lune, 05-systeme
  geo/         projections d3 → attributs, Tissot, fuseaux
  astro/       wrappers astronomy-engine, dates, échelles
  ui/          panneau Guide, carnet, contrôles
  content/     fr/ et en/ : textes par scène (enfant + adulte)
public/textures, public/data
```

## Licence du projet (proposition)
Code MIT, contenus pédagogiques CC BY-SA 4.0, crédits des données dans une page « Sources ».
