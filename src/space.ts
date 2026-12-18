// Moon (true scale around the Earth) and the solar system (real positions, readable ↔ true scale).
import * as THREE from 'three';
import { helio, PLANETS, PERIOD_DAYS, AU_KM, moonRaDec, type PlanetName } from './astro';

const EARTH_KM = 6371;

// ---------- procedural textures ----------
function canvasTex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}






const RADIUS_KM: Record<PlanetName | 'Sun', number> = {
  Sun: 695700,
  Mercury: 2439.7,
  Venus: 6051.8,
  Earth: 6371,
  Mars: 3389.5,
  Jupiter: 69911,
  Saturn: 58232,
  Uranus: 25362,
  Neptune: 24622,
};
const TILT_DEG: Record<PlanetName, number> = { Mercury: 0, Venus: 177, Earth: 23.4, Mars: 25.2, Jupiter: 3.1, Saturn: 26.7, Uranus: 97.8, Neptune: 28.3 };
const DAY_HOURS: Record<PlanetName, number> = { Mercury: 1407.6, Venus: -5832.5, Earth: 23.93, Mars: 24.62, Jupiter: 9.93, Saturn: 10.66, Uranus: -17.24, Neptune: 16.11 };

// ---------- Moon scene (Earth radius = 1) ----------
export class MoonSystem {
  readonly sky = new THREE.Group(); // rotated by viewRot; holds Moon, orbit, light
  readonly moon: THREE.Mesh;
  readonly light = new THREE.DirectionalLight(0xffffff, 3);
  private orbit: THREE.Line;
  private ghosts: THREE.Mesh[] = [];
  private ghostMat: THREE.MeshBasicMaterial;

  constructor(earthTex: THREE.Texture, moonTex: THREE.Texture) {
    moonTex.colorSpace = THREE.SRGBColorSpace;
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(1737.4 / EARTH_KM, 96, 48),
      new THREE.MeshStandardMaterial({ map: moonTex, roughness: 1, metalness: 0 }),
    );
    this.sky.add(this.moon, this.light, this.light.target);
    this.orbit = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x9fb7ff, transparent: true, opacity: 0.35 }));
    this.sky.add(this.orbit);
    this.ghostMat = new THREE.MeshBasicMaterial({ map: earthTex, transparent: true, opacity: 0.55, depthWrite: false });
  }

  /** Place the Moon (and sunlight) for `date`. Positions are in the inertial (equatorial) frame. */
  update(date: Date, sunDirEq: THREE.Vector3) {
    const m = moonRaDec(date);
    this.moon.position.copy(eqToScene(m.ra, m.dec, (m.dist * AU_KM) / EARTH_KM));
    this.moon.rotation.y = Math.atan2(this.moon.position.x, this.moon.position.z) + Math.PI; // tidally locked
    this.light.position.copy(sunDirEq).multiplyScalar(500);
    this.light.target.position.set(0, 0, 0);
  }

  rebuildOrbit(date: Date) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 160; i++) {
      const d = new Date(date.getTime() + ((i / 160) * 27.32 - 13.66) * 86400000);
      const m = moonRaDec(d);
      pts.push(eqToScene(m.ra, m.dec, (m.dist * AU_KM) / EARTH_KM));
    }
    this.orbit.geometry.dispose();
    this.orbit.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  }

  clearGhosts() {
    for (const g of this.ghosts) this.sky.remove(g);
    this.ghosts = [];
  }

  /** How many Earths fit side by side between the Earth and the Moon right now. */
  ghostCount(): number {
    const d = this.moon.position.length();
    return Math.floor((d - 1 - 1737.4 / EARTH_KM) / 2);
  }

  addGhost(i: number) {
    const dir = this.moon.position.clone().normalize();
    const g = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.ghostMat);
    g.position.copy(dir.multiplyScalar(2 * i));
    g.scale.setScalar(0.01);
    g.userData.born = performance.now();
    this.sky.add(g);
    this.ghosts.push(g);
  }

  animateGhosts(now: number) {
    for (const g of this.ghosts) {
      const t = Math.min(1, (now - g.userData.born) / 350);
      const s = 1 + 0.25 * Math.sin(t * Math.PI);
      g.scale.setScalar(Math.max(0.01, t) * s);
    }
  }
}

/** Equatorial (ra, dec in radians) → scene, matching the Earth shader convention (x = sin lon, z = cos lon). */
export function eqToScene(ra: number, dec: number, dist: number) {
  return new THREE.Vector3(Math.cos(dec) * Math.sin(ra), Math.sin(dec), Math.cos(dec) * Math.cos(ra)).multiplyScalar(dist);
}

// ---------- Solar system ----------
const UNITS_PER_AU = 60;

export interface Body {
  name: PlanetName | 'Sun';
  mesh: THREE.Object3D;
  spin: THREE.Mesh;
  radiusKm: number;
  au: THREE.Vector3; // heliocentric AU (scene axes)
  label: HTMLDivElement;
}

export class SolarSystem {
  readonly group = new THREE.Group();
  readonly bodies: Body[] = [];
  private orbits: { name: PlanetName; pts: THREE.Vector3[]; line: THREE.Line }[] = [];
  private sunMat: THREE.ShaderMaterial;
  trueScale = 0; // 0 readable → 1 true (animated)

