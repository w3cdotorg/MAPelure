import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import countries from 'i18n-iso-countries';
import frLocale from 'i18n-iso-countries/langs/fr.json';
import enLocale from 'i18n-iso-countries/langs/en.json';
import { geoContains } from 'd3-geo';

import { Earth } from './earth';
import { MoonSystem, SolarSystem, eqToScene } from './space';
import { Mascot } from './mascot';
import { gast, subSolar, sunRaDec, moonPhase } from './astro';
import { STRINGS, HOMES, fmt, type Lang, type StationId } from './i18n';
import { Tweens, easeInOut } from './tween';

countries.registerLocale(frLocale);
countries.registerLocale(enLocale);

const STATIONS: { id: StationId; icon: string }[] = [
  { id: 'map', icon: '🗺️' },
  { id: 'wrap', icon: '🍊' },
  { id: 'day', icon: '🌗' },
  { id: 'moon', icon: '🌙' },
  { id: 'sun', icon: '☀️' },
];

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ---------- persistent settings ----------
const store = {
  get lang(): Lang {
    const q = new URLSearchParams(location.search).get('lang');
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
  get voice() {
    return localStorage.getItem('mapelure.voice') !== 'off';
  },
  set voice(v: boolean) {
    localStorage.setItem('mapelure.voice', v ? 'on' : 'off');
  },
  get home() {
    return HOMES.find((h) => h.id === localStorage.getItem('mapelure.home')) ?? HOMES[0];
  },
  set home(h: (typeof HOMES)[number]) {
    localStorage.setItem('mapelure.home', h.id);
  },
};

let lang: Lang = store.lang;
const T = () => STRINGS[lang];

// ---------- three.js setup ----------
const canvas = $<HTMLCanvasElement>('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b1026');
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.0005, 2e5);
camera.position.set(0, 0, 7.4);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.rotateSpeed = 0.6;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.9, 0.6, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

scene.add(makeStars());

const earth = new Earth(renderer);
scene.add(earth.group);
const moonSys = new MoonSystem(earth.texture);
scene.add(moonSys.sky);
const labels = $('#labels');
const solar = new SolarSystem(earth.texture, labels);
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
  { icon: '⏸', key: 'speedPause', v: 0 },
  { icon: '▶', key: 'speedReal', v: 1 },
  { icon: '🐌', key: 'speedHour', v: 3600 },
  { icon: '🐇', key: 'speedDay', v: 86400 },
  { icon: '🚀', key: 'speedMonth', v: 86400 * 30 },
  { icon: '☄️', key: 'speedYear', v: 86400 * 365.25 },
];
let speed = 1;
let simMs = Date.now();
const simDate = () => new Date(simMs);

// ---------- app state ----------
let station = 0;
let viewRot = 0; // user rotation (radians)
let pitch = 0; // camera elevation on the globe
let following: string | null = null;
let started = false;
let counting = false;

// ---------- UI construction ----------
function buildStationButtons() {
  const wrap = $('#station-buttons');
  wrap.innerHTML = '';
  STATIONS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'station' + (i === station ? ' active' : '');
    b.innerHTML = `<span class="icon">${s.icon}</span><span class="name">${T().stations[s.id]}</span>`;
    b.onclick = () => goTo(i);
    wrap.appendChild(b);
  });
}

function buildSpeeds() {
  const el = $('#speeds');
  el.innerHTML = '';
  for (const s of SPEEDS) {
    const b = document.createElement('button');
    b.className = 'speed' + (s.v === speed ? ' active' : '');
    b.textContent = s.icon;
    b.title = T().ui[s.key];
    b.onclick = () => {
      speed = s.v;
      if (s.v >= 86400 * 30) mascot.say(T().lines.fast, { quick: true });
      buildSpeeds();
    };
    el.appendChild(b);
  }
  const now = document.createElement('button');
  now.className = 'speed now';
  now.textContent = '↺ ' + T().ui.now;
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
    on: () => earth.state.merc > 0.5,
    run: () => {
      const to = earth.state.merc > 0.5 ? 0 : 1;
      tweens.to(earth.state, { merc: to }, 1600);
      if (earth.state.wrap < 0.02) cameraFly(flatCamera(to), new THREE.Vector3(0, -0.15, 0), 1600);
      mascot.say(to ? t.lines.mercatorOn : t.lines.mercatorOff);
      setTimeout(renderActions, 50);
    },
  };
  switch (id) {
    case 'map':
      return [homeA, tissotA, mercA];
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
        homeA,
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
    b.innerHTML = `<span class="icon">${a.icon}</span><span class="name">${a.label}</span>`;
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
  $('#guide-body').innerHTML = `
    <h2>${g.title}</h2>
    <p>${g.idea}</p>
    <h3>🔢</h3><ul>${g.numbers.map((n) => `<li>${n}</li>`).join('')}</ul>
    <h3>💬</h3><ul>${g.ask.map((n) => `<li>${n}</li>`).join('')}</ul>
    <h3>⚠️</h3><p class="myth">${g.myth}</p>`;
}

