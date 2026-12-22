// Country names a young child can hear ("C'est la France !", "It's China!") and the list of
// places a family can pick as "home" on the start screen.
// i18n-iso-countries gives the localised names; this file adds what speech needs on top:
// French articles, shorter everyday names, and English "the".

import countries from 'i18n-iso-countries';
import frLocale from 'i18n-iso-countries/langs/fr.json';
import enLocale from 'i18n-iso-countries/langs/en.json';
import { geoArea, geoBounds, geoCentroid, geoContains } from 'd3-geo';
import type { Feature, Geometry, Polygon } from 'geojson';
import type { Lang } from './i18n';

countries.registerLocale(frLocale);
countries.registerLocale(enLocale);

export type Country = Feature<Geometry, { name: string }> & { id?: string | number };

const set = (s: string) => new Set(s.split(' '));

// ---------- French ----------
// Article in front of the country name. Anything not listed takes none ("C'est Cuba !").
const FR_LE = set(
  'BD BZ BJ BT BW BR BN BF BI KH CM CA CV CL CG CR DK GA GH GL GT GY HN JP KZ KE KG KW LA LS LB LR LI LU MW ML MA MX ME MZ MM NP NI NE NG PK PA PY PE PT QA GB RW EH SV SN SD SS LK SR TJ TD TL TG TM VU VA VE VN YE ZW IO XK XS XG',
);
const FR_LA = set(
  'BE BY BO BA BG BB CN CO KP KR CI HR DM FI FR GM GE GR GD GN GQ GW HU JM JO LV LY LT MK MY MR FM MD MN NA NO NC NZ PS PG PL PF CF CD DO CZ RO RU RS SL SK SI SO SE CH SY TZ TH TN TR ZM GF GP MQ GS',
);
const FR_L = set('AF ZA AL DZ DE AD AO SA AR AM AU AT AZ EC EG ER ES EE SZ ET IN ID IQ IR IE IS IT UG UZ UA UY AQ IM NF MU');
const FR_LES = set('US AE NL PH BS MV SC KM BM SB MH CK KY FK FO MP PN TC VG VI HM AS TF FJ PW TO WS AX XI');

const FR_NAME: Record<string, string> = {
  US: 'États-Unis',
  AE: 'Émirats arabes unis',
  SA: 'Arabie saoudite',
  CF: 'République centrafricaine',
  DO: 'République dominicaine',
  CZ: 'République tchèque',
  CG: 'Congo',
  TZ: 'Tanzanie',
  SZ: 'Eswatini',
  VA: 'Vatican',
  BN: 'Brunei',
  MF: 'Saint-Martin',
  SX: 'Sint Maarten',
  CI: 'Côte d’Ivoire',
  LR: 'Liberia',
  NG: 'Nigeria',
  MU: 'Île Maurice',
  AX: 'Îles Åland',
  RE: 'La Réunion',
  GF: 'Guyane',
  GS: 'Géorgie du Sud',
  IO: 'Territoire britannique de l’océan Indien',
  VG: 'Îles Vierges britanniques',
  VI: 'Îles Vierges américaines',
  SV: 'Salvador',
  TL: 'Timor oriental',
  XK: 'Kosovo',
  XC: 'Chypre du Nord',
  XS: 'Somaliland',
  XG: 'glacier de Siachen',
  XI: 'Territoires australiens de l’océan Indien',
};

// ---------- English ----------
const EN_THE = set('US GB NL PH BS AE DO CF CD CG GM MV SC KM MH SB CK KY FK FO TC VG VI MP IM AX TF IO PN XG XI');
const EN_NAME: Record<string, string> = {
  CN: 'China',
  RU: 'Russia',
  IR: 'Iran',
  TW: 'Taiwan',
  LA: 'Laos',
  SY: 'Syria',
  TZ: 'Tanzania',
  MD: 'Moldova',
  MK: 'North Macedonia',
  GM: 'Gambia',
  FM: 'Micronesia',
  VG: 'British Virgin Islands',
  VI: 'US Virgin Islands',
  FK: 'Falkland Islands',
  VA: 'Vatican City',
  TR: 'Turkey',
  CI: 'Ivory Coast',
  CD: 'Democratic Republic of the Congo',
  CG: 'Congo',
  PS: 'Palestine',
  BN: 'Brunei',
  US: 'United States',
  SX: 'Sint Maarten',
  MF: 'Saint Martin',
  PN: 'Pitcairn Islands',
  CZ: 'Czechia',
  XK: 'Kosovo',
  XC: 'Northern Cyprus',
  XS: 'Somaliland',
  XG: 'Siachen Glacier',
  XI: 'Australian Indian Ocean Territories',
};

