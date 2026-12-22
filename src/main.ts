import '@fontsource-variable/fredoka';
import '@fontsource-variable/inter';
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { geoContains } from 'd3-geo';

import { Earth } from './earth';
import { MoonSystem, SolarSystem, eqToScene } from './space';
import { Mascot } from './mascot';
import { gast, subSolar, sunRaDec, moonPhase } from './astro';
import { STRINGS, fmt, type Lang, type StationId } from './i18n';
import { Homes, featureSpoken, countrySpoken, type Home } from './countries';
import { Tweens, easeInOut } from './tween';
import { ICON } from './icons';

const STATIONS: { id: StationId; icon: string }[] = [
  { id: 'map', icon: '🗺️' },
  { id: 'wrap', icon: '🍊' },
  { id: 'day', icon: '🌍' },
  { id: 'moon', icon: '🌙' },
  { id: 'sun', icon: '☀️' },
];

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const params = new URLSearchParams(location.search);
const OG = params.has('og');
if (OG) document.body.classList.add('og-mode');

// ---------- persistent settings ----------
const store = {
  get lang(): Lang {
    const q = params.get('lang');
    if (q === 'fr' || q === 'en') return q;
    const s = localStorage.getItem('mapelure.lang');
    if (s === 'fr' || s === 'en') return s;
    return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  },
  set lang(v: Lang) {
    localStorage.setItem('mapelure.lang', v);
  },
  get mascot() {
    return localStorage.getItem('mapelure.mascot') !== 'off';
  },
  set mascot(v: boolean) {
    localStorage.setItem('mapelure.mascot', v ? 'on' : 'off');
  },
  get bubbles() {
    return localStorage.getItem('mapelure.bubbles') !== 'off';
  },
  set bubbles(v: boolean) {
    localStorage.setItem('mapelure.bubbles', v ? 'on' : 'off');
  },
  get voice() {
    return localStorage.getItem('mapelure.voice') !== 'off';
  },
  set voice(v: boolean) {
    localStorage.setItem('mapelure.voice', v ? 'on' : 'off');
  },
};

let lang: Lang = store.lang;
const T = () => STRINGS[lang];

// ---------- loading ----------
const manager = new THREE.LoadingManager();
const loader = new THREE.TextureLoader(manager);
const TEX = (name: string) => loader.load(import.meta.env.BASE_URL + 'textures/' + name);
let loaded = false;
const ring = document.getElementById('ring-fg') as unknown as SVGCircleElement;
const RING_LEN = 2 * Math.PI * 56;
ring.style.strokeDasharray = `${RING_LEN}`;
ring.style.strokeDashoffset = `${RING_LEN}`;
manager.onProgress = (_u, done, total) => (ring.style.strokeDashoffset = `${RING_LEN * (1 - done / total)}`);
manager.onLoad = () => {
  loaded = true;
  $<HTMLButtonElement>('#play').disabled = false;
  document.body.classList.add('loaded');
  if (params.has('skip') || OG) $('#play').click();
};

// ---------- three.js setup ----------
const canvas = $<HTMLCanvasElement>('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: OG });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;

const scene = new THREE.Scene();
const sky = TEX('milky_way.jpg');
sky.mapping = THREE.EquirectangularReflectionMapping;
sky.colorSpace = THREE.SRGBColorSpace;
scene.background = sky;
scene.backgroundIntensity = 0.8;
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.0005, 2e5);
camera.position.set(0, 0, 7.4);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.rotateSpeed = 0.6;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.85, 0.6, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const earthDay = TEX('earth_day.jpg');
const earth = new Earth(renderer, { day: earthDay, night: TEX('earth_night.jpg'), brc: TEX('earth_brc.jpg') });
scene.add(earth.group);
// Home: the country picked on the start screen (?home=be in the URL, then the saved choice, then a guess).
const homes = new Homes(earth.countries);
let home: Home = homes.get(homes.parse(params.get('home')) ?? homes.parse(localStorage.getItem('mapelure.home')) ?? homes.guess());
function setHome(code: string) {
  home = homes.get(code);
  localStorage.setItem('mapelure.home', home.code);
  earth.setHome(home.lat, home.lon);
  for (const sel of document.querySelectorAll<HTMLSelectElement>('.home-select')) sel.value = home.code;
}
/** The home country as Pélu says it: "la France", "the Netherlands". */
function homeSpoken() {
  const c = earth.countryAt(home.lon, home.lat);
  return c ? featureSpoken(c, lang) : countrySpoken(home.code, lang);
}
/** The line Pélu says when a station opens. */
const stationLine = (id: StationId) => fmt(T().say[id], { home: homeSpoken().text });

