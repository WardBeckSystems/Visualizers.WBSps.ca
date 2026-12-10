/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * CM-10 4D FACE BALL (VISUALIZER.4D-FaceBall, after VISUALIZER.Like.audio's FaceBall4D and its solid.mjs): the 3D
 * cloud (across BRIGHT, up LOUD, in depth NOISY) inside a truncated icosahedron, and a fourth dimension as a pull:
 * each moment is pulled toward the face of its loudest pitch class, as hard as the sound is tonal. The twelve
 * pentagons are the twelve pitch classes round the circle of fifths. A clearly tonal passage gathers on its
 * key's faces; noise stays in the middle (a moment that resists the pull disagrees with its pitch).
 * Drag to turn it.
 *
 * The solid is built, not tabled, as in solid.mjs: truncate a regular icosahedron (each of its 12 vertices
 * becomes a pentagon, each of its 30 edges two vertices: 60), and the edges are the pairs at the shortest
 * distance (90). V − E + F = 60 − 90 + 32 = 2.
 */
import { live, RECENT, theme, screen, view3, orbit, PITCHES, screenHtml } from './analysis';
import { module } from '../../src/modules/wbs-module';

type V3 = [number, number, number];
const PHI = (1 + Math.sqrt(5)) / 2;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const d2 = (a: V3, b: V3) => { const d = sub(a, b); return d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; };
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function solid(): { verts: V3[]; edges: [number, number][]; pentagons: V3[] } {
  const ico: V3[] = [];
  for (const s of [1, -1]) for (const t of [1, -1]) ico.push([0, s, t * PHI], [s, t * PHI, 0], [t * PHI, 0, s]);
  const verts: V3[] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
    if (Math.abs(d2(ico[i], ico[j]) - 4) > 1e-9) continue; // an icosahedron edge (length 2)
    const a = ico[i], b = ico[j];
    verts.push([a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3, a[2] + (b[2] - a[2]) / 3],
      [a[0] + (2 * (b[0] - a[0])) / 3, a[1] + (2 * (b[1] - a[1])) / 3, a[2] + (2 * (b[2] - a[2])) / 3]);
  }
  const R = Math.hypot(...verts[0]);
  const vs = verts.map((v) => [v[0] / R, v[1] / R, v[2] / R] as V3);
  const e2 = d2(vs[0], vs.reduce((m, v, i) => (i && d2(vs[0], v) < d2(vs[0], m) ? v : m), vs[1]));
  const edges: [number, number][] = [];
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) if (Math.abs(d2(vs[i], vs[j]) - e2) < 1e-6) edges.push([i, j]);
  // the pentagons in circle-of-fifths order: walk from the top, each next the nearest unused neighbour
  const centres = ico.map(norm);
  const order: V3[] = [centres.reduce((m, v) => (v[1] > m[1] ? v : m))];
  while (order.length < 12) {
    const at = order[order.length - 1];
    order.push(centres.filter((v) => !order.includes(v)).reduce((m, v) => (d2(at, v) < d2(at, m) ? v : m)));
  }
  return { verts: vs, edges, pentagons: order };
}
const SOLID = solid();
/** pitch class → its pentagon (C, G, D, A … round the fifths) */
const FACE_OF = Array.from({ length: 12 }, (_, pc) => SOLID.pentagons[(pc * 7) % 12]);

/** CM-10 4D FACE BALL's face (docs/MODULE-CONTRACT.md): its screen. */
export const faceBallFace = (): string =>
  module({ model: 'CM-10', does: '4D FACE BALL', cls: 'viz-mod', attrs: { 'data-rack-units': 3, 'data-viz-mod': '4d' }, body: screenHtml('4d') });

export class FaceBall {
  private o;
  private last = 0;

  constructor(private cv: HTMLCanvasElement) {
    this.o = orbit(cv);
    cv.title = 'The 3D cloud in a ball of 32 faces: each moment pulled to the pentagon of its loudest pitch class (round the circle of fifths), as hard as the sound is tonal. Drag to turn it';
    live.watch(cv, (now) => this.draw(now));
  }

  private draw(now: number): void {
    this.o.tick(this.last ? Math.min(0.1, (now - this.last) / 1000) : 0);
    this.last = now;
    const c = theme(this.cv);
    const s = screen(this.cv, c);
    if (!s) return;
    const { g, w, h } = s;
    const S = Math.min(w, h) * 0.4, cx = w / 2, cy = h / 2;
    const P = (v: V3) => view3(v[0], v[1], v[2], this.o.yaw, this.o.pitch, cx, cy, S);
    const pv = SOLID.verts.map(P);
    // the far edges faint, the near ones plain
    for (const near of [false, true]) {
      g.strokeStyle = c.grid; g.lineWidth = near ? 1.5 : 1; g.globalAlpha = near ? 1 : 0.45;
      g.beginPath();
      for (const [a, b] of SOLID.edges) {
        if ((pv[a][2] + pv[b][2] > 0) !== near) continue;
        g.moveTo(pv[a][0], pv[a][1]); g.lineTo(pv[b][0], pv[b][1]);
      }
      g.stroke();
    }
    // the near pentagons named
    g.globalAlpha = 1; g.fillStyle = c.grid; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${Math.round(w / 24)}px ui-monospace, monospace`;
    FACE_OF.forEach((f, pc) => { const p = P(f); if (p[2] > 0.1) g.fillText(PITCHES[pc], p[0], p[1]); });
    const ms = live.moments, o = Math.max(0, ms.length - RECENT), n = ms.length - o;
    const pts: [number, number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const m = ms[o + i];
      if (!m.live) continue;
      const free: V3 = [(m.bright * 2 - 1) * 0.5, (m.level * 2 - 1) * 0.5, (m.noisy * 2 - 1) * 0.5];
      const f = FACE_OF[m.pc];
      // seated on its face, a little scattered by where it sits in the cube
      const seat: V3 = norm([f[0] + free[0] * 0.3, f[1] + free[1] * 0.3, f[2] + free[2] * 0.3]).map((x) => x * 0.95) as V3;
      const pull = Math.min(1, Math.max(0, (m.clarity - 1 / 12) / 0.35));
      const p = P([free[0] + (seat[0] - free[0]) * pull, free[1] + (seat[1] - free[1]) * pull, free[2] + (seat[2] - free[2]) * pull]);
      pts.push([p[0], p[1], p[2], (n - 1 - i) / n]);
    }
    pts.sort((a, b) => a[2] - b[2]);
    const r = Math.max(1.5, w / 140);
    for (const [x, y, z, age] of pts) {
      const k = (1 - age) * (0.55 + 0.45 * (z + 1) / 2);
      g.globalAlpha = 0.12 + 0.88 * k * k;
      g.fillStyle = age < 0.02 ? c.hot : c.ink;
      const rr = r * (0.6 + 0.8 * (1 - age));
      g.fillRect(x - rr / 2, y - rr / 2, rr, rr);
    }
    g.globalAlpha = 1;
  }
}
