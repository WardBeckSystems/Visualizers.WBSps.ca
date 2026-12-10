/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The live records every visualizer draws. VISUALIZER.Like.audio's viewers draw records a host hands them (a
 * sample library, a row per sound); here a record is a moment of what the XTM meters (XtmAudioEngine.blockTaps:
 * sound card, browser tab or an MXL flow), 24 a second, ten seconds kept:
 *
 *   level   loudness, RMS 0 … 1 over −60 … 0 dBFS      bright   spectral centroid, log 50 Hz … 12 kHz
 *   noisy   spectral flatness (0 a tone, 1 noise)      flux     how much the spectrum changed since the last
 *   wide    side over mid (0 mono, 1 all side)         zcr      zero crossings a sample (0 … 0.5, × 2)
 *   peaky   kurtosis of the samples, log (0 smooth … 1 spiky)
 *   pc / clarity   the loudest pitch class (0 = C) and its share of the 12 (how clearly tonal)
 *   bands   96 log-spaced band levels 30 Hz … 16 kHz, 0 … 1 over −96 … −12 dB (the spectrum)
 *
 * Lazy (XTM docs/DESIGN.md §6): the tap, the FFT and the frame loop run only while a visualizer is on screen;
 * one loop analyses once and then draws every visualizer that shows.
 */
import { audio } from '../../src/audio/audio-engine';
import { onShown, isShown, ShownFrames } from '../../src/modules/visible-loop';

export const N = 2048;
/** The bass gets twice the FFT (user, 2026-12-08: "2x the FFT … on the bass"): the bands under BASS_HZ come from a
 *  4096-point FFT of the same samples (11.7 Hz a bin at 48 kHz, not 23.4), the rest from the 2048 as before */
const BASS_N = 2 * N;
const BASS_HZ = 400;
export const BANDS = 96;
export const HZ = 24;
/** moments kept: 214 s, so CM-13 at 1/32 still goes all the way round (160 meridians × 32 = 213 s; under the
 *  five-minute history) and CM-8/9 at 1/4 show their 40 s */
export const KEEP = HZ * 214;
/** the moments most visualizers show: the last 10 s (CM-13 alone reaches further back) */
export const RECENT = HZ * 10;
/** at most this many moments caught up in one frame (back from off screen) */
const CATCH_UP = HZ * 10;
const F_LO = 30, F_HI = 16000;
const DB_LO = -96, DB_HI = -12;

export interface Moment {
  t: number;
  level: number; bright: number; noisy: number; flux: number; wide: number; zcr: number; peaky: number;
  pc: number; clarity: number;
  bands: Float32Array;
  live: boolean;
}

