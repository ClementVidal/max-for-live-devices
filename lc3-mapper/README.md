# LC3 Mapper 2.2

By **MAIIRE**.

Max for Live device (Audio Effect): up to **16 knobs** (16 by default; 2, 4 or 8 to choose
from), each mappable to **up to 4 Live parameters** (any device parameter, rack macro, volume,
pan, send…), with a min/max range per target, and **8 presets** of knob values. Playable from a
**Novation Launch Control 3** (encoders, screens, LEDs, mapping almost without the mouse) and
arranged in banks for **Push**.

Audio passes through the device unchanged: it can sit on any track. Dark theme; the device's
width follows the number of knobs.

**One file**: `LC3 Mapper.amxd` holds everything (the JS code is embedded in it). Dragging it
into Live is enough. **Download the latest version** (the device and its manual, as a zip; this
link stays the same from version to version):
<https://github.com/ClementVidal/max-for-live-devices/releases/download/lc3-mapper-latest/LC3-Mapper.zip>

Target: Live 12.4, Max 9.1.4, macOS.

## Using it in Live

Hover over any control: Live's Info View (bottom left) says what it does.

**Left column**
- **⚙** (right of `LC3 MAPPER`): the Settings (Reset all knobs) and the help page (see below).
- **KNOBS 2 / 4 / 8 / 16**: number of knobs shown; the device resizes. Hidden knobs release
  their targets but keep their mapping, which comes back when they are shown again.
- **1 … 8**: presets. A press recalls the values of the 16 knobs saved in that preset (the
  targets follow). The current preset is orange, empty presets are greyed out. Each button is
  a Live parameter (`Preset 1` … `Preset 8`): it can be MIDI-mapped.
- **Store**: turn it on, then press a preset to save the current values in it.
- **Bank** (menu, under the presets): the Launch Control 3 bank this LC3 Mapper is in (1 to 4,
  1 by default). Saved with the Set, not automatable.
- **LC3 button** (bottom): `Take LC3`; a click brings the Launch Control 3 to this LC3 Mapper
  (its bank becomes the LC3's). Shows `LC3 linked` (orange) while the LC3 is here, and
  `No MaxForLive` (red) when the control surface setting is missing.

**Knobs**
- Each knob (`Knob 1` … `Knob 16` in Live) can be automated or MIDI-mapped like any parameter.
- **The name** under a knob (or the colour bar above it): a click selects it (highlighted in
  orange) and shows its targets in the right panel. A greyed-out name = a knob that controls
  nothing.

**Right panel (selected knob)**
- **The name field**: type a new name and press Enter (24 characters max); empty gives
  `Knob N` back. A knob without a name takes its first target's name when it is mapped (the
  parameter, then its device or track: `Feedback (Echo)`, `Send A (Bass)`); it can always be
  renamed. The Live parameter keeps its name `Knob N` (the device does not rename it).
