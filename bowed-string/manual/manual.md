# Bowed String {{VERSION}}

Bowed String is an instrument for Ableton Live. It computes the sound of a violin, a cello or a
double bass in real time, played with the bow or plucked with the finger: no recording is played. You
play it with pads, keys or MIDI clips, and it is at its best on pads that sense each finger, such as
those of Push 3.

## Getting started

1. Drag `Bowed String.amxd` onto a MIDI track.
2. Choose an instrument in the menu Instrument, at the top left: Violin, Cello or Double Bass.
3. Play a note within its range, below. Notes outside it are silent.
4. On Push 3, press a pad and keep changing the pressure: the bow follows your finger.

| Instrument | Range, in Live's note names | MIDI notes | Open strings |
|---|---|---|---|
| Violin | G2 to E6 | 55 to 100 | G2, D3, A3, E4 |
| Cello | C1 to G5 | 36 to 91 | C1, G1, D2, A2 |
| Double Bass | E0 to G4 | 28 to 79 | E0, A0, D1, G1 |

An **open string** is one that no finger shortens: its lowest note. The double bass sounds at the pitch
you play. Scores write it an octave higher.

Bowed String plays up to four notes at once: see Chords and melodies, below.

## Playing with the pads

Pads that send **MPE** (MIDI Polyphonic Expression) give each finger its own pressure, slide and
bend. On Push 3, turn MPE on for the pads in Push's settings.

| Gesture | What the instrument does, with the bow |
|---|---|
| Strike | Starts the note. A hard strike bites the string; a light touch starts from almost nothing |
| Press more or less | Draws the bow faster or slower: louder and brighter, or softer |
| Let the pressure go, finger on the pad | Lifts the bow: the string rings out |
| Press again | A new bow stroke, in the other direction |
| Slide up or down the pad | Moves the bow to the bridge (brilliant) or over the fingerboard (soft) |
| Move sideways | Bends the note, and glides to the next pads |
| Rock the finger sideways | Vibrato, as on the string. The automatic one gives way |
| Lift the finger | Ends the note. On the few controllers that send how fast the finger leaves (release velocity), a fast lift stops the bow short and a slow one lets it leave gently |

The slide counts from where the finger landed, so a note starts the same wherever you touch the pad.

A plucked note (Pizzicato) takes its loudness from the strike alone: pressure does nothing to it. Bending
and rocking the finger still work while it rings.

The bars under Press, Slide and Bend show what the device receives from the pads. If they do not
move while you play, the pads are not sending MPE.

### Without MPE

From a plain keyboard or a clip without pressure, the velocity sets how loud the bow plays. Channel
aftertouch draws the bow, pitch bend moves the note by 2 semitones, and the mod wheel (CC 1)
adds vibrato.

## Plucking: Pizzicato

Set Articulation to **Pizzicato**: the finger pulls the string aside and lets it go.

- **How hard you strike** sets how far the string is pulled: louder, and a little brighter.
- **How long you hold** the pad or key is how long the note rings. Let go, and the left hand leaves the
  string, which stops the note at once.
- **Bite** goes from the soft of the finger, round and dark, to the nail, bright and clicking.
- **Human** makes each pluck a little different from the last: where the finger is, how it slips off the string,
  how the note dies. At 0 %, the same key struck the same way gives the same note.
- **Position** moves the finger from the fingerboard (round, more bottom) to the bridge (thin, nasal).
- **The same string again**: a string that still rings is silenced by the finger that comes to pluck it, in
  5 thousandths of a second, then plucked.

For a walking bass line: Instrument on Double Bass, Articulation on Pizzicato, Voices at 1, and hold each
note until the next one. For more of the finger, raise Bite to about 70 %.

## Chords and melodies

**Voices** sets how many notes can sound together.

### Voices 2, 3 or 4: chords

Each note has its own bow and its own finger. Press one pad harder and only that note grows; bend one
and the others stay in tune. With more fingers than voices, the oldest note gives its place to the
new one. Notes that overlap are not joined: each starts with its own stroke. To glide from one
note to another, slide the finger sideways across the pads.

### Voices 1: melodies

The device plays one note at a time, the newest. When you release it, it goes back to the one still held.

In Arco and Tremolo, notes that overlap are joined in one bow stroke (legato). On one string,
the finger slides from note to note: slowly after a soft strike, at once after a hard one.
Notes that do not overlap each get their own stroke.

## Controls

### Sidebar

| Control | What it does |
|---|---|
| Instrument | Violin, Cello or Double Bass. Changing it stops the notes that sound; the other controls stay as they are |
| Articulation | Arco: the bow stays on the string. Spiccato: short bounced strokes. Pizzicato: plucked. Tremolo: fast repeated strokes. Martelé: a hard accent, then the bow lets go |
| Quality | Full: the strings are computed at twice the sample rate. Eco: they are not, for about a quarter less CPU. Changed while a note sounds, the note dips for a moment and starts again |
| Voices | How many notes can sound together, 1 to 4. With 1, overlapping notes are joined |

### Bow

Percentages start at 50 % unless noted, which is a natural way of playing.

