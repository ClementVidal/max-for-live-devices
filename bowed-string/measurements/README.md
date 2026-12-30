# Measurements of the bowed instruments

What was found, in December 2026, to model a violin, a viola, a cello and a double bass. All of it was measured on real
instruments by the people named here; the credit is theirs. The device does not read these files: the values it uses are in
`../engine.py`, and "What the device uses", below, says where each comes from. The viola is not in the device.

| | Violin | Viola | Cello | Double bass |
|---|---|---|---|---|
| Weight and tension of the strings | yes [1] | yes [1] | yes [1, 3] | yes [1] |
| Stiffness of the strings | 5 instruments [2] | 2 instruments [2] | 3 instruments [2], [3] | computed, solid steel core assumed [4] |
| Losses of the strings | 5 instruments [2] | 2 instruments [2] | 3 instruments [2], [3] | one string fitted [4], one Q [7] |
| Torsion of the strings | **no** | **no** | one string [3] | Q only, on a bass guitar string [7] |
| Resonances at the bridge | yes [5] | yes [5] | yes [5, 3] | yes, relative level [6] |
| Recorded bowed notes, 3 loudnesses, by string [8] | 257 | 261 | 287 | 284 |
| Recorded plucked notes, by string [8] | 222 | **no** | 280 | 288 |
| Bow gestures | yes [9] | **no** | **no** | **no** |

## Files

- `strings.json`: per string, lowest first: `density` (g/m), `tension` (N), `impedance` (kg/s) as [lowest, highest] of
  common strings; `inharmonicity` B (partial n at n f0 sqrt(1 + B n^2)); `decay_B1_B2`, one pair per instrument measured;
  `middle`: one coherent set to start from, with `EI` (N m^2) worked out from B.
- `bridges.json`: 16 resonances each: `BF` (Hz), `BQ`, `BY` (peak, m/s/N). Fitted to the published curves within 2.2 dB rms
  (violin), 1.0 (viola), 1.5 (cello), 1.9 (double bass). `relative`: only the ratios between the peaks are known.
- `notes.json`: 1089 bowed notes: `string`, `dyn` (pp, mf, ff), `midi`, `f0`, length, level (dB), and `partials`: the share of
  each of the first 100, in dB (all of the first 40 together: 0 dB). null: lost in the noise, as are those after the last one given.
  `treble`: all that sounds in each third of octave from 2 to 16 kHz, partials and hiss, against the whole note, in dB.
- `pizz.json`: 790 plucked notes: `string`, `dyn`, `midi`, `f0`, `B` (inharmonicity, rough), `level` (dB); then, for each partial, its
  frequency (`fs`), its level in dB at each of the `times` after the attack (`levels`) and the level between the partials (`noise`).
- `extract/`: `fetch.sh` downloads the sources; `strings.py`, `bridges.py`, `notes.py` and `pizz.py` make the four files again.
  `body.py` fits the bodies of `../engine.py`. The recordings (about 1.5 GB) and the papers are not kept here.

## Other values

- Bow hair, impedance along the bow: violin 7.9, cello 10, double bass 28 kg/s [3].
- Torsion, cello D string: impedance 1.8 kg/s, Q 34 [3]. The device takes 2.6 times the impedance across, for every string.
- Double bass E string on the instrument: Q 57 [7]. Air resonance and first plate resonance of four ordinary basses: 58 to 68 Hz
  and 82 to 114 Hz [6].
- Friction in published models (static, sliding): violin 0.60-0.90, 0.20-0.40; viola 0.70-1.00, 0.20-0.50; cello 0.80-1.20,
  0.30-0.50 [2, table 3.7]. Dark cello and bass rosin is stickier.

## To know before using them

- **The two sources disagree on the stiffness of cello strings**: [2] finds 1.5 to 8 times that of [3].
  The strings differ, and so do the methods. The plucked notes of [8] show less than both: see "The pluck".
- One instrument and one microphone per set of recordings: they hold that room and that instrument too.
- The double bass's scan is read within 3 % in frequency. Its absolute level has to be set by how the strings speak.

## What the device uses

| In `../engine.py` | Violin | Cello | Double bass |
|---|---|---|---|
| Impedance, tension | [1] | [3] | [1] |
| Stiffness and losses under the bow | chosen, near [2] and [8]; losses near the cello's | [3] | chosen, near [4] and [8]; losses near the cello's |
| Bridge | [5] | [3] | up to 200 Hz from plucked notes [8]; above, [6], set to the same level |
| Body | [8] | [8] | [8] |
| Pluck | [8] | [8] | [8] |

### The body

