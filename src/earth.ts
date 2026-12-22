// The Earth that morphs: flat map (equirectangular or Mercator) → cylinder → globe.
// Every vertex knows its (lon, lat). The vertex shader computes its position
// for the current morph state, so the transition runs fully on the GPU.
// The texture is always sampled by geographic lon/lat, which means anything
// drawn on it (countries, circles) is distorted exactly like the map itself.

import * as THREE from 'three';
import { geoEquirectangular, geoPath, geoCircle, geoGraticule10, geoContains, geoArea, geoCentroid } from 'd3-geo';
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
  photo: number; // 0 drawn map → 1 real satellite imagery
}

export class Earth {
  readonly group = new THREE.Group();
  readonly countries: Country[];
  readonly state: EarthState = { wrap: 0, merc: 0, lonOffset: 0, night: 0, photo: 0 };
  private material: THREE.ShaderMaterial;
  private atmosphere: THREE.Sprite;
  private canvas: HTMLCanvasElement;
  private overlay: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture; // drawn map (ocean + countries)
  private overlayTex: THREE.CanvasTexture; // borders, selection, circles, home
  private proj = geoEquirectangular();
  private colors = new Map<Country, string>();
  private tissot = false;
  private selected: Country | null = null;
  private home: { lat: number; lon: number } = { lat: 48.8566, lon: 2.3522 };

  constructor(renderer: THREE.WebGLRenderer, photo: { day: THREE.Texture; night: THREE.Texture; brc: THREE.Texture }) {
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

    const aniso = renderer.capabilities.getMaxAnisotropy();
    const mk = (c: HTMLCanvasElement) => {
      c.width = 4096;
      c.height = 2048;
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      return t;
    };
    this.canvas = document.createElement('canvas');
    this.texture = mk(this.canvas);
    this.overlay = document.createElement('canvas');
    this.overlayTex = mk(this.overlay);
    this.proj = geoEquirectangular().scale(4096 / (2 * Math.PI)).translate([2048, 1024]).precision(0.1);
    for (const t of [photo.day, photo.night, photo.brc]) {
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = aniso;
    }
    photo.day.colorSpace = THREE.SRGBColorSpace;
    photo.night.colorSpace = THREE.SRGBColorSpace;
    this.drawBase();
    this.draw();

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uOverlay: { value: this.overlayTex },
        uDay: { value: photo.day },
        uNightTex: { value: photo.night },
        uBrc: { value: photo.brc },
        uPhoto: { value: 0 },
        uTime: { value: 0 },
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

    // Atmosphere halo: a camera-facing sprite with a soft radial ring just outside the globe.
    const halo = document.createElement('canvas');
    halo.width = halo.height = 512;
    const hc = halo.getContext('2d')!;
    const grd = hc.createRadialGradient(256, 256, 0, 256, 256, 256);
    const k = 1 / 1.25; // globe radius relative to sprite half-size
    grd.addColorStop(0, 'rgba(120,190,255,0)');
    grd.addColorStop(k * 0.9, 'rgba(120,190,255,0)');
    grd.addColorStop(k * 0.985, 'rgba(140,200,255,0.55)');
    grd.addColorStop(k * 1.02, 'rgba(110,180,255,0.35)');
    grd.addColorStop(k * 1.12, 'rgba(80,150,255,0.08)');
    grd.addColorStop(1, 'rgba(80,150,255,0)');
    hc.fillStyle = grd;
    hc.fillRect(0, 0, 512, 512);
    const haloTex = new THREE.CanvasTexture(halo);
    haloTex.colorSpace = THREE.SRGBColorSpace;
    this.atmosphere = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.atmosphere.scale.setScalar(R * 2.5);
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
    u.uPhoto.value = this.state.photo;
    u.uTime.value = performance.now() / 1000;
    const sph = THREE.MathUtils.smoothstep(this.state.wrap, 0.6, 1);
    this.atmosphere.material.opacity = sph;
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
    const m = this.state.merc * (1 - Math.min(1, w * 2));
    const yl = Math.max(-MERC_MAX_LAT, Math.min(MERC_MAX_LAT, lat));
    const y = lat * (1 - m) + Math.log(Math.tan(Math.PI / 4 + yl / 2)) * m;
    return new THREE.Vector3(dl * R, y * R, lift);
  }