// Map features that have no ISO code in Natural Earth, keyed by their Natural Earth name.
const NO_ISO: Record<string, string> = { Kosovo: 'XK', 'N. Cyprus': 'XC', Somaliland: 'XS', 'Siachen Glacier': 'XG', 'Indian Ocean Ter.': 'XI' };

/** Two-letter code of a map feature ("FR"), or undefined for the few scraps of land without one. */
export function codeOf(c: Country): string | undefined {
  if (c.id != null) return countries.numericToAlpha2(String(c.id).padStart(3, '0'));
  return NO_ISO[c.properties.name];
}

/** Plain name, as shown in a list: "France", "États-Unis". */
export function countryName(code: string, lang: Lang): string {
  return (lang === 'fr' ? FR_NAME[code] : EN_NAME[code]) ?? countries.getName(code, lang) ?? code;
}

/** Name as it is said in a sentence: "la France", "l’Algérie", "les États-Unis", "the Netherlands". */
export function countrySpoken(code: string, lang: Lang): { text: string; plural: boolean } {
  const n = countryName(code, lang);
  if (lang === 'en') return { text: EN_THE.has(code) ? `the ${n}` : n, plural: false };
  // "Îles Salomon" → "les îles Salomon", "Île Maurice" → "l’île Maurice"
  const low = n.replace(/^Île/, 'île');
  if (FR_LES.has(code)) return { text: `les ${low}`, plural: true };
  if (FR_L.has(code)) return { text: `l’${low}`, plural: false };
  if (FR_LA.has(code)) return { text: `la ${n}`, plural: false };
  if (FR_LE.has(code)) return { text: `le ${n}`, plural: false };
  return { text: n, plural: false };
}

/** Same, for a map feature. Falls back to the Natural Earth name when there is no code. */
export function featureSpoken(c: Country, lang: Lang): { text: string; plural: boolean } {
  const code = codeOf(c);
  return code ? countrySpoken(code, lang) : { text: c.properties.name, plural: false };
}

// ---------- home ----------
export interface Home {
  code: string;
  lat: number;
  lon: number;
}

// Places that are drawn as part of another country on the map, or too small to be drawn at all,
// but where families do live: they get their own entry and their own pin.
const EXTRA_HOMES: Record<string, [lat: number, lon: number]> = {
  GP: [16.17, -61.68],
  MQ: [14.64, -61.02],
  GF: [3.93, -53.13],
  RE: [-21.12, 55.54],
  YT: [-12.83, 45.17],
};
// Listed on the map but nobody lives there.
const NOT_A_HOME = set('AQ HM GS TF IO XC XS XG XI');

// A good first guess of the country from the device time zone (more reliable than the language).
const TZ: Record<string, string> = {
  'Europe/Paris': 'FR', 'Europe/Brussels': 'BE', 'Europe/Zurich': 'CH', 'Europe/Luxembourg': 'LU', 'Europe/Monaco': 'MC',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT',
  'Europe/Lisbon': 'PT', 'Europe/Amsterdam': 'NL', 'Europe/Vienna': 'AT', 'Europe/Stockholm': 'SE', 'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI', 'Europe/Warsaw': 'PL', 'Europe/Prague': 'CZ', 'Europe/Athens': 'GR',
  'Europe/Bucharest': 'RO', 'Europe/Budapest': 'HU', 'Europe/Kyiv': 'UA', 'Europe/Istanbul': 'TR',
  'America/Toronto': 'CA', 'America/Montreal': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA', 'America/Halifax': 'CA',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Phoenix': 'US', 'America/Anchorage': 'US', 'Pacific/Honolulu': 'US',
  'America/Mexico_City': 'MX', 'America/Sao_Paulo': 'BR', 'America/Argentina/Buenos_Aires': 'AR', 'America/Bogota': 'CO', 'America/Santiago': 'CL', 'America/Lima': 'PE',
  'America/Guadeloupe': 'GP', 'America/Martinique': 'MQ', 'America/Cayenne': 'GF', 'Indian/Reunion': 'RE', 'Indian/Mayotte': 'YT',
  'Pacific/Noumea': 'NC', 'Pacific/Tahiti': 'PF', 'America/Port-au-Prince': 'HT',
  'Africa/Casablanca': 'MA', 'Africa/Algiers': 'DZ', 'Africa/Tunis': 'TN', 'Africa/Dakar': 'SN', 'Africa/Abidjan': 'CI', 'Africa/Douala': 'CM',
  'Africa/Kinshasa': 'CD', 'Africa/Cairo': 'EG', 'Africa/Lagos': 'NG', 'Africa/Nairobi': 'KE', 'Africa/Johannesburg': 'ZA', 'Indian/Antananarivo': 'MG', 'Indian/Mauritius': 'MU',
  'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Kolkata': 'IN', 'Asia/Singapore': 'SG', 'Asia/Dubai': 'AE', 'Asia/Beirut': 'LB',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU', 'Australia/Perth': 'AU', 'Pacific/Auckland': 'NZ',
};

