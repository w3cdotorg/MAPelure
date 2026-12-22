// Pélu, the orange-peel mascot. It talks (speech synthesis) because a 4-year-old cannot read yet.
import type { Lang } from './i18n';

const SVG = `
<svg viewBox="0 0 140 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="pg" cx="38%" cy="32%" r="70%">
      <stop offset="0" stop-color="#ffd08a"/>
      <stop offset="0.45" stop-color="#ff9f1c"/>
      <stop offset="1" stop-color="#e86a00"/>
    </radialGradient>
  </defs>
  <g class="pelu-body">
    <path d="M70 28 C 74 12, 92 6, 104 12 C 96 20, 86 26, 70 28 Z" fill="#5aa832" stroke="#3d7d1f" stroke-width="2"/>
    <path d="M70 30 L 68 20" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/>
    <circle cx="70" cy="82" r="56" fill="url(#pg)"/>
    <g fill="#e07a10" opacity="0.35">
      <circle cx="40" cy="70" r="2"/><circle cx="98" cy="60" r="2"/><circle cx="104" cy="96" r="2"/>
      <circle cx="46" cy="112" r="2"/><circle cx="84" cy="118" r="2"/><circle cx="58" cy="46" r="2"/>
    </g>
    <ellipse cx="44" cy="98" rx="9" ry="6" fill="#ff6b6b" opacity="0.45"/>
    <ellipse cx="96" cy="98" rx="9" ry="6" fill="#ff6b6b" opacity="0.45"/>
    <g class="pelu-eyes">
      <ellipse cx="54" cy="78" rx="9" ry="12" fill="#2b1d12"/>
      <ellipse cx="86" cy="78" rx="9" ry="12" fill="#2b1d12"/>
      <circle cx="57" cy="73" r="3.5" fill="#fff"/>
      <circle cx="89" cy="73" r="3.5" fill="#fff"/>
    </g>
    <path class="pelu-mouth-closed" d="M58 102 Q 70 112, 82 102" stroke="#2b1d12" stroke-width="4" fill="none" stroke-linecap="round"/>
    <ellipse class="pelu-mouth-open" cx="70" cy="105" rx="9" ry="8" fill="#7a1f1f"/>
  </g>
</svg>`;

export class Mascot {
  private root: HTMLElement;
  private bubble: HTMLElement;
  private subtitle: HTMLElement;
  enabled = true;
  voice = true;
  /** Show the spoken lines as text (bubble or subtitle). */
  showText = true;
  lang: Lang = 'fr';
  private last = '';
  private voices: SpeechSynthesisVoice[] = [];
  pelu!: HTMLElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'mascot';
    this.root.innerHTML = `<div class="pelu" role="button" tabindex="0">${SVG}</div><div class="bubble" role="status" aria-live="polite"></div>`;
    container.appendChild(this.root);
    this.bubble = this.root.querySelector('.bubble')!;
    this.subtitle = document.createElement('div');
    this.subtitle.className = 'subtitle';
    this.subtitle.setAttribute('role', 'status');
    this.subtitle.setAttribute('aria-live', 'polite');
    container.appendChild(this.subtitle);
    const pelu = this.root.querySelector('.pelu') as HTMLElement;
    this.pelu = pelu;
    pelu.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pelu.click();
      }
    });
    pelu.addEventListener('click', () => {
      pelu.classList.remove('jump');
      void pelu.offsetWidth;
      pelu.classList.add('jump');
      if (this.last) this.say(this.last);
    });
    // A tap on the bubble puts it away.
    this.bubble.addEventListener('click', () => this.hideText());
    this.subtitle.addEventListener('click', () => this.hideText());
    const load = () => (this.voices = speechSynthesis.getVoices());
    if ('speechSynthesis' in window) {
      load();
      speechSynthesis.addEventListener('voiceschanged', load);
    }
    // Blink now and then.
    setInterval(() => {
      this.root.classList.add('blink');
      setTimeout(() => this.root.classList.remove('blink'), 160);
    }, 3800);
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.root.classList.toggle('hidden', !on);
    this.root.toggleAttribute('inert', !on);
    if (!on) this.bubble.classList.remove('show');
  }

  /** A voice in the right language, with the accent of the browser's region when the device has one. */
  private pickVoice(): SpeechSynthesisVoice | undefined {
    const tag = (v: string) => v.toLowerCase().replace('_', '-');
    const all = this.voices.filter((v) => tag(v.lang).startsWith(this.lang));
    // "fr-BE" or "en-GB" from the browser settings; plain "fr" or "en" count as France and the United States.
    const mine = (navigator.languages ?? [navigator.language]).map(tag).find((l) => l.startsWith(this.lang)) ?? this.lang;
    const usual = this.lang === 'fr' ? 'fr-fr' : 'en-us';
    const from = (region: string) => all.filter((v) => tag(v.lang) === region);
    // The region's own voice, else the most common accent (a Belgian device has no Belgian voice), else any.
    const list = [from(mine.includes('-') ? mine : usual), from(usual), all].find((l) => l.length) ?? [];
    const fav = this.lang === 'fr' ? ['Audrey', 'Aurélie', 'Amélie', 'Thomas', 'Google français'] : ['Samantha', 'Karen', 'Daniel', 'Google US English', 'Google UK English'];
    for (const f of fav) {
      const v = list.find((x) => x.name.includes(f));
      if (v) return v;
    }
    return list[0];
  }

  say(text: string, opts: { quick?: boolean } = {}) {
    this.last = text;
    // French puts a space before ! ? : ; — keep the mark on the same line as its word.
    const shown = text.replace(/ ([!?:;])/g, '\u202f$1');
    if (!this.showText) {
      this.hideText();
    } else if (this.enabled) {
      this.bubble.textContent = shown;
      this.bubble.classList.add('show');
      this.subtitle.classList.remove('show');
    } else {
      this.subtitle.textContent = shown;
      this.subtitle.classList.add('show');
    }
    clearTimeout((this as any)._hide);
    (this as any)._hide = setTimeout(() => {
      this.bubble.classList.remove('show');
      this.subtitle.classList.remove('show');
    }, Math.max(4000, text.length * 85));

    if (!this.voice || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = this.lang === 'fr' ? 'fr-FR' : 'en-US';
    const v = this.pickVoice();
    if (v) {
      u.voice = v;
      u.lang = v.lang.replace('_', '-');
    }
    u.rate = opts.quick ? 1.15 : 0.95;
    u.pitch = 1.15;
    u.onstart = () => this.root.classList.add('talking');
    u.onend = () => this.root.classList.remove('talking');
    u.onerror = () => this.root.classList.remove('talking');
    speechSynthesis.speak(u);
  }

  hideText() {
    this.bubble.classList.remove('show');
    this.subtitle.classList.remove('show');
  }

  stop() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    this.root.classList.remove('talking');
  }
}