| Control | What it does | Lowest value | Highest value |
|---|---|---|---|
| Dynamics | How loud the instrument plays | 0 %: a whisper | 100 %: full bow, loud and bright |
| Position | Where the bow meets the string, or the finger that plucks it. (Bow Position on Push) | 0 %: over the fingerboard, soft and round | 100 %: near the bridge, louder and brilliant |
| Bite | How a note starts. For Arco, Tremolo and Pizzicato | 0 %: the bow is laid on gently, the sound fades in over a tenth of a second or two; plucked, the soft of the finger | 100 %: a hard, loud, gritty attack; plucked, the nail |
| Glide | Longest slide between two joined notes on one string, after a soft strike. Only with Voices at 1. Starts at 200 ms | 12 ms: no slide to be heard | 1000 ms: up to one second |
| Vibrato | Depth of the automatic vibrato. Starts at 40 % | 0 %: none | 100 %: very wide, about a third of a semitone each way |
| Vib Rate | Speed of the automatic vibrato. Starts at 5.5 Hz, the usual one | 3 Hz: three slow waves a second | 9 Hz: fast and nervous |
| Vib Delay | How long a note is held before the vibrato grows. Starts at 150 ms | 0 ms: at once | 1000 ms: after one second; short notes stay plain |

With pads, your pressure moves around the level that Dynamics sets: 50 % leaves its range whole,
0 % keeps only the soft half, 100 % only the loud half.

### Pads

| Control | What it does | Lowest value | Highest value |
|---|---|---|---|
| Press | How much the pressure draws the bow. Starts at 100 %. (Pad Press on Push) | 0 %: pressure is ignored, Dynamics alone sets the loudness | 100 %: from silence to full bow under your finger |
| Slide | How far the slide moves what Slide To names. Starts at 60 %. (Pad Slide on Push) | 0 %: not at all | 100 %: over its whole range |
| Bend | How much moving sideways bends the note. Starts at 100 %. (Pad Bend on Push) | 0 %: not at all | 100 %: exactly as far as the finger goes, in tune from pad to pad |
| Curve | How the pad answers to pressure; 50 % is the pad as it is. (Press Curve on Push) | 0 %: easy, half a press already plays at 70 % | 100 %: firm, half a press plays at 25 % |

**Slide To** chooses what the slide moves. Sliding up raises it, sliding down lowers it:

- Position: from soft to brilliant.
- Vibrato: from none to very wide.

### Tone

| Control | What it does | Lowest value | Highest value |
|---|---|---|---|
| Noise | The grain of the rosin on the string. (Bow Noise on Push) | 0 %: none, perfectly clean | 100 %: twice as rough as natural |
| Human | Small irregularities of pitch, bow and vibrato; plucked, of the finger, so that no two notes are alike | 0 %: none, as steady as a machine | 100 %: twice as unsteady as a good player |
| Resonance | How long the open strings ring | 0 %: short, damped | 100 %: long |
| Body | The wooden body. Starts at 100 % | 0 %: the bare strings, like an electric instrument | 100 %: the whole instrument |
| Width | Stereo width. Starts at 100 % | 0 %: mono | 100 %: full width |
| Volume | The level of the whole device, at the very end. It does not change the way the instrument plays: for that, use Dynamics. Starts at 0 dB, unchanged | -60 dB: silent | 12 dB: four times higher, with the loudest peaks rounded off |

## On Push

The controls come in three banks: **Play** (Instrument, Articulation, Dynamics, Bow Position, Bite, Vibrato,
Glide, Volume), **Touch** (what the pads do, and the speed and delay of the vibrato) and **Tone** (Bow Noise, Human,
Resonance, Body, Width, Voices, Quality).

If the lowest notes of the double bass are not on the pads, go down an octave or two.

## Tips

- For a slow melody, turn Vibrato down to about 15 % and make your own by rocking the finger.
- For a melody with joined notes and slides, set Voices to 1.
- To bring a note in from silence, touch the pad lightly, then press little by little.
- If soft notes are hard to hold, raise Curve.
- A note that starts too slowly was struck softly: strike harder, or raise Bite.
- For a brighter sound, raise Position or slide towards the bridge; for a rounder one, play softer or lower Position.
- The device has no reverb. These instruments are heard in a room: add Live's Hybrid Reverb after it.
- If the CPU is short, set Quality to Eco first.

## The research behind Bowed String

Bowed String exists thanks to the researchers named here, and **all the credit goes to them**: they measured
the instruments and the players, and worked out how a bowed string behaves. Bowed String only simplifies
their work so that it can run in real time. They have no part in the device, and any mistake in it is
not theirs.

