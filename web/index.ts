/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * VISUALIZERS: the Scanalyzer suite's visualizers (stage 08_VISUALIZERS) as modules in the XTM's data tab, live on
 * what the XTM meters. VISUALIZER.Like.audio's viewers draw records a host hands them; here every record is a
 * moment of the input (analysis.ts). The model numbers go on from SCANALYZERS' CM-1 … CM-7 (CM = Code Module).
 * One file per module, its face and its drawing; what they share (the measures, the screen) in analysis.ts.
 *
 *   CM-13 SPHERE       3 units  the spectrogram on a turning sphere; HOLD, DOTS / LINES / FACES, CLEAR, HEAT, EXAG (sphere.ts)
 *   CM-8  2D GRAPHS    2 units  a scatter of two measures, picked on its keys (graphs.ts)
 *   CM-9  3D CLOUD     2 units  three measures in a turning cube, each axis picked on its keys (cloud.ts)
 *   CM-10 4D FACE BALL 3 units  the cloud in a 32-face ball, pulled to its pitch's face (faceball.ts)
 *   CM-11 5D VECTORS   2 units  five measures on parallel axes (multivector.ts)
 *   CM-12 EXAMINER     2 units  the last second round a ring and the raw block's fields (examiner.ts)
 */
import { Sphere, sphereFace } from './sphere';
import { Graphs, graphsFace } from './graphs';
import { Cloud, cloudFace } from './cloud';
import { FaceBall, faceBallFace } from './faceball';
import { MultiVector, multiVectorFace } from './multivector';
import { Examiner, examinerFace } from './examiner';

/** The six modules' markup (docs/MODULE-CONTRACT.md), in rack order. */
function markup(): string {
  return [sphereFace(), graphsFace(), cloudFace(), faceBallFace(), multiVectorFace(), examinerFace()].join('');
}

/**
 * The keys hidden in the bottom screw (user, 2026-12-06: "all this shows up when you press the bottom screw"): a
 * module's key groups (SHOW / HEAT / EXAG / SPEED, ACROSS / UP / DEPTH …) are put away, the screen filling the face;
 * a press on the screw under the module's name brings them out, another puts them away (as the racks' RECEIVER).
 */
function settingsScrews(mods: HTMLElement[]): void {
  for (const m of mods) {
    if (!m.querySelector(':scope > .wbs-mod-grp')) continue;
    const name = m.querySelector('.wbs-mod-does')?.textContent?.trim() || m.dataset.vizMod || '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'viz-cfg-screw';
    b.title = `${name}: its keys (press again to put them away)`;
    b.setAttribute('aria-label', `${name} keys`);
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => {
      const open = m.classList.toggle('viz-cfg-open');
      b.setAttribute('aria-expanded', String(open));
    });
    m.append(b);
  }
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
  settingsScrews(mods);
  return mods;
}
