/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * CM-9 3D CLOUD (VISUALIZER.3D-PointCloud, after VISUALIZER.Like.audio's Cloud3D): the last ten seconds as a
 * cloud in a turning cube, a point a moment: across BRIGHT, up LOUD, in depth NOISY. Drag to turn it; let go and
 * it turns slowly on its own. The newest glows; the past fades and shrinks.
 */
import { live, theme, screen, view3, orbit, FIELDS } from './analysis';

const EDGES: [number, number][] = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const CORNERS = Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);

export class Cloud {
  private o;
  private last = 0;

  constructor(private cv: HTMLCanvasElement) {
    this.o = orbit(cv);
    cv.title = `The last 10 s as a cloud, a point a moment: across ${FIELDS.bright.label.toLowerCase()}, up ${FIELDS.level.label.toLowerCase()}, in depth ${FIELDS.noisy.label.toLowerCase()}. Drag to turn it`;
    live.watch(cv, (now) => this.draw(now));
  }

  private draw(now: number): void {
    this.o.tick(this.last ? Math.min(0.1, (now - this.last) / 1000) : 0);
    this.last = now;
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const S = Math.min(w, h) * 0.3, cx = w / 2, cy = h / 2;
    const P = (x: number, y: number, z: number) => view3(x, y, z, this.o.yaw, this.o.pitch, cx, cy, S);
    g.strokeStyle = c.grid; g.lineWidth = 1;
    g.beginPath();
    for (const [a, b] of EDGES) { const p = P(...(CORNERS[a] as [number, number, number])), q = P(...(CORNERS[b] as [number, number, number])); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); }
    g.stroke();
    g.fillStyle = c.grid;
    g.font = `700 ${Math.round(w / 26)}px ui-monospace, monospace`;
    g.textAlign = 'center';
    const lab = (t: string, x: number, y: number, z: number) => { const p = P(x, y, z); g.fillText(t, p[0], p[1]); };
    lab(FIELDS.bright.label, 0, -1.25, 1); lab(FIELDS.level.label, -1.25, 0, 1); lab(FIELDS.noisy.label, 1.25, -1, 0);
    const ms = live.moments, n = ms.length;
    const pts: [number, number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const m = ms[i];
      if (!m.live) continue;
      const p = P(m.bright * 2 - 1, m.level * 2 - 1, m.noisy * 2 - 1);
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
