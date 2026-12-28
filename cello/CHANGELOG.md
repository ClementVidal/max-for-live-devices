# Cello: changelog

One entry per version (`VERSION` in `build.py`), newest first. The workflow
`.github/workflows/device-releases.yml` uses each version's entry as the text of its GitHub
release: keep the format `- **<VERSION>** (date): ...`, with details in a sub-list indented by
two spaces.

- **0.9** (2026-12-28): first version, not yet tried in Live or on Push.
  - A cello computed in real time (strings, bow, bridge, body), without samples.
  - Made for MPE pads: pressure draws the bow, slide moves it, bend and rocking the finger make
    glides and vibrato, the speed of the release shapes the end of the note.
  - Arco, spiccato, pizzicato, tremolo, martelé.
  - 21 controls in three Push banks: Bow, Pads, Tone.
