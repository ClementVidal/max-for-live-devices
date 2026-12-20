# LC3 Mapper: development

How the device is built and how its pieces work together. For what it does, see
[README.md](README.md); for how to use it, the manual (`manual/manual.md`, built into
`LC3 Mapper Manual.pdf`).

## Files

- `CHANGELOG.md`: one entry per version; the GitHub release texts come from it.
- `LC3 Mapper Manual.pdf`: the reference manual, **generated** from `manual/manual.md` by
  `.venv/bin/python lc3-mapper/manual/build_manual.py` (version taken from `build.py`; the
  manual has its own version history). Update and rebuild it for every version.
- `LC3 Mapper.amxd`: the device, **generated**. Do not edit it by hand; commit it with the
  sources.
- `build.py`: builds the device with MaxPyLang and embeds both JS files as `[v8 @embed 1]`.
  `.venv/bin/python lc3-mapper/build.py` from the repo root.
- `mapper.js`: the device (knobs, targets, ranges, presets, saving, layout, Push banks).
- `launchcontrol.js`: the Launch Control 3.
- `hover.js`: an invisible area for over each knob's name (`v8ui`): tells `mapper.js` it is
  hovered or clicked (`hov k hover 1/0`, `hov k click`), for the name to scroll. **Not in the
  device yet**: embedded as `build.py` wrote it, Max did not load it.
- `test/*.test.js`: tests outside Max, with a fake `LiveAPI`:
  `node lc3-mapper/test/mapper.test.js` and `node lc3-mapper/test/launchcontrol.test.js`.
  `mapper.test.js` also checks that `mapper.js`'s layout (`LAYOUT`) matches the built device:
  changing one without the other fails the test.
- `test/perf.js`: several LC3 Mappers in a fake Set, Live API work counted per event
  (`node lc3-mapper/test/perf.js`). Results and explanations: `PERFORMANCE.md`. Run it again
  after any change to the observers, the timers or the link with the LC3.
- UI: follow `.claude/skills/m4l-design-system/SKILL.md` (and log every change there).

