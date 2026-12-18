// The Earth that morphs: flat map (equirectangular or Mercator) → cylinder → globe.
// Every vertex knows its (lon, lat). The vertex shader computes its position
// for the current morph state, so the transition runs fully on the GPU.
// The texture is always sampled by geographic lon/lat, which means anything
// drawn on it (countries, circles) is distorted exactly like the map itself.

import * as THREE from 'three';
import { geoEquirectangular, geoPath, geoCircle, geoGraticule10, geoContains } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import countries50 from 'world-atlas/countries-50m.json';

export const R = 1; // Earth radius in scene units
export const MERC_MAX_LAT = (78 * Math.PI) / 180;

type Country = Feature<Geometry, { name: string }> & { id?: string | number };

const PALETTE = ['#f6bd60', '#84a59d', '#f28482', '#a3c4bc', '#e9c46a', '#cdb4db', '#90be6d', '#f7a072'];

export interface EarthState {
  wrap: number; // 0 flat → 1 globe
  merc: number; // 0 equirectangular → 1 Mercator (flat only)
  lonOffset: number; // radians: display longitude = geo longitude + lonOffset
  night: number; // 0 no day/night shading → 1 full
}

export class Earth {
  readonly group = new THREE.Group();
  readonly countries: Country[];
  readonly state: EarthState = { wrap: 0, merc: 0, lonOffset: 0, night: 0 };
  private material: THREE.ShaderMaterial;
  private atmosphere: THREE.Mesh;
  private canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private colors = new Map<Country, string>();
  private tissot = false;
  private selected: Country | null = null;
  private home: { lat: number; lon: number } = { lat: 48.8566, lon: 2.3522 };

  constructor(renderer: THREE.WebGLRenderer) {
    const topo = countries50 as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
    const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name: string }>;
    this.countries = fc.features as Country[];
    // Greedy graph colouring so neighbouring countries never share a colour.
    const nb = neighbors(topo.objects.countries.geometries as never);
    const assigned: number[] = [];
    this.countries.forEach((c, i) => {
      const used = new Set(nb[i].map((j) => assigned[j]).filter((x) => x !== undefined));
      let k = (i * 7) % PALETTE.length;
      for (let t = 0; t < PALETTE.length && used.has(k); t++) k = (k + 1) % PALETTE.length;
      assigned[i] = k;
      this.colors.set(c, PALETTE[k]);
    });

    this.canvas = document.createElement('canvas');
    this.canvas.width = 4096;
    this.canvas.height = 2048;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    this.draw();

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uWrap: { value: 0 },
        uMerc: { value: 0 },
        uLonOffset: { value: 0 },
        uNight: { value: 0 },
        uSunGeo: { value: new THREE.Vector3(1, 0, 0) },
        uMercMax: { value: MERC_MAX_LAT },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(buildGrid(360, 180), this.material);
    mesh.frustumCulled = false;
    this.group.add(mesh);