const moonSys = new MoonSystem(earthDay, TEX('moon.jpg'));
scene.add(moonSys.sky);
const labels = $('#labels');
const planetTex: Record<string, THREE.Texture> = {
  sun: TEX('sun.jpg'),
  mercury: TEX('mercury.jpg'),
  venus: TEX('venus.jpg'),
  earth: earthDay,
  mars: TEX('mars.jpg'),
  jupiter: TEX('jupiter.jpg'),
  saturn: TEX('saturn.jpg'),
  saturn_ring: TEX('saturn_ring.png'),
  uranus: TEX('uranus.jpg'),
  neptune: TEX('neptune.jpg'),
};
const solar = new SolarSystem(planetTex, labels);
scene.add(solar.group);

const earthLabel = document.createElement('div');
earthLabel.className = 'label';
const moonLabel = document.createElement('div');
moonLabel.className = 'label';
labels.append(earthLabel, moonLabel);

const mascot = new Mascot(document.body);
const tweens = new Tweens();

// ---------- simulated time ----------
const SPEEDS = [
  { icon: ICON.pause, key: 'speedPause', v: 0 },
  { icon: ICON.play, key: 'speedReal', v: 1 },
  { icon: '🐌', key: 'speedHour', v: 3600 },
  { icon: '🐇', key: 'speedDay', v: 86400 },
  { icon: '🚀', key: 'speedMonth', v: 86400 * 30 },
  { icon: '☄️', key: 'speedYear', v: 86400 * 365.25 },
];
let speed = 1;
let simMs = Date.now();
const simDate = () => new Date(simMs);

// ---------- a11y helper ----------
function name(el: Element, text: string) {
  el.setAttribute('aria-label', text);
  (el as HTMLElement).title = text;
}

// ---------- app state ----------
let station = 0;
let viewRot = 0; // user rotation (radians)
let pitch = 0.25; // camera elevation on the globe
let following: string | null = null;
let started = false;
let counting = false;
let photoChoice = 0; // drawn (0) or photo (1) on the map stations

// ---------- safe area: keep the 3D subject away from the UI ----------
function safe() {
  if (OG) return { top: 0, bottom: 0, frac: 0.82 };
  let top = document.querySelector('.top')!.getBoundingClientRect().bottom + 12;
  const tb = $('#timebar').getBoundingClientRect();
  if (tb.height > 0) top = Math.max(top, tb.bottom + 12);
  const bottom = window.innerHeight - document.querySelector('.dock')!.getBoundingClientRect().top + 12;
  const H = window.innerHeight;
  return { top, bottom, frac: Math.max(0.35, (H - top - bottom) / H) };
}
function applyViewOffset() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  if (OG) {
    camera.setViewOffset(W, H, -W * 0.22, 0, W, H);
    return;
  }
  const s = safe();
  camera.setViewOffset(W, H, 0, (s.bottom - s.top) / 2, W, H);
}
const TAN = Math.tan(THREE.MathUtils.degToRad(22.5));

// ---------- UI construction ----------
function buildStationButtons() {
  const wrap = $('#station-buttons');
  wrap.innerHTML = '';
  STATIONS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'stop' + (i === station ? ' active' : '') + (i < station ? ' done' : '');
    b.innerHTML = `<span class="stop-icon" aria-hidden="true">${s.icon}</span><span class="stop-name">${T().stations[s.id]}</span>`;
    name(b, `${i + 1}. ${T().stations[s.id]}`);
    if (i === station) b.setAttribute('aria-current', 'step');
    b.onclick = () => goTo(i);
    wrap.appendChild(b);
  });
  $('#crumb-num').textContent = `${station + 1}/${STATIONS.length}`;
  $('#crumb-name').textContent = T().stations[STATIONS[station].id];
}

function buildSpeeds() {
  const el = $('#speeds');
  el.innerHTML = '';
  for (const s of SPEEDS) {
    const b = document.createElement('button');
    b.className = 'speed' + (s.v === speed ? ' active' : '');
    b.innerHTML = s.icon;
    name(b, T().ui[s.key]);
    b.setAttribute('aria-pressed', String(s.v === speed));
    b.onclick = () => {
      speed = s.v;
      if (s.v >= 86400 * 30) mascot.say(T().lines.fast, { quick: true });
      buildSpeeds();
    };
    el.appendChild(b);
  }
  const now = document.createElement('button');
  now.className = 'speed now';
  now.innerHTML = ICON.reset;
  name(now, T().ui.now);
  now.onclick = () => {
    simMs = Date.now();
    speed = 1;
    if (STATIONS[station].id === 'moon') moonSys.rebuildOrbit(simDate());
    buildSpeeds();
  };
  el.appendChild(now);
}

