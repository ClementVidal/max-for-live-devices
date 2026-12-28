# Measurements of the four bowed instruments

What was found, in December 2026, to model a violin, a viola, a cello and a double bass the way Cello is
modelled. All of it was measured on real instruments by the people named here; the credit is theirs.
Cello itself does not read these files: its values are in `../engine.py`.

| | Violin | Viola | Cello | Double bass |
|---|---|---|---|---|
| Weight and tension of the strings | yes [1] | yes [1] | yes [1, 3] | yes [1] |
| Stiffness of the strings | 5 instruments [2] | 2 instruments [2] | 3 instruments [2], [3] | computed, solid steel core assumed [4] |
| Losses of the strings | 5 instruments [2] | 2 instruments [2] | 3 instruments [2], [3] | one string fitted [4], one Q [7] |
| Torsion of the strings | **no** | **no** | one string [3] | Q only, on a bass guitar string [7] |
| Resonances at the bridge | yes [5] | yes [5] | yes [5, 3] | yes, relative level [6] |
| Recorded notes, 3 loudnesses, by string [8] | 257 | 261 | 287 | 284 |
| Bow gestures | yes [9] | **no** | **no** | **no** |

## Files

- `strings.json`: per string, lowest first: `density` (g/m), `tension` (N), `impedance` (kg/s) as [lowest, highest] of
  common strings; `inharmonicity` B (partial n at n f0 sqrt(1 + B n^2)); `decay_B1_B2`, one pair per instrument measured;
  `middle`: one coherent set to start from, with `EI` (N m^2) worked out from B.
- `bridges.json`: 16 resonances each: `BF` (Hz), `BQ`, `BY` (peak, m/s/N). Fitted to the published curves within 2.2 dB rms
  (violin), 1.0 (viola), 1.5 (cello), 1.9 (double bass). `relative`: only the ratios between the peaks are known.
- `notes.json`: 1089 bowed notes: `string`, `dyn` (pp, mf, ff), `midi`, `f0`, length, level (dB), and `partials`: the share of
  each of the first 40, in dB. This is what the resonances of a body are fitted to.
- `extract/`: `fetch.sh` downloads the sources; the three scripts make the three files again. The recordings (675 MB)
  and the papers are not kept here.

## Other values

- Bow hair, impedance along the bow: violin 7.9, cello 10, double bass 28 kg/s [3].
- Torsion, cello D string: impedance 1.8 kg/s, Q 34 [3]. Cello takes 2.6 times the impedance across, for its four strings.
- Double bass E string on the instrument: Q 57 [7]. Air resonance and first plate resonance of four ordinary basses: 58 to 68 Hz
  and 82 to 114 Hz [6].
- Friction in published models (static, sliding): violin 0.60-0.90, 0.20-0.40; viola 0.70-1.00, 0.20-0.50; cello 0.80-1.20,
  0.30-0.50 [2, table 3.7]. Dark cello and bass rosin is stickier.

## To know before using them

- **The two sources disagree on the stiffness of cello strings**: [2] finds 1.5 to 8 times that of [3], which Cello uses.
  The strings differ, and so do the methods. For the others only [2] exists: try the values, and a quarter of them.
- One instrument and one microphone per set of recordings: they hold that room and that instrument too.
- The double bass's scan is read within 3 % in frequency. Its absolute level has to be set by how the strings speak.

## A first trial (not in the repo)

Cello's engine with these strings and bridges, Cello's body stretched to size, nothing tuned: notes in tune at three
pressures and three slides.

| | In tune | What fails |
|---|---|---|
| Violin | 80 of 90 | above A#6: the string is too short for the time step |
| Viola | 81 of 81 | nothing |
| Double bass | 54 of 81 | the E, A and D strings: they start late or on the wrong note, also with a quarter of the stiffness |

## Do the four differ?

Difference of timbre on the same note at the same loudness, from `notes.json` (dB, median over third-octave bands). On the
diagonal: two strings of the same instrument.

| | Double bass | Cello | Viola | Violin |
|---|---|---|---|---|
| **Double bass** | 6.6 | 11.5 | 12.8 | 8.7 |
| **Cello** | 11.5 | 6.3 | 7.9 | 9.2 |
| **Viola** | 12.8 | 7.9 | 6.0 | 10.3 |
| **Violin** | 8.7 | 9.2 | 10.3 | 8.6 |

The viola is the closest to the cello, hardly further than one cello string from another; the double bass is the furthest.

## Sources

1. K. Guettler, *Some typical properties of bowed strings*. <https://knutsacoustics.com/files/Typical-string-properties.pdf>
2. G. Percival, *Physical Modelling meets Machine Learning*, PhD thesis, University of Glasgow, 2013.
   <https://theses.gla.ac.uk/4253/>
3. H. Mansour, J. Woodhouse, G. P. Scavone, *Enhanced Wave-Based Modelling of Musical Strings*, parts 1 and 2, 2016, and
   H. Mansour's PhD thesis, McGill, 2016.
4. C. Desvages, *Physical Modelling of the Bowed String and Applications to Sound Synthesis*, PhD thesis, University of
   Edinburgh, 2018, pages xxix-xxxi.
5. E. Maestre, G. P. Scavone, J. O. Smith, *Digital modeling of bridge driving-point admittances from measurements on
   violin-family instruments*, SMAC 2013. <https://repositori.upf.edu/handle/10230/23667>
6. A. Askenfelt, *Eigenmodes and tone quality of the double bass*, STL-QPSR 23(4), KTH, 1982, pages 149-174.
   <https://www.speech.kth.se/qpsr/1982/1982_23_4_149-174.pdf>
7. E. Bavu, J. Smith, J. Wolfe, *Torsional waves in a bowed string*, 2005. <https://arxiv.org/abs/physics/0505059>
8. L. Fritts, *University of Iowa Musical Instrument Samples*, "freely available [...] used for any projects, without
   restrictions". <https://theremin.music.uiowa.edu/MIS.html>
9. M. Demoucron, *The Violinist's Bestiary*, 2010; E. Maestre et al., *Statistical modeling of bowing control applied to
   violin sound synthesis*, 2010.
