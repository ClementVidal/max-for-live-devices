# Bowed String: development

How the device is built and how its pieces work together. For what it does, see
[README.md](README.md); for how to use it, the manual (`manual/manual.md`, built into
`Bowed String Manual.pdf`). Up to 1.7 the device was called Cello and lived in `cello/`; its releases stay under that name.

## Files

- `Bowed String.amxd`: the device, **generated**. Commit it with the sources.
- `build.py`: builds the device: controls, MIDI input, Push banks. `.venv/bin/python bowed-string/build.py`.
- `engine.genexpr`: the sound and the player, as a template of GenExpr. **Its header is the place to
  start**: a map of the engine, what makes it light, and how to read the names.
- `engine.py`: the tables of the three instruments, and the template expanded into the text of the codebox.
- `prototype/`: the engine in C, where the model of the cello was found and tuned. See its README for the
  physics and the sources. Its body and its pizzicato are not those of the device any more.
- `measurements/`: what was measured on real instruments, and the scripts that make it again: strings, bridges,
  recorded notes, and the bodies and plucks fitted to them. See its README.
- `test/`:
  - `test_device.py`: the built `.amxd` (wiring, ranges, banks, layout). Repo's `.venv`.
  - `test_port.py`: with the prototype's body and without its shortcuts, the cello bows like the C prototype, sample by sample.
  - `test_pizz.py [violin|cello|bass]`: plucked strings against the recorded ones, and every way of playing them; the change of instrument.
  - `test_pads.py`: what each pad gesture does to the sound.
  - `test_range.py violin|cello|bass`: 15 notes x 5 pressures x 3 slides, in tune and on time.
  - `test_poly.py`: chords, each finger's independence, note stealing, 400 random notes.
  - All but the first need gcc, numpy and scipy. Set `OMP_NUM_THREADS=1`, or numpy fights with the tests for the processor.

## Running the codebox outside Max

There is no Max here, so `test/genexpr_to_c.py` turns the codebox into C and `test/host.c` runs it
with timed MIDI. It covers only the subset used here and refuses what could behave differently in
`gen~`: whole-number constants, a History read after its write in the same sample, a variable used
outside the block that made it, names `gen~` keeps, `peek` in a condition or repeated after the block
that first made it (the first build of 1.0: "variable peek_8370 is not defined"). It does not prove that Max compiles the
codebox: open the device in Max after a change to `engine.genexpr` and look at the Max window.

## Architecture

    midiin > midiparse (midievent) > ring of 64 messages (params ev0..ev63, evwrite) > gen~
    live.* controls > prepend <param> ------------------------------------------------> gen~
    gen~ out 1-2 > clip~ > plugout~        gen~ out 3-5 > snapshot~ > bars of the pads
    live.thisdevice > live.banks (Push banks, deleted and made again at each load)

- **Why a ring**: a param keeps only its last value in a signal vector, and a chord or a moving
  finger sends many messages in one. The device writes `ev<k>` then `evwrite k`; the engine reads up
  to there. No `buffer~`: nothing to name, nothing to share between two devices.
- **MPE**: `is_mpe 1` in the patcher. Channels 2-16 bend by 48 semitones, channel 1 by 2 (a plain
  keyboard); CC 74 is the slide, channel pressure the pressure, note-off velocity the lift.
- **Players**: every 16 samples, their outputs are ramped. A player is a bow and a finger; its state
  is a row of the Data `pl` (`PLAYER` in `engine.py`), copied to variables by `@load` and back by
  `@save`. Voices 1: player 0 moves over the four strings, with legato. Voices 2 to 4: each player
  keeps to one string, whose build (`kind`: one of the four of the instrument, in the Data `strt`) becomes the one that
  suits its note, so four low notes can sound together, which no real instrument can do.
- **Instrument**: the same code with other numbers. `STRINGS`, `INSTRUMENTS`, `BRIDGE` and `BODY` in `engine.py` hold
  the three side by side. A change fades the output out in 10 ms, clears everything and starts again; notes that
  come meanwhile wait. To add one (a viola: its strings, bridge and bowed notes are already in `measurements/`), add a row to each table, fit
  its body, then tune the bow with `test_range.py`.
- **Strings**: 2x oversampled (Quality Full).
- **Loops are unrolled** (`//#each` in the template): values stay in variables, not tables.
- **Asleep** half a second after the last string has died away.

## Performance

The names in brackets mark the places in `engine.genexpr`; its header says what to mind when changing them.

- **16 samples in one go** `[BLOCK]`: with no sound coming in, nothing has to be computed sample by sample. On the
  first of every 16 samples the engine makes all 16 and keeps them in `bufl` and `bufr` (since 1.7). No
  latency comes from it, as the players only move every 16 samples anyway. The gain is in the state (strings,
  bridge, the 62 resonances of the body): fetched and stored once instead of 16 times.
