/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * VISUALIZERS: the Scanalyzer suite's visualizers (stage 08_VISUALIZERS) as modules in the XTM's data tab, live on
 * what the XTM meters. VISUALIZER.Like.audio's viewers draw records a host hands them; here every record is a
 * moment of the input (analysis.ts). The model numbers go on from SCANALYZERS' CM-1 … CM-7 (CM = Code Module).
 *
 *   CM-13 SPHERE       3 units  the spectrogram on a turning sphere; HOLD, DOTS / LINES / FACES, CLEAR, HEAT, EXAG (sphere.ts)
 *   CM-8  2D GRAPHS    2 units  a scatter of two measures, picked on its keys (graphs.ts)
 *   CM-9  3D CLOUD     2 units  three measures in a turning cube, each axis picked on its keys (cloud.ts)
 *   CM-10 4D FACE BALL 3 units  the cloud in a 32-face ball, pulled to its pitch's face (faceball.ts)
 *   CM-11 5D VECTORS   2 units  five measures on parallel axes (multivector.ts)
 *   CM-12 EXAMINER     2 units  the last second round a ring and the raw block's fields (examiner.ts)
 */
import { module } from '../../src/modules/wbs-module';
import { FIELDS } from './analysis';
import { Sphere, HEATS, EXAGS } from './sphere';
import { Graphs, X_FIELDS, Y_FIELDS } from './graphs';
import { Cloud, Z_FIELDS } from './cloud';
import { FaceBall } from './faceball';
import { MultiVector } from './multivector';
import { Examiner, ROWS } from './examiner';

const screenHtml = (id: string) => `<div class="wbs-mod-meter viz-screen"><canvas data-viz="${id}" role="img"></canvas></div>`;

/** The six modules' markup (docs/MODULE-CONTRACT.md), in rack order. */
function markup(): string {
  return [
    module({ model: 'CM-13', does: 'SPHERE', cls: 'viz-mod', attrs: { 'data-rack-units': 3, 'data-viz-mod': 'sphere' }, body: screenHtml('sphere'),
      groups: [
        { title: 'SHOW', cols: 5, keys: [
          { label: 'HOLD', title: 'Freeze the picture (it keeps turning) to look all round it; again to go live', attrs: { 'data-viz-sphere': 'hold' } },
          { label: 'DOTS', title: 'Each band a point', attrs: { 'data-viz-sphere': 'show:dots' } },
          { label: 'LINES', title: 'Connect the dots: each moment\u2019s bands joined into a line', attrs: { 'data-viz-sphere': 'show:lines' } },
          { label: 'FACES', title: 'The surface between the moments filled, coloured by how loud', attrs: { 'data-viz-sphere': 'show:faces' } },
          { label: 'CLEAR', title: 'Blank the sphere; it fills again from now', attrs: { 'data-viz-sphere': 'clear' } },
        ] },
        { title: 'HEAT', cols: HEATS.length, keys: HEATS.map((x) => ({ label: x.label, title: x.title, attrs: { 'data-viz-sphere': `heat:${x.id}` } })) },
        { title: 'EXAG', cols: EXAGS.length, keys: EXAGS.map((x) => ({ label: `\u00d7${x}`, title: `How far a full-scale band stands out: \u00d7${x}`, attrs: { 'data-viz-sphere': `exag:${x}` } })) },
      ] }),
    module({ model: 'CM-8', does: '2D GRAPHS', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': '2d' },
      body: screenHtml('2d'),
      groups: [
        { title: 'ACROSS', cols: 4, keys: X_FIELDS.map((f) => ({ label: FIELDS[f].label, title: FIELDS[f].title, attrs: { 'data-viz-x': f } })) },
        { title: 'UP', cols: 4, keys: Y_FIELDS.map((f) => ({ label: FIELDS[f].label, title: FIELDS[f].title, attrs: { 'data-viz-y': f } })) },
      ] }),
    module({ model: 'CM-9', does: '3D CLOUD', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': '3d' }, body: screenHtml('3d'),
      groups: ([['x', 'ACROSS', X_FIELDS], ['y', 'UP', Y_FIELDS], ['z', 'DEPTH', Z_FIELDS]] as const).map(([a, title, fs]) =>
        ({ title, cols: 4, keys: fs.map((f) => ({ label: FIELDS[f].label, title: FIELDS[f].title, attrs: { 'data-viz-3d': `${a}:${f}` } })) })) }),
    module({ model: 'CM-10', does: '4D FACE BALL', cls: 'viz-mod', attrs: { 'data-rack-units': 3, 'data-viz-mod': '4d' }, body: screenHtml('4d') }),
    module({ model: 'CM-11', does: '5D VECTORS', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': '5d' }, body: screenHtml('5d') }),
    module({ model: 'CM-12', does: 'EXAMINER', cls: 'viz-mod', attrs: { 'data-rack-units': 2, 'data-viz-mod': 'examiner' },
      body: screenHtml('examiner') + `<div class="wbs-lines viz-fields">${ROWS.map((r) =>
        `<div class="wbs-line" title="${r.title}"><b>${r.label}</b><span data-viz-row="${r.id}"></span></div>`).join('')}</div>` }),
  ].join('');
}

/** Build the six modules and put them after `after` (the data tab's eye). */
export function mountVisualizers(after: Element): HTMLElement[] {
  const t = document.createElement('template');
  t.innerHTML = markup();
  const mods = [...t.content.children] as HTMLElement[];
  after.after(...mods);
  const at = (id: string) => mods.find((m) => m.dataset.vizMod === id)!;
  const cv = (id: string) => at(id).querySelector<HTMLCanvasElement>('canvas')!;
  new Sphere(at('sphere'), cv('sphere'));
  new Graphs(at('2d'), cv('2d'));
  new Cloud(at('3d'), cv('3d'));
  new FaceBall(cv('4d'));
  new MultiVector(cv('5d'));
  new Examiner(at('examiner'), cv('examiner'));
  return mods;
}