JS in ES5 (Max's v8 engine accepts it, and the tests run it as is).

## Architecture

```
live.dial ×16, buttons, Map, Min/Max… ──prepend──> mapper.js ──outlet 0/1──> live.remote~ ×64
live.map (click in Live) ──deferlow──> mapper.js ──outlet 2──> live.map (listen on/off)
                                       mapper.js ──outlet 3──> live.thisdevice (width)
                                       mapper.js <──outlet 5 / "banks count"──> live.banks
                                       mapper.js ──outlet 4──> launchcontrol.js
launchcontrol.js ──deferlow──> mapper.js
receive mapper_lc3_handover ──> launchcontrol.js       (the LC3 handed from one LC3 Mapper to another)
pattr mapstate @bindto mapper                           (saving: getvalueof / setvalueof)
```

**mapper.js → launchcontrol.js**: `knobcount n`, `knobname k name`, `knobvalue k 0..100`,
`knobcolor k r g b` (0-127), `presetstate p 0|1|2`, `bank n` (Bank menu), `takelc3` (LC3
button), `editstate k pendingSlot m0 m1 m2 m3 status | detail`, `editslot s lo hi label`,
`editcolor i name`, `knobtext k text` (the value as Live writes it; no text: the %).

**launchcontrol.js → mapper.js**: `ctl k v` (encoder), `sel k` (touch), `pbtn p`,
`storepreset p`, `lcedit 0|1|2`, `editmap s`, `editclear s`, `editrange`, `editcolor`,
`editresetrange`, `editstep`, `lclink 0|1` (this LC3 Mapper has the LC3: it then sends the
`knobtext`s).

**Saving** (JSON in the pattr): `t` = `[k, s, path, lo, hi]` per target, `p` = presets,
`n` = names, `c` = current preset, `col` = colours (palette index). The bank is saved by its
menu (a hidden Live parameter). Unknown keys of older Sets (`st`, the former Sticky) are
ignored. An unreadable state is ignored; out-of-range entries are skipped.

**State shared between LC3 Mappers**: `new Global("mapper_launchcontrol3")`. Keys: `mappers`
(ids, in Set order), `owner` (the LC3 Mapper that has the LC3), `daw` (DAW mode on),
`handAt` / `handTo` (hand-over in progress), `busyUntil` / `busyBy` (an LC3 Mapper's MIDI not
sent yet), `grabbed` (grabbed controls), `regrab`, `banks` (each LC3 Mapper's bank), `bank`
(the LC3's bank), `last` (per bank, the last LC3 Mapper that had the LC3 there), `bankRev`
(counts changes: the LC3 Mapper that has the LC3 redraws its arrows), `orderKey` / `orderAt`
(the Set order of the LC3 Mappers, kept while the list and banks are the same, 1 s at most).
`bank` and `last` are reset when a Set opens and when the LC3 Mapper that had the LC3 is gone.

## Known pitfalls (found in Live, do not undo)

- **Never declare a control on CC 1Eh channel 7** (surface mode): the surface sends back a
  control's last value when controls are grabbed / released, and the LC3 jumped to a Custom
  mode.
- **Controls grabbed once and for all** (shared `grabbed`): each grab / release rebuilds Live's
  MIDI map, which sent values back to the LC3. They are released only when going back to
  standalone.
- **No DAW off when moving to another LC3 Mapper**: each LC3 Mapper has its own MIDI queue, and
  one's DAW off went out after the other's DAW on. `dawCheck` puts the LC3 back to standalone
  after 1.5 s if nobody took it.
- **Nothing changes Live from a notification** (LiveAPI observers): the work goes through
  `Task`s, wrapped in `safe()`, which writes errors to the Max window.
- **MIDI to the LC3 in small batches** (`pump`): sent in one block, the LC3 lost some.
- **Declaring many controls at once** (240, to look for numbers) broke the link: only the
  controls used are declared.
- **LED colours**: screen colours decoded with gamma 2.2 (`ledLevel`), otherwise Live's red
  came out pink. Fixed colours (Page, Track, presets) are already LED levels.
- **Push banks**: `live.banks` saves them with the device; `mapper.js` deletes and recreates
  them all at each init (otherwise `new` would duplicate them).

## Numbers not documented by Novation

The programmer's guide (v1.1) gives the encoders (CC 13-28, channel 16), the 8 buttons
(CC 37-44, channel 1), Shift (CC 3Fh, channel 7) and the SysEx (screens, LEDs). The rest comes
from Novation's other controllers in DAW mode, declared on channels 1 and 16:
- **Track < >**: CC 103 / 102, confirmed in Live.
- **Page Up / Down**: CC 106 / 107, observed in Live.

## Not yet checked in Live

Checklist for the Launch Control 3 (tick as you go):

- [ ] **Screen widths** (`MAIN_WIDTH` 16, `ENC_WIDTH` 12 in `launchcontrol.js`):
  `1-4 map 5-8 clr` fits on the main screen's middle line; a 12-character knob name fits on an
  encoder's screen.
- [ ] **Scrolling**: a long parameter name (`Frequency (Instrument Rack)`) scrolls on the
  middle line in edit mode; the long name of the encoder turned scrolls once, its screen staying
  up.
- [ ] **LED colours**: arrows light blue, Page Up light violet with Shift, Page Down dim orange
  with Shift, bright orange (EDIT MAP), yellow (EDIT KNOB); edit-mode slots (knob colour =
  mapped, glow = empty); clear buttons red.
- [ ] **Arrows off** when they lead nowhere: alone in its bank (Track < >), a single non-empty
  bank (Page Up / Down); Track < > off while Shift is held.
- [ ] **Banks**: order master → tracks → returns; Track < > and Page Up / Down wrap around;
  Page Up / Down go back to the last LC3 Mapper used in the bank.
- [ ] **Screen at rest**: `BANK 1`, `2/5 <track>` (scrolls when too long), the device's name.
- [ ] **Bank menu**: `Bank 1` readable in full (2.1); changing the bank of the LC3 Mapper that
  has the LC3 takes it to that bank.
- [ ] **Take LC3 button**: brings the LC3 from another LC3 Mapper without the LC3 redrawing;
  shows `LC3 linked` in orange.
- [ ] **Opening a Set**: the LC3 links by itself to the first LC3 Mapper of bank 1 (also after
  closing another Set that had some).
- [ ] **Shift + Page Up** selects the track and the device, and opens the device view.
- [ ] **Smoothness** with many LC3 Mappers (see `PERFORMANCE.md`).
- [ ] How Push 3 goes from one bank to another (only the first has been seen).

## Versions and releases

The version number is in `build.py` (`VERSION`): it appears in the device's description
(Live's Info View), at the bottom of the help page and in the PDF manual. Each version has its
entry in [CHANGELOG.md](CHANGELOG.md). When a new version reaches main, a GitHub release
`lc3-mapper-v<version>` is created automatically (workflow `.github/workflows/device-releases.yml`),
with the version's changelog entry as its text and a zip of the `.amxd` and the manual; the
release `lc3-mapper-latest` gets the same zip under a fixed name (`LC3-Mapper.zip`). All versions:
[LC3 Mapper releases](https://github.com/ClementVidal/max-for-live-devices/releases?q=lc3-mapper&expanded=true).

The help page in the Settings sums up each LC3 command: its text is in `build.py` (list `HELP`);
keep it in step with `launchcontrol.js`.