- **Only the newest value is read** `[WINDOW]` from a delay line; the three others of the interpolation were read
  on the turns before and are kept (`WEIGHTS` and `READ` in `engine.py`).
- **Nothing is computed twice in the players** `[KEPT]` `[GONE]`: the pitch of a string that does not move, the curve of
  the pads, what is left of an attack after 3 seconds.

How it was measured, on a 2.1 GHz Xeon, in share of one core, before and after these
changes of 1.7. Both give the same samples, bit for bit, apart from the string fix in the changelog.

| | One note | Four notes |
|---|---|---|
| Plain C (`test/host.c`, gcc -O2) | 2.4 -> 1.9 % | 3.3 -> 2.6 % |
| As gen~ is believed to write its code, clang -O3 with AVX2 as on Push 3 | 2.8 -> 2.1 % | 3.9 -> 2.7 % |
| The same without AVX2 | 3.3 -> 2.0 % | 4.8 -> 2.9 % |

"As gen~ is believed to write it": every read and write of a Data checked against its size, divisions
guarded against zero, tiny numbers flushed from each History. This is from memory of gen~'s exported code,
not checked against Max. To make it again: take the C of `test/genexpr_to_c.py`, put those three checks
around `PEEK`, `POKE`, `/` and the writes of the Histories, and build it as C++. Compare times, not
instruction counts, which misled twice.

Tried and dropped, because slower or no faster:

- interpolation weights read from a precomputed table (4096 steps): 8 % slower, four reads cost more
  than the few multiplications they replace;
- the two past values of a body resonance taking turns, to write one instead of two: up to 40 % slower;
- keeping the weights of strings that do not move, fewer divisions, the bridge's sum in pairs: 0 to 5 %,
  within the noise, and no longer the same samples (the first two pay since 2.1: see below).

What is left, for one note: body about a quarter, players and string control about a quarter, bridge 10
to 20 %, the rest strings and bow. Going further means changing the sound (fewer resonances, or the low
ones at half the rate).

### Since 2.0

Three instruments and a better pluck cost about as much as 1.7 did. Share of one core of the same kind of machine, `test/host.c`, gcc -O3
-march=native, best of four:

| | 1.7 | 2.0 cello | 2.0 double bass | 2.0 violin |
|---|---|---|---|---|
| One note, bowed | 1.20 % | 1.24 % | 1.26 % | 1.24 % |
| Four notes, bowed | 1.93 % | 1.77 % | 1.79 % | 1.78 % |
| One note, plucked twice a second | 1.11 % | 1.13 % | 1.18 % | 1.13 % |
| Four notes, plucked twice a second | 1.12 % | 1.64 % | 1.64 % | 1.64 % |

A chord of plucked notes costs more than it did, as each string now vibrates in two directions, but less than a bowed one. The body has 62
resonances, as in 1.7. Not measured in Live or on Push.

### Since 2.1

Cycles of a 2.1 GHz Xeon for 16 samples at 48 kHz (1 % of a core is 7000), best of nine runs, against 2.0. The pluck has
grown meanwhile, which costs 2 to 4 %.

| | Plain C, gcc -O2 -march=native | As gen~, AVX2 | As gen~, without |
|---|---|---|---|
| One note, bowed | 8250 -> 6960, -16 % | -11 % | -16 % |
| Four notes, bowed | 12370 -> 11390, -8 % | -10 % | -13 % |
| One note, plucked twice a second | 7470 -> 6250, -16 % | -12 % | -13 % |
| Four notes, plucked twice a second | 10970 -> 10070, -8 % | -8 % | -9 % |

What it comes from. Unlike the changes of 1.7, these three alter the sound, by less than one draw of the noise does to the next
(1.7 dB between two takes of the same note, by third of octave; 0.1 dB in most thirds of octave between 2.0 and 2.1, 0.8 at most, just after the bow leaves):

- **A string that stays put is not measured again** `[STILL]`: its interpolation weights are made once a pass, or every other sample
  when its pitch or its bow moves; its torsion once a pass. Strings without a bow used to follow the bow's place, so none ever stayed put:
  they now follow it from afar, by whole turns, and are read without weights. A bow that lands must be at its right place
  at once: letting it glide there from the old one doubled the failures on the hardest high notes.
- **The 40 lowest resonances of the body run at half the rate** `[HALF]`, up to 1.5 to 2.5 kHz. Their response stays within 0.4 dB up to 13 kHz.
  All the sound is two samples late (0.04 ms).
- **Constants and divisions out of the loops** `[KEPT]`.