`extract/body.py` plays every recorded note, bowed and plucked, with the engine without its body. What the recording has more
or less, partial by partial, is the curve of the body. In the treble more and more partials are lost in the noise. Up to 2.1 they
were left out, which kept the strongest ones and made the bodies too bright up there: 7 to 15 dB on all that is heard. Since 2.2 a lost partial counts as "at most the
noise", the resonances above 3.8 kHz (violin), 2.25 kHz (cello) and 1.75 kHz (double bass) are new, and they are set on all that sounds in each
band: during a loud note the recordings are 19 dB or more over their own silence, up to 15 kHz, so what is there is the instrument. The resonances
below are those of 2.0. Another run of the script gives the same curve within 2 to 4 dB in most bands: the draw is another one.

Difference of colour between the device and the recordings (root mean square over the thirds of octave where fewer than 15 % of the
partials are lost; bowed notes):

| | Violin 2.1 | Violin 2.2 | Cello 2.1 | Cello 2.2 | Double bass 2.1 | Double bass 2.2 |
|---|---|---|---|---|---|---|
| Soft [8] | 3.3 dB | 3.6 dB | 3.1 dB | 2.2 dB | 3.5 dB | 3.3 dB |
| Medium [8] | 4.8 dB | 2.6 dB | 5.1 dB | 2.2 dB | 3.8 dB | 3.2 dB |
| Loud [8] | 5.6 dB | 2.8 dB | 7.5 dB | 3.7 dB | 5.0 dB | 4.2 dB |
| Never used: a modern instrument [10] | 6.5 dB | 4.0 dB | 6.4 dB | 4.2 dB | 8.5 dB | 5.2 dB |
| Never used: an old instrument [10] | 4.7 dB | 3.4 dB | 6.5 dB | 4.0 dB | 7.8 dB | 4.7 dB |
| Distance for YAMNet, a network that recognizes sounds [8] | 4.3 | 3.7 | 5.8 | 4.4 | 6.6 | 4.9 |

For YAMNet, half of the recordings are at 1.1, 0.7 and 1.6 from the other half: a bowed note of the device is still easily told from a real one.

The curve gives the colour of the instrument, not the level of each partial: that changes by some 5 dB from one string, one
loudness and one note to the next, in the recordings as on any instrument.

### Left and right

Two microphones 72 degrees apart around the instruments of [10] hear the same partials within 1 dB under 300 Hz, 1.5 to 4 dB around 500 Hz, and
4.5 to 7 dB above 1 kHz. The device follows this order of size (2 to 3, then 5 to 8 dB; 2.1 had 1 to 5) with gains of its own.

### What is not used

The recordings of [10] are under a licence that forbids commercial use (CC BY-NC-SA 4.0). So nothing of them is in the device or in these
files, and no setting was fitted to them: they only judge, in the table above. The scripts that did it are not kept here.

### The pluck

Since 2.1, set by a search on the spectra of 349 recorded notes, then by hand: see "The pluck" in `../DEVELOPMENT.md`; `../test/test_pizz.py`
checks it. What the recordings show:

- **The finger**: a string that slips off it slowly has fewer high partials. Plucked against bowed notes of the same instrument, which
  share its body, give a time of 2.4 ms for the double bass, 0.32 ms for the cello and 0.12 ms for the violin, at a medium strike, with one
  lowpass; with the two of 2.1, the settings are 3.6, 0.41 and 0.12 ms.
- **The knock**: in the first 50 ms there is more between the partials than any string gives: a short, dull noise, the body struck.
- **The decay**: partials die fast, then slowly, as the string moves in two directions that the bridge does not feel alike. At the
  bottom 9 dB a second on the double bass, 23 on the cello and 35 on the violin, from the string alone; then more, the higher the partial.
- **The stiffness**: partial n is sharp by n^2 B / 2 of its frequency. From the median over the notes of each string, B is 0.7 to 3.3e-5 on the double bass
  (0.2e-5 on its G string), 1.0 to 1.3e-5 on the cello, 0.7 to 6e-5 on the violin. One value is used for the four strings: 0.9e-5, 1.0e-5 and 1.7e-5. The notes
  scatter a lot around it, and the shift is under 10 cents at the 24th partial.
- **No glide, no buzz**: hard plucks do not start sharp (under 5 cents), and die as soft ones do.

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
10. D. Ackermann, F. Brinkmann, S. Weinzierl, *A Database with Directivities of Musical Instruments*, Journal of the Audio Engineering
    Society, 2024. <https://doi.org/10.17743/jaes.2022.0128>. The recordings: S. Weinzierl et al., *A Database of Anechoic Microphone Array
    Measurements of Musical Instruments*, TU Berlin. <https://doi.org/10.14279/depositonce-5861.3>