    this.atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.07, 96, 64),
      new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#6fb7ff') } },
        vertexShader: ATMO_VERT,
        fragmentShader: ATMO_FRAG,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.group.add(this.atmosphere);
  }

  setHome(lat: number, lon: number) {
    this.home = { lat, lon };
    this.draw();
  }

  setTissot(on: boolean) {
    this.tissot = on;
    this.draw();
  }
  get tissotOn() {
    return this.tissot;
  }

  select(c: Country | null) {
    this.selected = c;
    this.draw();
  }

  setSunGeo(lonDeg: number, latDeg: number) {
    const lo = (lonDeg * Math.PI) / 180;
    const la = (latDeg * Math.PI) / 180;
    (this.material.uniforms.uSunGeo.value as THREE.Vector3).set(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la));
  }

  update() {
    const u = this.material.uniforms;
    u.uWrap.value = this.state.wrap;
    u.uMerc.value = this.state.merc * (1 - Math.min(1, this.state.wrap * 2));
    u.uLonOffset.value = this.state.lonOffset;
    u.uNight.value = this.state.night;
    const sph = THREE.MathUtils.smoothstep(this.state.wrap, 0.6, 1);
    (this.atmosphere.material as THREE.ShaderMaterial).uniforms.uOpacity.value = sph;
    this.atmosphere.visible = sph > 0.01;
  }

  /** Converts a screen ray into geographic (lon, lat) in degrees, for the flat map or the full globe. */
  pick(ray: THREE.Ray): { lon: number; lat: number } | null {
    const local = ray.clone().applyMatrix4(this.group.matrixWorld.clone().invert());
    let dispLon: number, lat: number;
    if (this.state.wrap < 0.02) {
      const hit = local.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
      if (!hit) return null;
      dispLon = hit.x / R;
      const y = hit.y / R;
      const merc = this.state.merc;
      if (merc > 0.5) lat = 2 * Math.atan(Math.exp(y)) - Math.PI / 2;
      else lat = y;
      if (Math.abs(dispLon) > Math.PI || Math.abs(lat) > Math.PI / 2) return null;
    } else if (this.state.wrap > 0.98) {
      const hit = local.intersectSphere(new THREE.Sphere(new THREE.Vector3(), R), new THREE.Vector3());
      if (!hit) return null;
      lat = Math.asin(THREE.MathUtils.clamp(hit.y / R, -1, 1));
      dispLon = Math.atan2(hit.x, hit.z);
    } else return null;
    let lon = dispLon - this.state.lonOffset;
    lon = Math.atan2(Math.sin(lon), Math.cos(lon));
    return { lon: THREE.MathUtils.radToDeg(lon), lat: THREE.MathUtils.radToDeg(lat) };
  }

  countryAt(lon: number, lat: number): Country | null {
    for (const c of this.countries) if (geoContains(c, [lon, lat])) return c;
    return null;
  }

  /** Display position (scene units, local to group) of a geographic point on the current shape. */
  displayPoint(lonDeg: number, latDeg: number, lift = 0): THREE.Vector3 {
    const lon = THREE.MathUtils.degToRad(lonDeg) + this.state.lonOffset;
    const dl = Math.atan2(Math.sin(lon), Math.cos(lon));
    const lat = THREE.MathUtils.degToRad(latDeg);
    const w = this.state.wrap;
    if (w > 0.98) {
      const r = R + lift;
      return new THREE.Vector3(r * Math.cos(lat) * Math.sin(dl), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(dl));
    }
    const m = this.state.merc;
    const yl = Math.max(-MERC_MAX_LAT, Math.min(MERC_MAX_LAT, lat));
    const y = lat * (1 - m) + Math.log(Math.tan(Math.PI / 4 + yl / 2)) * m;
    return new THREE.Vector3(dl * R, y * R, lift);
  }

  private draw() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ctx = this.canvas.getContext('2d')!;
    const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]).precision(0.1);
    const path = geoPath(proj, ctx);

    // Ocean: deep in the middle, lighter towards the poles.
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#bfe3f5');
    g.addColorStop(0.18, '#5fb4dc');
    g.addColorStop(0.5, '#2f86c4');
    g.addColorStop(0.82, '#5fb4dc');
    g.addColorStop(1, '#e6f4fb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Graticule.
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Equator.
    ctx.beginPath();
    ctx.setLineDash([18, 14]);
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);

    // Countries.
    for (const c of this.countries) {
      ctx.beginPath();
      path(c);
      const isAntarctica = c.properties?.name === 'Antarctica';
      ctx.fillStyle = c === this.selected ? '#ffef5a' : isAntarctica ? '#f4f8fb' : this.colors.get(c)!;
      ctx.fill();
      ctx.lineWidth = c === this.selected ? 7 : 2;
      ctx.strokeStyle = c === this.selected ? '#c2410c' : 'rgba(255,255,255,0.85)';
      ctx.stroke();
    }

    // Tissot indicatrices: real circles of equal size (radius 6°) on the sphere.
    if (this.tissot) {
      for (let lat = -75; lat <= 75; lat += 25) {
        for (let lon = -165; lon <= 165; lon += 30) {
          ctx.beginPath();
          path(geoCircle().center([lon, lat]).radius(6).precision(2)());
          ctx.fillStyle = 'rgba(255,120,20,0.62)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.stroke();
        }
      }
    }

    // Home marker.
    const [hx, hy] = proj([this.home.lon, this.home.lat])!;
    ctx.beginPath();
    ctx.arc(hx, hy, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#e63946';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff';
    ctx.stroke();

    this.texture.needsUpdate = true;
  }
}