`test_port.py` takes these shortcuts out (`EXACT`) and finds the C prototype again to 2e-7, sample by sample.

Tried and dropped: body or bridge sums in pairs (28 % faster alone, nothing in the engine), a separate branch for the strings that
are not played (nothing), torsion read between two samples by a line instead of a curve (2 %, but the double bass loses its highest notes).
Measure in the whole engine, never a piece alone.

Eco takes 20 to 30 % less than Full. What is left: body 25 %, bridge 10 to 15 %, stiffness 4 to 8 %, friction 4 to 11 %.

### Since 2.2

One more lowpass (`AIR`) and other numbers in the tables: from -2 to +2 % against 2.1, within what one run differs from the next.

## The body

62 resonances, and a lowpass before them that opens with the loudness (`AIR`, `AIRG`). Their gains come from recorded notes; how, and what
they are worth, is in `measurements/README.md`, "The body". What to know before touching them:

- **Lost partials count.** Up to 2.1 the fit used only the partials that stand out of the recording's noise. High up these are the strongest few, and the
  bodies came out too bright above 5 kHz (violin), 4 kHz (cello) and 2 kHz (double bass): 10 to 20 dB on the median partial, 7 to 15 dB on all that is heard. The median error over the
  partials has the same flaw, as it leaves out the same ones: it prefers a body that is too bright.
- **The top of the treble is not made of partials alone.** Set on the median partial it becomes 4 to 15 dB too dark above 6 kHz, and more over 10 kHz: what is heard there
  is the hiss of the bow and a few strong partials. So it is set on all that sounds in each band, from 2 to 16 kHz.
- **The lowpass is there because resonances cannot fall fast enough**: 62 skirts of 6 dB an octave add up. From soft to loud
  the recorded treble opens by 10 to 15 dB above 4 kHz on the violin and the cello, hardly on the double bass: hence `AIRG`.
- **Left and right** (`body()` in `engine.py`): the same at the bottom, 6 to 7 dB apart from one partial to the next above 1 kHz. Two
  resonances in a row lean to opposite sides; the seed is the one, of 400, that leaves each range within 2 dB of the middle on the three instruments.
- **The finger of the pluck was not set again.** With the new bodies the search of 2.1 finds settings closer by band, but the
  listening network (YAMNet) hears them further. Only one thing was added: a stronger pluck is sharper (`PLOUD`).

## The pluck

A string held aside and let go moves as one at rest that gets the opposite force all at once: that is what the engine
does, so no time is lost pulling. What makes the sound:

- **The slip** off the finger: not a sudden release but two lowpasses in a row, one set by a time (`PT`: 3.6 ms on the double bass, 0.41 ms on
  the cello, 0.12 ms on the violin), one by a frequency (`PSOFT`). A stronger strike is faster, and so is a higher note.
- **Two directions**: across, which the bridge feels fully, and up and down, which it feels less, with a slightly different length. The
  first gives the attack, the second the long end. Each has its own losses, which rise with frequency up to a plateau (`PLO PHI`, `QLO QHI`):
  this is what makes each partial fall fast, then slowly, as on real strings.
- **The knock**: a short noise straight into the body, below 440 Hz on the double bass, 630 Hz on the violin, 1.9 kHz on the cello, stronger for strong plucks. The hand, the string and the
  wood make it, no string model does. Without it the note sounds plucked by nobody.
- **No two alike**: slip, place, angle, knock and losses vary from one pluck to the next, by Human (`VT VS VP VA VK VL`). Eight takes of one note
  differ by 1 to 4 dB above 1 kHz and 1 dB in level.
- **Bite** makes the slip and the knock sharper or softer (`pzs`).
- **The stiffness** (`PINH`): the recorded strings are up to 9 times less stiff than those the bow plays (`INH`: published values
  for the cello, a choice for the two others, which the bow was tuned with).
- **The next pluck**: the finger that comes back silences the string over 4.8 ms. Cutting it at once clicked by 18 dB.

How it was set: 349 recorded notes (loud and medium, each on the string the engine takes for it), by third of octave, in five windows from the first 20 ms to 450 ms after the pluck. A search
(CMA-ES, 500 tries for each instrument) brought the settings close; they were then rounded, and corrected where other measures got worse:
the way partials die (`test_pizz.py`), and for the double bass the distance to the recordings in the features of YAMNet, a public
network that recognizes sounds. Set by the search alone, the double bass was closer in spectrum (3.9 dB) and further for the network (3.1).

| Mean gap to the recordings, by band and window | 2.0 | 2.1 | Half of the recordings against the other half |
|---|---|---|---|
| Violin | 6.3 dB | 5.5 dB | 4.4 dB |
| Cello | 5.5 dB | 4.3 dB | 3.6 dB |
| Double bass | 4.7 dB | 4.4 dB | 3.5 dB |

