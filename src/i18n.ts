// All texts of the app, in French and English.
// "say" lines are short and spoken aloud by the mascot (the child cannot read yet).
// "guide" texts are for the adult who tells the story.

export type Lang = 'fr' | 'en';
export type StationId = 'map' | 'wrap' | 'day' | 'moon' | 'sun';

export interface Guide {
  title: string;
  idea: string;
  numbers: string[];
  ask: string[];
  myth: string;
}

interface Strings {
  appTagline: string;
  play: string;
  stations: Record<StationId, string>;
  say: Record<StationId, string>;
  guide: Record<StationId, Guide>;
  ui: Record<string, string>;
  lines: Record<string, string>;
  planets: Record<string, { name: string; say: string; fact: string }>;
  phases: string[];
}

export const STRINGS: Record<Lang, Strings> = {
  fr: {
    appTagline: 'De la carte à la Terre, de la Terre aux planètes',
    play: 'On y va !',
    stations: {
      map: 'La carte',
      wrap: 'On enroule',
      day: 'Jour et nuit',
      moon: 'La Lune',
      sun: 'Les planètes',
    },
    say: {
      map: "Coucou, moi c'est Pélu ! Voici la carte du monde. Touche un pays pour savoir son nom ! Tu trouves {home} ?",
      wrap: "Le monde n'est pas plat comme une feuille. Appuie sur le gros bouton, on va enrouler la carte !",
      day: "Regarde : le Soleil n'éclaire que la moitié de la Terre. D'un côté c'est le jour, de l'autre c'est la nuit.",
      moon: "Voici la Lune ! Elle tourne autour de la Terre. Combien de Terres on peut mettre jusqu'à la Lune ? Appuie sur le bouton !",
      sun: "Et voilà le Soleil, avec toutes les planètes qui tournent autour. Touche une planète pour aller la voir !",
    },
    guide: {
      map: {
        title: 'La carte : le monde à plat',
        idea:
          "Une carte, c'est le monde dessiné à plat. Pour un quartier ou une ville, ça marche très bien. Pour le monde entier, on est obligé de tricher : on étire certains endroits. Les ronds orange ont tous la même taille en vrai : regardez comme ils grossissent vers les pôles sur la carte « de l'école » (Mercator).",
        numbers: [
          'Sur la carte Mercator, le Groenland semble aussi grand que l’Afrique. En vrai, l’Afrique est 14 fois plus grande.',
          'Mercator a dessiné sa carte en 1569, pour les marins : elle garde les angles, pas les surfaces.',
        ],
        ask: [
          'Où est-ce qu’on habite ? Tu peux le toucher ? (la loupe grossit la carte pour les petits pays)',
          'Pourquoi les ronds deviennent-ils de plus en plus gros en haut ?',
        ],
        myth: 'Une carte du monde « juste » n’existe pas : chaque carte choisit ce qu’elle déforme.',
      },
      wrap: {
        title: 'On enroule : de la carte au globe',
        idea:
          "Si on enroule la carte, on retrouve la vraie forme : une boule. Sur le globe, tous les ronds orange redeviennent pareils. C'est l'inverse de la peau d'orange : on ne peut pas aplatir une pelure sans la déchirer ou l'étirer.",
        numbers: [
          'Le tour de la Terre fait environ 40 000 km.',
          'Il y a 2 200 ans, Ératosthène l’a mesuré avec l’ombre de deux bâtons, à Syène et à Alexandrie (7,2° d’écart, soit 1/50 du tour).',
        ],
        ask: [
          'Essaie avec une vraie orange : est-ce qu’on peut aplatir la peau ?',
          'Quand un bateau s’éloigne, qu’est-ce qui disparaît en premier ? (la coque, puis le mât : c’est parce que la Terre est ronde)',
        ],
        myth: 'Les gens du Moyen Âge savaient déjà que la Terre est ronde. L’idée qu’ils la croyaient plate est un mythe du XIXe siècle.',
      },
      day: {
        title: 'Jour et nuit',
        idea:
          "L'éclairage est calculé pour la vraie date et la vraie heure. La Terre tourne sur elle-même en un jour : c'est pour ça que le jour et la nuit se succèdent. Accélérez le temps pour voir la nuit avancer.",
        numbers: [
          'Un tour sur elle-même : 23 h 56 min.',
          'L’axe de la Terre est penché de 23,4°. C’est ce qui fait les saisons : en juin il fait jour toute la journée au pôle Nord.',
        ],
        ask: [
          'Quand il fait nuit chez nous, où est-ce qu’il fait jour ?',
          'Accélère le temps : dans quel sens tourne la nuit ?',
        ],
        myth: 'Les saisons ne viennent pas de la distance au Soleil : la Terre en est même plus proche en janvier ! Elles viennent de l’inclinaison de l’axe.',
      },
      moon: {
        title: 'La Terre et la Lune, à la vraie échelle',
        idea:
          "Ici les tailles ET les distances sont vraies, et la Lune est à sa vraie place aujourd'hui. On peut aligner entre 27 et 31 Terres entre la Terre et la Lune, selon le jour : la Lune s'approche et s'éloigne. La partie éclairée de la Lune change selon où elle est par rapport au Soleil : ce sont les phases.",
        numbers: [
          'Distance Terre-Lune : 384 400 km en moyenne, de 356 000 à 407 000 km selon le jour. Entre les deux, il y a la place pour 29 Terres en moyenne (de 27 à 31).',
          'La Lune fait le tour de la Terre en 27,3 jours ; d’une pleine Lune à la suivante : 29,5 jours.',
          'La Lune est 4 fois plus petite que la Terre.',
        ],
        ask: [
          'Compte les Terres avec Pélu !',
          'Ce soir, à quoi ressemblera la Lune ? (regarde la petite fenêtre, ou « Voir la Lune »)',
        ],
        myth: 'Les phases de la Lune ne sont pas l’ombre de la Terre. C’est la moitié éclairée de la Lune, vue de côté. L’ombre de la Terre, c’est l’éclipse, beaucoup plus rare.',
      },
      sun: {
        title: 'Le système solaire',
        idea:
          "Les planètes sont à leur vraie position d'aujourd'hui. En mode « lisible », on triche : les planètes sont grossies et rapprochées. Le bouton « Vraie taille » montre la réalité : le système solaire est presque entièrement vide.",
        numbers: [
          'La lumière du Soleil met 8 min 20 s pour arriver sur Terre.',
          'On pourrait mettre 1,3 million de Terres dans le Soleil.',
          'Neptune met 165 ans à faire le tour du Soleil.',
        ],
        ask: [
          'Quelle est la planète la plus grosse ? Et celle qui a des anneaux ?',
          'Appuie sur « Vraie taille » : où sont passées les planètes ?',
        ],
        myth: 'Les planètes ne sont pas alignées en file : elles sont réparties tout autour du Soleil, chacune à son rythme. Les plus proches vont le plus vite.',
      },
    },
    ui: {
      guide: 'Guide adulte',
      play: 'Commencer le voyage',
      wrapSlider: 'Enrouler la carte',
      peluAgain: 'Pélu : réécouter',
      stationsNav: 'Étapes du voyage',
      timeNav: 'Vitesse du temps',
      scene: 'Vue en 3D : {name}',
      photo: 'Photo',
      drawing: 'Dessin',
      gNumbers: 'Les chiffres',
      gAsk: 'À demander',
      gMyth: 'Idée reçue',
      mascot: 'Mascotte',
      bubbles: 'Bulles de texte',
      sound: 'Voix',
      lang: 'English',
      home: 'Chez nous',
      tissot: 'Ronds',
      mercator: 'Carte de l’école',
      wrap: 'Enrouler',
      unwrap: 'Dérouler',
      count: 'Combien de Terres ?',
      phase: 'Phase',
      trueScale: 'Vraie taille',
      readable: 'Taille lisible',
      now: 'Maintenant',
      homeSetting: 'Où habitez-vous ?',
      homeShort: 'Notre pays',
      zoom: 'Loupe',
      overview: 'Tout voir',
      moonZoom: 'Voir la Lune',
      moonBack: 'Terre et Lune',
      planetsNav: 'Aller voir une planète',
      close: 'Fermer',
      speedPause: 'Pause',
      speedReal: 'Temps réel',
      speedHour: '1 heure par seconde',
      speedDay: '1 jour par seconde',
      speedMonth: '1 mois par seconde',
      speedYear: '1 an par seconde',
      earth: 'Terre',
      moon: 'Lune',
      prev: 'Précédent',
      next: 'Suivant',
      fullscreen: 'Plein écran',
      credits: 'Images : Solar System Scope (CC BY 4.0), NASA. Carte : Natural Earth (domaine public). Positions : astronomy-engine (MIT), calculées dans le navigateur.',
    },
    lines: {
      itIs: "C'est {name} !",
      itIsPl: 'Ce sont {name} !',
      home: "Bravo ! C'est {name}, c'est là qu'on habite !",
      homePl: "Bravo ! Ce sont {name}, c'est là qu'on habite !",
      homeShow: "Voilà {name} : c'est là qu'on habite !",
      homeDay: 'Chez nous, en ce moment, il fait jour.',
      homeNight: 'Chez nous, en ce moment, il fait nuit.',
      zoomOn: 'On regarde de plus près !',
      ocean: "Ça, c'est la mer. Il y a beaucoup plus de mer que de terre !",
      wrapped: 'Et voilà ! La carte est devenue une boule : la Terre !',
      unwrapped: 'Hop, on remet la carte à plat.',
      tissotOn: 'Ces ronds ont tous la même taille en vrai. Regarde comme la carte les déforme !',
      mercatorOn: "C'est la carte qu'on voit souvent à l'école. Regarde comme le Groenland devient géant !",
      mercatorOff: 'Cette carte-là déforme un peu moins les tailles.',
      countDone: '{n} Terres ! La Lune est loin, hein ?',
      trueOn: "En vrai, les planètes sont toutes petites et très loin. L'espace, c'est presque vide !",
      trueOff: 'On grossit les planètes pour bien les voir.',
      fast: 'Vroum ! Le temps passe très vite !',
      photoOn: "Voici la vraie Terre, prise en photo depuis l'espace !",
      photoOff: 'On revient à la carte en couleurs.',
      moonTap: "C'est la Lune ! Elle est toute grise, pleine de cratères.",
    },
    planets: {
      Sun: { name: 'le Soleil', say: "C'est le Soleil, une étoile ! Il est très, très chaud.", fact: 'Une étoile de 1,4 million de km de diamètre.' },
      Mercury: { name: 'Mercure', say: "C'est Mercure, la plus petite, la plus près du Soleil.", fact: 'Une année y dure 88 jours.' },
      Venus: { name: 'Vénus', say: "C'est Vénus. C'est la planète la plus chaude !", fact: 'Plus de 460 °C, à cause de son épaisse atmosphère.' },
      Earth: { name: 'la Terre', say: "C'est la Terre, notre maison !", fact: 'La seule planète connue avec de la vie.' },
      Mars: { name: 'Mars', say: "C'est Mars, la planète rouge. Des robots s'y promènent !", fact: 'Le rouge vient de la rouille dans le sol.' },
      Jupiter: { name: 'Jupiter', say: "C'est Jupiter, la plus grosse de toutes les planètes !", fact: 'On pourrait y mettre 1 300 Terres.' },
      Saturn: { name: 'Saturne', say: 'Voici Saturne, avec ses beaux anneaux !', fact: 'Ses anneaux sont faits de glace et de cailloux.' },
      Uranus: { name: 'Uranus', say: "C'est Uranus. Elle tourne couchée sur le côté !", fact: 'Son axe est penché de 98°.' },
      Neptune: { name: 'Neptune', say: "C'est Neptune, la plus loin. Il y fait très froid et très venteux.", fact: 'Des vents à plus de 2 000 km/h.' },
    },
    phases: ['Nouvelle Lune', 'Premier croissant', 'Premier quartier', 'Lune gibbeuse croissante', 'Pleine Lune', 'Lune gibbeuse décroissante', 'Dernier quartier', 'Dernier croissant'],
  },
  en: {
    appTagline: 'From the map to the Earth, from the Earth to the planets',
    play: "Let's go!",
    stations: {
      map: 'The map',
      wrap: 'Roll it up',
      day: 'Day and night',
      moon: 'The Moon',
      sun: 'The planets',
    },
    say: {
      map: "Hi, I'm Peelu! This is the map of the world. Touch a country to hear its name! Can you find {home}?",
      wrap: "The world isn't flat like a sheet of paper. Press the big button and we'll roll up the map!",
      day: 'Look: the Sun only lights half of the Earth. On one side it is day, on the other side it is night.',
      moon: 'Here is the Moon! It goes around the Earth. How many Earths fit between us and the Moon? Press the button!',
      sun: 'And here is the Sun, with all the planets going around it. Touch a planet to go and see it!',
    },
    guide: {
      map: {
        title: 'The map: the world laid flat',
        idea:
          'A map is the world drawn flat. For a street or a town, that works perfectly. For the whole world, we have to cheat and stretch some places. The orange circles all have the same real size: see how they grow towards the poles on the "school map" (Mercator).',
        numbers: [
          'On a Mercator map, Greenland looks as big as Africa. In reality Africa is 14 times larger.',
          'Mercator drew his map in 1569 for sailors: it keeps angles right, not areas.',
        ],
        ask: ['Where do we live? Can you touch it? (the zoom button enlarges the map for small countries)', 'Why do the circles get bigger and bigger at the top?'],
        myth: 'There is no "correct" flat map of the world: every map chooses what it distorts.',
      },
      wrap: {
        title: 'Roll it up: from map to globe',
        idea:
          "Roll the map up and you get the real shape back: a ball. On the globe, all the orange circles are the same again. It's the orange-peel problem in reverse: you can't flatten a peel without tearing or stretching it.",
        numbers: [
          'The Earth is about 40,000 km around.',
          '2,200 years ago, Eratosthenes measured it with the shadows of two sticks in Syene and Alexandria (7.2° apart, 1/50 of a full circle).',
        ],
        ask: [
          'Try with a real orange: can you flatten the peel?',
          'When a boat sails away, what disappears first? (the hull, then the mast: because the Earth is round)',
        ],
        myth: 'Medieval people already knew the Earth is round. The idea that they thought it was flat is a 19th-century myth.',
      },
      day: {
        title: 'Day and night',
        idea:
          'The lighting is computed for the real date and time. The Earth spins once a day, which is why day and night follow each other. Speed up time to watch night move across the world.',
        numbers: [
          'One spin: 23 h 56 min.',
          "The Earth's axis is tilted by 23.4°. That causes the seasons: in June it is daylight all day long at the North Pole.",
        ],
        ask: ['When it is night at home, where is it daytime?', 'Speed up time: which way does the night move?'],
        myth: 'Seasons are not caused by the distance to the Sun: the Earth is actually closest in January! They come from the tilt of the axis.',
      },
      moon: {
        title: 'The Earth and the Moon, true to scale',
        idea:
          "Here sizes AND distances are real, and the Moon is where it really is today. Between 27 and 31 Earths fit between the Earth and the Moon, depending on the day: the Moon moves closer and further away. The lit part of the Moon changes with its position relative to the Sun: those are the phases.",
        numbers: [
          'Earth–Moon distance: 384,400 km on average, from 356,000 to 407,000 km depending on the day. There is room for 29 Earths in between on average (27 to 31).',
          'The Moon goes around the Earth in 27.3 days; from one full Moon to the next: 29.5 days.',
          'The Moon is 4 times smaller than the Earth.',
        ],
        ask: ['Count the Earths with Peelu!', 'What will the Moon look like tonight? (see the little window, or "See the Moon")'],
        myth: "Moon phases are not Earth's shadow. They are the sunlit half of the Moon seen from the side. Earth's shadow on the Moon is an eclipse, which is much rarer.",
      },
      sun: {
        title: 'The solar system',
        idea:
          'The planets are at their real positions for today. In "readable" mode we cheat: planets are enlarged and brought closer. The "True size" button shows reality: the solar system is almost entirely empty.',
        numbers: [
          'Sunlight takes 8 min 20 s to reach the Earth.',
          'About 1.3 million Earths would fit inside the Sun.',
          'Neptune takes 165 years to go around the Sun.',
        ],
        ask: ['Which planet is the biggest? Which one has rings?', 'Press "True size": where did the planets go?'],
        myth: 'Planets are not lined up in a row: they are spread all around the Sun, each moving at its own pace. The closest ones are the fastest.',
      },
    },
    ui: {
      guide: 'Adult guide',
      play: 'Start the journey',
      wrapSlider: 'Roll up the map',
      peluAgain: 'Pélu: hear it again',
      stationsNav: 'Journey steps',
      timeNav: 'Time speed',
      scene: '3D view: {name}',
      photo: 'Photo',
      drawing: 'Drawing',
      gNumbers: 'Numbers',
      gAsk: 'Ask the child',
      gMyth: 'Common mistake',
      mascot: 'Mascot',
      bubbles: 'Speech bubbles',
      sound: 'Voice',
      lang: 'Français',
      home: 'Home',
      tissot: 'Circles',
      mercator: 'School map',
      wrap: 'Roll up',
      unwrap: 'Unroll',
      count: 'How many Earths?',
      phase: 'Phase',
      trueScale: 'True size',
      readable: 'Readable size',
      now: 'Now',
      homeSetting: 'Where do you live?',
      homeShort: 'Our country',
      zoom: 'Zoom',
      overview: 'See everything',
      moonZoom: 'See the Moon',
      moonBack: 'Earth and Moon',
      planetsNav: 'Go and see a planet',
      close: 'Close',
      speedPause: 'Pause',
      speedReal: 'Real time',
      speedHour: '1 hour per second',
      speedDay: '1 day per second',
      speedMonth: '1 month per second',
      speedYear: '1 year per second',
      earth: 'Earth',
      moon: 'Moon',
      prev: 'Previous',
      next: 'Next',
      fullscreen: 'Full screen',
      credits: 'Images: Solar System Scope (CC BY 4.0), NASA. Map: Natural Earth (public domain). Positions: astronomy-engine (MIT), computed in the browser.',
    },
    lines: {
      itIs: "It's {name}!",
      itIsPl: "It's {name}!",
      home: "Well done! It's {name}, that's where we live!",
      homePl: "Well done! It's {name}, that's where we live!",
      homeShow: "Here is {name}: that's where we live!",
      homeDay: 'At home, right now, it is daytime.',
      homeNight: 'At home, right now, it is night-time.',
      zoomOn: "Let's look closer!",
      ocean: "That's the sea. There is much more sea than land!",
      wrapped: 'Ta-da! The map became a ball: the Earth!',
      unwrapped: 'Back to a flat map.',
      tissotOn: 'These circles are all the same size in real life. Look how the map stretches them!',
      mercatorOn: 'This is the map we often see at school. Look how huge Greenland becomes!',
      mercatorOff: 'This map stretches sizes a little less.',
      countDone: '{n} Earths! The Moon is far away, isn’t it?',
      trueOn: 'In real life, planets are tiny and very far apart. Space is almost empty!',
      trueOff: 'We make the planets bigger so we can see them.',
      fast: 'Zoom! Time is going really fast!',
      photoOn: 'This is the real Earth, photographed from space!',
      photoOff: 'Back to the colourful map.',
      moonTap: "That's the Moon! It's all grey and full of craters.",
    },
    planets: {
      Sun: { name: 'the Sun', say: "That's the Sun, a star! It is very, very hot.", fact: 'A star 1.4 million km across.' },
      Mercury: { name: 'Mercury', say: "That's Mercury, the smallest one, closest to the Sun.", fact: 'A year there lasts 88 days.' },
      Venus: { name: 'Venus', say: "That's Venus, the hottest planet!", fact: 'Over 460 °C because of its thick atmosphere.' },
      Earth: { name: 'the Earth', say: "That's the Earth, our home!", fact: 'The only planet known to have life.' },
      Mars: { name: 'Mars', say: "That's Mars, the red planet. Robots drive around on it!", fact: 'The red comes from rust in the ground.' },
      Jupiter: { name: 'Jupiter', say: "That's Jupiter, the biggest planet of all!", fact: '1,300 Earths would fit inside.' },
      Saturn: { name: 'Saturn', say: 'Here is Saturn, with its beautiful rings!', fact: 'Its rings are made of ice and rocks.' },
      Uranus: { name: 'Uranus', say: "That's Uranus. It spins lying on its side!", fact: 'Its axis is tilted by 98°.' },
      Neptune: { name: 'Neptune', say: "That's Neptune, the farthest one. It's very cold and very windy.", fact: 'Winds faster than 2,000 km/h.' },
    },
    phases: ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'],
  },
};

export function fmt(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}
