# Test: VISUALIZERS

CM-8 … CM-13 in the data tab: the input's moments drawn as graphs, clouds, a face ball, vectors, the examiner and a sphere.

## Automated

From the XTM ([XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca), where this repo is a submodule):

```sh
node tools/module-test.mjs Visualizers.WBSps.ca
```

It runs what [test/module-test.json](test/module-test.json) lists:

- links: every link in this repo's Markdown and HTML resolves, files tracked by git, `#anchors` on their headings
- browser: the XTM built and opened headless, ANALYZERS → DATA pressed: at least 3 modules; CM-13, CM-8, CM-9, CM-10, CM-11, CM-12 shown; no part spilling out of a module, no script error

Exit 0: every part passed or was skipped. A failure says why under the summary table; the screenshot is in the scratch folder.

## By hand

Start the Audio Tap (`http://localhost:8467`) and open the XTM.

1. Play audio into the meters and open ANALYZERS → DATA.
2. CM-13 SPHERE turns; HOLD freezes the spectrum (still turning), DOTS / LINES, HEAT, EXAG ×1 … ×8 change how it draws.
3. CM-8: pick ACROSS and UP on its keys; the scatter follows the last 10 s with a trail.
4. CM-9: drag the cube to turn it. CM-10: a tonal sound pulls the points toward its pitch class. CM-11: five axes, a line a moment.
5. CM-12: the radial waveform and the block's numbers (rate, peak, RMS, crest, DC).
6. Leave the view: the tap, the FFT and the drawing stop.

## Links

[.github/workflows/links.yml](.github/workflows/links.yml) checks every Markdown link on each push, pull request and weekly
(two at a time; a 429 counts as fine). Outside links from here: add `--external` to the command above.