With the bodies of 2.2: 5.9, 4.3 and 4.4 dB. For the network the three stay where they were or come closer.

For the network, on loud notes of the double bass: 5.4 for 2.0, 2.7 for 2.1, 0.9 for one of the two recorded sets against both.

Looked for in the recordings and not found: a pitch that starts high (under 5 cents), and a decay that depends on the
loudness. So there is no buzz against the fingerboard in the model: the instruments recorded do not have it. A jazz
bass with a low bridge would; it is the first thing to add if a player misses it.

## Push standalone rules

One `gen~`, one codebox, no JavaScript, no externals, no files, banks of 8. `test_device.py` checks
them.

## What is modelled and what is shaped

The strings, bow, bridge and body are a physical model. Four things are added on top, because the
model alone lacks them: a lowpass before the body (`AIR`, see "The body"), a shelf above 1.2 kHz that brightens the sound with dynamics (`TONE`) and
position (`TONEP`; one shelf for all the voices, following their average), a lighter bow on the
highest notes, which otherwise go flat (`HIGH`), and a few hundredths of a semitone that undo the flattening by the bow (0.05, `TUNEH`, `TUNEL`, `SAG`). On the
lowest string of the double bass the bow is also lighter, faster and further from the bridge (`LOWF`, `LOWV`, `LOWB`): otherwise it falls
into the octave. `test_port.py` turns the shelf off.

## Research it is built on

All the credit goes to these researchers. Full references and links are in the manual, "The research behind Bowed String". What each one gives:

| Source | In the engine |
|---|---|
| Mansour, Woodhouse, Scavone 2016, part 1 | `STRINGS` of the cello in `engine.py`: impedance, tension, stiffness, losses (table I). `BRIDGE`: 16 modes read off the measured admittance (figure 4a) |
| Same authors, part 2 | The bowed string: friction at the bow, with waves across the string and in torsion |
| Guettler | Impedance and tension of the violin's and the double bass's strings |
| Maestre, Scavone, Smith 2013 | `BRIDGE` of the violin |
| Askenfelt 1982 | `BRIDGE` of the double bass above 200 Hz |
| Fritts, University of Iowa recordings | `BODY` of the three; the pluck; `BRIDGE` of the double bass below 200 Hz |
| Ackermann, Brinkmann, Weinzierl 2024 | No number: a check of `BODY` on other instruments, and how far left and right drift apart |
| Smith, Woodhouse 2000 | The friction curve `0.4 exp(-v/0.01) + 0.45 exp(-v/0.1) + 0.35` and the rosin's temperature, simplified to one state (`yieldt`) |
| Schelleng 1973 | Bow force `pr`, set relative to the largest one that keeps the string in regular motion |
| Beigi, Conneely 2026 (preprint) | More force at the start of a note than after it (`tset`) |
| Woodhouse, *Euphonics* (5-4, 7-3, 7-4, 12-3); Chadefaux, Le Carrou, Fabre, Daudet 2012 | What a plucked string gets from the finger, why its partials die in two stages, what the body adds |
| Demoucron 2010 | Bow speed and force curves of the short strokes (sautillé for Spiccato, and martelé). Spiccato's speed stays under 0.76 m/s, their mean at forte (figure 4): faster, the bow only slides and the note is silent |

Read again for 1.5: Mansour in full, Demoucron in full, Beigi and Conneely's parts on the string and the
bow (not on their controller). Smith and Woodhouse, and Schelleng, are known only through the others. What
the papers have and the bow here leaves out: the second direction of vibration of the strings (used since 2.0 for plucked ones), and the
bow hair as a resonator (part 2: they mostly move the range of bow forces that work; here every note of `test_range.py`
already speaks, and a second direction would mean many more waves to compute; not tried).
Tried and dropped: a bow force that grows with loudness in Arco (loud low notes go flat), and torsion
damped as little as measured (in `test_range.py` nothing gets better, and one note starts late or goes off).

Not from a paper: all that "What is modelled and what is shaped" lists as added. No recording is in the device.

## Known

- The build prints one GraphWarning about the Push bank objects: MaxPyLang does not know that
  `live.banks` acts on Push.
- CPU: see "Performance". The user runs the device in Live and on Push 3 standalone and finds the CPU
  fine; the figure there was not noted, and no version since 1.7 was measured there.
- Double bass, F0 to B0, pressed fully against the bridge: up to half a semitone flat (4 of the 225 notes of `test_range.py`).
- Violin, the highest notes (91 to 100), pressed hard: about 1 in 15 sounds an octave wrong or off, as in 2.0 (180 tries).
- The bodies are one violin, one cello and one double bass, each through one microphone.