interface Action {
  icon: string;
  label: string;
  on?: () => boolean;
  run: () => void;
  big?: boolean;
}

function actionsFor(id: StationId): Action[] {
  const t = T();
  const homeA: Action = { icon: '🏠', label: t.ui.home, run: goHome };
  const tissotA: Action = {
    icon: '🟠',
    label: t.ui.tissot,
    on: () => earth.tissotOn,
    run: () => {
      earth.setTissot(!earth.tissotOn);
      if (earth.tissotOn) mascot.say(t.lines.tissotOn);
      renderActions();
    },
  };
  const mercA: Action = {
    icon: '📐',
    label: t.ui.mercator,
    on: () => earth.state.merc > 0.5 && earth.state.wrap < 0.5,
    run: () => {
      // On the globe there is no projection: the school map only exists flat, so unroll into it.
      if (earth.state.wrap > 0.02) {
        tweens.to(earth.state, { merc: 1 }, 1600);
        setWrap(0, false);
        mascot.say(t.lines.mercatorOn);
        setTimeout(renderActions, 50);
        return;
      }
      const to = earth.state.merc > 0.5 ? 0 : 1;
      tweens.to(earth.state, { merc: to }, 1600);
      if (earth.state.wrap < 0.02) cameraFly(flatCamera(to), new THREE.Vector3(), 1600);
      mascot.say(to ? t.lines.mercatorOn : t.lines.mercatorOff);
      setTimeout(renderActions, 50);
    },
  };
  const photoA: Action = {
    icon: photoChoice ? '🎨' : '🛰️',
    label: photoChoice ? t.ui.drawing : t.ui.photo,
    run: () => {
      photoChoice = photoChoice ? 0 : 1;
      tweens.to(earth.state, { photo: photoChoice }, 1200);
      mascot.say(photoChoice ? t.lines.photoOn : t.lines.photoOff);
      renderActions();
    },
  };
  switch (id) {
    case 'map':
      return [homeA, tissotA, mercA, photoA];
    case 'wrap':
      return [
        {
          icon: earth.state.wrap > 0.5 ? '📜' : '🌀',
          label: earth.state.wrap > 0.5 ? t.ui.unwrap : t.ui.wrap,
          big: true,
          run: () => setWrap(earth.state.wrap > 0.5 ? 0 : 1, true),
        },
        tissotA,
        mercA,
        photoA,
      ];
    case 'day':
      return [homeA];
    case 'moon':
      return [{ icon: '🔢', label: t.ui.count, big: true, run: countEarths }];
    case 'sun':
      return [
        {
          icon: '📏',
          label: solar.trueScale > 0.5 ? t.ui.readable : t.ui.trueScale,
          big: true,
          on: () => solar.trueScale > 0.5,
          run: toggleTrueScale,
        },
      ];
  }
}

function renderActions() {
  const el = $('#actions');
  el.innerHTML = '';
  for (const a of actionsFor(STATIONS[station].id)) {
    const b = document.createElement('button');
    b.className = 'action' + (a.big ? ' big' : '') + (a.on?.() ? ' on' : '');
    b.innerHTML = `<span class="action-icon" aria-hidden="true">${a.icon}</span><span class="action-name">${a.label}</span>`;
    b.title = a.label;
    if (a.on) b.setAttribute('aria-pressed', String(!!a.on()));
    b.onclick = () => {
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
      a.run();
    };
    el.appendChild(b);
  }
  if (STATIONS[station].id === 'wrap') {
    const r = document.createElement('input');
    r.type = 'range';
    r.min = '0';
    r.max = '1';
    r.step = '0.001';
    r.value = String(earth.state.wrap);
    r.className = 'wrap-slider';
    r.setAttribute('aria-label', T().ui.wrapSlider);
    r.oninput = () => {
      tweens.cancel(earth.state);
      earth.state.wrap = Number(r.value);
      updateWrapCamera();
    };
    r.onchange = () => renderActions();
    el.appendChild(r);
  }
}

function renderGuide() {
  const g = T().guide[STATIONS[station].id];
  const t = T().ui;
  $('#guide-body').innerHTML = `
    <div class="guide-kicker">${station + 1} / ${STATIONS.length}</div>
    <h2 id="guide-title">${g.title}</h2>
    <p>${g.idea}</p>
    <h3>${t.gNumbers}</h3><ul>${g.numbers.map((n) => `<li>${n}</li>`).join('')}</ul>
    <h3>${t.gAsk}</h3><ul>${g.ask.map((n) => `<li>${n}</li>`).join('')}</ul>
    <h3>${t.gMyth}</h3><p class="myth">${g.myth}</p>`;
}

