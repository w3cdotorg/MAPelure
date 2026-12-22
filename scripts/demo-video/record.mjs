#!/usr/bin/env node
// Records the MAPelure demo video: a scripted visit of the five steps, with Pélu's voice.
//
//   npm run build && npx vite preview --port 4173      (in the repo root, in another terminal)
//   cd scripts/demo-video && npm install
//   node record.mjs --lang fr        → out/mapelure-demo-fr.mp4
//   node record.mjs --lang en        → out/mapelure-demo-en.mp4
//
// How it works. The page runs on a fake clock that this script advances one video frame at a
// time, and each frame is a screenshot piped to ffmpeg. The video is therefore perfectly smooth
// whatever the speed of the machine, and identical from one run to the next. CSS animations do
// not follow the fake clock, so they are paused and moved by hand at every frame.
// The browser's speech synthesis cannot be recorded, so it is replaced by a stub that asks this
// script for the line: macOS `say` produces it with the voice the site picks on a Mac, and the
// lines are mixed under the picture at the end. Without `say` (Linux, Windows) the video is silent.
//
// Needs ffmpeg and ffprobe on the PATH. CHROME_EXE can point at a Chromium to use.

import { chromium } from 'playwright';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, dflt) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const LANG = arg('lang', 'fr');
const URL = arg('url', 'http://localhost:4173/');
const FPS = Number(arg('fps', 30));
const W = 1280;
const H = 720;
const SCALE = Number(arg('scale', 1.5)); // 1280×720 CSS pixels → 1920×1080 video
const CRF = arg('crf', '23');
const OUT_DIR = path.resolve(arg('out', path.join(HERE, 'out')));
const OUT = path.join(OUT_DIR, `mapelure-demo-${LANG}.mp4`);
const TMP = path.join(OUT_DIR, `tmp-${LANG}`);
const LIMIT = Number(arg('limit', 0)); // stop after N seconds (to try the beginning quickly)

// What changes between the French and the English take.
const TAKE = {
  fr: {
    locale: 'fr-FR',
    timezone: 'Europe/Brussels', // the site first guesses Belgium, then we pick France by hand
    start: '2026-12-22T10:30:00+01:00',
    home: 'FR',
    voice: 'Thomas', // what the site picks on a Mac set to French (France)
    taps: [
      [-52, -10], // Brazil
      [2.5, 46.6], // France: home
    ],
    small: [6.1, 49.75], // Luxembourg, touched through the magnifier
    planet: 'Saturn',
    url: 'w3cdotorg.github.io/MAPelure',
  },
  en: {
    locale: 'en-GB',
    timezone: 'Europe/London', // first guess: the United Kingdom, then we pick the United States
    start: '2026-12-22T10:30:00+00:00',
    home: 'US',
    voice: 'Samantha',
    taps: [
      [-52, -10], // Brazil
      [-99, 40], // the United States: home
      [12.5, 42.8], // Italy
    ],
    small: [6.1, 49.75], // Luxembourg, touched through the magnifier
    planet: 'Saturn',
    url: 'w3cdotorg.github.io/MAPelure',
  },
}[LANG];
if (!TAKE) throw new Error('--lang fr|en');

const HAS_SAY = spawnSync('say', ['-v', TAKE.voice, ''], { stdio: 'ignore' }).status === 0;
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

// ---------- speech: one wav per line, made on demand ----------
const lines = []; // { at (ms in the video), file, dur (ms), text }
function synth(text, rate, n) {
  const aiff = path.join(TMP, `line-${n}.aiff`);
  const wav = path.join(TMP, `line-${n}.wav`);
  if (!HAS_SAY) return { wav: null, dur: Math.max(900, text.length * 62) };
  execFileSync('say', ['-v', TAKE.voice, '-r', String(Math.round(172 * rate)), '-o', aiff, text]);
  // The site asks for a slightly higher voice (pitch 1.15): raise it a little, same duration.
  const P = 1.05;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-af', `aresample=48000,asetrate=${48000 * P},aresample=48000,atempo=${1 / P}`, '-ac', '1', wav]);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]).toString()) * 1000;
  return { wav, dur };
}

