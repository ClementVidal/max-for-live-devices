# LC3 Mapper: changelog

One entry per version (`VERSION` in `build.py`), newest first, written in English. The workflow
`.github/workflows/device-releases.yml` uses each version's entry as the text of its GitHub
release, and the MAIIRE website shows this file on the LC3 Mapper page: keep the format
`- **<VERSION>** (date): ...`, with details as a sub-list indented by two spaces.

- **2.2** (2026-12-17): performance. The order of the LC3 Mappers in a bank is computed once
  and shared by all of them (recomputed when the list or the banks change, and after 1 s at
  most), instead of being read from Live several times per button press. With 16 LC3 Mappers:
  opening the Set goes from 933 to 197 LiveAPI objects, Track > from 213 to 53, Page Up from
  340 to 68.
- **2.1** (2026-12-17): the **Bank** menu is wider and shows the chosen bank in full
  (`Bank 1` instead of `Ban...`); the Store button is a little narrower.
- **2.0** (2026-12-16): **banks** replace following the selection.
  - Each LC3 Mapper belongs to a bank (1 to 4, **Bank** menu of the device, 1 by default).
    Within a bank, the order is the Set's: master, tracks from left to right, return tracks.
  - **Track < >**: previous / next LC3 Mapper in the bank. **Page Up / Down**: next /
    previous bank (empty banks are skipped), on the last LC3 Mapper used in that bank. All
    arrows wrap around.
  - **Shift + Page Up**: show the LC3 Mapper in Live (unchanged). **Shift + Page Down**: edit
    mode (before: Page Down alone). In edit mode, Page Down goes to the next page and Page Up
    does nothing. Shift + Track < > does nothing.
  - The LC3 no longer follows the track selected in Live. **Lock** and **Sticky** are removed
    (old Sets still load; the saved setting is ignored).
  - The bottom of the device becomes a **Take LC3** button: one click brings the LC3 to this
    LC3 Mapper.
  - Idle display: `BANK n`, the position in the bank and the track (`2/5 Bass`), the device
    name. The arrows are light blue when they lead somewhere, off otherwise.
  - When a Set opens, the first LC3 Mapper of bank 1 (otherwise of the first non-empty bank)
    takes the LC3.
- **1.9** (2026-12-14): opening a Set now reliably binds the LC3.
  - The state shared between LC3 Mappers outlives the Set (it belongs to Max, for the whole
    Live session). An LC3 Mapper from the closed Set could stay recorded as the one holding
    the LC3, even locked, and then no LC3 Mapper of the new Set took the LC3. An LC3 Mapper
    that no longer exists is now forgotten, along with its Lock, its taken controls and DAW
    mode (handed back to the LC3).
  - Safety net: if nobody holds the LC3 2.5, 5 or 10 s after opening, the LC3 Mapper of the
    selected track, otherwise the first one in the Set, takes it.
- **1.8** (2026-12-14): a clearer LC3 display in edit mode.
  - Each line has a role: the step (`EDIT 1/2 MAP`, `EDIT 2/2 RANGE`), what to do or the
    detail (16 characters: `1-4 map 5-8 clr`, `Click in Live`), and in large type the knob
    being edited or what is in progress (`SLOT 2 ?`, `PRESS 2 = OK`).
  - `SET 2`, `CLEARED 2` and refusals (`ALREADY USED`, `NOT ALLOWED`, `NOT A PARAM`) stay for
    1.5 s, then the display returns to its previous state.
  - Scrolling fixed: the LC3 did not redraw the main display, and an encoder's display
    disappeared before its name scrolled (it now stays up for one pass).