function renderChrome() {
  const t = T();
  document.documentElement.lang = lang;
  $('#btn-lang').textContent = lang === 'fr' ? 'EN' : 'FR';
  name($('#btn-lang'), t.ui.lang);
  $('#btn-lang').setAttribute('lang', lang === 'fr' ? 'en' : 'fr');
  $('#btn-voice').innerHTML = store.voice ? ICON.volume : ICON.mute;
  name($('#btn-voice'), t.ui.sound);
  $('#btn-voice').setAttribute('aria-pressed', String(store.voice));
  $('#btn-mascot').innerHTML = ICON.smile;
  $('#btn-mascot').classList.toggle('off', !store.mascot);
  name($('#btn-mascot'), t.ui.mascot);
  $('#btn-mascot').setAttribute('aria-pressed', String(store.mascot));
  $('#btn-full').innerHTML = ICON.expand;
  name($('#btn-full'), t.ui.fullscreen);
  $('#btn-full').hidden = !document.fullscreenEnabled; // e.g. iPhone Safari has no Fullscreen API
  $('#btn-bubble').innerHTML = store.bubbles ? ICON.bubble : ICON.bubbleOff;
  $('#btn-bubble').classList.toggle('off', !store.bubbles);
  name($('#btn-bubble'), t.ui.bubbles);
  $('#btn-bubble').setAttribute('aria-pressed', String(store.bubbles));
  $('#btn-guide').innerHTML = `${ICON.book}<span>${t.ui.guide}</span>`;
  name($('#btn-guide'), t.ui.guide);
  name($('#guide-close'), t.ui.close);
  name($('#play'), t.ui.play);
  name(mascot.pelu, t.ui.peluAgain);
  $('#journey').setAttribute('aria-label', t.ui.stationsNav);
  $('#timebar').setAttribute('aria-label', t.ui.timeNav);
  $('#scene').setAttribute('aria-label', fmt(t.ui.scene, { name: t.stations[STATIONS[station].id] }));
  $('#guide-close').innerHTML = ICON.close;
  $('#prev').innerHTML = ICON.left;
  $('#next').innerHTML = ICON.right;
  $('#tagline').textContent = t.appTagline;
  name($('#prev'), t.ui.prev);
  name($('#next'), t.ui.next);
  $('.play-icon').innerHTML = ICON.play;
  $('#home-label').textContent = t.ui.homeSetting;
  $('#start-home-label').textContent = t.ui.homeShort;
  $('#start-home').setAttribute('aria-label', t.ui.homeSetting);
  $('#credits').textContent = t.ui.credits;
  const options = homes
    .list(lang)
    .map((h) => `<option value="${h.code}">${h.name}</option>`)
    .join('');
  for (const sel of document.querySelectorAll<HTMLSelectElement>('.home-select')) {
    sel.innerHTML = options;
    sel.value = home.code;
  }
  earthLabel.textContent = t.ui.earth;
  moonLabel.textContent = t.ui.moon;
  for (const b of solar.bodies) b.label.textContent = t.planets[b.name].name.replace(/^(le |la |the )/i, '').replace(/^./, (c) => c.toUpperCase());
  mascot.lang = lang;
  buildStationButtons();
  buildSpeeds();
  renderActions();
  renderGuide();
}

// ---------- station logic ----------
function cameraFly(pos: THREE.Vector3, target: THREE.Vector3, ms = 1800) {
  const p0 = camera.position.clone();
  const t0 = controls.target.clone();
  const st = { k: 0 };
  tweens.to(st, { k: 1 }, ms, easeInOut, () => {
    camera.position.lerpVectors(p0, pos, st.k);
    controls.target.lerpVectors(t0, target, st.k);
  });
}

function flatCamera(merc = earth.state.merc) {
  const { frac } = safe();
  const halfH = merc > 0.5 ? 2.36 : Math.PI / 2;
  const fitH = (halfH * 1.08) / (TAN * frac);
  const fitW = (Math.PI * 1.12) / (TAN * camera.aspect);
  return new THREE.Vector3(0, 0, Math.max(fitH, fitW));
}

function globeCamera() {
  const d = 1.22 / (TAN * safe().frac);
  return new THREE.Vector3(0, Math.sin(pitch) * d, Math.cos(pitch) * d);
}

function updateWrapCamera() {
  const w = earth.state.wrap;
  camera.position.lerpVectors(flatCamera(), globeCamera(), THREE.MathUtils.smoothstep(w, 0.45, 1));
  controls.target.set(0, 0, 0);
}

