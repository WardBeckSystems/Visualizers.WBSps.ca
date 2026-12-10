/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * CM-9 3D CLOUD (VISUALIZER.3D-PointCloud, after VISUALIZER.Like.audio's Cloud3D): the last ten seconds (SPEED, as CM-8) as a
 * cloud in a turning cube, a point a moment: across, up and in depth what the keys pick (user, 2026-12-05: "the cloud
 * needs to be able to pick the axis"; BRIGHT, LOUD, NOISY at first). Drag to turn it; let go and it turns slowly on
 * its own. The newest glows; the past fades and shrinks.
 */
import { live, theme, screen, view3, orbit, FIELDS, screenHtml, span, spanWords, speedGroup, SLOWS, type Field } from './analysis';
import { X_FIELDS, Y_FIELDS } from './graphs';
import { module } from '../../src/modules/wbs-module';

export { X_FIELDS, Y_FIELDS };
export const Z_FIELDS: Field[] = ['noisy', 'wide', 'flux', 'clarity'];
const KEY = 'xtm.viz.3d';

const EDGES: [number, number][] = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const CORNERS = Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);

/** CM-9 3D CLOUD's face (docs/MODULE-CONTRACT.md): its screen and keys. */
export const cloudFace = (): string =>
  module({ model: 'CM-9', does: '3D CLOUD', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': '3d' }, body: screenHtml('3d'),
    groups: ([['x', 'ACROSS', X_FIELDS], ['y', 'UP', Y_FIELDS], ['z', 'DEPTH', Z_FIELDS]] as const).map(([a, title, fs]) =>
      ({ title: title as string, cols: 4, keys: fs.map((f) => ({ label: FIELDS[f].label, title: FIELDS[f].title, attrs: { 'data-viz-3d': `${a}:${f}` } as Record<string, string> })) })).concat(speedGroup()) });

export class Cloud {
  private o;
  private last = 0;
  private slow = 1;
  private ax: Record<'x' | 'y' | 'z', Field> = { x: 'bright', y: 'level', z: 'noisy' };

  constructor(private mod: HTMLElement, private cv: HTMLCanvasElement) {
    this.o = orbit(cv);
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (X_FIELDS.includes(s.x)) this.ax.x = s.x;
      if (Y_FIELDS.includes(s.y)) this.ax.y = s.y;
      if (Z_FIELDS.includes(s.z)) this.ax.z = s.z;
      if (SLOWS.includes(s.slow)) this.slow = s.slow;
    } catch {}
    mod.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-viz-3d], [data-viz-slow]');
      if (!k) return;
      if (k.dataset.vizSlow) this.slow = Number(k.dataset.vizSlow);
      else { const [a, f] = k.getAttribute('data-viz-3d')!.split(':') as ['x' | 'y' | 'z', Field]; this.ax[a] = f; }
      try { localStorage.setItem(KEY, JSON.stringify({ ...this.ax, slow: this.slow })); } catch {}
      this.keys();
    });
    this.keys();
    live.watch(cv, (now) => this.draw(now));
  }

  private keys(): void {
    this.mod.querySelectorAll<HTMLElement>('[data-viz-slow]').forEach((k) => {
      const on = Number(k.dataset.vizSlow) === this.slow;
      k.classList.toggle('active', on);
      k.setAttribute('aria-pressed', String(on));
    });
    this.mod.querySelectorAll<HTMLElement>('[data-viz-3d]').forEach((k) => {
      const [a, f] = k.getAttribute('data-viz-3d')!.split(':') as ['x' | 'y' | 'z', Field];
      const on = this.ax[a] === f;
      k.classList.toggle('active', on);
      k.setAttribute('aria-pressed', String(on));
    });
    const { x, y, z } = this.ax;
    this.cv.title = `The last ${spanWords(this.slow)} as a cloud, a point a moment: across, ${FIELDS[x].title}; up, ${FIELDS[y].title}; in depth, ${FIELDS[z].title}. Drag to turn it`;
  }

  private draw(now: number): void {
    this.o.tick(this.last ? Math.min(0.1, (now - this.last) / 1000) : 0);
    this.last = now;
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const S = Math.min(w, h) * 0.22, cx = w / 2, cy = h / 2;
    const P = (x: number, y: number, z: number) => view3(x, y, z, this.o.yaw, this.o.pitch, cx, cy, S);
    g.strokeStyle = c.grid; g.lineWidth = 1;
    g.beginPath();
    for (const [a, b] of EDGES) { const p = P(...(CORNERS[a] as [number, number, number])), q = P(...(CORNERS[b] as [number, number, number])); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); }
    g.stroke();
    g.fillStyle = c.grid;
    g.font = `700 ${Math.round(w / 26)}px ui-monospace, monospace`;
    g.textAlign = 'center';
    const lab = (t: string, x: number, y: number, z: number) => { const p = P(x, y, z); g.fillText(t, p[0], p[1]); };
    const { x: fx, y: fy, z: fz } = this.ax;
    lab(FIELDS[fx].label, 0, -1.25, 1); lab(FIELDS[fy].label, -1.25, 0, 1); lab(FIELDS[fz].label, 1.25, -1, 0);
    const ms = span(this.slow), o = 0, n = ms.length;
    const pts: [number, number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const m = ms[o + i];
      if (!m.live) continue;
      const p = P(m[fx] * 2 - 1, m[fy] * 2 - 1, m[fz] * 2 - 1);
      pts.push([p[0], p[1], p[2], (n - 1 - i) / n]);
    }
    pts.sort((a, b) => a[2] - b[2]);
    const r = Math.max(1.5, w / 150);
    for (const [x, y, z, age] of pts) {
      const k = (1 - age) * (0.6 + 0.4 * (z + 1.7) / 3.4);
      g.globalAlpha = 0.12 + 0.88 * k * k;
      g.fillStyle = age < 0.02 ? c.hot : c.ink;
      const rr = r * (0.6 + 0.8 * (1 - age));
      g.fillRect(x - rr / 2, y - rr / 2, rr, rr);
    }
    g.globalAlpha = 1;
  }
}
