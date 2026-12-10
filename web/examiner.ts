/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * CM-12 EXAMINER (VISUALIZER.Examiner, after the Scanalyzer Examiner's radial waveform and field table): a close
 * look at what is arriving. On the screen, the last second wrapped round a ring (drawRadialWaveform: each spoke
 * the loudest positive peak outward and the loudest negative inward of its slice, the write head at 3 o'clock
 * going clockwise). Below it, the raw block: its rate and length, peak, RMS, crest, DC offset, samples at full
 * scale, and the first sample as it lies in memory (32-bit float, little-endian bytes).
 */
import { live, theme, screen, screenHtml } from './analysis';
import { putText } from '../../src/modules/visible-loop';
import { module } from '../../src/modules/wbs-module';

const SPOKES = 360;
export const ROWS: { id: string; label: string; title: string }[] = [
  { id: 'fmt', label: 'FMT', title: 'The block: sample rate, samples in it, the format' },
  { id: 'peak', label: 'PEAK', title: 'The loudest sample of the block, dBFS' },
  { id: 'rms', label: 'RMS', title: 'The block’s RMS, dBFS' },
  { id: 'crest', label: 'CREST', title: 'Peak over RMS, dB: high for drums, 3 dB for a sine' },
  { id: 'dc', label: 'DC', title: 'The block’s mean: a DC offset' },
  { id: 'clip', label: 'CLIP', title: 'Samples at or over full scale in the block' },
  { id: 'hex', label: 'HEX', title: 'The first sample as it lies in memory: 32-bit float, little-endian bytes' },
];
const db = (v: number) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');

/** CM-12 EXAMINER's face (docs/MODULE-CONTRACT.md): its screen and keys. */
export const examinerFace = (): string =>
  module({ model: 'CM-12', does: 'EXAMINER', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': 'examiner' },
    body: screenHtml('examiner') + `<div class="wbs-lines viz-fields">${ROWS.map((r) =>
      `<div class="wbs-line" title="${r.title}"><b>${r.label}</b><span data-viz-row="${r.id}"></span></div>`).join('')}</div>` });

export class Examiner {
  private cells = new Map<string, HTMLElement>();
  private seen = -1;
  private bytes = new DataView(new ArrayBuffer(4));

  constructor(mod: HTMLElement, private cv: HTMLCanvasElement) {
    mod.querySelectorAll<HTMLElement>('[data-viz-row]').forEach((el) => this.cells.set(el.dataset.vizRow!, el));
    cv.title = 'The last second round a ring: each spoke the loudest peak out and in of its slice; the write head at 3 o’clock, clockwise';
    live.watch(cv, () => this.draw());
  }

  private draw(): void {
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.47;
    const base = R * 0.62, reach = R * 0.36;
    g.strokeStyle = c.grid; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, base, 0, 2 * Math.PI); g.stroke();
    const sec = live.second, cap = Math.min(sec.length, live.rate), per = Math.floor(cap / SPOKES);
    const quiet = performance.now() - live.pushedAt > 300;
    g.strokeStyle = c.ink; g.lineWidth = Math.max(1, (2 * Math.PI * base) / SPOKES * 0.6);
    g.beginPath();
    for (let k = 0; k < SPOKES && !quiet; k++) {
      // spoke k: the slice k back from the write head, oldest at 3 o'clock going clockwise to the newest
      const from = (live.secAt + k * per) % cap;
      let hi = 0, lo = 0;
      for (let i = 0; i < per; i++) { const v = sec[(from + i) % cap]; if (v > hi) hi = v; if (v < lo) lo = v; }
      const a = (k / SPOKES) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
      g.moveTo(cx + ca * (base + lo * reach), cy + sa * (base + lo * reach));
      g.lineTo(cx + ca * (base + hi * reach), cy + sa * (base + hi * reach));
    }
    g.stroke();
    // the write head
    g.strokeStyle = c.hot; g.lineWidth = Math.max(1.5, w / 200);
    g.beginPath(); g.moveTo(cx + base - reach, cy); g.lineTo(cx + base + reach, cy); g.stroke();
    this.table();
  }

  /** the field table, once a block (the text is written only when it changes) */
  private table(): void {
    if (live.blocks === this.seen) return;
    this.seen = live.blocks;
    const b = live.block;
    const quiet = performance.now() - live.pushedAt > 300 || !b.length;
    let peak = 0, sum = 0, sq = 0, clip = 0;
    for (let i = 0; i < b.length; i++) { const v = b[i], a = Math.abs(v); if (a > peak) peak = a; sum += v; sq += v * v; if (a >= 1) clip++; }
    const rms = b.length ? Math.sqrt(sq / b.length) : 0;
    this.bytes.setFloat32(0, b[0] ?? 0, true);
    const hex = [0, 1, 2, 3].map((i) => this.bytes.getUint8(i).toString(16).padStart(2, '0')).join(' ').toUpperCase();
    const v: Record<string, string> = quiet ? { fmt: 'NO INPUT', peak: '', rms: '', crest: '', dc: '', clip: '', hex: '' } : {
      fmt: `${(live.rate / 1000).toFixed(1)}k · ${b.length} · F32`,
      peak: db(peak), rms: db(rms), crest: rms > 0 ? (20 * Math.log10(peak / rms)).toFixed(1) : '',
      dc: (sum / b.length).toExponential(1), clip: String(clip), hex,
    };
    this.cells.forEach((el, id) => putText(el, v[id] ?? ''));
  }
}