/** In-place radix-2 FFT (re, im of the same power-of-two length). */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2;
        const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** SPEED, on CM-8, CM-9 and CM-13 (user, 2026-12-06: "high speed LONG TERM CAPTURE AND 1/360 SPEED", "ditto this
 *  histogram"): how many times slower than FULL; ×4 and ×2 faster, 1/2 and 1/4 slower, all of the moments; LONG is a
 *  second a moment, out of live.seconds (a second a degree on the sphere, a point a second on the graphs) */
export const LONG = 360;
export const SLOWS = [0.25, 0.5, 1, 2, 4, LONG];
/** CM-13's own: 1/16 and 1/32 too (user, 2026-12-08: "I would like it to be 1/16 and 1/32 speed") */
export const SPHERE_SLOWS = [0.25, 0.5, 1, 2, 4, 16, 32, LONG];
export const slowLabel = (x: number) => (x < 1 ? `\u00d7${1 / x}` : x === 1 ? 'FULL' : `1/${x}`);
/** How long a scatter of `slow` reaches back, in words */
export const spanWords = (slow: number) => (slow === LONG ? 'five minutes, a point a second' : `${Math.round(10 * slow * 10) / 10} s`);
/** The SPEED keys of a scatter (CM-8, CM-9): `data-viz-slow` */
export const speedGroup = () => ({ title: 'SPEED', cols: SLOWS.length, keys: SLOWS.map((x) => ({ label: slowLabel(x),
  title: x === LONG ? 'Long term: a point a second (its mean), the last five minutes' : `The last ${spanWords(x)}`, attrs: { 'data-viz-slow': String(x) } as Record<string, string> })) });
/** the long buffer: a moment a second, none older than five minutes (five-minute history) */
export const SEC_MS = 1000;
const LONG_KEEP_MS = 5 * 60 * 1000;
/** The moments a scatter of `slow` shows, oldest first: FULL the last 10 s, ×2 5 s … 1/4 40 s; LONG the seconds */
export const span = (slow: number): Moment[] => {
  if (slow === LONG) return live.filling ? [...live.seconds, live.filling] : live.seconds;
  const ms = live.moments, n = Math.round(RECENT * slow);
  return ms.length > n ? ms.slice(ms.length - n) : ms;
};

const clamp01 = (v: number) => (v > 1 ? 1 : v > 0 ? v : 0);
type Draw = (now: number) => void;

class Live {
  /** the last N samples of L and R; the last second of L+R for the Examiner's ring */
  readonly l = new Float32Array(BASS_N);
  readonly r = new Float32Array(BASS_N);
  at = 0;
  readonly second = new Float32Array(48000);
  secAt = 0;
  rate = 48000;
  /** the last block as it came (the Examiner shows its bytes) */
  block: Float32Array = new Float32Array(0);
  blocks = 0;
  pushedAt = 0;
  /** the moments, oldest first; head counts every moment made */
  readonly moments: Moment[] = [];
  made = 0;
  /** a fraction of the next moment due (smooth motion between moments) */
  due = 0;
  /** the long buffer (SPEED 1/360), oldest first: a moment a second, each band the second's loudest, the rest its
   *  mean; `filling` the one filling. Folded at low priority (user: "the 1/360 can be delayed less priority"): once a
   *  second, when the browser is idle */
  readonly seconds: Moment[] = [];
  filling: Moment | null = null;
  private folded = -Infinity;
  private foldN = 0;
  private foldDue = 0;
  private foldAsked = false;
  private last = 0;
  private re = new Float32Array(N);
  private im = new Float32Array(N);
  private hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  private prev = new Float32Array(N / 2);
  private bre = new Float32Array(BASS_N);
  private bim = new Float32Array(BASS_N);
  private bhann = Float32Array.from({ length: BASS_N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (BASS_N - 1)));
  /** per band: its bins in the bass FFT, or -1 (from the main one) */
  private bassEdges: Int32Array | null = null;
  private edges: Int32Array | null = null;
  private edgesRate = 0;
  private shown = 0;
  private draws = new Map<Element, Draw>();
  private frames = new ShownFrames((now) => this.frame(now));
  private tap = (l: Float32Array, r: Float32Array, rate: number) => this.push(l, r, rate);

  /** Draw `fn` each frame while `el` shows; the tap runs while any one does. */
  watch(el: Element, fn: Draw): void {
    this.draws.set(el, fn);
    this.frames.watch(el);
    onShown(el, (on) => {
      this.shown += on ? 1 : -1;
      if (on && this.shown === 1) { audio.blockTaps.add(this.tap); this.last = 0; }
      if (!on && this.shown === 0) audio.blockTaps.delete(this.tap);
    });
  }

  private push(l: Float32Array, r: Float32Array, rate: number): void {
    this.rate = rate;
    let at = this.at, s = this.secAt;
    const sec = this.second, cap = Math.min(sec.length, rate);
    for (let i = 0; i < l.length; i++) {
      this.l[at] = l[i]; this.r[at] = r[i]; at = (at + 1) & (BASS_N - 1);
      sec[s] = 0.5 * (l[i] + r[i]); s = (s + 1) % cap;
    }
    this.at = at; this.secAt = s;
    this.block = l;
    this.blocks++;
    this.pushedAt = performance.now();
  }

  private frame(now: number): void {
    if (!this.last) this.last = now;
    this.due = Math.min(this.due + ((now - this.last) / 1000) * HZ, CATCH_UP);
    this.last = now;
    while (this.due >= 1) { this.moment(now); this.due -= 1; }
    if (now >= this.foldDue && !this.foldAsked) {
      this.foldAsked = true;
      const go = () => { this.foldAsked = false; this.foldDue = performance.now() + SEC_MS; this.fold(performance.now()); };
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2 * SEC_MS }); else setTimeout(go, 50);
    }
    this.draws.forEach((fn, el) => { if (isShown(el)) fn(now); });
  }

  /** the moments made since into seconds; a second closed goes on the buffer; older than five minutes dropped */
  private fold(now: number): void {
    const all = this.moments;
    let k = all.length - 1;
    while (k >= 0 && all[k].t > this.folded) k--;
    for (k++; k < all.length; k++) {
      const m = all[k];
      this.folded = m.t;
      let s = this.filling;
      if (s && m.t - s.t >= SEC_MS) { this.seconds.push(s); s = this.filling = null; }
      if (!s) { this.filling = { ...m, bands: new Float32Array(m.bands) }; this.foldN = 1; continue; }
      const n = ++this.foldN, b = s.bands;
      for (let i = 0; i < BANDS; i++) if (m.bands[i] > b[i]) b[i] = m.bands[i];
      for (const f of SCALARS) s[f] += (m[f] - s[f]) / n;
      if (m.live && !s.live) { s.live = true; s.pc = m.pc; }
    }
    let old = 0;
    while (old < this.seconds.length && now - this.seconds[old].t > LONG_KEEP_MS) old++;
    if (old) this.seconds.splice(0, old);
  }

  private moment(now: number): void {
    const { re, im, hann, l, r } = this;
    const live = now - this.pushedAt < 300;
    let ss = 0, mm = 0, sd = 0, zc = 0, m2 = 0, m4 = 0;
    let prevS = 0;
    for (let i = 0; i < N; i++) {
      const j = (this.at + BASS_N - N + i) & (BASS_N - 1);
      const m = 0.5 * (l[j] + r[j]), sdv = 0.5 * (l[j] - r[j]);
      re[i] = live ? m * hann[i] : 0; im[i] = 0;
      ss += m * m; mm += m * m; sd += sdv * sdv;
      if (i && (m >= 0) !== (prevS >= 0)) zc++;
      prevS = m;
    }
    const mean2 = ss / N;
    for (let i = 0; i < N; i++) { const j = (this.at + BASS_N - N + i) & (BASS_N - 1); const m = 0.5 * (l[j] + r[j]); const q = m * m; m2 += q; m4 += q * q; }
    fft(re, im);
    if (!this.edges || this.edgesRate !== this.rate) {
      const bin = this.rate / N;
      this.edges = Int32Array.from({ length: BANDS + 1 }, (_, b) =>
        Math.max(1, Math.min(N / 2 - 1, Math.round((F_LO * Math.pow(F_HI / F_LO, b / BANDS)) / bin))));
      this.edgesRate = this.rate;
      this.bassEdges = null;
    }
    const half = N / 2, bin = this.rate / N, norm = 4 / (N * N);
    let pSum = 0, pc = 0, logSum = 0, flux = 0;
    const chroma = new Float32Array(12);
    for (let k = 1; k < half; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      const mag = Math.sqrt(p);
      pSum += p; pc += p * k * bin; logSum += Math.log(p + 1e-20);
      const d = mag - this.prev[k]; if (d > 0) flux += d;
      this.prev[k] = mag;
      const f = k * bin;
      if (f >= 55 && f <= 5000) chroma[((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12] += p;
    }
    // the bass FFT: all 4096 samples, for the bands under BASS_HZ
    const bb = this.bassEdges ??= Int32Array.from({ length: BANDS + 1 }, (_, b) => {
      const f = F_LO * Math.pow(F_HI / F_LO, b / BANDS);
      return f < BASS_HZ ? Math.max(1, Math.round(f / (this.rate / BASS_N))) : -1;
    });
    const { bre, bim, bhann } = this;
    for (let i = 0; i < BASS_N; i++) { const j = (this.at + i) & (BASS_N - 1); bre[i] = live ? 0.5 * (l[j] + r[j]) * bhann[i] : 0; bim[i] = 0; }
    fft(bre, bim);
    const bnorm = 4 / (BASS_N * BASS_N);
    const bands = new Float32Array(BANDS);
    const e = this.edges;
    for (let b = 0; b < BANDS; b++) {
      if (bb[b] >= 0 && bb[b + 1] >= 0) {
        let p = 0;
        for (let k = bb[b]; k <= Math.max(bb[b], bb[b + 1] - 1); k++) p = Math.max(p, bre[k] * bre[k] + bim[k] * bim[k]);
        bands[b] = clamp01((10 * Math.log10(p * bnorm + 1e-20) - DB_LO) / (DB_HI - DB_LO));
        continue;
      }
      let p = 0;
      for (let k = e[b]; k <= Math.max(e[b], e[b + 1] - 1); k++) p = Math.max(p, re[k] * re[k] + im[k] * im[k]);
      bands[b] = clamp01((10 * Math.log10(p * norm + 1e-20) - DB_LO) / (DB_HI - DB_LO));
    }
    const centroid = pSum > 0 ? pc / pSum : 0;
    const flat = pSum > 0 ? Math.exp(logSum / (half - 1)) / (pSum / (half - 1)) : 0;
    let best = 0, cSum = 0;
    for (let i = 0; i < 12; i++) { cSum += chroma[i]; if (chroma[i] > chroma[best]) best = i; }
    const kurt = m2 > 0 ? (m4 / N) / ((m2 / N) ** 2) : 0;
    const rmsDb = 10 * Math.log10(mean2 + 1e-20);
    const mo: Moment = {
      t: now,
      level: live ? clamp01((rmsDb + 60) / 60) : 0,
      bright: live && centroid > 0 ? clamp01(Math.log(centroid / 50) / Math.log(12000 / 50)) : 0,
      noisy: live ? clamp01(flat) : 0,
      flux: live ? clamp01((flux / half) * 40) : 0,
      wide: live && mm + sd > 0 ? clamp01(sd / (mm + sd) * 2) : 0,
      zcr: live ? clamp01((zc / N) * 2) : 0,
      peaky: live && kurt > 0 ? clamp01(Math.log10(kurt) / 2) : 0,
      pc: best,
      clarity: live && cSum > 0 ? chroma[best] / cSum : 0,
      bands,
      live,
    };
    this.moments.push(mo);
    if (this.moments.length > KEEP) this.moments.shift();
    this.made++;
  }
}

/** One analysis for all the visualizers. */
export const live = new Live();

export const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const SCALARS = ['level', 'bright', 'noisy', 'flux', 'wide', 'zcr', 'peaky', 'clarity'] as const;
export type Field = 'level' | 'bright' | 'noisy' | 'flux' | 'wide' | 'zcr' | 'peaky' | 'clarity';
/** Each field's short name on a key or an axis, and what it means in its tooltip. */
export const FIELDS: Record<Field, { label: string; title: string }> = {
  level: { label: 'LOUD', title: 'Loudness: RMS, −60 … 0 dBFS' },
  bright: { label: 'BRIGHT', title: 'Brightness: the spectral centroid, 50 Hz … 12 kHz on a log scale' },
  noisy: { label: 'NOISY', title: 'Noisiness: spectral flatness, 0 a pure tone, 1 white noise' },
  flux: { label: 'FLUX', title: 'Change: how much the spectrum moved since the moment before' },
  wide: { label: 'WIDE', title: 'Width: side over mid, 0 mono, 1 all side' },
  zcr: { label: 'ZCR', title: 'Zero crossings a sample: high for hiss and cymbals, low for bass' },
  peaky: { label: 'PEAKY', title: 'Peakiness: the kurtosis of the samples, smooth (0) … spiky transients (1)' },
  clarity: { label: 'TONAL', title: 'Tonality: the loudest pitch class’s share of all twelve' },
};

/** The theme's screen colours (--viz-*: visualizers.css, and css/themes/<theme>.css), read again when the theme
 *  changes. bg is the face's middle, for what hides what is behind it. */
export interface Ink { bg: string; ink: string; hot: string; grid: string; bezel: string; key: string }
let ink: Ink | null = null;
export function theme(el: Element): Ink {
  const key = document.body.className;
  if (ink?.key === key) return ink;
  const cs = getComputedStyle(el);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  ink = { key, bg: v('--viz-screen', 'rgba(255, 255, 255, 0.04)'), ink: v('--viz-screen-ink', '#ffffff'), hot: v('--viz-screen-hot', '#ff4834'), grid: v('--viz-screen-grid', 'rgba(236, 230, 214, 0.2)'), bezel: v('--viz-bezel', '#0b0c0e') };
  return ink;
}

/** Size a canvas to its box (device pixels, at most 2×) and hand back its context, cleared (the screen's face is
 *  the canvas's CSS background, visualizers.css). */
const boxes = new WeakMap<Element, [number, number]>();
let sizer: ResizeObserver | null = null;
/** A canvas's CSS box, as a ResizeObserver last said (reading clientWidth in a frame forced a layout of the page,
 *  3 s in 10 with the console's other writes) */
function box(cv: HTMLCanvasElement): [number, number] {
  let b = boxes.get(cv);
  if (b) return b;
  sizer ??= new ResizeObserver((es) => es.forEach((e) => boxes.set(e.target, [e.contentRect.width, e.contentRect.height])));
  sizer.observe(cv);
  b = [0, 0];
  boxes.set(cv, b);
  return b;
}

/** A module's screen: the canvas `id` draws on, behind the meter glass. */
export const screenHtml = (id: string) => `<div class="wbs-mod-meter viz-screen"><canvas data-viz="${id}" role="img"></canvas></div>`;

export function screen(cv: HTMLCanvasElement, c: Ink): { g: CanvasRenderingContext2D; w: number; h: number } | null {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const [bw, bh] = box(cv);
  const w = Math.round(bw * dpr), h = Math.round(bh * dpr);
  if (!w || !h) return null;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d');
  if (!g) return null;
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

/** A 3D point turned by yaw (about y) and pitch (about x), then put in perspective: [sx, sy, depth]. */
export function view3(x: number, y: number, z: number, yaw: number, pitch: number, cx: number, cy: number, s: number): [number, number, number] {
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
  const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  const k = 3.2 / (3.2 - z2);
  return [cx + x1 * s * k, cy - y1 * s * k, z2];
}

/** Drag on a screen to turn what it shows; a slow turn of its own when let go. */
export function orbit(el: HTMLElement): { yaw: number; pitch: number; tick(dt: number): void } {
  const o = { yaw: 0.6, pitch: 0.35, held: false, tick(dt: number) { if (!this.held) this.yaw += dt * 0.15; } };
  let x0 = 0, y0 = 0;
  el.addEventListener('pointerdown', (e) => { o.held = true; x0 = e.clientX; y0 = e.clientY; el.setPointerCapture(e.pointerId); e.stopPropagation(); });
  el.addEventListener('pointermove', (e) => {
    if (!o.held) return;
    o.yaw += (e.clientX - x0) * 0.01; o.pitch = Math.max(-1.4, Math.min(1.4, o.pitch + (e.clientY - y0) * 0.01));
    x0 = e.clientX; y0 = e.clientY;
  });
  const up = () => { o.held = false; };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return o;
}