- **1.7** (2026-12-14): a more readable LC3 display.
  - Accents: the letter without its accent instead of nothing (`Mélodie` → `Melodie`, not
    `Mlodie`).
  - Automatic knob name: the parameter first, `Feedback (Echo)` instead of `Echo Feedback`
    (what tells knobs apart stays visible on the short display).
  - The name of the encoder you touch or turn scrolls if it is too long (twice), when playing
    as in EDIT KNOB.
  - EDIT KNOB: each encoder shows its slot's parameter (`Time`) and `MIN` / `MAX` with the
    real Live value (`MIN 200 Hz`, `MAX 8.0 kHz`); the main display shows the slot and the
    full parameter (`S2 Echo > Time`) and, in large type, the last setting (`MAX 8.0 kHz`).
  - Short messages (1.5 s) on the idle main display: `PRESET 3`, `STORED 3`, `LOCKED`,
    `UNLOCKED`.
- **1.6** (2026-12-14): the LC3 display in edit mode moves to 3 lines: the full name of the
  clicked parameter has its own line and scrolls if it is too long; the state (`SLOT 2 ?`,
  `SET 2`, `REFUSED`…) is in large type below. In EDIT KNOB, the name of the encoder in use
  scrolls too.
- **1.5** (2026-12-13)
  - An unnamed knob takes the name of its first target when you map it (from the device or
    the LC3): `Echo Feedback`. Handy from the LC3, which has no keyboard.
  - The LC3 display shows the real value of a single-target knob (`1.20 kHz`, `-6.0 dB`)
    instead of its %.
- **1.4** (2026-12-13)
  - **EDIT KNOB** page on the LC3 (Page Down a 2nd time): encoders 1-4 set the min of slots
    1-4, encoders 9-12 their max, encoder 5 the knob's colour (16 colours); buttons 5-8 reset
    a slot to 0-100 %; Track < > goes to the previous / next knob. Page Down a 3rd time: exit.
  - **Pin A / Pin B removed**: no more setting in Settings, Shift + Track < > does the same as
    Track < >, the Track LEDs have a single colour. When a Set opens or the LC3 Mapper holding
    the LC3 is deleted, the LC3 goes to the LC3 Mapper of the selected track, otherwise to the
    first one in the Set. Old Sets load unchanged (the saved setting is ignored).
  - Performance (details in `PERFORMANCE.md`): selecting a track without an LC3 Mapper no
    longer costs Live anything; a single LC3 Mapper listens to the encoders; LC3 Mappers
    without the LC3 no longer have active observers; target paths are checked 8 per second
    (and immediately when tracks change) instead of all at once; saving while turning a
    Min / Max is batched.
  - Moving an LC3 Mapper to another track is followed (the LC3 no longer goes dark).
  - Deleting the LC3 Mapper that holds the LC3 hands it to another one without releasing and
    retaking the controls (half the work for Live).
- **1.3** (2026-12-11): LC3 edit mode: a button 1 to 4 starts mapping, the parameter clicked
  in Live shows on the LC3 display, and pressing again maps it (the last one clicked wins).
  Before, the first click mapped straight away.
  Deleting the LC3 Mapper that holds the LC3 hands it to another LC3 Mapper in the Set;
  deleting the last one releases the LC3 entirely.
- **1.2** (2026-12-09): Track < > goes to the previous / next LC3 Mapper. The Lock follows the
  LC3 Mapper reached with these buttons.
- **1.1** (2026-12-09): the device is now called **LC3 Mapper** (before: Mapper; folder
  `lc3-mapper/`, file `LC3 Mapper.amxd`). Knob name field centred. Narrower colour button;
  16 knobs by default (before: 8); **Reset knob** under the colours, **Reset all knobs** in
  Settings.
- **1.0** (2026-12-09): first final version.
  - 2 to 16 knobs, 4 targets per knob with a min/max range, names and colours, 8 presets.
  - Launch Control 3: automatic binding to the LC3 Mapper of the selected track, display
    (knobs, track, device name), LEDs in the knobs' colours, presets on the 8 buttons,
    navigation between LC3 Mappers, Lock (Page Up), show the LC3 Mapper in Live
    (Shift + Page Up), edit mode to map from the LC3 (Page Down), Sticky.
  - Push: knobs and presets arranged in banks.
  - Settings and a help page in the device.
