# Bowed String: changelog

One entry per version (`VERSION` in `build.py`), newest first. The workflow
`.github/workflows/device-releases.yml` uses each version's entry as the text of its GitHub
release: keep the format `- **<VERSION>** (date): ...`, with details in a sub-list indented by
two spaces. Up to 1.7 the device was called Cello.

- **2.2** (2026-12-30): bodies closer to the real instruments: a softer treble, a wider stereo.
  - The treble was too loud, by about 10 dB: from 2 kHz on the double bass, 4 kHz on the cello and 5 kHz on the violin, because of a flaw in the way it was measured. It is now within 4 dB in nearly every band, set on what is really heard in 730 recorded notes. Bowed notes sound less harsh and less electric.
  - The treble now opens when you play louder, as on real instruments: soft notes are rounder, loud ones brighter.
  - Left and right differ more above 1 kHz, as they do around a real instrument. In mono nothing is lost. Width still sets how much.
  - A strong pluck is slightly sharper. Otherwise Pizzicato keeps its character, with the new bodies.
  - Your sets will sound darker than with 2.1. For more brightness, slide towards the bridge or raise Position.
  - The controls, the tuning, the bow and the CPU do not change.
- **2.1** (2026-12-29): a more natural Pizzicato, and less CPU.
  - Pizzicato sounds less synthetic, on the double bass above all. The string leaves the finger more smoothly, each harmonic dies fast then slowly, and the wooden body gives a short, dull knock, all set on some 350 recorded notes.
  - No two plucks are alike any more: where the finger is, how it slips, how the note dies. Human sets how much; at 0 % they are the same.
  - In Pizzicato, Bite also changes how sharp the finger and the knock are, so it is as strong on the new sound.
  - Lighter on the processor, measured outside Live: about a seventh less for one note, a tenth less for four. Bowed notes sound the same as in 2.0. With Quality on Eco, a quarter less than on Full.
- **2.0** (2026-12-29): Cello becomes Bowed String, with a violin, a cello and a double bass.
  - A new menu, Instrument, chooses between the three. Each has its own strings, bridge, body, bow and range: G2 to E6 for the violin, C1 to G5 for the cello, E0 to G4 for the double bass.
  - Pizzicato is new, and made first for the double bass: the way the finger lets go of the string, the ring of the note and its end follow recordings of real instruments. A string that rings can be plucked again without a click, and letting go of the key stops the note as the left hand does.
  - In Pizzicato, Bite goes from the soft of the finger to the nail, and Position from the fingerboard to the bridge.
  - The cello has a new body, fitted to notes recorded one by one in a room without echo: less heavy in the low notes, more open in the high ones. It does not sound like Cello 1.7.
  - On Push, the banks are now Play, Touch and Tone, with Instrument first.
  - It is another device than Cello for Live: a Live Set made with Cello keeps using Cello.
- **1.7** (2026-12-28): a Volume control, a tidier panel, and less CPU.
  - Volume, at the end of the Tone group and of the Tone bank on Push, sets the level of the whole device, from -60 dB (silent) to 12 dB. At 0 dB, where it starts, the sound is the same as before.
  - Turning it down changes the level alone. Turning it up never clips: the loudest peaks are rounded off.
  - The names are closer to their controls, and all at the same height.
  - The bars that show what the pads send are thinner, and sit under the names.
  - Lighter on the processor: between a sixth and a third less, measured outside Live. No latency is added, and what you play sounds the same.
  - With several voices, a string that is free again rings with its own character, not that of the last note it played.
- **1.6** (2026-12-28): one control less.
  - Lift (Pad Lift on Push) is removed: it needs to know how fast the finger leaves the pad (release velocity), which most controllers do not send.
  - A controller that does send it still shapes the end of the notes, as Lift did at 100 %, its default. The sound does not change.
- **1.5** (2026-12-28): Spiccato sounds when played hard.
  - Spiccato notes struck very hard, or pressed hard on the pads, were almost silent. They are now as loud as they should be.
  - Spiccato notes start more cleanly at every loudness: the bow now moves at the speeds measured on players, and lands as it starts to move.
  - The other articulations do not change.
- **1.4** (2026-12-28): no more click when Quality changes.
  - Changing Quality while a note sounds no longer clicks: the note dips for a moment and starts again.
  - The manual names the research Cello is built on, and gives its authors the credit.
  - Otherwise, the sound and the controls do not change.
- **1.3** (2026-12-28): slightly lighter on the processor.
  - About a quarter less work when no note sounds, and a few percent less at most while playing.
  - The sound and the controls do not change.
- **1.2** (2026-12-28): Bite is much easier to hear, and loudness is one knob.
  - At 0 % the bow is laid on gently and the sound fades in; at 100 % the attack is hard, loud and
    gritty. The start of a note now changes by about 20 dB between the two, against 3 dB before.
  - Bite at 50 %, the default, sounds exactly as in 1.1.
  - Expression is now called Dynamics.
  - Force is removed: it mostly added loudness. The bow presses as Force did at 50 %. Slide To now offers
    Position and Vibrato.
  - In a Live Set made with an earlier version, set Dynamics and Slide To again if you had changed them,
    and redo their automation.
  - On Push, Vib Delay moves to the Bow bank.
- **1.1** (2026-12-28): clearer help.
  - The help of each control (Live's Info View) and the manual say what its lowest and highest values do.
  - The sound and the controls do not change.
- **1.0** (2026-12-28): first public version, a bowed cello computed in real time, without samples.
  - Up to four notes at once (Voices, 1 to 4), each with its own string, bow and finger. With one
    voice, overlapping notes are joined, with slides.
  - Made for MPE pads: pressure draws the bow, from almost nothing; slide moves it; bend and rocking
    the finger make glides and vibrato; the speed of the release shapes the end of the note.
  - Arco, spiccato, pizzicato, tremolo, martelé.
  - 22 controls in three Push banks: Bow, Pads, Tone.
  - Since 0.9: Voices, softer note starts, about 15 % less CPU, polyphonic aftertouch key by key, and
    Attack renamed Bite.
- **0.9** (2026-12-28): first version, not published.
  - A cello computed in real time (strings, bow, bridge, body), without samples.
  - Made for MPE pads: pressure draws the bow, slide moves it, bend and rocking the finger make
    glides and vibrato, the speed of the release shapes the end of the note.
  - Arco, spiccato, pizzicato, tremolo, martelé.
  - 21 controls in three Push banks: Bow, Pads, Tone.