function setWrap(to: number, speak: boolean, driveCamera = true) {
  tweens.to(earth.state, { wrap: to }, 2600, easeInOut, driveCamera ? updateWrapCamera : undefined, () => renderActions());
  if (speak) mascot.say(to ? T().lines.wrapped : T().lines.unwrapped);
  renderActions();
}

/** Camera that shows the whole Earth–Moon line, side-on, inside the free area. */
function moonCamera() {
  const mp = moonSys.moon.getWorldPosition(new THREE.Vector3());
  const mid = mp.clone().multiplyScalar(0.5);
  const side = new THREE.Vector3().crossVectors(mp, new THREE.Vector3(0, 1, 0)).normalize();
  const halfL = mp.length() / 2 + 3;
  const d = Math.max(halfL / (TAN * camera.aspect * 0.78), halfL / (TAN * safe().frac));
  const dir = side.multiplyScalar(Math.cos(0.35)).add(new THREE.Vector3(0, Math.sin(0.35), 0)).normalize();
  return { pos: mid.clone().add(dir.multiplyScalar(d)), target: mid };
}

function goTo(i: number, opts: { silent?: boolean } = {}) {
  if (i < 0 || i >= STATIONS.length) return;
  const prev = STATIONS[station].id;
  station = i;
  const id = STATIONS[i].id;
  if (!OG) history.replaceState(null, '', location.search + '#' + id);
  following = null;
  counting = false;
  moonSys.clearGhosts();
  $('#counter').classList.remove('show');
  earth.select(null);

  const swapSpace = (prev === 'sun') !== (id === 'sun');
  const apply = () => enterStation(id, prev);
  if (swapSpace) {
    $('#fade').classList.add('show');
    setTimeout(() => {
      apply();
      $('#fade').classList.remove('show');
    }, 450);
  } else apply();

  document.body.dataset.station = id;
  $('#scene').setAttribute('aria-label', fmt(T().ui.scene, { name: T().stations[id] }));
  $<HTMLButtonElement>('#prev').disabled = i === 0;
  $<HTMLButtonElement>('#next').disabled = i === STATIONS.length - 1;
  buildStationButtons();
  renderActions();
  renderGuide();
  requestAnimationFrame(applyViewOffset);
  if (!opts.silent && started) setTimeout(() => mascot.say(stationLine(id)), swapSpace ? 600 : 200);
}

function enterStation(id: StationId, prev: StationId) {
  earth.group.visible = id !== 'sun';
  moonSys.sky.visible = id === 'moon';
  solar.group.visible = id === 'sun';
  for (const b of solar.bodies) b.label.style.display = id === 'sun' ? '' : 'none';
  earthLabel.style.display = moonLabel.style.display = id === 'moon' ? '' : 'none';

  const flatStation = id === 'map' || id === 'wrap';
  controls.enableRotate = !(flatStation || id === 'day');
  controls.minDistance = id === 'sun' ? 0.001 : 1.4;
  controls.maxDistance = id === 'sun' ? 12000 : id === 'moon' ? 600 : 30;

  if (prev === 'moon' && id !== 'moon') viewRot = earth.state.lonOffset;
  if (id === 'moon' && prev !== 'moon') viewRot = earth.state.lonOffset - gast(simDate());

  tweens.to(earth.state, { night: id === 'day' || id === 'moon' ? 1 : 0, photo: flatStation ? photoChoice : 1 }, 1400);

  switch (id) {
    case 'map':
      if (earth.state.wrap > 0) setWrap(0, false, false);
      cameraFly(flatCamera(), new THREE.Vector3(), 1800);
      break;
    case 'wrap':
      cameraFly(earth.state.wrap > 0.5 ? globeCamera() : flatCamera(), new THREE.Vector3(), 1400);
      break;
    case 'day':
      if (earth.state.wrap < 1) setWrap(1, false, false);
      cameraFly(globeCamera(), new THREE.Vector3(), 2000);
      break;
    case 'moon': {
      if (earth.state.wrap < 1) setWrap(1, false, false);
      moonSys.rebuildOrbit(simDate());
      moonSys.update(simDate(), sunEq());
      moonSys.sky.rotation.y = viewRot;
      moonSys.sky.updateMatrixWorld();
      const c = moonCamera();
      cameraFly(c.pos, c.target, 2600);
      break;
    }
    case 'sun':
      solar.update(simDate(), 0, 0);
      camera.position.set(0, 2600, 3800);
      controls.target.set(0, 0, 0);
      cameraFly(overviewCam(), new THREE.Vector3(), 2600);
      break;
  }
}