- **The colour button** right of `KNOB n`: opens the 16 colours (Live's clip palette) in place
  of the slots. The colour is used for the knob's arc, its bar, the title and its encoder's
  LED on the LC3.
- **Reset knob** (under the colours, when they are open): resets the knob. Its targets are
  released, its value goes to 0, its name and colour go back to the defaults. The other knobs
  and the presets do not change.
- **Map**: turn it on, then click a parameter in Live. The line shows `Device › Parameter` (or
  `Track › Send A` for the mixer). `—` = empty slot.
- **Min / Max**: the target's value when the knob is at 0 % / 100 %. Min > Max reverses the
  direction.
- **×**: removes the target; the parameter goes back to normal.
- Min, Max and × are greyed out while the slot is empty.

**Behaviour**
- A mapped target is "taken" (greyed out in Live) and follows the knob, without adding undo
  steps (`live.remote~`).
- A parameter can be mapped only once (`Already on Knob N`). LC3 Mapper's own parameters and
  clicks on anything that is not a parameter are refused; Map then stays on to click again.
- Mappings, ranges, names, colours, presets and bank are saved with the Set and in the device's
  presets. Targets are found again by their Live path, updated when tracks or devices move. A
  deleted target disappears from the list.
- Recalling a preset moves the knobs: a knob with automation has it suspended ("Re-Enable
  Automation" button), as anywhere in Live.

## Launch Control 3 (Novation, not the XL)

### Setup, once

Live > Settings > Link, Tempo & MIDI:
- **Control Surface**: `MaxForLive` in a free slot; **Input** and **Output**: the Launch
  Control 3's **DAW** port (not its main MIDI port).
- **No slot may use Novation's `Launch Control 3` script** (Control Surface set to `None`, not
  just its ports; restart Live if needed). Otherwise it receives the buttons (track mute /
  solo) and repaints its colours.

### Which LC3 Mapper has the LC3: banks

Each LC3 Mapper is in a **bank** (1 to 4, the device's **Bank** menu; 1 by default). A bank
can hold any number of LC3 Mappers, in Set order: those on the **master**, then those on the
tracks from left to right, then those on the return tracks; on one track, from left to right
(an LC3 Mapper inside a rack counts at its rack's place).

- **Track < >**: the previous / next LC3 Mapper of the bank (wraps around: after the last, the
  first).
- **Page Up / Down**: the next / previous bank (wraps around; empty banks are skipped), on the
  last LC3 Mapper that had the LC3 in that bank, else its first. This is remembered for the
  Live session (not saved).
- **Shift + Page Up**: Live shows the LC3 Mapper that has the LC3 (its track and the device
  selected, device view open). The LC3 stays there.
- **The device's LC3 button** (`Take LC3`): the LC3 comes to this LC3 Mapper; its bank becomes
  the LC3's.
- **Changing the bank** (Bank menu) of the LC3 Mapper that has the LC3: the LC3 moves to that
  bank with it.
- Selecting a track in Live changes nothing: the LC3 moves only with these commands.
- **Opening a Set**: the first LC3 Mapper of bank 1 (else of the first non-empty bank) takes
  the LC3. If nobody has it 2.5, 5 or 10 s after opening, that same LC3 Mapper takes it.
- **Deleting** the LC3 Mapper that has the LC3 (or its track): another takes it at once: the
  last that had it in the LC3's bank, else the first of that bank, else the first of the first
  non-empty bank. If it was the last LC3 Mapper of the Set, the LC3 is released completely
  (controls given back to Live, back to its normal mode).

### On the LC3

- **Encoders**: in the same place as the device's knobs (2 rows: with 8 knobs, the left 4 of
  each row). Their LED has the knob's colour, dim at 0 %, full at 100 %.
- **Touching** an encoder: shows its screen (name, value) and selects its knob.
- **Value on screen**: a knob with **one target** shows that target's value as Live writes it
  (`1.20 kHz`, `-6.0 dB`, `Mid`), with its min / max taken into account. A knob with several
  targets, or none, shows its % (0-100).
- **Screen at rest**: the bank (`BANK 1`), the LC3 Mapper's place in the bank and its track
  (`2/5 Bass`: 2nd of 5; scrolls when too long) and, in large type, the device's name in Live
  (`LC3 Mapper` by default, or the name it is given when renamed). Follows renames.
- **8 bottom buttons**: recall presets 1 to 8 (orange = current, grey = saved, off = empty;
  with Store on, they save). **Shift held**: they blink red, and a button saves the knobs in
  its preset.
- **Arrows**: light blue when they lead somewhere, off otherwise. Track < >: another LC3 Mapper
  in the bank; Page Up / Down: another non-empty bank.
- **Shift held**: Track < > go off (Shift + Track < > does nothing), Page Up turns light violet
  (Shift + Page Up: show the LC3 Mapper in Live), Page Down dim orange (Shift + Page Down: edit
  mode).
- **Edit mode**: Page Down bright orange (EDIT MAP), yellow (EDIT KNOB).
- **Mode** and **Function** are not used: the LC3 uses them itself (Mode + Function changes its
  mode, which breaks the link). Mode has no CC: its LED is handled by the LC3.

### Edit mode (Shift + Page Down): map from the LC3

1. **Shift + Page Down**: the main screen uses 3 lines, each with one job: where you are
   (`EDIT 1/2 MAP`); what to do or the detail of what just happened (16 characters, a longer
   parameter name scrolls); in large type, the knob edited, or what is going on. At rest:
   `1-4 map 5-8 clr` and the knob's name.
2. **Touching an encoder** chooses the knob.
3. **Button 1 to 4**: starts mapping slot 1 to 4 (`SLOT 2 ?` in large type, `Click in Live`
   above it). The button blinks in the knob's colour. **Click** a parameter in Live: its name
   shows (`Time (Echo)`) with `PRESS 2 = OK` in large type; nothing is mapped yet. Clicking
   another parameter replaces it. A refusal shows for 1.5 s: `ALREADY USED` (and on which
   knob), `NOT ALLOWED` (a parameter of LC3 Mapper), `NOT A PARAM`.
4. **Pressing the same button again** confirms: the last parameter clicked is mapped (`SET 2`
   for 1.5 s; its clear button, 5 to 8, lights up red). With no click, the slot keeps what it
   had. Pressing another button 1 to 4 cancels and starts that slot.
5. **Buttons 5 to 8**: clear slot 1 to 4 (red when there is something to clear; `CLEARED 2`
   and the removed parameter for 1.5 s).

Buttons 1 to 4: the knob's colour at full brightness (white for grey) = mapped, barely lit =
empty. The encoders still play their targets. Shift + button still saves a preset.
**Page Down** (with or without Shift) goes to EDIT KNOB (below); Page Up does nothing in edit
mode; moving to another LC3 Mapper leaves the mode. Opening the mode closes the device's
Settings (the knob's card is shown).

### EDIT KNOB (Page Down a 2nd time): ranges and colour from the LC3

Page Down turns yellow, the screen shows `EDIT 2/2 RANGE`, `Min 1-4 Max 9-12` and, in large
type, the knob's name. Each column 1 to 4 is the slot of the button below it:

| | Columns 1 to 4 | Column 5 |
|---|---|---|
| Top encoder (1-4, 5) | **min** of slot 1 to 4 | the knob's **colour** (16 colours) |
| Bottom encoder (9-12) | **max** of slot 1 to 4 | - |
| Bottom button (5-8) | puts the slot back to 0-100 % (yellow when it is not) | - |

- Each encoder's screen shows its slot's parameter (`Time`) and `MIN` / `MAX` with the value
  as Live writes it (`MIN 200 Hz`); the colour encoder shows the colour's name. The main
  screen shows the slot and its parameter (`S2 Time (Echo)`) and, in large type, the last
  value set. The name of the encoder touched or turned scrolls once when it is too long (its
  screen stays up meanwhile), then goes back to its start. An empty slot stays dark and does
  nothing. The other encoders are off.
- **Track < >**: previous / next knob.
- Touching an encoder does not change the knob on this page.
- **Page Down** a 3rd time: leaves the mode, the encoders go back to their knobs.

### Settings (⚙)

They replace the knobs and the card; the same button goes back to the knobs. On the right, a
**help page** sums up each LC3 command (text in `build.py`, list `HELP`: keep it in step with
`launchcontrol.js`).
- **Reset all knobs**: the device as new (all targets released, knobs at 0, default names and
  colours, presets emptied). Two clicks: the first asks for confirmation (red button
  "Click again: reset", 3 s). The knob count and the bank stay.

## Push

The parameters are arranged in banks of 8: `Knobs` (or `Knobs 1-8` and `Knobs 9-16` with 16
knobs), then `Presets`. Without banks, Push took them in alphabetical order (Knob 1, Knob 10 …:
knobs 2 to 9 were out of reach). Checked in Live: Live sees these banks (the device writes in
the Max window if it sees others). Push shows the Live parameter's name (`Knob 1`), not the
name given in the device, and not its colour.

## Versions

- **2.2** (2026-12-17): performance. The order of the LC3 Mappers of a bank is worked out once
  and shared by all of them (again when the list or the banks change, and after 1 s at most),
  instead of being read from Live several times per press. With 16 LC3 Mappers: opening the
  Set 933 → 197 LiveAPI objects, Track > 213 → 53, Page Up 340 → 68.
- **2.1** (2026-12-17): the **Bank** menu is wider and shows the selected bank in full
  (`Bank 1` instead of `Ban...`); the Store button is a little narrower.
- **2.0** (2026-12-16): **banks** replace following the selected track.
  - Each LC3 Mapper is in a bank (1 to 4, the device's **Bank** menu, 1 by default). Within a
    bank, the order is the Set's: master, tracks from left to right, return tracks.
  - **Track < >**: previous / next LC3 Mapper of the bank. **Page Up / Down**: next / previous
    bank (empty banks skipped), on the last LC3 Mapper used in that bank. All arrows wrap
    around.
  - **Shift + Page Up**: show the LC3 Mapper in Live (unchanged). **Shift + Page Down**: edit
    mode (before: Page Down alone). In edit mode, Page Down goes to the next page and Page Up
    does nothing. Shift + Track < > does nothing.
  - The LC3 no longer follows the track selected in Live. **Lock** and **Sticky** are removed
    (older Sets load; the saved setting is ignored).
  - The bottom of the device becomes a **Take LC3** button: a click brings the LC3 to this LC3
    Mapper.
  - Screen at rest: `BANK n`, the place in the bank and the track (`2/5 Bass`), the device's
    name. The arrows are light blue when they lead somewhere, off otherwise.
  - When a Set opens: the first LC3 Mapper of bank 1 (else of the first non-empty bank) takes
    the LC3.
- **1.9** (2026-12-14): opening a Set always links the LC3.
  - The state shared between LC3 Mappers outlives the Set (it belongs to Max, for the whole
    Live session). An LC3 Mapper of the closed Set could stay in it as the one that has the
    LC3, even locked: no LC3 Mapper of the new Set then took the LC3. An LC3 Mapper that no
    longer exists is now forgotten, with its Lock, its grabbed controls and DAW mode (sent to
    the LC3 again).
  - Safety net: if nobody has the LC3 2.5, 5 or 10 s after opening, the selected track's LC3
    Mapper, else the first of the Set, takes it.
- **1.8** (2026-12-14): clearer LC3 screen in edit mode.
  - Each line has one job: the step (`EDIT 1/2 MAP`, `EDIT 2/2 RANGE`), what to do or the
    detail (16 characters: `1-4 map 5-8 clr`, `Click in Live`), in large type the knob edited
    or what is going on (`SLOT 2 ?`, `PRESS 2 = OK`).
  - `SET 2`, `CLEARED 2` and refusals (`ALREADY USED`, `NOT ALLOWED`, `NOT A PARAM`) stay for
    1.5 s, then the screen goes back to the state before.
  - Scrolling fixed: the LC3 did not redraw the main screen; an encoder's screen went away
    before its name moved (it now stays up for one pass).
- **1.7** (2026-12-14): a more readable LC3 screen.
  - Accents: the letter without its accent instead of nothing (`Mélodie` → `Melodie`, not
    `Mlodie`).
  - A knob's automatic name: the parameter first, `Feedback (Echo)` instead of
    `Echo Feedback` (what tells knobs apart stays visible on the short screen).
  - The name of the encoder touched or turned scrolls when it is too long (twice), when playing
    and in EDIT KNOB.
  - EDIT KNOB: each encoder shows its slot's parameter (`Time`) and `MIN` / `MAX` with the real
    Live value (`MIN 200 Hz`, `MAX 8.0 kHz`); the main screen shows the slot and the whole
    parameter (`S2 Echo > Time`) and, in large type, the last value set (`MAX 8.0 kHz`).
  - Short messages (1.5 s) on the main screen at rest: `PRESET 3`, `STORED 3`, `LOCKED`,
    `UNLOCKED`.
- **1.6** (2026-12-14): the LC3 screen in edit mode uses 3 lines: the full name of the
  parameter clicked has its own line, and scrolls when it is too long; the state (`SLOT 2 ?`,
  `SET 2`, `REFUSED`…) is in large type below. In EDIT KNOB, the name of the encoder in use
  scrolls too.
- **1.5** (2026-12-13)
  - A knob without a name takes its first target's name when it is mapped (from the device or
    the LC3): `Echo Feedback`. Handy from the LC3, which has no keyboard.
  - The LC3 screen shows the real value of a knob with one target (`1.20 kHz`, `-6.0 dB`)
    instead of its %.
- **1.4** (2026-12-13)
  - **EDIT KNOB** page on the LC3 (Page Down a 2nd time): encoders 1-4 set the min of slots
    1-4, encoders 9-12 their max, encoder 5 the knob's colour (16 colours); buttons 5-8 put a
    slot back to 0-100 %; Track < > goes to the previous / next knob. Page Down a 3rd time:
    leave.
  - **Pin A / Pin B removed**: no more setting in the Settings, Shift + Track < > does the same
    as Track < >, the Track LEDs have one colour. When a Set opens or the LC3 Mapper that has
    the LC3 is deleted, the LC3 goes to the selected track's LC3 Mapper, else the first of the
    Set. Older Sets load unchanged (the saved setting is ignored).
  - Performance (details in `PERFORMANCE.md`): selecting a track without an LC3 Mapper no
    longer costs Live anything; only one LC3 Mapper listens to the encoders; LC3 Mappers
    without the LC3 no longer have active observers; target paths are checked 8 per second (and
    at once when tracks change) instead of all at once; saving while a Min / Max is dragged is
    grouped.
  - Moving an LC3 Mapper to another track is followed (the LC3 no longer goes dark).
  - Deleting the LC3 Mapper that has the LC3 hands it to another without releasing and
    grabbing the controls again (half the work for Live).
- **1.3** (2026-12-11): LC3 edit mode: a button 1 to 4 starts mapping, the parameter clicked
  in Live shows on the LC3's screen, pressing again maps it (the last one clicked wins).
  Before: the first click mapped at once. Deleting the LC3 Mapper that has the LC3 hands it to
  another LC3 Mapper of the Set; deleting the last one releases the LC3 completely.
- **1.2** (2026-12-09): Track < > goes to the previous / next LC3 Mapper. The Lock follows the
  LC3 Mapper reached with these buttons.
- **1.1** (2026-12-09): the device is called **LC3 Mapper** (before: Mapper; folder
  `lc3-mapper/`, file `LC3 Mapper.amxd`). Knob name field centred. Narrower colour button; 16
  knobs by default (before: 8); **Reset knob** under the colours, **Reset all knobs** in the
  Settings.
- **1.0** (2026-12-09): first final version.
  - 2 to 16 knobs, 4 targets per knob with a min/max range, names and colours, 8 presets.
  - Launch Control 3: automatic link to the selected track's LC3 Mapper, screen (knobs, track,
    device name), LEDs in the knobs' colours, presets on the 8 buttons, navigation between LC3
    Mappers, Lock (Page Up), show the LC3 Mapper in Live (Shift + Page Up), edit mode to map
    from the LC3 (Page Down), Sticky.
  - Push: knobs and presets arranged in banks.
  - Settings and help page in the device.

The version number is in `build.py` (`VERSION`): it appears in the device's description
(Live's Info View), at the bottom of the help page and in the PDF manual. When a new version
reaches main, a GitHub release `lc3-mapper-v<version>` is created automatically (workflow
`.github/workflows/device-releases.yml`), with the entry above as its text and a zip of the
`.amxd` and the manual; the release `lc3-mapper-latest` gets the same zip under a fixed name
(`LC3-Mapper.zip`), hence the download link above. All versions:
[LC3 Mapper releases](https://github.com/ClementVidal/max-for-live-devices/releases?q=lc3-mapper&expanded=true).

## Development

### Files

- `LC3 Mapper Manual.pdf`: the reference manual, **generated** from `manual/manual.md` by
  `.venv/bin/python lc3-mapper/manual/build_manual.py` (version taken from `build.py`; the
  manual has its own version history). Update and rebuild it for every version.
- `LC3 Mapper.amxd`: the device, **generated**. Do not edit it by hand; commit it with the
  sources.
- `build.py`: builds the device with MaxPyLang and embeds both JS files as `[v8 @embed 1]`.
  `.venv/bin/python lc3-mapper/build.py` from the repo root.
- `mapper.js`: the device (knobs, targets, ranges, presets, saving, layout, Push banks).
- `launchcontrol.js`: the Launch Control 3.
- `test/*.test.js`: tests outside Max, with a fake `LiveAPI`:
  `node lc3-mapper/test/mapper.test.js` and `node lc3-mapper/test/launchcontrol.test.js`.
  `mapper.test.js` also checks that `mapper.js`'s layout (`LAYOUT`) matches the built device:
  changing one without the other fails the test.
- `test/perf.js`: several LC3 Mappers in a fake Set, Live API work counted per event
  (`node lc3-mapper/test/perf.js`). Results and explanations: `PERFORMANCE.md`. Run it again
  after any change to the observers, the timers or the link with the LC3.
- UI: follow `.claude/skills/m4l-design-system/SKILL.md` (and log every change there).

JS in ES5 (Max's v8 engine accepts it, and the tests run it as is).

### Architecture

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

### Known pitfalls (found in Live, do not undo)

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

### Numbers not documented by Novation

The programmer's guide (v1.1) gives the encoders (CC 13-28, channel 16), the 8 buttons
(CC 37-44, channel 1), Shift (CC 3Fh, channel 7) and the SysEx (screens, LEDs). The rest comes
from Novation's other controllers in DAW mode, declared on channels 1 and 16:
- **Track < >**: CC 103 / 102, confirmed in Live.
- **Page Up / Down**: CC 106 / 107, observed in Live.

### Not yet checked in Live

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