function renderChrome() {
  const t = T();
  document.documentElement.lang = lang;
  $('#btn-lang').textContent = lang === 'fr' ? 'EN' : 'FR';
  $('#btn-lang').title = t.ui.lang;
  $('#btn-voice').textContent = store.voice ? '🔊' : '🔇';
  $('#btn-voice').title = t.ui.sound;
  $('#btn-mascot').classList.toggle('off', !store.mascot);
  $('#btn-mascot').title = t.ui.mascot;
  $('#btn-full').title = t.ui.fullscreen;
  $('#guide-label').textContent = t.ui.guide;
  $('#tagline').textContent = t.appTagline;
  $('#prev').title = t.ui.prev;
  $('#next').title = t.ui.next;
  $('#home-label').textContent = t.ui.homeSetting;
  $('#credits').textContent = t.ui.credits;
  const sel = $<HTMLSelectElement>('#home-select');
  sel.innerHTML = HOMES.map((h) => `<option value="${h.id}" ${h.id === store.home.id ? 'selected' : ''}>${h[lang]}</option>`).join('');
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
function inSpace(id: StationId) {
  return id === 'sun';
}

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
  const tan = Math.tan(THREE.MathUtils.degToRad(22.5));
  const halfH = merc > 0.5 ? 2.36 : Math.PI / 2; // half height of the flat map
  const fitH = (halfH + 0.75) / tan;
  const fitW = (Math.PI + 0.4) / (tan * camera.aspect);
  return new THREE.Vector3(0, -0.15, Math.max(fitH, fitW));
}

function globeCamera() {
  const d = 3.6;
  return new THREE.Vector3(0, Math.sin(pitch) * d, Math.cos(pitch) * d);
}

function updateWrapCamera() {
  const w = earth.state.wrap;
  const a = flatCamera();
  const b = globeCamera();
  camera.position.lerpVectors(a, b, THREE.MathUtils.smoothstep(w, 0.45, 1));
  controls.target.set(0, 0, 0);
}

function setWrap(to: number, speak: boolean, driveCamera = true) {
  const st = earth.state;
  tweens.to(st, { wrap: to }, 2600, easeInOut, driveCamera ? updateWrapCamera : undefined, () => renderActions());
  if (speak) mascot.say(to ? T().lines.wrapped : T().lines.unwrapped);
  renderActions();
}