// ---------- browser ----------
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_EXE || undefined,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const ctx = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: SCALE,
  locale: TAKE.locale,
  timezoneId: TAKE.timezone,
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('[page error]', e.message));

let frame = 0;
const now = () => (frame * 1000) / FPS;
let pending = null;
await page.exposeFunction('__sayAudio', (text, rate) => {
  const at = now();
  pending = (async () => {
    const { wav, dur } = synth(text, rate, lines.length);
    lines.push({ at, wav, dur, text });
    console.log(`  ${(at / 1000).toFixed(1).padStart(6)} s  “${text}”  (${(dur / 1000).toFixed(1)} s)`);
    return dur;
  })();
  return pending;
});

await page.addInitScript(() => {
  // Speech synthesis stand-in: same events as the real one, sound made outside the browser.
  let cur = null;
  let count = 0;
  window.__speaking = () => !!cur;
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
      this.rate = 1;
    }
  };
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      getVoices: () => [],
      addEventListener() {},
      cancel() {
        cur = null;
      },
      speak(u) {
        const id = ++count;
        cur = id;
        u.onstart?.();
        window.__sayAudio(u.text, u.rate).then((ms) => {
          if (cur !== id) return;
          setTimeout(() => {
            if (cur !== id) return;
            cur = null;
            u.onend?.();
          }, ms);
        });
      },
    },
  });

  // CSS animations and transitions, driven by the fake clock (t in ms).
  const born = new WeakMap();
  const over = new WeakSet();
  window.__frame = (t, c) => {
    for (const a of document.getAnimations()) {
      if (over.has(a)) continue;
      if (!born.has(a)) born.set(a, t);
      const local = t - born.get(a);
      const end = a.effect?.getComputedTiming().endTime;
      try {
        if (Number.isFinite(end) && local >= end) {
          over.add(a);
          a.finish();
        } else {
          a.pause();
          a.currentTime = local;
        }
      } catch {
        over.add(a);
      }
    }
    // The pointer, drawn in the page since a screenshot has none.
    let el = document.getElementById('demo-cursor');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-cursor';
      el.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;will-change:transform';
      el.innerHTML =
        '<div id="demo-ring" style="position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;border:3px solid #ffb347;background:rgba(255,179,71,.25);opacity:0"></div>' +
        '<svg width="30" height="30" viewBox="0 0 24 24" style="position:absolute;left:-4px;top:-3px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))"><path d="M5 3l14 8.5-6.2 1.4L16 20l-3 1.3-3.2-7L5 18z" fill="#fff" stroke="#161a33" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      document.documentElement.appendChild(el);
    }
    el.style.transform = `translate(${c.x}px, ${c.y}px)`;
    el.style.opacity = c.show ? '1' : '0';
    const ring = document.getElementById('demo-ring');
    ring.style.opacity = String(c.ring > 0 ? 1 - c.ring : 0);
    ring.style.transform = `scale(${0.5 + c.ring * 1.1})`;
  };
});

