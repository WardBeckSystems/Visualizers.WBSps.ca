/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * CM-13 SPHERE: the scrolling spectrogram wrapped round a turning sphere (user, 2026-12-05: "a 3d shape that shows
 * you the frequency domain over time … become points on a spinning sphere"). Each moment's spectrum is a meridian,
 * low notes at the top pole, high at the bottom, every band a point pushed out from the surface by its level. The
 * sphere spins right to left about its upright axis (user, 2026-12-05: "go back to when it was spinning right to left"),
 * a meridian a moment; the play head (the newest, in the hot colour) stays 45° right of the front and the past goes
 * round the back. Drag the sphere to turn it and look all round it; drag the play head to move where the newest goes;
 * a double click puts both back. (The flat waterfall is SCANALYZERS' CM-6.)
 *
 * Its keys (user, 2026-12-05: "a hold and setting … connect the dots and change the heat scales and exaggerations"):
 *   SHOW  HOLD freezes the picture, still turning, to look all round it; DOTS, LINES (each meridian joined up) or
 *         FACES (the surface between the meridians filled); CLEAR blanks it, filled again from now
 *   HEAT  INK (light ink) or a heat scale, all on the black screen (user: "on a black background … not the sunrise"): SUN (the Scanalyzer's Sunset), FIRE,
 *         ICE, GREY
 *   EXAG  how far a full-scale band stands out: × 1 … × 8
 *   SPEED how fast it turns: ×4, ×2 (user, 2026-12-06: "high speed"), FULL, 1/2, 1/4, or 1/360: a second a degree, a
 *         turn six minutes, its meridians the second's loudest of each band out of the sphere's own buffer of seconds
 *         ("LONG TERM CAPTURE AND 1/360 SPEED … 1 second per degree", "it can be based on buffered"); kept 5 minutes
 *         (five-minute history), so the last 60° stays dark. The others: FULL, 1/2 or 1/4. Every moment is still a meridian; slower, they sit closer together
 *         and a turn holds 2 or 4 times as many: a finer picture (user, 2026-12-06: "the capturing should be the
 *         same speed its the rotation that slows down making a higher resolution more details graph")
 *         1/16 and 1/32 too (user, 2026-12-08), a turn 107 s and 213 s; drawn ten times a second there (it hardly moves)
 *         unless it is being dragged
 *   TREBLE N or S: the treble at the north pole or the south (user, 2026-12-08: "treble north / south")
 *   POP   the sphere in a window of its own (user, 2026-12-08: "pop is pop out to new window"): the console at this tab with
 *         ?popout&viz=sphere, where the screen fills the window (still dragged, still turning); Esc there closes it
 * The bass bands come from a 4096-point FFT, twice the rest (analysis.ts BASS_N).
 * The choices are remembered (HOLD is not).
 */
import { live, BANDS, HZ, LONG, SPHERE_SLOWS as SLOWS, SEC_MS, slowLabel, theme, screen, screenHtml, type Ink, type Moment } from './analysis';
import { module } from '../../src/modules/wbs-module';

const COLS = 160;            // meridians a turn at FULL (6.7 s); × 2 at 1/2 (13 s), × 4 at 1/4 (27 s)
const HEAD = Math.PI / 4;    // where the newest meridian is at first: 45° right of the front (dragged elsewhere, kept)
const TILT = 0.42;           // the north pole leans toward the viewer at first (radians)
const LEVELS = 12;           // colour steps by level
const AGES = 4;              // fade steps by age
const KEY = 'xtm.viz.sphere';
/** this window is the sphere popped out (POP) */
const POPPED = new URLSearchParams(location.search).get('viz') === 'sphere';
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
/** SPEED (analysis.ts SLOWS): a turn holds COLS × it meridians, each a moment; LONG (1/360) a second a degree: 360
 *  meridians, each a second of live.seconds */
const slowTitle = (x: number) => (x === LONG ? 'A second a degree: a turn is six minutes, each meridian that second\'s loudest (kept five minutes, so the last 60° stays dark)'
  : x < 1 ? `Turn ${1 / x} times faster: a turn holds ${COLS * x} moments` : x === 1 ? 'Turn at full speed' : `Turn at 1/${x} speed: the moments ${x} times closer together, a finer picture`);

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

/** CM-13 SPHERE's face (docs/MODULE-CONTRACT.md): its screen and keys. */
export const sphereFace = (): string =>
  module({ model: 'CM-13', does: 'SPHERE', cls: 'viz-mod', attrs: { 'data-rack-units': 3, 'data-viz-mod': 'sphere' }, body: screenHtml('sphere'),
    groups: [
      { title: 'SHOW', cols: 6, keys: [
        { label: 'HOLD', title: 'Freeze the picture (it keeps turning) to look all round it; again to go live', attrs: { 'data-viz-sphere': 'hold' } },
        { label: 'DOTS', title: 'Each band a point', attrs: { 'data-viz-sphere': 'show:dots' } },
        { label: 'LINES', title: 'Connect the dots: each moment\u2019s bands joined into a line', attrs: { 'data-viz-sphere': 'show:lines' } },
        { label: 'FACES', title: 'The surface between the moments filled, coloured by how loud', attrs: { 'data-viz-sphere': 'show:faces' } },
        { label: 'CLEAR', title: 'Blank the sphere; it fills again from now', attrs: { 'data-viz-sphere': 'clear' } },
        { label: 'POP', title: 'POP OUT: the sphere in a window of its own (Esc there closes it)', attrs: { 'data-viz-sphere': 'pop' } },
      ] },
      { title: 'TREBLE', cols: 2, keys: [
        { label: 'N', title: 'The treble at the north pole, the bass at the south', attrs: { 'data-viz-sphere': 'treble:n' } },
        { label: 'S', title: 'The treble at the south pole, the bass at the north', attrs: { 'data-viz-sphere': 'treble:s' } },
      ] },
      { title: 'HEAT', cols: HEATS.length, keys: HEATS.map((x) => ({ label: x.label, title: x.title, attrs: { 'data-viz-sphere': `heat:${x.id}` } })) },
      { title: 'EXAG', cols: EXAGS.length, keys: EXAGS.map((x) => ({ label: `\u00d7${x}`, title: `How far a full-scale band stands out: \u00d7${x}`, attrs: { 'data-viz-sphere': `exag:${x}` } })) },
      { title: 'SPEED', cols: SLOWS.length, keys: SLOWS.map((x) => ({ label: slowLabel(x), title: slowTitle(x), attrs: { 'data-viz-sphere': `slow:${x}` } })) },
    ] });

export class Sphere {
  private hold = false;
  /** DOTS, LINES (each meridian joined) or FACES (the surface between meridians filled) */
  private show: Show = 'dots';
  /** CLEAR: only the moments after this (live.moments' t) are drawn */
  private since = -Infinity;
  private heat = 'ink';
  private exag = 4;
  /** SPEED: how many times slower it turns */
  private slow = 1;
  /** TREBLE: which pole the treble is at */
  private treble: 'n' | 's' = 's';
  /** a drag going on (the slow speeds draw every frame while it does) */
  private dragging = false;
  private drawnAt = 0;
  /** the meridians drawn live, newest first (kept, not made each frame) */
  private ms: Moment[] = [];
  /** the moments held, newest first, and how far the sphere has turned since */
  private held: Moment[] = [];
  private turn = 0;
  private last = 0;
  /** where the play head is, and the view: turned (yaw) and tipped (pitch) by a drag */
  private head = HEAD;
  private yaw = 0;
  private pitch = TILT;
  /** the play head's points on screen last frame (canvas px), for grabbing it */
  private headPts = new Float32Array(2 * BANDS);
  private headN = 0;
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
      if (SLOWS.includes(s.slow)) this.slow = s.slow;
      if (Number.isFinite(s.head)) this.head = s.head;
      if (s.treble === 'n' || s.treble === 's') this.treble = s.treble;
    } catch {}
    mod.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-viz-sphere]');
      if (!k) return;
      const [what, v] = k.dataset.vizSphere!.split(':');
      if (what === 'hold') {
        this.hold = !this.hold;
        if (this.hold) { this.turn = this.pick(); this.held = this.ms.slice(); }
      } else if (what === 'clear') {
        // a blank sphere, filled again from now (the other visualizers keep their history)
        const ms = live.moments;
        this.since = ms.length ? ms[ms.length - 1].t : -Infinity;
        this.held = [];
      } else if (what === 'pop') {
        // the console in a new window at the tab this sphere is on, its screen filling that window
        const page = +(this.mod.closest<HTMLElement>('[data-rack-page]')?.dataset.rackPage ?? 0);
        const [view, skin] = location.hash.slice(1).split('/');
        const url = `${location.pathname}?popout&viz=sphere#${(view || 'data').replace(/-\d+$/, '')}${page ? `-${page + 1}` : ''}${skin ? `/${skin}` : ''}`;
        window.open(url, 'xtm-viz-sphere', `popup,width=${Math.min(window.screen.availWidth, 1100)},height=${Math.min(window.screen.availHeight, 1000)}`)?.focus();
      } else if (what === 'treble') this.treble = v === 'n' ? 'n' : 's';
      else if (what === 'show') this.show = v as Show;
      else if (what === 'heat') this.heat = v;
      else if (what === 'exag') this.exag = Number(v);
      else if (what === 'slow') { this.slow = Number(v); if (this.hold) { this.turn = this.pick(); this.held = this.ms.slice(); } }
      this.save();
      this.keys();
    });
    this.keys();
    // the popped-out window: the screen over the whole window, Esc closes it
    if (POPPED) {
      document.documentElement.classList.add('xtm-viz-pop');
      (cv.closest<HTMLElement>('.viz-screen') ?? cv).classList.add('viz-popped');
      document.title = 'CM-13 SPHERE · XTM';
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });
    }
    cv.title = 'The spectrum over time on a turning sphere: each moment a meridian, low notes at the top; the play head (the newest, red) 45° right of the front. Drag to turn it, drag the play head to move it, double click to put them back; the louder the band, the further it stands out';
    live.watch(cv, (now) => this.draw(now));
    this.drag();
  }

  /** Drag the sphere to turn it, or the play head (grabbed within a few px of it) to move it round; double click: back */
  private drag(): void {
    const cv = this.cv;
    cv.style.cursor = 'grab';
    cv.style.touchAction = 'none';
    let mode: '' | 'turn' | 'head' = '', x0 = 0, y0 = 0;
    cv.addEventListener('pointerdown', (e) => {
      const k = cv.width / (cv.clientWidth || 1); // canvas px a CSS px (read on a press, not in a frame)
      const px = e.offsetX * k, py = e.offsetY * k, near = 10 * k;
      mode = 'turn';
      for (let j = 0; j < this.headN; j += 2) if (Math.hypot(this.headPts[j] - px, this.headPts[j + 1] - py) < near) { mode = 'head'; break; }
      x0 = e.clientX; y0 = e.clientY;
      this.dragging = true;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = 'grabbing';
    });
    cv.addEventListener('pointermove', (e) => {
      if (!mode) {
        // over the play head: a hand that says it can be moved
        const k = cv.width / (cv.clientWidth || 1), px = e.offsetX * k, py = e.offsetY * k;
        let on = false;
        for (let j = 0; j < this.headN; j += 2) if (Math.hypot(this.headPts[j] - px, this.headPts[j + 1] - py) < 10 * k) { on = true; break; }
        cv.style.cursor = on ? 'ew-resize' : 'grab';
        return;
      }
      const dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = e.clientX; y0 = e.clientY;
      if (mode === 'head') this.head += dx * 0.012;
      else { this.yaw += dx * 0.01; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * 0.01)); }
    });
    const up = () => {
      if (mode === 'head') this.save();
      mode = '';
      this.dragging = false;
      cv.style.cursor = 'grab';
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('dblclick', () => { this.head = HEAD; this.yaw = 0; this.pitch = TILT; up(); });
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify({ show: this.show, heat: this.heat, exag: this.exag, slow: this.slow, head: this.head, treble: this.treble })); } catch {}
  }

  /** this.ms = the live meridians, newest first, a turn's worth (COLS × SPEED) since CLEAR; returns how far the
   * newest has gone toward the next (in meridians) */
  private pick(): number {
    const all = live.moments, ms = this.ms, cols = this.cols();
    ms.length = 0;
    if (this.slow === LONG) {
      // the second filling is the play head, then the seconds before it
      const f = live.filling, secs = live.seconds;
      if (f && f.t > this.since) ms.push(f);
      for (let k = secs.length - 1; k >= 0 && ms.length < cols && secs[k].t > this.since; k--) ms.push(secs[k]);
      return f ? Math.min(1, (performance.now() - f.t) / SEC_MS) : 0;
    }
    for (let k = all.length - 1; k >= 0 && ms.length < cols && all[k].t > this.since; k--) ms.push(all[k]);
    return live.due;
  }

  /** meridians a turn */
  private cols(): number { return this.slow === LONG ? LONG : Math.round(COLS * this.slow); }

  private keys(): void {
    this.mod.querySelectorAll<HTMLElement>('[data-viz-sphere]').forEach((k) => {
      const [what, v] = k.dataset.vizSphere!.split(':');
      const on = what === 'hold' ? this.hold : what === 'clear' ? false : what === 'pop' ? false
        : what === 'treble' ? this.treble === v : what === 'show' ? this.show === v
        : what === 'heat' ? this.heat === v : what === 'slow' ? this.slow === Number(v) : this.exag === Number(v);
      k.classList.toggle('active', on);
      k.setAttribute('aria-pressed', String(on));
    });
  }

  private draw(now: number): void {
    // 1/16 and 1/32 hardly move: ten pictures a second (a turn is 5120 meridians), every frame while dragged
    if (this.slow >= 16 && this.slow !== LONG && !this.dragging && now - this.drawnAt < 100) return;
    this.drawnAt = now;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const scale = HEATS.find((x) => x.id === this.heat)?.stops;
    // every scale on the clear screen (the canvas's CSS background, --viz-screen)
    const body = c.bg;
    // live: the newest first; held: the moments held, still turning at the moments' pace
    let ms: Moment[], spin: number;
    if (this.hold) { this.turn += dt * (this.slow === LONG ? 1000 / SEC_MS : HZ); ms = this.held; spin = this.turn; }
    else { spin = this.pick(); ms = this.ms; }

    const lift = EXAG_STEP * this.exag;
    const R = 1.1 * Math.min(w, h) / (2 * (1 + lift * 0.85)); // 10 % larger (user, 2026-12-05)
    const cx = w / 2, cy = h / 2 + R * 0.06;
    const ct = Math.cos(this.pitch), st = Math.sin(this.pitch), cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw);
    this.headN = 0;
    // coordinates by side (back, front) × age × level, each bucket filled or stroked as one path
    const bins = this.bins;
    for (const b of bins) b.length = 0;
    const dot = Math.max(1, R / 110);
    let { xs, ys, pxs, pys } = this;
    const cols = this.cols();
    const n = Math.min(cols, ms.length);
    for (let i = 0; i < n; i++) {
      const mo = ms[i];
      const lon = this.head - ((i + spin) / cols) * 2 * Math.PI;
      const cl = Math.cos(lon), sl = Math.sin(lon);
      const ageBin = Math.min(AGES - 1, Math.floor((i / cols) * AGES));
      for (let b = 0; b < BANDS; b++) {
        const lv = mo.bands[b];
        const r = 1 + lift * lv * lv;
        const [cy0, sy0] = lat[this.treble === 'n' ? BANDS - 1 - b : b];
        const x0 = sy0 * sl * r, y = cy0 * r, z0 = sy0 * cl * r;
        // the view: turned about the upright axis, then tipped toward the viewer
        const x = x0 * cyw + z0 * syw, z = -x0 * syw + z0 * cyw;
        xs[b] = cx + x * R; ys[b] = cy - (y * ct - z * st) * R;
        const side = y * st + z * ct >= 0 ? 1 : 0;
        if (i === 0) { this.headPts[this.headN++] = xs[b]; this.headPts[this.headN++] = ys[b]; }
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
    paint(0, 0.22);
    // the body of the sphere between the far side and the near: the clear screen's own faint wash (no black disc;
    // the far side is drawn dimmer, so the near reads over it)
    g.globalAlpha = 0.8;
    g.fillStyle = body;
    g.beginPath(); g.arc(cx, cy, R * 0.99, 0, 2 * Math.PI); g.fill();
    g.globalAlpha = 0.5; g.strokeStyle = c.grid; g.lineWidth = 1; g.stroke();
    paint(1, 1);
    g.globalAlpha = 1;
  }
}