function overviewCam() {
  const f = 0.75 / safe().frac;
  return (solar.trueScale > 0.5 ? new THREE.Vector3(0, 1900, 2900) : new THREE.Vector3(0, 290, 460)).multiplyScalar(f);
}

function sunEq() {
  const s = sunRaDec(simDate());
  return eqToScene(s.ra, s.dec, 1);
}

const rotAnim = { r: 0 };
/** The "Home" button: turn the Earth to the home country and show it. */
function goHome() {
  rotAnim.r = viewRot;
  let target = -THREE.MathUtils.degToRad(home.lon);
  target = rotAnim.r + Math.atan2(Math.sin(target - rotAnim.r), Math.cos(target - rotAnim.r));
  tweens.to(rotAnim, { r: target }, 1400, easeInOut, () => (viewRot = rotAnim.r));
  earth.select(earth.countryAt(home.lon, home.lat));
  let line = fmt(T().lines.homeShow, { name: homeSpoken().text });
  if (STATIONS[station].id === 'day') line += ' ' + (isDayAt(home.lat, home.lon) ? T().lines.homeDay : T().lines.homeNight);
  mascot.say(line);
}

/** Is the Sun above the horizon at this place, at the simulated time? */
function isDayAt(lat: number, lon: number) {
  const ss = subSolar(simDate());
  const r = THREE.MathUtils.degToRad;
  return Math.sin(r(lat)) * Math.sin(r(ss.lat)) + Math.cos(r(lat)) * Math.cos(r(ss.lat)) * Math.cos(r(lon - ss.lon)) > 0;
}

let lastOceanTalk = 0;
function onTap(x: number, y: number) {
  const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const id = STATIONS[station].id;

  if (id === 'sun') {
    const hits = ray.intersectObjects(solar.bodies.map((b) => b.spin), false);
    if (hits.length) {
      const b = solar.bodies.find((bb) => bb.spin === hits[0].object);
      if (b) visitBody(b.name);
    }
    return;
  }
  if (id === 'moon') {
    if (ray.ray.intersectsSphere(new THREE.Sphere(moonSys.moon.getWorldPosition(new THREE.Vector3()), 1.2))) mascot.say(T().lines.moonTap);
    return;
  }
  const g = earth.pick(ray.ray);
  if (!g) return;
  const c = earth.countryAt(g.lon, g.lat);
  if (!c) {
    earth.select(null);
    if (performance.now() - lastOceanTalk > 6000) {
      lastOceanTalk = performance.now();
      mascot.say(T().lines.ocean);
    }
    return;
  }
  earth.select(c);
  const said = featureSpoken(c, lang);
  if (geoContains(c, [home.lon, home.lat])) {
    mascot.say(fmt(said.plural ? T().lines.homePl : T().lines.home, { name: said.text }));
    confetti();
  } else mascot.say(fmt(said.plural ? T().lines.itIsPl : T().lines.itIs, { name: said.text }), { quick: true });
}

function visitBody(name: string) {
  const b = solar.body(name);
  const p = b.mesh.getWorldPosition(new THREE.Vector3());
  const r = solar.radius(b.name);
  const dir = camera.position.clone().sub(p).normalize();
  dir.y = Math.max(dir.y, 0.25);
  dir.normalize();
  const dist = Math.max((r * (b.name === 'Saturn' ? 3.4 : 2.3)) / (TAN * safe().frac), 0.01);
  cameraFly(p.clone().add(dir.multiplyScalar(dist)), p, 2200);
  setTimeout(() => (following = name), 2250);
  mascot.say(T().planets[name].say);
}

function toggleTrueScale() {
  const to = solar.trueScale > 0.5 ? 0 : 1;
  following = null;
  tweens.to(solar, { trueScale: to }, 3200, easeInOut, undefined, renderActions);
  const f = 0.75 / safe().frac;
  cameraFly((to ? new THREE.Vector3(0, 1900, 2900) : new THREE.Vector3(0, 290, 460)).multiplyScalar(f), new THREE.Vector3(), 3200);
  mascot.say(to ? T().lines.trueOn : T().lines.trueOff);
  setTimeout(renderActions, 50);
}