- **The strings and the bridge of the cello**: the weight, stiffness and losses of real cello strings, and the
  way a real cello's bridge moves. H. Mansour, J. Woodhouse, G. P. Scavone, *Enhanced Wave-Based
  Modelling of Musical Strings. Part 1: Plucked Strings*, Acta Acustica united with Acustica 102,
  2016, pages 1082-1093. [doi.org/10.3813/AAA.919021](https://doi.org/10.3813/AAA.919021)
- **The bowed string**: how the bow drives the string. By the same authors, *Part 2: Bowed Strings*,
  same volume, pages 1094-1107. [doi.org/10.3813/AAA.919026](https://doi.org/10.3813/AAA.919026)
- **The grip of the bow**: how rosin, the resin rubbed on the bow hair, holds and lets go as it warms
  up. J. H. Smith, J. Woodhouse, *The tribology of rosin*, Journal of the Mechanics and Physics of
  Solids 48, 2000, pages 1633-1681.
  [doi.org/10.1016/S0022-5096(99)00067-8](https://doi.org/10.1016/S0022-5096%2899%2900067-8)
- **How hard to press**: the bow force that gives a clean note. J. C. Schelleng, *The bowed string and
  the player*, Journal of the Acoustical Society of America 53, 1973, pages 26-41.
  [doi.org/10.1121/1.1913322](https://doi.org/10.1121/1.1913322)
- **How a note starts**: a string needs more force to start than to keep sounding. H. Beigi,
  G. Conneely, *Learned Bow Control on a Measured Bowed-String Model: Two Minimum Bow Forces and the
  Imitation of a Steady-State Tabulation*, Columbia University technical report, 2026.
  [arxiv.org/abs/2609.14990](https://arxiv.org/abs/2609.14990)
- **The strings of the violin and the double bass**: their weight and tension. K. Guettler, *Some typical
  properties of bowed strings*. [knutsacoustics.com](https://knutsacoustics.com/files/Typical-string-properties.pdf)
- **The bridge of the violin**: how it moves. E. Maestre, G. P. Scavone, J. O. Smith, *Digital modeling of
  bridge driving-point admittances from measurements on violin-family instruments*, Stockholm Music
  Acoustics Conference, 2013. [repositori.upf.edu](https://repositori.upf.edu/handle/10230/23667)
- **The bridge of the double bass**: how it moves. A. Askenfelt, *Eigenmodes and tone quality of the double
  bass*, STL-QPSR 23(4), KTH, Stockholm, 1982, pages 149-174.
  [speech.kth.se](https://www.speech.kth.se/qpsr/1982/1982_23_4_149-174.pdf)
- **The bodies and the plucked notes**: 1600 notes recorded one by one in a room without echo, from which the
  bodies, the release of the finger, the knock of the body and the way a plucked note dies were measured. L. Fritts, *University of
  Iowa Musical Instrument Samples*. No recording is in the device.
  [theremin.music.uiowa.edu](https://theremin.music.uiowa.edu/MIS.html)
- **A check on other instruments**: an old and a modern violin, cello and double bass, recorded with 32 microphones all
  around in a room without echo. They served to check the bodies, and to see how much the sound differs from one side to the other.
  No recording and no number of theirs is in the device. D. Ackermann, F. Brinkmann, S. Weinzierl, *A Database with
  Directivities of Musical Instruments*, Journal of the Audio Engineering Society, 2024.
  [doi.org/10.17743/jaes.2022.0128](https://doi.org/10.17743/jaes.2022.0128)
- **What makes a pluck sound real**: how the string leaves the finger, and why its harmonics die fast, then slowly.
  J. Woodhouse, *Euphonics: the science of musical instruments*, web textbook. [euphonics.org](https://euphonics.org).
  D. Chadefaux, J.-L. Le Carrou, B. Fabre, L. Daudet, *Experimentally based description of harp plucking*, Journal of
  the Acoustical Society of America 131, 2012, pages 844-855. [doi.org/10.1121/1.3651246](https://doi.org/10.1121/1.3651246)
- **Spiccato and Martelé**: the movements of the bow measured on violinists. M. Demoucron, *The
  Violinist's Bestiary: Characterizing Bowing Parameters of Technical Bow Strokes*, Proceedings of the
  Second Vienna Talk, 2010.
  [viennatalk.mdw.ac.at](https://viennatalk.mdw.ac.at/papers/Pap_01_50_Demoucron.pdf)

## Version history

Up to 1.7, the device was called Cello and was a cello only.

- **2.2**: bodies closer to the real instruments: a softer treble, which opens when you play louder, and a wider stereo. Everything sounds darker than in 2.1: raise Position for more brightness.
- **2.1**: a more natural Pizzicato, on the double bass above all; no two plucks are alike, as Human sets. Lighter on the processor.
- **2.0**: the violin and the double bass, with the menu Instrument; a new Pizzicato, where Bite and Position now count; a new body for the cello, which sounds more open; the banks on Push are arranged differently.
- **1.7**: new Volume control, at the end of the Tone group; the names are closer to their controls and line up. Lighter on the processor.
- **1.6**: the Lift control is removed; most controllers do not send what it needs.
- **1.5**: Spiccato notes played hard are no longer almost silent, and all of them start more cleanly.
- **1.4**: changing Quality while a note sounds no longer clicks; the research behind the device is named.
- **1.3**: slightly lighter on the processor; the sound and the controls do not change.
- **1.2**: Bite is much stronger at both ends; Expression is now called Dynamics; Force is removed.
- **1.1**: the help of each control says what its lowest and highest values do.
- **1.0**: up to four notes at once, with the control Voices.
- **0.9**: first version.
