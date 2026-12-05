/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * CM-13 SPHERE: the scrolling spectrogram wrapped round a turning sphere (user, 2026-12-05: "a 3d shape that shows
 * you the frequency domain over time … become points on a spinning sphere"). Each moment's spectrum is a meridian,
 * low notes at the left pole, high at the right, every band a point pushed out from the surface by its level. The
 * sphere rolls toward the viewer a meridian a moment; the play head (the newest, in the hot colour) stays 45° above the
 * front and the past rolls down past the front and round the back (turned 90° counterclockwise, user 2026-12-05). (The flat waterfall is SCANALYZERS' CM-6.)
 *
 * Its keys (user, 2026-12-05: "a hold and setting … connect the dots and change the heat scales and exaggerations"):
 *   SHOW  HOLD freezes the picture, still turning, to look all round it; DOTS, LINES (each meridian joined up) or
 *         FACES (the surface between the meridians filled); CLEAR blanks it, filled again from now
 *   HEAT  INK (the theme's ink on its face) or a heat scale on dark glass: SUN (the Scanalyzer's Sunset), FIRE,
 *         ICE, GREY
 *   EXAG  how far a full-scale band stands out: × 1 … × 8
 * The choices are remembered (HOLD is not).
 */
import { live, BANDS, HZ, theme, screen, type Ink, type Moment } from './analysis';

const COLS = 160;            // meridians: the last 6.7 s
const HEAD = Math.PI / 4;    // where the newest meridian is: 45° from the front (above it, the picture turned)
const TILT = 0.42;           // the low notes' pole leans toward the viewer (radians)
const LEVELS = 12;           // colour steps by level
const AGES = 4;              // fade steps by age
const KEY = 'xtm.viz.sphere';
const BUCKETS = 2 * AGES * LEVELS; // side × age × level, then the play head's two sides
const lat = Array.from({ length: BANDS }, (_, b) => { const t = ((b + 0.5) / BANDS) * Math.PI; return [Math.cos(t), Math.sin(t)]; });

type Stops = [number, number, number, number][];
/** Heat scales, dark to bright (data colours, like the Scanalyzer's Sunset table, not theme colours) */
export const HEATS: { id: string; label: string; title: string; stops?: Stops }[] = [
  { id: 'ink', label: 'INK', title: 'The theme’s ink on its meter face, the loudest in its red' },
  { id: 'sun', label: 'SUN', title: 'Sunset (the Scanalyzer’s spectrogram): violet, red, orange, yellow, white, on dark glass',
    stops: [[0, 60, 15, 90], [0.35, 179, 32, 74], [0.6, 240, 96, 42], [0.85, 251, 192, 64], [1, 255, 251, 224]] },
  { id: 'fire', label: 'FIRE', title: 'Fire: red, orange, yellow, white, on dark glass',
    stops: [[0, 110, 10, 0], [0.35, 220, 40, 0], [0.65, 255, 150, 0], [0.9, 255, 235, 80], [1, 255, 255, 255]] },
  { id: 'ice', label: 'ICE', title: 'Ice: blue, cyan, white, on dark glass',
    stops: [[0, 20, 40, 120], [0.4, 30, 110, 220], [0.75, 80, 210, 255], [1, 240, 255, 255]] },
  { id: 'grey', label: 'GREY', title: 'Grey: white points on dark glass',
    stops: [[0, 70, 70, 70], [1, 255, 255, 255]] },
];
export const EXAGS = [1, 2, 4, 8];
const SHOWS = ['dots', 'lines', 'faces'] as const;
type Show = typeof SHOWS[number];
const EXAG_STEP = 0.14;      // radii a full-scale band stands out, a step of EXAG

const colour = (stops: Stops, v: number): string => {
  let k = 0;
  while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
  const [a0, r0, g0, b0] = stops[k], [a1, r1, g1, b1] = stops[k + 1];
  const f = Math.max(0, Math.min(1, (v - a0) / (a1 - a0)));
  return `rgb(${Math.round(r0 + (r1 - r0) * f)}, ${Math.round(g0 + (g1 - g0) * f)}, ${Math.round(b0 + (b1 - b0) * f)})`;
};

export class Sphere {
  private hold = false;
  /** DOTS, LINES (each meridian joined) or FACES (the surface between meridians filled) */
  private show: Show = 'dots';
  /** CLEAR: only the moments after this (live.moments' t) are drawn */
  private since = -Infinity;
  private heat = 'ink';
  private exag = 4;
  /** the moments held, newest first, and how far the sphere has turned since */
  private held: Moment[] = [];
  private turn = 0;
  private last = 0;
  /** coordinates by bucket, kept from frame to frame (a Path2D a bucket each frame was 100 MB of native churn):
   * dots x, y, size; lines x0, y0, x1, y1 */
  private bins: number[][] = Array.from({ length: BUCKETS + 2 }, () => []);
  private xs = new Float32Array(BANDS);
  private ys = new Float32Array(BANDS);
  /** the meridian before (FACES joins it to this one) */
  private pxs = new Float32Array(BANDS);
  private pys = new Float32Array(BANDS);

  constructor(private mod: HTMLElement, private cv: HTMLCanvasElement) {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (SHOWS.includes(s.show)) this.show = s.show; else if (s.lines) this.show = 'lines';
      if (HEATS.some((h) => h.id === s.heat)) this.heat = s.heat;
      if (EXAGS.includes(s.exag)) this.exag = s.exag;
    } catch {}
    mod.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-viz-sphere]');
      if (!k) return;
      const [what, v] = k.dataset.vizSphere!.split(':');
      if (what === 'hold') {
        this.hold = !this.hold;
        if (this.hold) { const ms = live.moments.filter((m) => m.t > this.since); this.held = ms.slice(-COLS).reverse(); this.turn = live.due; }
      } else if (what === 'clear') {
        // a blank sphere, filled again from now (the other visualizers keep their history)
        const ms = live.moments;
        this.since = ms.length ? ms[ms.length - 1].t : -Infinity;
        this.held = [];
      } else if (what === 'show') this.show = v as Show;
      else if (what === 'heat') this.heat = v;
      else if (what === 'exag') this.exag = Number(v);
      try { localStorage.setItem(KEY, JSON.stringify({ show: this.show, heat: this.heat, exag: this.exag })); } catch {}
      this.keys();
    });
    this.keys();
    cv.title = 'The spectrum over time on a turning sphere: each moment a meridian, low notes on the left; rolling toward you, the play head (the newest) 45° above the front; the louder the band, the further it stands out';
    live.watch(cv, (now) => this.draw(now));
  }

  private keys(): void {
    this.mod.querySelectorAll<HTMLElement>('[data-viz-sphere]').forEach((k) => {
      const [what, v] = k.dataset.vizSphere!.split(':');
      const on = what === 'hold' ? this.hold : what === 'clear' ? false : what === 'show' ? this.show === v
        : what === 'heat' ? this.heat === v : this.exag === Number(v);
      k.classList.toggle('active', on);
      k.setAttribute('aria-pressed', String(on));
    });
  }

  private draw(now: number): void {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const scale = HEATS.find((x) => x.id === this.heat)?.stops;
    // a heat scale is drawn on dark glass (the bezel's colour), the ink on the theme's lit face
    if (scale) { g.fillStyle = c.bezel; g.fillRect(0, 0, w, h); }
    const body = scale ? c.bezel : c.bg;
    // live: the newest first; held: the moments held, still turning at the moments' pace
    let ms: Moment[], spin: number;
    if (this.hold) { this.turn += dt * HZ; ms = this.held; spin = this.turn; }
    else { const all = live.moments; ms = []; for (let i = all.length - 1; i >= Math.max(0, all.length - COLS) && all[i].t > this.since; i--) ms.push(all[i]); spin = live.due; }

    const lift = EXAG_STEP * this.exag;
    const R = Math.min(w, h) / (2 * (1 + lift * 0.85));
    const cx = w / 2 + R * 0.06, cy = h / 2;
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    // coordinates by side (back, front) × age × level, each bucket filled or stroked as one path
    const bins = this.bins;
    for (const b of bins) b.length = 0;
    const dot = Math.max(1, R / 110);
    let { xs, ys, pxs, pys } = this;
    const n = Math.min(COLS, ms.length);
    for (let i = 0; i < n; i++) {
      const mo = ms[i];
      const lon = HEAD - ((i + spin) / COLS) * 2 * Math.PI;
      const cl = Math.cos(lon), sl = Math.sin(lon);
      const ageBin = Math.min(AGES - 1, Math.floor((i / COLS) * AGES));
      for (let b = 0; b < BANDS; b++) {
        const lv = mo.bands[b];
        const r = 1 + lift * lv * lv;
        const [cy0, sy0] = lat[b];
        const x = sy0 * sl * r, y = cy0 * r, z = sy0 * cl * r;
        // the picture turned 90° counterclockwise (user, 2026-12-05: "rotate this 90 degrees so it rotates towards you …
        // counterclockwise"): the low notes' pole on the left, the newest at the top, the past rolling down toward you
        xs[b] = cx - (y * ct - z * st) * R; ys[b] = cy - x * R;
        const side = y * st + z * ct >= 0 ? 1 : 0;
        const lvBin = Math.min(LEVELS - 1, Math.floor(lv * LEVELS));
        if (this.show === 'faces') {
          // the play head a line; every other meridian a strip of faces back to the one before it (newer)
          if (b === 0) continue;
          if (i === 0) { bins[BUCKETS + side].push(xs[b - 1], ys[b - 1], xs[b], ys[b]); continue; }
          const fl = Math.min(LEVELS - 1, Math.floor(Math.max(lv, mo.bands[b - 1], ms[i - 1].bands[b], ms[i - 1].bands[b - 1]) * LEVELS));
          bins[(side * AGES + ageBin) * LEVELS + fl].push(xs[b - 1], ys[b - 1], xs[b], ys[b], pxs[b], pys[b], pxs[b - 1], pys[b - 1]);
        } else if (this.show === 'lines') {
          if (b === 0) continue;
          const k = i === 0 ? BUCKETS + side : (side * AGES + ageBin) * LEVELS + Math.max(lvBin, Math.min(LEVELS - 1, Math.floor(mo.bands[b - 1] * LEVELS)));
          bins[k].push(xs[b - 1], ys[b - 1], xs[b], ys[b]);
        } else {
          bins[i === 0 ? BUCKETS + side : (side * AGES + ageBin) * LEVELS + lvBin].push(xs[b], ys[b], dot * (1 + 1.5 * lv));
        }
      }
      [xs, pxs] = [pxs, xs]; [ys, pys] = [pys, ys];
    }
    const lw = Math.max(1, R / 220);
    // one bucket as the context's own path (no Path2D made)
    const put = (q: number[], col: string, width: number, head = false) => {
      if (!q.length) return;
      g.beginPath();
      if (this.show === 'faces' && !head) {
        for (let j = 0; j < q.length; j += 8) { g.moveTo(q[j], q[j + 1]); g.lineTo(q[j + 2], q[j + 3]); g.lineTo(q[j + 4], q[j + 5]); g.lineTo(q[j + 6], q[j + 7]); g.closePath(); }
        g.fillStyle = col; g.fill();
      } else if (this.show !== 'dots') {
        for (let j = 0; j < q.length; j += 4) { g.moveTo(q[j], q[j + 1]); g.lineTo(q[j + 2], q[j + 3]); }
        g.strokeStyle = col; g.lineWidth = width; g.stroke();
      } else {
        for (let j = 0; j < q.length; j += 3) g.rect(q[j] - q[j + 2] / 2, q[j + 1] - q[j + 2] / 2, q[j + 2], q[j + 2]);
        g.fillStyle = col; g.fill();
      }
    };
    const paint = (side: number, k: number) => {
      for (let a = 0; a < AGES; a++) for (let l = 0; l < LEVELS; l++) {
        const v = (l + 0.5) / LEVELS;
        g.globalAlpha = k * (1 - (0.75 * a) / AGES) * (scale ? 0.35 + 0.65 * v : 0.15 + 0.85 * v);
        put(bins[(side * AGES + a) * LEVELS + l], scale ? colour(scale, v) : l >= LEVELS - 2 ? c.hot : c.ink, lw);
      }
      // the play head
      g.globalAlpha = k;
      put(bins[BUCKETS + side], c.hot, lw * 2, true);
    };
    paint(0, 0.35);
    // the body of the sphere between the far side and the near
    g.globalAlpha = 0.8;
    g.fillStyle = body;
    g.beginPath(); g.arc(cx, cy, R * 0.99, 0, 2 * Math.PI); g.fill();
    g.globalAlpha = 0.5; g.strokeStyle = c.grid; g.lineWidth = 1; g.stroke();
    paint(1, 1);
    g.globalAlpha = 1;
  }
}