function countEarths() {
  if (counting) return;
  counting = true;
  moonSys.clearGhosts();
  speed = 0;
  buildSpeeds();
  const c = moonCamera();
  cameraFly(c.pos, c.target, 900);
  const n = moonSys.ghostCount();
  const counter = $('#counter');
  counter.classList.add('show');
  let i = 0;
  const step = () => {
    if (!counting) return;
    i++;
    moonSys.addGhost(i);
    counter.textContent = String(i);
    counter.classList.remove('bump');
    void counter.offsetWidth;
    counter.classList.add('bump');
    if (i < n) {
      if (i % 5 === 0) mascot.say(String(i), { quick: true });
      setTimeout(step, 260);
    } else {
      counting = false;
      mascot.say(fmt(T().lines.countDone, { n }));
      confetti();
    }
  };
  setTimeout(step, 700);
}

function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span');
    s.textContent = ['⭐', '✨', '🍊', '🌍', '🌟'][i % 5];
    s.style.left = 50 + (Math.random() - 0.5) * 30 + '%';
    s.style.setProperty('--dx', (Math.random() - 0.5) * 80 + 'vw');
    s.style.setProperty('--dy', -30 - Math.random() * 50 + 'vh');
    s.style.animationDelay = Math.random() * 0.2 + 's';
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}

// ---------- pointer: drag to spin the Earth, tap to pick ----------
let down: { x: number; y: number; vr: number; pitch: number; moved: boolean } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, vr: viewRot, pitch, moved: false };
});
window.addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  if (Math.hypot(dx, dy) > 6) down.moved = true;
  const id = STATIONS[station].id;
  if (id === 'map' || id === 'wrap' || id === 'day') {
    tweens.cancel(rotAnim);
    viewRot = down.vr + dx * (earth.state.wrap > 0.5 ? 0.007 : 0.0045);
    if (earth.state.wrap > 0.98) {
      pitch = THREE.MathUtils.clamp(down.pitch + dy * 0.005, -1.1, 1.1);
      const d = camera.position.length();
      camera.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d);
    }
  }
});
window.addEventListener('pointerup', (e) => {
  if (down && !down.moved) onTap(e.clientX, e.clientY);
  if (down?.moved && following) following = null;
  down = null;
});

// ---------- buttons ----------
$('#prev').onclick = () => goTo(station - 1);
$('#next').onclick = () => goTo(station + 1);
$('#btn-lang').onclick = () => {
  lang = lang === 'fr' ? 'en' : 'fr';
  store.lang = lang;
  mascot.stop();
  renderChrome();
  mascot.say(stationLine(STATIONS[station].id));
};
$('#btn-voice').onclick = () => {
  store.voice = !store.voice;
  mascot.voice = store.voice;
  if (!store.voice) mascot.stop();
  renderChrome();
};
$('#btn-mascot').onclick = () => {
  store.mascot = !store.mascot;
  mascot.setEnabled(store.mascot);
  renderChrome();
};
$('#btn-bubble').onclick = () => {
  store.bubbles = !store.bubbles;
  mascot.showText = store.bubbles;
  if (!store.bubbles) mascot.hideText();
  renderChrome();
};
$('#btn-full').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
};
function setGuide(open: boolean) {
  document.body.classList.toggle('guide-open', open);
  $('#btn-guide').setAttribute('aria-expanded', String(open));
  $('#guide').toggleAttribute('inert', !open);
  if (open) $('#guide-close').focus();
  else if (document.activeElement && $('#guide').contains(document.activeElement)) $('#btn-guide').focus();
}
$('#btn-guide').onclick = () => setGuide(!document.body.classList.contains('guide-open'));
$('#guide-close').onclick = () => setGuide(false);
for (const sel of document.querySelectorAll<HTMLSelectElement>('.home-select')) sel.onchange = () => setHome(sel.value);
document.querySelectorAll<HTMLButtonElement>('.start-lang button').forEach((b) => {
  b.classList.toggle('active', b.dataset.lang === lang);
  b.onclick = () => {
    lang = b.dataset.lang as Lang;
    store.lang = lang;
    document.querySelectorAll('.start-lang button').forEach((x) => x.classList.toggle('active', x === b));
    renderChrome();
  };
});
$('#play').onclick = () => {
  if (!loaded) return;
  started = true;
  $('#start').classList.add('gone');
  $('#start').setAttribute('inert', '');
  if (!OG) mascot.say(stationLine(STATIONS[station].id));
};
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('guide-open')) return setGuide(false);
  const tgt = e.target as HTMLElement;
  if (tgt.closest('input, select, textarea, .guide') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowRight') goTo(station + 1);
  if (e.key === 'ArrowLeft') goTo(station - 1);
  if (e.key === 'g') setGuide(!document.body.classList.contains('guide-open'));
});
function onLayout() {
  document.documentElement.style.setProperty('--dock-h', `${Math.round(window.innerHeight - $('.dock').getBoundingClientRect().top)}px`);
}
new ResizeObserver(() => {
  onLayout();
  applyViewOffset();
  camera.updateProjectionMatrix();
}).observe($('.dock'));
window.addEventListener('resize', () => {
  onLayout();
  camera.aspect = window.innerWidth / window.innerHeight;
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  applyViewOffset();
  camera.updateProjectionMatrix();
});