await page.clock.install({ time: new Date(TAKE.start) });
await page.goto(`${URL}?lang=${LANG}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.classList.contains('loaded'), null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
// From here on, time only moves when we say so.
await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
const cdp = await ctx.newCDPSession(page);

// ---------- encoder ----------
const silent = path.join(TMP, 'picture.mp4');
const ff = spawn(
  'ffmpeg',
  ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF, '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=full:out_range=tv', '-movflags', '+faststart', silent],
  { stdio: ['pipe', 'inherit', 'inherit'] },
);

// ---------- one frame ----------
const cursor = { x: W + 40, y: H - 120, show: false, ring: 0 };
let ringStart = -1;
class Stop extends Error {}
async function tick() {
  if (pending) {
    await pending;
    pending = null;
    await page.evaluate(() => 0); // lets the page schedule the end of the line
  }
  await page.clock.runFor(1000 / FPS);
  cursor.ring = ringStart < 0 ? 0 : Math.min(1, (now() - ringStart) / 450);
  if (cursor.ring >= 1) ringStart = -1;
  await page.evaluate(([t, c]) => window.__frame(t, c), [now(), cursor]);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96, clip: { x: 0, y: 0, width: W, height: H, scale: SCALE } });
  if (!ff.stdin.write(Buffer.from(data, 'base64'))) await once(ff.stdin, 'drain');
  frame++;
  if (frame % (FPS * 10) === 0) console.log(`  … ${Math.round(now() / 1000)} s filmed`);
  if (LIMIT && now() >= LIMIT * 1000) throw new Stop();
}
const wait = async (ms) => {
  for (const end = now() + ms; now() < end; ) await tick();
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

async function moveTo(x, y, ms = 700) {
  const x0 = cursor.x;
  const y0 = cursor.y;
  const n = Math.max(1, Math.round((ms * FPS) / 1000));
  for (let i = 1; i <= n; i++) {
    const k = ease(i / n);
    cursor.x = x0 + (x - x0) * k;
    cursor.y = y0 + (y - y0) * k;
    await page.mouse.move(cursor.x, cursor.y);
    await tick();
  }
}
async function press(real = true) {
  ringStart = now();
  if (real) await page.mouse.down();
  await wait(90);
  if (real) await page.mouse.up();
}
async function centre(sel) {
  const b = await page.locator(sel).first().boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}
async function click(sel, ms = 700, after = 250) {
  const [x, y] = await centre(sel);
  await moveTo(x, y, ms);
  await wait(120);
  await press();
  await wait(after);
}
/** Lets Pélu finish its sentence (at most `max` ms), then a short breath. */
async function listen(max = 15000, breath = 350) {
  const speaking = async () => pending || (await page.evaluate(() => window.__speaking()));
  for (const end = now() + 1500; now() < end && !(await speaking()); ) await tick(); // the line starts a moment after the action
  for (const end = now() + max; now() < end && (await speaking()); ) await tick();
  await wait(breath);
}
/** Films until something is true in the page. */
async function until(test, max = 20000) {
  for (const end = now() + max; now() < end && !(await page.evaluate(test)); ) await tick();
}
/** Screen position of a place on the flat map (same maths as flatCamera() in main.ts). */
function onMap(lon, lat, zoom = 1, centre = [0, 0]) {
  return page.evaluate(
    ([lon, lat, zoom, centre]) => {
      const W = innerWidth;
      const H = innerHeight;
      const top = document.querySelector('.top').getBoundingClientRect().bottom + 12;
      const bottom = H - document.querySelector('.dock').getBoundingClientRect().top + 12;
      const frac = Math.max(0.35, (H - top - bottom) / H);
      const TAN = Math.tan(Math.PI / 8);
      const z = Math.max(((Math.PI / 2) * 1.08) / (TAN * frac), (Math.PI * 1.12) / (TAN * (W / H)));
      const px = (H / (2 * z * TAN)) * zoom;
      const rad = Math.PI / 180;
      return [W / 2 + (lon - centre[0]) * rad * px, H / 2 - (bottom - top) / 2 - (lat - centre[1]) * rad * px];
    },
    [lon, lat, zoom, centre],
  );
}
const action = (i) => `#actions .action:nth-of-type(${i})`;
const stop = (i) => `#station-buttons .stop:nth-of-type(${i})`;

// ---------- the visit ----------
async function visit() {
  // Start screen: choose our country, then go.
  await wait(1400);
  cursor.show = true;
  const [sx, sy] = await centre('#start-home');
  await moveTo(sx, sy, 900);
  await wait(150);
  await press(false); // a real click would open the system list, which a screenshot cannot show
  await page.selectOption('#start-home', TAKE.home);
  await wait(1300);
  await click('#play', 700, 0);

  // 1 · The map: touch countries, find home, a small country through the magnifier, the circles.
  await listen();
  for (const [lon, lat] of TAKE.taps) {
    const [x, y] = await onMap(lon, lat);
    await moveTo(x, y, 650);
    await press();
    await moveTo(x + 46, y + 40, 350); // step aside so the country shows
    await listen(6000, 250);
  }
  await click(action(2), 700, 0); // magnifier: it zooms on the country just touched
  await wait(1700);
  {
    const [x, y] = await onMap(...TAKE.small, 4, TAKE.taps.at(-1));
    await moveTo(x, y, 700);
    await press();
    await moveTo(x + 60, y + 50, 350);
    await listen(6000, 500);
  }
  await click(action(2), 600, 1300); // back to the whole map
  await click(action(3)); // circles
  await listen();

  // 2 · Roll the map up into a globe.
  await click(stop(2));
  await wait(3600); // the child presses before Pélu has finished
  await click(action(1), 600, 0);
  await wait(2800);
  await listen(6000, 100);
  const cx = W / 2;
  const cy = H * 0.42;
  await moveTo(cx + 150, cy, 600);
  await page.mouse.down();
  await moveTo(cx - 190, cy + 25, 1500);
  await page.mouse.up();
  await wait(500);
  await click(action(2), 600, 500); // circles off

  // 3 · Day and night: where is home, then let the hours run.
  await click(stop(3));
  await listen();
  await click(action(1));
  await listen();
  await click('#speeds .speed:nth-of-type(3)', 700, 0); // one hour per second
  await wait(4500);
  await click('#speeds .speed.now', 500, 300);

  // 4 · The Moon, true to scale: count the Earths.
  await click(stop(4));
  await listen();
  await click(action(1), 600, 0);
  await until(() => !!document.querySelector('.confetti')); // the count is over
  await listen(8000, 700);
  await click(action(2), 600, 0); // the Moon from close by
  await wait(2300);
  await listen(8000, 900);

  // 5 · The planets: visit one from the row of discs, come back, then the true scale.
  await click(stop(5));
  await listen();
  await click(`#planets .planet[data-body="${TAKE.planet}"]`, 800, 0);
  await wait(2400);
  await listen(8000, 700);
  await click(action(2), 600, 0); // see everything again
  await wait(2500);
  await click(action(1), 700, 0);
  await wait(3300);
  await listen(9000, 500);

  // End card: the start screen again, with the address.
  cursor.show = false;
  await page.evaluate((url) => {
    document.querySelector('#play').style.display = 'none';
    document.querySelector('.start-opts').style.display = 'none';
    document.querySelector('#tagline').textContent = url;
    document.querySelector('#tagline').style.cssText = 'color:#fff;font-size:26px;margin-top:10px';
    document.querySelector('#start').classList.remove('gone');
  }, TAKE.url);
  await wait(3200);
}

console.log(`Filming ${OUT} (${LANG}, ${W * SCALE}×${H * SCALE}, ${FPS} fps${HAS_SAY ? `, voice ${TAKE.voice}` : ', silent: no `say` here'})`);
const t0 = Date.now();
try {
  await visit();
} catch (e) {
  if (!(e instanceof Stop)) throw e;
}
ff.stdin.end();
await once(ff, 'close');
await browser.close();
const total = now() / 1000;
console.log(`Picture done: ${total.toFixed(1)} s of video in ${Math.round((Date.now() - t0) / 1000)} s.`);

// ---------- sound: each line at its moment, cut short if the next one interrupts it ----------
const spoken = lines.filter((l) => l.wav).sort((a, b) => a.at - b.at);
if (!spoken.length) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-c', 'copy', '-movflags', '+faststart', OUT]);
} else {
  const inputs = [];
  const parts = [];
  spoken.forEach((l, i) => {
    const next = spoken[i + 1];
    const len = Math.min(l.dur, next ? next.at - l.at : Infinity, total * 1000 - l.at) / 1000;
    inputs.push('-i', l.wav);
    const cut = len < l.dur / 1000 - 0.01 ? `atrim=0:${len.toFixed(3)},afade=t=out:st=${Math.max(0, len - 0.08).toFixed(3)}:d=0.08,` : '';
    parts.push(`[${i + 1}:a]${cut}adelay=${Math.round(l.at)}:all=1[a${i}]`);
  });
  const mix = `${parts.join(';')};${spoken.map((_, i) => `[a${i}]`).join('')}amix=inputs=${spoken.length}:normalize=0:dropout_transition=0,apad=whole_dur=${total.toFixed(3)},loudnorm=I=-16:TP=-1.5[a]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-t', total.toFixed(3), '-movflags', '+faststart', OUT]);
}
if (!arg('keep')) rmSync(TMP, { recursive: true, force: true });
console.log(`Done: ${OUT}`);
if (existsSync(OUT)) console.log(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'default=nw=1', OUT]).toString().trim());
