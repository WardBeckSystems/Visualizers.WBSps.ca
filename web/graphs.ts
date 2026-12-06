/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * CM-8 2D GRAPHS (VISUALIZER.2D-Graphs, after VISUALIZER.Like.audio's Scatter2D): a scatter of the last ten
 * seconds, a point a moment, x and y picked on the keys below; the newest glows, the past fades. A trail joins the
 * last second so the way the sound moves reads at a glance.
 */
import { live, RECENT, theme, screen, FIELDS, screenHtml, type Field } from './analysis';
import { module } from '../../src/modules/wbs-module';

export const X_FIELDS: Field[] = ['bright', 'noisy', 'wide', 'zcr'];
export const Y_FIELDS: Field[] = ['level', 'flux', 'peaky', 'clarity'];
const KEY = 'xtm.viz.2d';

/** CM-8 2D GRAPHS's face (docs/MODULE-CONTRACT.md): its screen and keys. */
export const graphsFace = (): string =>
  module({ model: 'CM-8', does: '2D GRAPHS', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': '2d' },
    body: screenHtml('2d'),
    groups: [
      { title: 'ACROSS', cols: 4, keys: X_FIELDS.map((f) => ({ label: FIELDS[f].label, title: FIELDS[f].title, attrs: { 'data-viz-x': f } })) },
      { title: 'UP', cols: 4, keys: Y_FIELDS.map((f) => ({ label: FIELDS[f].label, title: FIELDS[f].title, attrs: { 'data-viz-y': f } })) },
    ] });

export class Graphs {
  private x: Field = 'bright';
  private y: Field = 'level';

  constructor(private mod: HTMLElement, private cv: HTMLCanvasElement) {
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (X_FIELDS.includes(s.x)) this.x = s.x; if (Y_FIELDS.includes(s.y)) this.y = s.y; } catch {}
    mod.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-viz-x], [data-viz-y]');
      if (!k) return;
      if (k.dataset.vizX) this.x = k.dataset.vizX as Field; else this.y = k.dataset.vizY as Field;
      try { localStorage.setItem(KEY, JSON.stringify({ x: this.x, y: this.y })); } catch {}
      this.keys();
    });
    this.keys();
    live.watch(cv, () => this.draw());
  }

  private keys(): void {
    this.mod.querySelectorAll<HTMLElement>('[data-viz-x], [data-viz-y]').forEach((k) => {
      const on = k.dataset.vizX ? k.dataset.vizX === this.x : k.dataset.vizY === this.y;
      k.classList.toggle('active', on);
      k.setAttribute('aria-pressed', String(on));
    });
    this.cv.title = `Each point a moment of the last 10 s: across, ${FIELDS[this.x].title}; up, ${FIELDS[this.y].title}`;
  }

  private draw(): void {
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const pad = w * 0.08;
    const X = (v: number) => pad + v * (w - 2 * pad), Y = (v: number) => h - pad - v * (h - 2 * pad);
    // the grid: quarters
    g.strokeStyle = c.grid; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 4; i++) { g.moveTo(X(i / 4), Y(0)); g.lineTo(X(i / 4), Y(1)); g.moveTo(X(0), Y(i / 4)); g.lineTo(X(1), Y(i / 4)); }
    g.stroke();
    g.fillStyle = c.grid;
    g.font = `700 ${Math.round(pad * 0.55)}px ui-monospace, monospace`;
    g.textAlign = 'right'; g.fillText(FIELDS[this.x].label, X(1), h - pad * 0.25);
    g.save(); g.translate(pad * 0.7, Y(1)); g.rotate(-Math.PI / 2); g.textAlign = 'right'; g.fillText(FIELDS[this.y].label, 0, 0); g.restore();
    const ms = live.moments, o = Math.max(0, ms.length - RECENT), n = ms.length - o;
    const r = Math.max(1.5, w / 160);
    for (let i = 0; i < n; i++) {
      const m = ms[o + i];
      if (!m.live) continue;
      const age = (n - 1 - i) / n;
      g.globalAlpha = 0.15 + 0.85 * (1 - age) ** 2;
      g.fillStyle = age < 0.02 ? c.hot : c.ink;
      g.fillRect(X(m[this.x]) - r / 2, Y(m[this.y]) - r / 2, r, r);
    }
    // the last second as a trail
    g.globalAlpha = 0.8; g.strokeStyle = c.hot; g.lineWidth = Math.max(1, r / 2);
    g.beginPath();
    for (let i = Math.max(0, n - 24); i < n; i++) { const m = ms[o + i]; i === Math.max(0, n - 24) ? g.moveTo(X(m[this.x]), Y(m[this.y])) : g.lineTo(X(m[this.x]), Y(m[this.y])); }
    g.stroke();
    g.globalAlpha = 1;
  }
}
