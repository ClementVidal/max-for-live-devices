# Cello: changelog

One entry per version (`VERSION` in `build.py`), newest first. The workflow
`.github/workflows/device-releases.yml` uses each version's entry as the text of its GitHub
release: keep the format `- **<VERSION>** (date): ...`, with details in a sub-list indented by
two spaces.

- **1.0** (2026-12-28): up to four notes at once.
  - New control Voices, 1 to 4 (default 4). Each note has its own string, bow and finger: its own
    pressure, slide, bend and release. On Push, it is in the Tone bank.
  - Voices 1 plays as version 0.9: overlapping notes are joined (legato), with slides.
  - With pads, a light touch now starts a note from almost nothing (about 20 dB softer than before),
    and the quietest pressure plays softer.
  - About 15 % less CPU, with the same sound.
  - Attack is now called Bite: it sets how hard the bow bites the string, not a time.
  - Polyphonic aftertouch now acts on its own key.
- **0.9** (2026-12-28): first version, not yet tried in Live or on Push.
  - A cello computed in real time (strings, bow, bridge, body), without samples.
  - Made for MPE pads: pressure draws the bow, slide moves it, bend and rocking the finger make
    glides and vibrato, the speed of the release shapes the end of the note.
  - Arco, spiccato, pizzicato, tremolo, martelé.
  - 21 controls in three Push banks: Bow, Pads, Tone.
