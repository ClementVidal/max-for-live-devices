# Cello {{VERSION}}

Cello is an instrument for Ableton Live. It computes the sound of a bowed cello in real time: no
recording is played. You play it with pads, keys or MIDI clips, and it is at its best on pads that
sense each finger, such as those of Push 3.

## Getting started

1. Drag `Cello.amxd` onto a MIDI track.
2. Play a note between C1 and G5 in Live's note names (MIDI notes 36 to 91), the range of the
   instrument. Notes outside it are silent.
3. On Push 3, press a pad and keep changing the pressure: the bow follows your finger.

Cello plays up to four notes at once: see Chords and melodies, below.

## Playing with the pads

Pads that send **MPE** (MIDI Polyphonic Expression) give each finger its own pressure, slide and
bend. On Push 3, turn MPE on for the pads in Push's settings.

| Gesture | What the cello does |
|---|---|
| Strike | Starts the note. A hard strike bites the string; a light touch starts from almost nothing |
| Press more or less | Draws the bow faster or slower: louder and brighter, or softer |
| Let the pressure go, finger on the pad | Lifts the bow: the string rings out |
| Press again | A new bow stroke, in the other direction |
| Slide up or down the pad | Moves the bow to the bridge (brilliant) or over the fingerboard (soft) |
| Move sideways | Bends the note, and glides to the next pads |
| Rock the finger sideways | Vibrato, as on the string. The automatic one gives way |
| Lift the finger | Fast: the bow stops short. Slow: it leaves the string gently |

The slide counts from where the finger landed, so a note starts the same wherever you touch the pad.

The bars under Press, Slide and Bend show what the device receives from the pads. If they do not
move while you play, the pads are not sending MPE.

### Without MPE

From a plain keyboard or a clip without pressure, the velocity sets how loud the bow plays. Channel
aftertouch draws the bow, pitch bend moves the note by 2 semitones, and the mod wheel (CC 1)
adds vibrato.

## Chords and melodies

**Voices** sets how many notes can sound together.

### Voices 2, 3 or 4: chords

Each note has its own bow and its own finger. Press one pad harder and only that note grows; bend one
and the others stay in tune. With more fingers than voices, the oldest note gives its place to the
new one. Notes that overlap are not joined: each starts with its own stroke. To glide from one
note to another, slide the finger sideways across the pads.

### Voices 1: melodies

Cello plays one note at a time, the newest. When you release it, it goes back to the one still held.

In Arco and Tremolo, notes that overlap are joined in one bow stroke (legato). On one string,
the finger slides from note to note: slowly after a soft strike, at once after a hard one.
Notes that do not overlap each get their own stroke.

## Controls

### Sidebar

| Control | What it does |
|---|---|
| Articulation | Arco: the bow stays on the string. Spiccato: short bounced strokes. Pizzicato: plucked. Tremolo: fast repeated strokes. Martelé: a hard accent, then the bow lets go |
| Quality | Full: the strings are computed at twice the sample rate. Eco: they are not, for about a quarter less CPU |
| Voices | How many notes can sound together, 1 to 4. With 1, overlapping notes are joined |

### Bow

Percentages start at 50 % unless noted, which is a natural cello.

| Control | What it does | Lowest value | Highest value |
|---|---|---|---|
| Expression | How loud the bow plays | 0 %: a whisper | 100 %: full bow, loud and bright |
| Force | How hard the bow is pressed into the string. (Bow Force on Push) | 0 %: light, airy | 100 %: heavy, dense and louder |
| Position | Where the bow meets the string. (Bow Position on Push) | 0 %: over the fingerboard, soft and round | 100 %: near the bridge, louder and brilliant |
| Bite | How the bow starts a note; the held note stays the same. For Arco and Tremolo | 0 %: laid on gently, the sound fades in over a tenth of a second or two | 100 %: a hard, loud, gritty attack |
| Vibrato | Depth of the automatic vibrato. Starts at 40 % | 0 %: none | 100 %: very wide, about a third of a semitone each way |
| Vib Rate | Speed of the automatic vibrato. Starts at 5.5 Hz, usual for a cello | 3 Hz: three slow waves a second | 9 Hz: fast and nervous |
| Vib Delay | How long a note is held before the vibrato grows. Starts at 150 ms | 0 ms: at once | 1000 ms: after one second; short notes stay plain |
| Glide | Longest slide between two joined notes on one string, after a soft strike. Only with Voices at 1. Starts at 200 ms | 12 ms: no slide to be heard | 1000 ms: up to one second |

With pads, their pressure plays the loudness and Expression shifts its range: 50 % leaves it whole,
0 % keeps only the soft half, 100 % only the loud half.

### Pads

| Control | What it does | Lowest value | Highest value |
|---|---|---|---|
| Press | How much the pressure draws the bow. Starts at 100 %. (Pad Press on Push) | 0 %: pressure is ignored, Expression alone sets the loudness | 100 %: from silence to full bow under your finger |
| Slide | How far the slide moves what Slide To names. Starts at 60 %. (Pad Slide on Push) | 0 %: not at all | 100 %: over its whole range |
| Bend | How much moving sideways bends the note. Starts at 100 %. (Pad Bend on Push) | 0 %: not at all | 100 %: exactly as far as the finger goes, in tune from pad to pad |
| Curve | How the pad answers to pressure; 50 % is the pad as it is. (Press Curve on Push) | 0 %: easy, half a press already plays at 70 % | 100 %: firm, half a press plays at 25 % |
| Lift | How much the speed of the release shapes the end of the note. Starts at 100 %. (Pad Lift on Push) | 0 %: every note ends the same | 100 %: a fast lift stops the bow three times sooner, a slow one three times later |

**Slide To** chooses what the slide moves. Sliding up raises it, sliding down lowers it:

- Position: from soft to brilliant.
- Force: from airy to heavy.
- Vibrato: from none to very wide.

### Tone

| Control | What it does | Lowest value | Highest value |
|---|---|---|---|
| Noise | The grain of the rosin on the string. (Bow Noise on Push) | 0 %: none, perfectly clean | 100 %: twice as rough as natural |
| Human | Small irregularities of pitch, bow and vibrato | 0 %: none, as steady as a machine | 100 %: twice as unsteady as a good player |
| Resonance | How long the open strings ring | 0 %: short, damped | 100 %: long |
| Body | The wooden body. Starts at 100 % | 0 %: the bare strings, like an electric cello | 100 %: a cello |
| Width | Stereo width. Starts at 100 % | 0 %: mono | 100 %: full width |

## On Push

The controls come in three banks: **Bow**, **Pads** and **Tone**.

## Tips

- For a slow melody, turn Vibrato down to about 15 % and make your own by rocking the finger.
- For a melody with joined notes and slides, set Voices to 1.
- To bring a note in from silence, touch the pad lightly, then press little by little.
- If soft notes are hard to hold, raise Curve.
- A note that starts too slowly was struck softly: strike harder, or raise Bite.
- The device has no reverb. A cello is heard in a room: add Live's Hybrid Reverb after it.
- If the CPU is short, set Quality to Eco first.

## Version history

- **1.2**: Bite is much stronger at both ends.
- **1.1**: the help of each control says what its lowest and highest values do.
- **1.0**: up to four notes at once, with the control Voices.
- **0.9**: first version.
