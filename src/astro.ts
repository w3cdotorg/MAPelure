// Thin wrapper around astronomy-engine: real positions for a given date.
import * as A from 'astronomy-engine';

const RAD = Math.PI / 180;

/** Greenwich apparent sidereal time, radians. */
export function gast(date: Date): number {
  return A.SiderealTime(date) * 15 * RAD;
}

/** Right ascension / declination (radians) and distance (AU) of an EQJ vector. */
function radec(v: A.Vector) {
  const e = A.EquatorFromVector(v);
  return { ra: e.ra * 15 * RAD, dec: e.dec * RAD, dist: e.dist };
}

export function sunRaDec(date: Date) {
  return radec(A.GeoVector(A.Body.Sun, date, true));
}

export function moonRaDec(date: Date) {
  return radec(A.GeoMoon(date));
}

/** Sub-solar point in degrees: where the Sun is straight overhead right now. */
export function subSolar(date: Date) {
  const s = sunRaDec(date);
  let lon = (s.ra - gast(date)) / RAD;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  return { lon, lat: s.dec / RAD };
}

/** Moon phase angle in degrees: 0 new, 90 first quarter, 180 full, 270 last quarter. */
export function moonPhase(date: Date): number {
  return A.MoonPhase(date);
}

export const AU_KM = 149597870.7;

export const PLANETS = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const;
export type PlanetName = (typeof PLANETS)[number];

export const PERIOD_DAYS: Record<PlanetName, number> = {
  Mercury: 87.97,
  Venus: 224.7,
  Earth: 365.256,
  Mars: 686.98,
  Jupiter: 4332.6,
  Saturn: 10759.2,
  Uranus: 30688.5,
  Neptune: 60182,
};

const ROT = A.Rotation_EQJ_ECL();

/** Heliocentric ecliptic position (AU), returned as [x, y, z] in scene axes (ecliptic plane = XZ, north = +Y). */
export function helio(body: PlanetName, date: Date): [number, number, number] {
  const v = A.RotateVector(ROT, A.HelioVector(A.Body[body], date));
  return [v.x, v.z, -v.y];
}