function buildGrid(nx: number, ny: number): THREE.BufferGeometry {
  const lonlat: number[] = [];
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= ny; j++) {
    const lat = -Math.PI / 2 + (j / ny) * Math.PI;
    for (let i = 0; i <= nx; i++) {
      const lon = -Math.PI + (i / nx) * 2 * Math.PI;
      lonlat.push(lon, lat);
      pos.push(lon, lat, 0);
    }
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aLonLat', new THREE.Float32BufferAttribute(lonlat, 2));
  geo.setIndex(idx);
  return geo;
}

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aLonLat;
uniform float uWrap;
uniform float uMerc;
uniform float uMercMax;
varying vec2 vLonLat;
varying vec3 vNormalV;
void main() {
  float lon = aLonLat.x;
  float lat = aLonLat.y;
  float latC = clamp(lat, -uMercMax, uMercMax);
  float yMerc = log(tan(PI * 0.25 + latC * 0.5));
  float yFlat = mix(lat, yMerc, uMerc);

  // Stage 1: bend the sheet into a cylinder. Stage 2: pinch the cylinder into a sphere.
  float s1 = smoothstep(0.0, 0.55, uWrap);
  float s2 = smoothstep(0.45, 1.0, uWrap);
  vec3 p;
  vec3 n;
  if (s1 < 0.0005) {
    p = vec3(lon, yFlat, 0.0);
    n = vec3(0.0, 0.0, 1.0);
  } else {
    float th = lon * s1;
    float rc = 1.0 / s1;
    p = vec3(rc * sin(th), yFlat, rc * cos(th) - rc + s1);
    n = vec3(sin(th), 0.0, cos(th));
  }
  vec3 ps = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  p = mix(p, ps, s2);
  n = normalize(mix(n, ps, s2));

  vLonLat = vec2(lon, lat);
  vNormalV = normalize(normalMatrix * n);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform float uLonOffset;
uniform float uNight;
uniform vec3 uSunGeo;
varying vec2 vLonLat;
varying vec3 vNormalV;
void main() {
  #include <logdepthbuf_fragment>
  float lon = vLonLat.x - uLonOffset;
  float lat = vLonLat.y;
  vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
  vec3 col = texture2D(uMap, uv).rgb;

  // Soft studio light so the shape reads in 3D even without the Sun.
  vec3 nv = normalize(vNormalV) * (gl_FrontFacing ? 1.0 : -1.0);
  float studio = 0.72 + 0.28 * max(dot(nv, normalize(vec3(-0.4, 0.5, 0.8))), 0.0);
  if (!gl_FrontFacing) studio *= 0.6;
  vec3 lit = col * studio;

  // Real day/night, computed in geographic space so it works on the flat map too.
  vec3 g = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
  float d = dot(g, uSunGeo);
  float day = smoothstep(-0.10, 0.10, d);
  vec3 nightCol = col * 0.09 + vec3(0.01, 0.02, 0.07);
  float twilight = exp(-d * d * 120.0) * 0.35;
  vec3 dn = mix(nightCol, col * (0.85 + 0.25 * max(d, 0.0)), day) + vec3(1.0, 0.45, 0.2) * twilight * 0.25;
  vec3 outc = mix(lit, dn, uNight);

  gl_FragColor = vec4(outc, 1.0);
  #include <colorspace_fragment>
}
`;

const ATMO_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`;
const ATMO_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uOpacity;
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vV;
void main() {
  #include <logdepthbuf_fragment>
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
  gl_FragColor = vec4(uColor * f * 1.4 * uOpacity, 1.0);
}
`;
