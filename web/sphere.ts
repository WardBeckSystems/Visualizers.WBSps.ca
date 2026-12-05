/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * CM-13 SPHERE: the scrolling spectrogram wrapped round a turning sphere (user, 2026-12-05: "a 3d shape that shows
 * you the frequency domain over time … become points on a spinning sphere"). Each moment's spectrum is a meridian,
 * low notes at the top pole, high at the bottom, every band a point pushed out from the surface by its level. The
 * sphere turns a meridian a moment, so the newest is always in front and the past goes round the back. (The flat
 * waterfall is SCANALYZERS' CM-6.)
 */
import { live, BANDS, theme, screen, type Ink } from './analysis';

const COLS = 160;            // meridians: the last 6.7 s
const LIFT = 0.55;           // a full-scale band stands this far off the sphere (radii)
const TILT = 0.42;           // the north pole leans toward the viewer (radians)
const LEVELS = 10;           // brightness steps (one path each)
const lat = Array.from({ length: BANDS }, (_, b) => { const t = ((b + 0.5) / BANDS) * Math.PI; return [Math.cos(t), Math.sin(t)]; });

export class Sphere {
  constructor(private cv: HTMLCanvasElement) {
    cv.title = 'The spectrum over time on a turning sphere: each moment a meridian, low notes at the top, the newest in front; the louder the band, the further it stands out';
    live.watch(cv, () => this.draw());
  }

  private draw(): void {
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (s) this.sphere(s.g, s.w, s.h, c);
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
}