  /** Ocean, graticule and coloured countries: drawn once. */
  private drawBase() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ctx = this.canvas.getContext('2d')!;
    const path = geoPath(this.proj, ctx);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#c9ecfb');
    g.addColorStop(0.16, '#5ab8e6');
    g.addColorStop(0.5, '#1f7fc9');
    g.addColorStop(0.84, '#5ab8e6');
    g.addColorStop(1, '#eef8fd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const c of this.countries) {
      ctx.beginPath();
      path(c);
      ctx.fillStyle = c.properties?.name === 'Antarctica' ? '#f4f8fb' : this.colors.get(c)!;
      ctx.fill();
    }
    this.texture.needsUpdate = true;
  }

  /** Transparent layer on top of both the drawn map and the photo: borders, selection, circles, home. */
  private draw() {
    const W = this.overlay.width;
    const H = this.overlay.height;
    const ctx = this.overlay.getContext('2d')!;
    const path = geoPath(this.proj, ctx);
    ctx.clearRect(0, 0, W, H);

    ctx.beginPath();
    ctx.setLineDash([18, 14]);
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    for (const c of this.countries) path(c);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.stroke();

    if (this.selected) {
      ctx.beginPath();
      path(this.selected);
      ctx.fillStyle = 'rgba(255,228,77,0.78)';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#ff7a00';
      ctx.stroke();
      // A small country is only a few pixels wide on the whole map: circle it so the child sees where it is.
      if (geoArea(this.selected) < 0.004) {
        ctx.beginPath();
        path(geoCircle().center(geoCentroid(this.selected)).radius(4).precision(2)());
        ctx.lineWidth = 16;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#ff7a00';
        ctx.stroke();
      }
    }

    // Tissot indicatrices: real circles of equal size (radius 6°) on the sphere.
    if (this.tissot) {
      for (let lat = -75; lat <= 75; lat += 25) {
        for (let lon = -165; lon <= 165; lon += 30) {
          ctx.beginPath();
          path(geoCircle().center([lon, lat]).radius(6).precision(2)());
          ctx.fillStyle = 'rgba(255,122,0,0.66)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(255,255,255,0.95)';
          ctx.stroke();
        }
      }
    }

    const [hx, hy] = this.proj([this.home.lon, this.home.lat])!;
    ctx.beginPath();
    ctx.arc(hx, hy, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#ff3b5c';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff';
    ctx.stroke();

    this.overlayTex.needsUpdate = true;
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
uniform sampler2D uOverlay;
uniform sampler2D uDay;
uniform sampler2D uNightTex;
uniform sampler2D uBrc;
uniform float uPhoto;
uniform float uTime;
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

  vec3 drawn = texture2D(uMap, uv).rgb;
  vec3 photo = texture2D(uDay, uv).rgb;
  vec3 col = mix(drawn, photo, uPhoto);
  // Clouds drift slowly eastwards.
  float cloud = texture2D(uBrc, uv - vec2(uTime * 0.0006, 0.0)).b * uPhoto;
  vec4 ov = texture2D(uOverlay, uv);
  col = mix(col, ov.rgb, ov.a * (1.0 - 0.45 * uPhoto));
  col = mix(col, vec3(1.0), cloud * 0.85);

  vec3 nv = normalize(vNormalV) * (gl_FrontFacing ? 1.0 : -1.0);
  float studio = 0.74 + 0.26 * max(dot(nv, normalize(vec3(-0.4, 0.5, 0.8))), 0.0);
  if (!gl_FrontFacing) studio *= 0.6;
  vec3 lit = col * studio;

  // Real day/night, computed in geographic space so it works on the flat map too.
  vec3 g = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
  float d = dot(g, uSunGeo);
  float day = smoothstep(-0.10, 0.10, d);
  vec3 lights = texture2D(uNightTex, uv).rgb * vec3(1.6, 1.25, 0.8) * (1.0 - cloud);
  vec3 nightCol = mix(col * 0.09 + vec3(0.01, 0.02, 0.07), col * 0.025 + lights * 1.4, uPhoto);
  float twilight = exp(-d * d * 120.0) * 0.35;
  vec3 dn = mix(nightCol, col * (0.85 + 0.25 * max(d, 0.0)), day) + vec3(1.0, 0.45, 0.2) * twilight * 0.25;
  vec3 outc = mix(lit, dn, uNight);

  gl_FragColor = vec4(outc, 1.0);
  #include <colorspace_fragment>
}
`;

