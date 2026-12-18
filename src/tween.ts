// Minimal tween engine: animates numeric properties of any object.
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Tween {
  obj: Record<string, any>;
  from: Record<string, number>;
  to: Record<string, number>;
  start: number;
  dur: number;
  ease: (t: number) => number;
  onUpdate?: () => void;
  onDone?: () => void;
}

export class Tweens {
  private list: Tween[] = [];
  private now = performance.now();

  to<T extends object>(obj: T, to: Partial<Record<keyof T, number>>, dur: number, ease = easeInOut, onUpdate?: () => void, onDone?: () => void) {
    const o = obj as Record<string, any>;
    // A new tween on the same object and keys replaces the old one.
    this.list = this.list.filter((t) => !(t.obj === o && Object.keys(to).some((k) => k in t.to)));
    const from: Record<string, number> = {};
    for (const k of Object.keys(to)) from[k] = o[k];
    this.list.push({ obj: o, from, to: to as Record<string, number>, start: this.now, dur, ease, onUpdate, onDone });
  }

  cancel(obj: object) {
    this.list = this.list.filter((t) => t.obj !== obj);
  }

  update(now: number) {
    this.now = now;
    const done: Tween[] = [];
    for (const t of this.list) {
      const k = Math.min(1, (now - t.start) / t.dur);
      const e = t.ease(k);
      for (const key of Object.keys(t.to)) t.obj[key] = t.from[key] + (t.to[key] - t.from[key]) * e;
      t.onUpdate?.();
      if (k >= 1) done.push(t);
    }
    if (done.length) {
      this.list = this.list.filter((t) => !done.includes(t));
      for (const t of done) t.onDone?.();
    }
  }
}
