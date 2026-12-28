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

| Control | What it does |
|---|---|
| Expression | How loud the bow plays. With pads, it shifts the range of the pressure: 50 % is neutral |
| Force | From a light, airy bow to one pressed hard. (Bow Force on Push) |
| Position | From over the fingerboard (soft) to near the bridge (louder, brilliant). (Bow Position on Push) |
| Bite | How hard the bow bites the string at the start of a note, more so after a hard strike. For Arco and Tremolo |
| Vibrato | Depth of the automatic vibrato |
| Vib Rate | Its speed |
| Vib Delay | How long a note is held before the vibrato grows |
| Glide | Longest slide between two joined notes on one string. Only with Voices at 1 |

### Pads

| Control | What it does |
|---|---|
| Press | How much the pressure draws the bow. At 0 %, only Expression sets how loud it plays. (Pad Press on Push) |
| Slide | How much the slide moves what Slide To names. (Pad Slide on Push) |
| Bend | How much moving sideways bends the note. Leave it at 100 % for glides from pad to pad to land in tune. (Pad Bend on Push) |
| Curve | Below 50 %, a light touch already plays loud; above, loud notes need a firm press. (Press Curve on Push) |
| Slide To | What the slide moves: the bow's position, its force, or the depth of the vibrato |
| Lift | How much the speed of the release shapes the end of the note. (Pad Lift on Push) |

### Tone

| Control | What it does |
|---|---|
| Noise | The grain of the rosin on the string. (Bow Noise on Push) |
| Human | Small irregularities of pitch, bow and vibrato |
| Resonance | How long the open strings ring |
| Body | 100 %: the wooden body. 0 %: the bare strings, like an electric cello |
| Width | Stereo width, down to mono |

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

- **1.0**: up to four notes at once, with the control Voices.
- **0.9**: first version.