// Homes saved by the first version of the site were cities.
const OLD_CITY: Record<string, string> = { paris: 'FR', lyon: 'FR', brussels: 'BE', geneva: 'CH', montreal: 'CA', london: 'GB', newyork: 'US' };

export class Homes {
  private byCode = new Map<string, Country>();
  private points = new Map<string, Home>();

  constructor(features: Country[]) {
    for (const f of features) {
      const code = codeOf(f);
      if (!code) continue;
      // A few codes are drawn as several features (Australia and its Ashmore reef): keep the big one.
      const prev = this.byCode.get(code);
      if (!prev || geoArea(f) > geoArea(prev)) this.byCode.set(code, f);
    }
  }

  /** Codes offered in the "where do you live?" list, sorted by name in the given language. */
  list(lang: Lang): { code: string; name: string }[] {
    const codes = [...this.byCode.keys()].filter((c) => !NOT_A_HOME.has(c)).concat(Object.keys(EXTRA_HOMES));
    const coll = new Intl.Collator(lang);
    return codes.map((code) => ({ code, name: countryName(code, lang) })).sort((a, b) => coll.compare(a.name, b.name));
  }

  has(code: string): boolean {
    return code in EXTRA_HOMES || (this.byCode.has(code) && !NOT_A_HOME.has(code));
  }

  /** Where the pin goes: the middle of the country's biggest piece of land. */
  get(code: string): Home {
    let h = this.points.get(code);
    if (h) return h;
    const extra = EXTRA_HOMES[code];
    if (extra) h = { code, lat: extra[0], lon: extra[1] };
    else {
      const [lon, lat] = insidePoint(this.byCode.get(code)!);
      h = { code, lat, lon };
    }
    this.points.set(code, h);
    return h;
  }

  /** Reads a saved or requested value: a code in any case, or a city id from the first version. */
  parse(v: string | null | undefined): string | undefined {
    if (!v) return undefined;
    const code = OLD_CITY[v] ?? v.toUpperCase();
    return this.has(code) ? code : undefined;
  }

  /** Best guess when nothing was chosen yet: time zone first, then the region of the browser language. */
  guess(): string {
    const tries: (string | undefined)[] = [];
    try {
      tries.push(TZ[Intl.DateTimeFormat().resolvedOptions().timeZone]);
      for (const l of navigator.languages ?? [navigator.language]) tries.push(new Intl.Locale(l).region);
      tries.push(new Intl.Locale(navigator.language).maximize().region);
    } catch {
      /* very old browser: fall through */
    }
    return tries.find((c) => c && this.has(c)) ?? 'FR';
  }
}

/** A point that is certainly inside the country: centroid of its largest polygon, or the nearest inside point. */
function insidePoint(f: Country): [number, number] {
  const g = f.geometry;
  const polys: Polygon[] =
    g.type === 'MultiPolygon' ? g.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates })) : g.type === 'Polygon' ? [g] : [];
  if (!polys.length) return geoCentroid(f);
  const big = polys.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
  const c = geoCentroid(big);
  if (geoContains(big, c)) return c;
  // Crescent-shaped countries: scan the bounding box and keep the inside point closest to the centroid.
  const [[w, s], [e, n]] = geoBounds(big);
  const width = e >= w ? e - w : e + 360 - w;
  let best: [number, number] = c;
  let bestD = Infinity;
  for (let i = 1; i < 24; i++)
    for (let j = 1; j < 24; j++) {
      const p: [number, number] = [w + (width * i) / 24, s + ((n - s) * j) / 24];
      if (p[0] > 180) p[0] -= 360;
      const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2;
      if (d < bestD && geoContains(big, p)) {
        best = p;
        bestD = d;
      }
    }
  return best;
}
