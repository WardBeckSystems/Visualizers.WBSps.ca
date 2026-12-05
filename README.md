# Visualizers.WBSps.ca

VISUALIZERS, modules of the Ward-Beck XTM's data tab: the Scanalyzer suite's visualizers (its stage
`08_VISUALIZERS`: 2D Graphs, 3D Point Cloud, 4D Face Ball, 5D MultiVector, Examiner) and a 3D spectrogram, live on
whatever the XTM meters (sound card, browser tab or an MXL flow from the TAP). The Scanalyzer's viewers
(VISUALIZER.Like.audio) draw records a host hands them, a row per sound of a library; here every record is a
**moment** of the input, 24 a second, ten seconds kept, measured once for all six modules (`web/analysis.ts`):

| Measure | What it is |
|---|---|
| LOUD | RMS, −60 … 0 dBFS |
| BRIGHT | the spectral centroid, 50 Hz … 12 kHz on a log scale |
| NOISY | spectral flatness: 0 a pure tone, 1 white noise |
| FLUX | how much the spectrum moved since the moment before |
| WIDE | side over mid: 0 mono, 1 all side |
| ZCR | zero crossings a sample |
| PEAKY | the kurtosis of the samples: smooth … spiky |
| TONAL | the loudest pitch class's share of all twelve |
| the spectrum | 96 log-spaced bands, 30 Hz … 16 kHz |

| Module | Units | What it draws |
|---|---|---|
| **CM-10 SPECTRUM** | 3 | the spectrogram in 3D. SPHERE: each moment's spectrum a meridian of a turning sphere, low notes at the top, every band a point standing out as far as it is loud, the newest in front. PLANE: the same as a waterfall, a line a moment, the newest at the front, each line hiding what is behind it |
| **CM-5 2D GRAPHS** | 2 | a scatter of the last 10 s, a point a moment; ACROSS (BRIGHT, NOISY, WIDE, ZCR) and UP (LOUD, FLUX, PEAKY, TONAL) on its keys; the last second as a trail |
| **CM-6 3D CLOUD** | 2 | BRIGHT × LOUD × NOISY in a turning cube; drag to turn it |
| **CM-7 4D FACE BALL** | 3 | the cloud inside a truncated icosahedron (32 faces, built by truncating an icosahedron as the viewer's `solid.mjs` does), each moment pulled toward the pentagon of its loudest pitch class, the twelve pentagons round the circle of fifths, as hard as the sound is tonal |
| **CM-8 5D VECTORS** | 2 | LOUD, BRIGHT, NOISY, FLUX and WIDE on five parallel axes, a line a moment, the last 3 s |
| **CM-9 EXAMINER** | 2 | the last second round a ring (the Examiner's radial waveform: each spoke the peak out and in of its slice) and the raw block: rate, length, peak, RMS, crest, DC, samples at full scale, the first sample's bytes |

The model numbers go on from SCANALYZERS' CM-1 … CM-4 (CM = Code Module, a software-only module). The screens wear
the theme's lamp-lit meter face, like SCANALYZERS' windows (`--viz-*`: the default in `web/visualizers.css`, the
other themes in the XTM's `css/themes/<theme>.css`).

Lazy, like everything in the XTM: the tap on the metered blocks (`XtmAudioEngine.blockTaps`), the FFT and the frame
loop run only while one of the modules is on screen.

The source suite: `LikeDotAudio/APK.softapp.VISUALIZER.*` (private launcher places) and the public
VISUALIZER.Like.audio and SCANALYZER.Like.audio (APK.audio, MIT), whose ideas are ported, not their code.

Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved.