  constructor(tex: Record<string, THREE.Texture>, labelLayer: HTMLElement) {
    for (const t of Object.values(tex)) t.colorSpace = THREE.SRGBColorSpace;
    // Sun: real photo texture, boosted above 1.0 so the bloom pass makes it glow.
    this.sunMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uMap: { value: tex.sun } }, vertexShader: SUN_VERT, fragmentShader: SUN_FRAG });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), this.sunMat);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb347, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    glow.scale.setScalar(5);
    sun.add(glow);
    // A screen-size glow so the Sun stays visible as a star even at true scale.
    const star = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false }),
    );
    star.scale.setScalar(0.09);
    this.group.add(sun, star);
    this.bodies.push({ name: 'Sun', mesh: sun, spin: sun, radiusKm: RADIUS_KM.Sun, au: new THREE.Vector3(), label: makeLabel(labelLayer, 'Sun') });

    const light = new THREE.PointLight(0xfff4e0, 3.2, 0, 0);
    this.group.add(light, new THREE.AmbientLight(0x404a66, 0.35));

    for (const p of PLANETS) {
      const holder = new THREE.Group();
      const tilt = new THREE.Group();
      tilt.rotation.z = THREE.MathUtils.degToRad(TILT_DEG[p]);
      const spin = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.MeshStandardMaterial({ map: tex[p.toLowerCase()], roughness: 0.9, metalness: 0 }));
      tilt.add(spin);
      if (p === 'Saturn') tilt.add(saturnRings(tex.saturn_ring));
      holder.add(tilt);
      this.group.add(holder);
      this.bodies.push({ name: p, mesh: holder, spin, radiusKm: RADIUS_KM[p], au: new THREE.Vector3(), label: makeLabel(labelLayer, p) });
    }
  }

  /** Orbit paths sampled from real ephemerides over one full period. */
  buildOrbits(date: Date) {
    for (const o of this.orbits) this.group.remove(o.line);
    this.orbits = [];
    for (const p of PLANETS) {
      const pts: THREE.Vector3[] = [];
      const n = 256;
      for (let i = 0; i <= n; i++) {
        const d = new Date(date.getTime() + (i / n) * PERIOD_DAYS[p] * 86400000);
        pts.push(new THREE.Vector3(...helio(p, d)));
      }
      const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: p === 'Earth' ? 0x7cc4ff : 0x8a94b8, transparent: true, opacity: p === 'Earth' ? 0.7 : 0.4 }));
      this.group.add(line);
      this.orbits.push({ name: p, pts, line });
    }
  }

  /** AU → scene distance, blended between the readable (compressed) and true scale. */
  dist(au: number): number {
    const readable = UNITS_PER_AU * Math.pow(au, 0.5);
    const truth = UNITS_PER_AU * au;
    if (au <= 0) return 0;
    return Math.exp(THREE.MathUtils.lerp(Math.log(readable), Math.log(truth), this.trueScale));
  }

  radius(name: PlanetName | 'Sun'): number {
    const km = RADIUS_KM[name];
    const truth = (km / AU_KM) * UNITS_PER_AU;
    const readable = name === 'Sun' ? 11 : 1.9 * Math.pow(km / EARTH_KM, 0.5);
    return Math.exp(THREE.MathUtils.lerp(Math.log(readable), Math.log(truth), this.trueScale));
  }

  scenePos(au: THREE.Vector3): THREE.Vector3 {
    const d = au.length();
    return d === 0 ? new THREE.Vector3() : au.clone().multiplyScalar(this.dist(d) / d);
  }

  update(date: Date, dtDays: number, time: number) {
    this.sunMat.uniforms.uTime.value = time;
    for (const b of this.bodies) {
      if (b.name !== 'Sun') b.au.set(...helio(b.name, date));
      b.mesh.position.copy(this.scenePos(b.au));
      b.mesh.scale.setScalar(this.radius(b.name));
      const hours = b.name === 'Sun' ? 609 : DAY_HOURS[b.name];
      // Spin with simulated time, but cap the visual speed so fast-forward stays readable.
      const step = (Math.min(Math.abs(dtDays), 0.05) * Math.sign(dtDays) * 24 * 2 * Math.PI) / hours;
      b.spin.rotation.y += step;
    }
    for (const o of this.orbits) {
      const pts = o.pts.map((p) => this.scenePos(p));
      o.line.geometry.dispose();
      o.line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    }
  }

  body(name: string) {
    return this.bodies.find((b) => b.name === name)!;
  }
}

function makeLabel(layer: HTMLElement, name: string) {
  const el = document.createElement('div');
  el.className = 'label body-label';
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.dataset.body = name;
  layer.appendChild(el);
  return el;
}

function glowTexture() {
  return canvasTex(256, 256, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,220,140,0.7)');
    g.addColorStop(0.5, 'rgba(255,160,60,0.18)');
    g.addColorStop(1, 'rgba(255,120,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
  });
}

function saturnRings(tex: THREE.Texture) {
  const inner = 74500 / 58232;
  const outer = 140220 / 58232;
  const geo = new THREE.RingGeometry(inner, outer, 160, 1);
  // Remap UVs radially: the texture is a strip running from the inner to the outer edge.
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, (r - inner) / (outer - inner), 0.5);
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

const SUN_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`;
const SUN_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime;
uniform sampler2D uMap;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vP);
  vec2 uv = vec2(atan(p.x, p.z) / (2.0 * PI) + 0.5 + uTime * 0.004, asin(p.y) / PI + 0.5);
  vec3 tex = texture2D(uMap, uv).rgb;
  float flick = 0.94 + 0.06 * sin(uTime * 2.0 + p.x * 9.0 + p.y * 7.0);
  float limb = pow(max(dot(normalize(vN), normalize(vV)), 0.0), 0.4);
  vec3 col = tex * vec3(1.15, 0.95, 0.7) * (0.6 + 0.55 * limb) * flick;
  gl_FragColor = vec4(col * 1.7, 1.0);
}
`;
