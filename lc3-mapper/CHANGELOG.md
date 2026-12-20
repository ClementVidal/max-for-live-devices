# LC3 Mapper: changelog

One entry per version (`VERSION` in `build.py`), newest first. The workflow
`.github/workflows/device-releases.yml` uses each version's entry as the text of its GitHub
release: keep the format `- **<VERSION>** (date): ...`, with details in a sub-list indented by
two spaces.

- **2.5** (2026-12-19): the knobs' names in Live, and long names readable in the device.
  - Each knob's Live parameter takes the knob's name: automation lanes, Live's parameter list
    and Push show `Cutoff` instead of `Knob 1`. Renaming a knob renames the same parameter, so
    its automation and MIDI mappings stay. Names are unique in the device: a name already taken
    gets the knob's number (`Cutoff (2)`).
  - A knob name too long for the space under its dial scrolls while the mouse is over it.
- **2.4** (2026-12-19): the Launch Control 3 is linked again after it is unplugged or switched
  off.
  - The device's **LC3 linked** button links the LC3 again from scratch when clicked: DAW mode,
    controls, LEDs and screens. Before, it did nothing, and an LC3 that had restarted in its
    standalone mode stayed there until the Set was reopened.
  - When Live sets up its control surfaces again (for example after the LC3 is plugged back
    in), the LC3 Mapper that has the LC3 links it again within a second, on the new MaxForLive
    surface (the controls grabbed on the old one are grabbed again).
  - When Live starts and the MaxForLive surface comes up after the Set has opened, the LC3 is
    taken as soon as it appears. Before, the device stayed on **No MaxForLive**.
  - The LC3 switched on after the Set opened (e.g. plugged into a Push 3 switched on later) is
    linked within a few seconds: every 2 s the LC3 Mapper that has the LC3 asks it who it is
    (MIDI Device Inquiry); when it answers again after not answering, it is linked again.
- **2.3** (2026-12-18): LC3 Mapper is presented as what it is, the Max for Live device made for
  the **Novation Launch Control 3** hardware controller. The device's description (Live's Info
  View) says so first; it no longer mentions following the selected track and locking, removed
  in 2.0.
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