function goTo(i: number, opts: { silent?: boolean } = {}) {
  if (i < 0 || i >= STATIONS.length) return;
  const prev = STATIONS[station].id;
  station = i;
  const id = STATIONS[i].id;
  history.replaceState(null, '', '#' + id);
  following = null;
  counting = false;
  moonSys.clearGhosts();
  $('#counter').classList.remove('show');
  earth.select(null);

  const swapSpace = inSpace(prev) !== inSpace(id);
  const apply = () => enterStation(id, prev);
  if (swapSpace) {
    $('#fade').classList.add('show');
    setTimeout(() => {
      apply();
      $('#fade').classList.remove('show');
    }, 450);
  } else apply();

  document.body.dataset.station = id;
  buildStationButtons();
  renderActions();
  renderGuide();
  if (!opts.silent && started) setTimeout(() => mascot.say(T().say[id]), swapSpace ? 600 : 200);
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
  controls.maxDistance = id === 'sun' ? 12000 : id === 'moon' ? 400 : 20;

  // Leaving the inertial Moon frame: keep the Earth where it is.
  if (prev === 'moon' && id !== 'moon') viewRot = earth.state.lonOffset;
  if (id === 'moon' && prev !== 'moon') viewRot = earth.state.lonOffset - gast(simDate());

  tweens.to(earth.state, { night: id === 'day' || id === 'moon' ? 1 : 0 }, 1200);

  switch (id) {
    case 'map':
      if (earth.state.wrap > 0) setWrap(0, false);
      cameraFly(flatCamera(), new THREE.Vector3(), 1600);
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
      const mp = moonSys.moon.getWorldPosition(new THREE.Vector3());
      const mid = mp.clone().multiplyScalar(0.5);
      const side = new THREE.Vector3().crossVectors(mp, new THREE.Vector3(0, 1, 0)).normalize();
      const pos = mid.clone().add(side.multiplyScalar(62)).add(new THREE.Vector3(0, 22, 0));
      cameraFly(pos, mid, 2400);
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
  return solar.trueScale > 0.5 ? new THREE.Vector3(0, 1900, 2900) : new THREE.Vector3(0, 290, 460);
}

function sunEq() {
  const s = sunRaDec(simDate());
  return eqToScene(s.ra, s.dec, 1);
}

const rotAnim = { r: 0 };
function goHome() {
  const h = store.home;
  const st = rotAnim;
  st.r = viewRot;
  let target = -THREE.MathUtils.degToRad(h.lon);
  // shortest way round
  target = st.r + Math.atan2(Math.sin(target - st.r), Math.cos(target - st.r));
  tweens.to(st, { r: target }, 1400, easeInOut, () => (viewRot = st.r));
  const c = earth.countryAt(h.lon, h.lat);
  if (c) {
    earth.select(c);
    mascot.say(fmt(T().lines.home, { name: countryName(c) }));
    confetti();
  }
}

function countryName(c: { id?: string | number; properties: { name: string } }) {
  const a2 = c.id != null ? countries.numericToAlpha2(String(c.id).padStart(3, '0')) : undefined;
  return (a2 && countries.getName(a2, lang)) || c.properties.name;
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
    if (ray.ray.intersectsSphere(new THREE.Sphere(moonSys.moon.getWorldPosition(new THREE.Vector3()), 0.6))) mascot.say(T().ui.moon + ' !');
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
  const h = store.home;
  if (geoContains(c, [h.lon, h.lat])) {
    mascot.say(fmt(T().lines.home, { name: countryName(c) }));
    confetti();
  } else mascot.say(fmt(T().lines.itIs, { name: countryName(c) }), { quick: true });
}

function visitBody(name: string) {
  const b = solar.body(name);
  const p = b.mesh.getWorldPosition(new THREE.Vector3());
  const r = solar.radius(b.name);
  const dir = camera.position.clone().sub(p).normalize();
  if (dir.lengthSq() < 0.5) dir.set(0, 0.3, 1).normalize();
  dir.y = Math.max(dir.y, 0.25);
  dir.normalize();
  const dist = Math.max(r * (b.name === 'Saturn' ? 9 : 5.5), 0.01);
  cameraFly(p.clone().add(dir.multiplyScalar(dist)), p, 2200);
  setTimeout(() => (following = name), 2250);
  const info = T().planets[name];
  mascot.say(info.say);
}

function toggleTrueScale() {
  const to = solar.trueScale > 0.5 ? 0 : 1;
  following = null;
  tweens.to(solar, { trueScale: to }, 3200, easeInOut, undefined, renderActions);
  cameraFly(to ? new THREE.Vector3(0, 1900, 2900) : new THREE.Vector3(0, 290, 460), new THREE.Vector3(), 3200);
  mascot.say(to ? T().lines.trueOn : T().lines.trueOff);
  setTimeout(renderActions, 50);
}

function countEarths() {
  if (counting) return;
  counting = true;
  moonSys.clearGhosts();
  speed = 0;
  buildSpeeds();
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
      if (store.voice && i % 5 === 0) mascot.say(String(i), { quick: true });
      setTimeout(step, 260);
    } else {
      counting = false;
      mascot.say(fmt(T().lines.countDone, { n }));
      confetti();
    }
  };
  step();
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
  mascot.say(T().say[STATIONS[station].id]);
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
$('#btn-full').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
};
$('#btn-guide').onclick = () => document.body.classList.toggle('guide-open');
$('#guide-close').onclick = () => document.body.classList.remove('guide-open');
$<HTMLSelectElement>('#home-select').onchange = (e) => {
  const h = HOMES.find((x) => x.id === (e.target as HTMLSelectElement).value)!;
  store.home = h;
  earth.setHome(h.lat, h.lon);
};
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
  started = true;
  $('#start').classList.add('gone');
  mascot.say(T().say[STATIONS[station].id]);
};
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') goTo(station + 1);
  if (e.key === 'ArrowLeft') goTo(station - 1);
  if (e.key === 'g') document.body.classList.toggle('guide-open');
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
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
  const name = (e.target as HTMLElement).dataset.body;
  if (name) visitBody(name);
});

// ---------- phase inset ----------
const phaseCanvas = $('#phase').querySelector('canvas')!;
function drawPhase(deg: number) {
  const ctx = phaseCanvas.getContext('2d')!;
  const s = phaseCanvas.width;
  const r = s * 0.42;
  ctx.clearRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#2a2f45';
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
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.restore();
  const names = T().phases;
  ($('#phase .phase-name') as HTMLElement).textContent = names[Math.round(deg / 45) % 8];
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

  // Earth lighting is always the real Sun position.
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
    placeLabel(earthLabel, new THREE.Vector3(0, 1.3, 0));
    placeLabel(moonLabel, moonSys.moon.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.6, 0)));
    drawPhase(moonPhase(date));
  }

  if (id === 'sun') {
    solar.update(date, (dt * speed) / 86400, now / 1000);
    if (following) {
      const b = solar.body(following);
      const p = b.mesh.getWorldPosition(new THREE.Vector3());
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
    weekday: 'short',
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

function makeStars() {
  const n = 7000;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(60000);
    pos.set([v.x, v.y, v.z], i * 3);
    const b = 0.35 + Math.pow(Math.random(), 4) * 0.9;
    c.setHSL(0.55 + (Math.random() - 0.5) * 0.25, 0.4, b * 0.75);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
}

// ---------- boot ----------
mascot.voice = store.voice;
mascot.setEnabled(store.mascot);
earth.setHome(store.home.lat, store.home.lon);
solar.buildOrbits(simDate());
$('#start-pelu').innerHTML = document.querySelector('.pelu')!.innerHTML;
const hash = location.hash.slice(1) as StationId;
const startIdx = Math.max(0, STATIONS.findIndex((s) => s.id === hash));
renderChrome();
goTo(startIdx, { silent: true });
if (new URLSearchParams(location.search).has('skip')) $('#play').click();
requestAnimationFrame(frame);