// ---------- labels ----------
const tmp = new THREE.Vector3();
function placeLabel(el: HTMLElement, world: THREE.Vector3, offsetPx = 0) {
  tmp.copy(world).project(camera);
  const behind = tmp.z > 1;
  el.style.opacity = behind ? '0' : '1';
  el.style.transform = `translate(-50%, -100%) translate(${(tmp.x * 0.5 + 0.5) * window.innerWidth}px, ${(-tmp.y * 0.5 + 0.5) * window.innerHeight - offsetPx}px)`;
}
labels.addEventListener('click', (e) => {
  const body = (e.target as HTMLElement).dataset.body;
  if (body) visitBody(body);
});
labels.addEventListener('keydown', (e) => {
  const body = (e.target as HTMLElement).dataset.body;
  if (body && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    visitBody(body);
  }
});

// ---------- phase inset ----------
const phaseCanvas = $('#phase').querySelector('canvas')!;
let lastPhaseDraw = -1;
function drawPhase(deg: number) {
  if (Math.abs(deg - lastPhaseDraw) < 0.2) return;
  lastPhaseDraw = deg;
  const ctx = phaseCanvas.getContext('2d')!;
  const s = phaseCanvas.width;
  const r = s * 0.42;
  ctx.clearRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#262b42';
  ctx.fill();
  const waning = deg > 180;
  if (waning) ctx.scale(-1, 1);
  const a = THREE.MathUtils.degToRad(waning ? 360 - deg : deg);
  const k = Math.cos(a);
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
  ctx.fillStyle = '#f4f1e6';
  ctx.shadowColor = '#fff8d0';
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.restore();
  ($('#phase .phase-name') as HTMLElement).textContent = T().phases[Math.round(deg / 45) % 8];
}

// ---------- main loop ----------
let lastT = performance.now();
let lastOrbit = 0;
const prevFollow = new THREE.Vector3();
function frame(now: number) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  tweens.update(now);
  simMs += dt * speed * 1000;
  const date = simDate();
  const id = STATIONS[station].id;

  const ss = subSolar(date);
  earth.setSunGeo(ss.lon, ss.lat);
  earth.state.lonOffset = id === 'moon' ? gast(date) + viewRot : viewRot;
  earth.update();

  if (id === 'moon') {
    moonSys.sky.rotation.y = viewRot;
    moonSys.update(date, sunEq());
    moonSys.animateGhosts(now);
    if (speed > 3600 && now - lastOrbit > 2000) {
      moonSys.rebuildOrbit(date);
      lastOrbit = now;
    }
    placeLabel(earthLabel, new THREE.Vector3(0, 1.4, 0), 4);
    placeLabel(moonLabel, moonSys.moon.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0)), 4);
    drawPhase(moonPhase(date));
  }

  if (id === 'sun') {
    solar.update(date, (dt * speed) / 86400, now / 1000);
    if (following) {
      const p = solar.body(following).mesh.getWorldPosition(new THREE.Vector3());
      if (prevFollow.lengthSq() > 0) {
        const d = p.clone().sub(prevFollow);
        camera.position.add(d);
        controls.target.add(d);
      }
      prevFollow.copy(p);
    } else prevFollow.set(0, 0, 0);
    for (const b of solar.bodies) {
      const p = b.mesh.getWorldPosition(new THREE.Vector3());
      placeLabel(b.label, p.add(new THREE.Vector3(0, solar.radius(b.name) * 1.25, 0)), 6);
    }
  }

  $('#clock').textContent = date.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  controls.update();
  composer.render();
  requestAnimationFrame(frame);
}

// ---------- boot ----------
mascot.voice = store.voice;
mascot.showText = store.bubbles;
mascot.setEnabled(store.mascot && !OG);
earth.setHome(home.lat, home.lon);
solar.buildOrbits(simDate());
$('#start-pelu').innerHTML = document.querySelector('.pelu')!.innerHTML;
const hash = (OG ? 'day' : location.hash.slice(1)) as StationId;
const startIdx = Math.max(0, STATIONS.findIndex((s) => s.id === hash));
renderChrome();
applyViewOffset();
camera.updateProjectionMatrix();
goTo(startIdx, { silent: true });
if (OG) {
  viewRot = -0.35;
  pitch = 0.35;
}
requestAnimationFrame(frame);
