/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * CM-10 SPECTRUM: the scrolling spectrogram in 3D (user, 2026-12-05: "a 3d shape that shows you the frequency
 * domain over time … become points on a spinning sphere").
 *   SPHERE  each moment's spectrum is a meridian, low notes at the top pole, high at the bottom, every band a
 *           point pushed out from the surface by its level. The sphere turns a meridian a moment, so the newest
 *           is always in front and the past goes round the back.
 *   PLANE   the same spectra flat (the Examiner's 3d spectrum layer, a ridgeline waterfall): a line a moment,
 *           low notes left, the newest at the front, each line hiding what is behind it.
 */
import { live, BANDS, theme, screen, type Ink } from './analysis';

const COLS = 160;            // meridians / lines: the last 6.7 s
const LIFT = 0.55;           // a full-scale band stands this far off the sphere (radii)
const TILT = 0.42;           // the north pole leans toward the viewer (radians)
const LEVELS = 10;           // brightness steps (one path each)
const SHAPE_KEY = 'xtm.viz.spectrum';
type Shape = 'sphere' | 'plane';
export const SHAPES: { id: Shape; label: string; title: string }[] = [
  { id: 'sphere', label: 'SPHERE', title: 'Points on a turning sphere: each moment’s spectrum a meridian, low notes at the top' },
  { id: 'plane', label: 'PLANE', title: 'A waterfall: each moment’s spectrum a line, low notes left, the newest at the front' },
];
const lat = Array.from({ length: BANDS }, (_, b) => { const t = ((b + 0.5) / BANDS) * Math.PI; return [Math.cos(t), Math.sin(t)]; });

export class Spectrum {
  private shape: Shape = (() => { try { return localStorage.getItem(SHAPE_KEY) === 'plane' ? 'plane' : 'sphere'; } catch { return 'sphere'; } })();

  constructor(private mod: HTMLElement, private cv: HTMLCanvasElement) {
    mod.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-viz-shape]');
      if (!k) return;
      this.shape = k.dataset.vizShape as Shape;
      try { localStorage.setItem(SHAPE_KEY, this.shape); } catch {}
      this.keys();
    });
    this.keys();
    live.watch(cv, () => this.draw());
  }

  private keys(): void {
    this.mod.querySelectorAll<HTMLElement>('[data-viz-shape]').forEach((k) => {
      const on = k.dataset.vizShape === this.shape;
      k.classList.toggle('active', on);
      k.setAttribute('aria-pressed', String(on));
    });
    this.cv.title = SHAPES.find((k) => k.id === this.shape)!.title + '; the louder the band, the further it stands out';
  }

  private draw(): void {
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    if (this.shape === 'plane') this.plane(s.g, s.w, s.h, c); else this.sphere(s.g, s.w, s.h, c);
  }

  private sphere(g: CanvasRenderingContext2D, w: number, h: number, c: Ink): void {
    const R = Math.min(w, h) / (2 * (1 + LIFT * 0.8));
    const cx = w / 2, cy = h / 2 + R * 0.12;
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    const back: Path2D[] = Array.from({ length: LEVELS }, () => new Path2D());
    const front: Path2D[] = Array.from({ length: LEVELS }, () => new Path2D());
    const dot = Math.max(1, R / 110);
    const ms = live.moments, n = Math.min(COLS, ms.length);
    for (let i = 0; i < n; i++) {
      const mo = ms[ms.length - 1 - i];
      // the newest faces the viewer; the sphere turns smoothly between moments
      const lon = -((i + live.due) / COLS) * 2 * Math.PI;
      const cl = Math.cos(lon), sl = Math.sin(lon);
      const age = i / COLS;
      for (let b = 0; b < BANDS; b++) {
        const lv = mo.bands[b];
        const r = 1 + LIFT * lv * lv;
        const [cy0, sy0] = lat[b];
        const x = sy0 * sl * r, y = cy0 * r, z = sy0 * cl * r;
        const y2 = y * ct - z * st, z2 = y * st + z * ct;
        const bright = Math.min(LEVELS - 1, Math.floor((0.12 + 0.88 * lv) * (1 - 0.7 * age) * LEVELS));
        const size = dot * (1 + 1.5 * lv);
        (z2 >= 0 ? front : back)[bright].rect(cx + x * R - size / 2, cy - y2 * R - size / 2, size, size);
      }
    }
    const paint = (paths: Path2D[], k: number) => paths.forEach((p, i) => {
      g.globalAlpha = k * (0.15 + (0.85 * (i + 1)) / LEVELS);
      g.fillStyle = i >= LEVELS - 2 ? c.hot : c.ink;
      g.fill(p);
    });
    paint(back, 0.35);
    // the body of the sphere between the far side and the near
    g.globalAlpha = 0.8;
    g.fillStyle = c.bg;
    g.beginPath(); g.arc(cx, cy, R * 0.99, 0, 2 * Math.PI); g.fill();
    g.globalAlpha = 0.5;
    g.strokeStyle = c.grid;
    g.lineWidth = 1;
    g.stroke();
    paint(front, 1);
    g.globalAlpha = 1;
  }

  /** A line a moment on a plane seen from above its front edge, the oldest first, so each newer line (filled
   *  below in the screen's colour) hides what is behind it. */
  private plane(g: CanvasRenderingContext2D, w: number, h: number, c: Ink): void {
    const D = 1.4, camY = 1.4, look = 0.6, f = w * 0.75;
    const cl = Math.cos(look), sl = Math.sin(look);
    const project = (x: number, y: number, z: number): [number, number] => {
      const zc = z + D, yc = y - camY;
      const y2 = yc * cl + zc * sl, z2 = -yc * sl + zc * cl;
      return [w / 2 + (x * f) / z2, h * 0.74 - (y2 * f) / z2];
    };
    const lift = 1.1;
    const xs = new Float32Array(BANDS), ys = new Float32Array(BANDS);
    const ms = live.moments, n = Math.min(COLS, ms.length);
    g.lineWidth = Math.max(1, w / 420);
    g.lineJoin = 'round';
    for (let i = n - 1; i >= 0; i--) {
      const mo = ms[ms.length - 1 - i];
      const z = (i + live.due) / COLS;
      let peak = 0;
      for (let b = 0; b < BANDS; b++) {
        const lv = mo.bands[b];
        peak = Math.max(peak, lv);
        [xs[b], ys[b]] = project(((b + 0.5) / BANDS) * 2 - 1, lift * lv * lv * lv, z);
      }
      const [x0, y0] = project(-1, 0, z), [x1, y1] = project(1, 0, z);
      g.beginPath();
      g.moveTo(x0, y0);
      for (let b = 0; b < BANDS; b++) g.lineTo(xs[b], ys[b]);
      g.lineTo(x1, y1);
      g.closePath();
      g.globalAlpha = 1;
      g.fillStyle = c.bg;
      g.fill();
      g.beginPath();
      g.moveTo(xs[0], ys[0]);
      for (let b = 1; b < BANDS; b++) g.lineTo(xs[b], ys[b]);
      g.globalAlpha = (0.25 + 0.75 * (1 - i / COLS)) * (0.55 + 0.45 * peak);
      g.strokeStyle = i === 0 ? c.hot : c.ink;
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}
