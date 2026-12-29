---
name: m4l-design-system
description: Design system for this repo's Max for Live devices (dark theme, colors, fonts, spacing, layout, component styles, UI states and copy). Use whenever you build, restyle or review the UI of a device (build.py presentation objects, colors set from JS), so that every device looks like the others. Update it when a device adds a component or a rule.
---

# Max for Live design system

Every device in this repo shares one look: a dark, flat panel, a single orange accent, small
Ableton Sans text, and controls that dim when they do nothing. The reference is **LC3 Mapper**
(`lc3-mapper/`), validated in Live 12.4 on 2026-12-09:
[reference/mapper-16-knobs.png](reference/mapper-16-knobs.png).

Read `lc3-mapper/build.py` (`STYLE`, `ui()`, `panel()`, `label()`) for working code of everything
below. When a new device needs something this file does not cover, design it from these tokens,
then **add it here** (see [Maintaining this file](#maintaining-this-file)).

## Principles

1. **Dark and flat.** No borders on controls, no gradients, no shadows. Depth comes from three
   background steps (device < sidebar < card) and the control surface color.
2. **One accent, orange.** It marks what is on, selected or live: dial arcs, the selected item,
   an active toggle, the device title, a prompt waiting for the user. Never decorate with it.
3. **Dim what does nothing.** An empty slot, an unmapped knob, an empty preset, a button that
   has no effect right now: dimmed text (`DIM`) or set inactive (`active 0`, `FAINT`). The user
   sees at a glance what is in use.
4. **Labels are quiet.** Section headers are small bold caps in `DIM`. Values and names are in
   `TEXT`.
5. **No dead space.** The device width follows its content (`setwidth`, see Layout).
6. **Every control explains itself** in Live's Info View through `annotation`: what it does, then
   what its lowest and highest values give (`0 %: … 100 %: …`), in terms of what is heard.

## Color tokens

Max colors are RGBA lists of 0..1 floats. Use these names in `build.py` and the matching
`THEME` entries in the device's JS for colors set at runtime.

| Token | RGBA | Hex | Use |
|---|---|---|---|
| `BG` | `0.082 0.086 0.098 1` | #151619 | Device background (full-size panel) |
| `SIDE` | `0.114 0.118 0.137 1` | #1D1E23 | Left sidebar panel |
| `CARD` | `0.129 0.133 0.153 1` | #212227 | Card panel (editor, detail area), rounded 6 |
| `SURF` | `0.188 0.196 0.22 1` | #303238 | Control surface: buttons, tabs, numboxes, text fields, dial track |
| `BORDER` | `0.27 0.28 0.31 1` | #45474F | The only border: text input fields |
| `TEXT` | `0.88 0.89 0.91 1` | #E0E3E8 | Values, names, active labels |
| `DIM` | `0.47 0.49 0.54 1` | #787D8A | Section labels, placeholders, unused items |
| `FAINT` | `0.47 0.49 0.54 0.35` | — | Text of inactive controls |
| `ACCENT` | `1.0 0.66 0.26 1` | #FFA842 | Dial arc, on state, selection, title, prompts |
| `ACCENT_BG` | `0.33 0.23 0.11 1` | #543B1C | Background of a selected item (knob name) |
| `ARMED` | `0.85 0.33 0.3 1` | #D9544C | A mode that will overwrite something (Store armed), remove pressed |
| `ERROR` | `1.0 0.43 0.39 1` | #FF6E63 | Error/refusal messages (set from JS) |
| `NONE` | `0 0 0 0` | — | Transparent: borders, focus borders, backgrounds to hide |

Text on an `ACCENT` background is `BG` (dark on orange), never white.

### Item colours (user-picked)

When the user gives items their own colour (LC3 Mapper's knobs), offer exactly these 16, taken
from Live's clip palette, in this order. Default: `AAAAAA` (grey). On a
Launch Control 3 LED, decode the screen colour to LED levels: each channel
`round(127 * (v / 255) ^ 2.2)` (LED light is linear and green is bright: sent as is, `FF3636`
showed pink). Fixed LED colours (states, below) are LED levels already: no conversion.

`FF3636` red, `F66C03` orange, `FFA529` amber, `FFF034` yellow, `BFFB00` lime, `1AFF2F` green,
`25FFA8` mint, `5CFFE8` aqua, `8BC5FF` sky, `10A4EE` blue, `5480E4` cobalt, `886CE4` indigo,
`D86CE4` violet, `FF39D4` magenta, `FF94A6` pink, `AAAAAA` grey.

## Typography

- Font: `Ableton Sans Medium`; bold: `Ableton Sans Bold`. Nothing else.
- Sizes (pt): device title **12 bold** `ACCENT`, all caps (10 when it is longer than 6 letters and must
  fit left of the gear: `LC3 MAPPER`, `ARPEGGIATION`; or fit the sidebar: `BOWED STRING`); section label **8 bold** `DIM`, all
  caps (`KNOBS`, `PRESETS`, `TARGET`, `MIN`, `MAX`); card title **9 bold** `ACCENT`, caps
  (`KNOB 1`); controls and names **9**; list text (target names) **9.5**; text field **10**;
  remove `×` **10 bold**.
- Copy: sentence case for messages ("Click a parameter in Live…"), title case for item names
  ("Knob 3"). Use the real characters: `…` ellipsis, `—` empty, `›` path separator
  (`Device › Parameter`, `Track › Send A`), `×` remove.

## Spacing and layout

All numbers are presentation pixels. Live's device height is fixed: keep everything within
**y 0..~165** (LC3 Mapper ends at 162).

- **Outer margin** 6 (device edge to card), **inner padding** 10 (panel edge to its content).
- **Sidebar**: x 0..100, `SIDE`. Content x 10..94 (width 84). Order, top to bottom: device title
  (y 8, h 18), then sections, each a label (h 12) with its controls 14 px below and 12 px of
  space before the next label.
- **Two short controls on one sidebar row** (a number menu and a tab, a button and a menu): each keeps its label
  above it, 30 to 32 px for the first from x 10, 2 to 8 px between them (as much as the first label needs), the second up to x 94. It leaves room for one more section.
- **Main area** starts at x 108 (sidebar + 8).
- **Control grid** (knobs): cell 60 × 78; dial 44 × 46 at (8, 0) in the cell, colour bar 14 × 3 at (23, 45),
  name 56 × 16 at (2, 55). Without colour bars: "Static dial label" and "Text alignment". Always **2 rows**; columns = count / 2.
- **Card**: 6 px after the grid, width 270, y 6..162, `CARD`, rounded 6. Card title at (10, 12),
  then a full-width field at (10, 28, 250 × 20), column headers at y 54, rows from y 70, one row
  every 22 px (controls h 18).
- **Small controls**: button/tab height 17 (sidebar) or 18 (rows); square buttons 19 × 17 with
  2 px gaps (21 px pitch); numbox 30 × 18 in rows; remove button 14 × 14.
- **Wider sidebar**: when the title doesn't fit in 84 px at 12 pt, widen the sidebar
  (Arpeggiation: 114, content width 94) and start the main area 8 px after it.
- **Item panel**: when each item (knob, modulation) has its own settings, the card shows the
  selected item's controls. Give each item its own controls (real Live parameters), placed at
  the same rect, all but the selected one saved `hidden 1`, and show/hide them from JS. Card
  title = the item's name in caps; a one-line `DIM` hint explains the current behaviour.
- **Device width** = last element's right edge + 6. Set `devicewidth` in the patcher for the
  default state, and when content changes size, move objects with
  `setboxattr("presentation_rect", …)` from JS and send `setwidth W` to `live.thisdevice`
  (works in Live 12.4; not saved, so send it again at every init). Keep the layout numbers in
  one place per language (Python `layout_for`, JS `layoutFor`) and test that they agree
  against the built `.amxd` (see `lc3-mapper/test/mapper.test.js`).
- **Settings view**: a gear (component "Icon button") right of the device title opens it. The
  main area then shows only a Settings card in the card style (`settings_card`, at x 108, the
  grid's place, width 270, y 6..162): the knobs, the editor card and its palette are hidden
  from JS. A **help card** sits right of it (x 276 in the main area, 330 wide, same y): the
  device takes both (108 + 270 + 6 + 330 + 6 = 720). The gear again brings the knobs back. Inside the card: title at (10, 12) in `ACCENT` bold 9 pt (`LAUNCH CONTROL 3`),
  then a setting every 52 px: a toggle 110 × 18 at x 10 (y 30, 82) and its one-line hint
  12 px high right under it (`slot_text`, `DIM`, at y + 20). Keep the hint much closer to its
  own toggle than to the next one (2 px under it, 20 px before the next): with even gaps the
  user read each hint as the description of the toggle below it.
  With an **item panel** (Arpeggiation), the Settings take the card's place instead (same card,
  same width): the item panel's controls are hidden from JS; the gear again, or selecting an
  item, brings the panel back and turns the gear off. Each setting is a section label, its
  control(s) 12 px under it, a `slot_text` hint 2 px under them, 12 px before the next label.
  A setting of the device, not of one item (MPE Thru, Pitch range), goes here, never in the
  item panel. The help card then sits right of the card and the device widens (564 to 900);
  its title reads `<DEVICE>: HOW IT WORKS`, up to 9 rows above the version line (y 148).
- Objects shown later (more knobs) are saved with `hidden 1` and shown from JS, so nothing
  overlaps before the JS runs.

## Panels (z-order)

**Max draws the first box of the file in front.** Seen in Live 12.4: a full-size background
panel placed first hid the sidebar and card placed after it, and a pop-over panel placed after
some controls was drawn under them and over what came after it. Write `build.py` in back-to-front
order (backgrounds first, then controls), and reverse `patcher.boxes` when post-processing the
saved device (see `lc3-mapper/build.py`). Even so, do not rely on overlapping controls: show
one set at a time and hide the other from JS (see "Colour picker").

Place backgrounds first, with `background 1`: a `panel` of the full device size in `BG`
(make it wider than any width the device can take), the sidebar in `SIDE`, then cards in
`CARD`. A panel needs both `bgcolor` and `bgfillcolor {"type": "color", "color": …}`, `border 0`,
`bordercolor NONE`.

## Components

Attribute sets as in `lc3-mapper/build.py` `STYLE`. Every control also gets `presentation 1`, its
`presentation_rect`, a `varname` if JS touches it, and an `annotation`.

**Dial (`live.dial`)**: `showname 0`, `shownumber 1`, 9 pt `TEXT` value under the dial;
arc `dialcolor`/`activedialcolor` `ACCENT`, track `fgdialcolor`/`activefgdialcolor` `SURF`,
needle `TEXT`, `bordercolor NONE`, `focusbordercolor ACCENT`. The name is a separate control
below (not `showname`), so it can be renamed and clicked.

**Colour bar (`panel`, under a dial)**: the item's colour as a small bar between the dial and
its name, as on Push: 14 × 3 at (23, 45) in a 60 × 78 cell (centred, against the bottom of the dial box, placed after the dial so it draws in front, 7 px above the name; the user wanted it narrow) (dial at (8, 0) 44 × 46, name moved
to (2, 55) 56 × 16), rounded 1.5, `border 0`, `background 0`, `ignoreclick 1`.
`bgcolor` and `bgfillcolor` set from JS with the item's colour; hidden with its dial.
It is clickable like the item's name: a transparent `ubutton` (`hilite 0`, `hltcolor NONE`)
of 28 × 8 at (16, 46) in the cell, over the bar and the gap below it, sends the same message
as the name (its outlet 1: mouse down). The bar alone is too thin to click.

**Item name / selectable label (`live.text`, mode 1)**: transparent off, `ACCENT_BG` on;
text `DIM` (or `TEXT` when the item is in use, set from JS), `ACCENT` when selected
(`activetextoncolor`); rounded 3; no border, no focus border.

**Button / toggle (`live.text`)**: `SURF` background, `ACCENT` when on with `BG` text;
text `TEXT` when active, `FAINT` when inactive; rounded 3; `focusbordercolor ACCENT`.
Mode 1 (toggle) for states, mode 0 (button) for actions.

**Recall button (`live.text` mode 0, e.g. presets 1-8)**: momentary, and a visible Live
parameter so it can be MIDI-mapped to a pad. Square 19 × 17, `SURF`, text `TEXT` (filled) or
`DIM` (empty). The current one is shown by color, set from JS: `bgcolor` and `activebgcolor`
`ACCENT`, `activetextcolor` `BG`. Don't use a toggle for "current item": a mapped pad would
toggle it off.

**Colour picker (button + palette in the card)**: never a floating window. A colour button
(`live.text` mode 0, 24 × 16 (the user found 36 too wide), rounded 3, `bordercolor BORDER`, background = the item's colour
set from JS, a `▾` in `BG`) at the right end of the card's title row. A click turns the card
into the palette: the card's other controls (name field, headers, slots) are hidden from JS
and the 16 colours show in their place, as `live.text` mode 0 swatches, 26 × 26, pitch 31,
2 rows of 8 (like the Launch Control 3's encoders) at (10, 36) in the card, rounded 3. No
panel behind them and nothing under them: overlapping boxes did not draw in the wanted order
(see "Panels"). Swatches are saved `hidden 1`. The item's colour has `bordercolor TEXT`.
Picking a colour, the button again, or any other action in the card (select another item,
Map) closes it and shows the card's controls again. The item's colour then replaces
`ACCENT` on its own control (dial arc: `dialcolor`, `activedialcolor`) and the card title.

**Icon button (`live.text` mode 1, e.g. the Settings gear `⚙`)**: a glyph, no background
(`bgcolor`/`bgoncolor` `NONE`), 12 pt, `DIM`, `ACCENT` while on; no border, no focus border;
18 × 18. The gear sits right of the device title (title shortened to 64 px), at (76, 8)
(Arpeggiation: title 80 px at 10 pt, gear at (90, 8)).
Not a Live parameter users see (`parameter_invisible 2`). Check the glyph in Live: Ableton
Sans may lack it (then Max falls back on another font).

**Help card (beside the Settings card)**: what each hardware control does, so the user never
has to leave Live to look it up. Card style, title at (10, 12) in `ACCENT` bold 9 pt caps,
then one row every 13 px from y 30: the control at x 10 (98 wide, `slot_text` in `TEXT`, e.g.
`Shift + Track < >`) and what it does at x 108 (216 wide, `slot_text` in `DIM`), one short
line each (a second line: an empty control cell). Up to 10 rows. Static text, from a list in
`build.py` (`HELP`); keep it in step with the controller code.

**Setting toggle (`live.text` mode 1, in the Settings card)**: the Button / toggle style,
110 × 18, with a one-line hint under it in `slot_text`. Two toggles of one setting (e.g.
Arpeggiation's MPE Thru: Pitch, Slide, Pressure, 70 × 18 each) sit side by
side, 6 px apart, and share one hint. A setting shared by every device of
the Set is saved in each device and kept in step from JS. No "learn" toggles for a fixed
hardware control: find its number once and hard-code it (the user found Learn Function
pointless and asked to remove it).

**Reset button (`live.text` mode 0, Button style, 110 × 18)**: puts something back as new.
Scoped to what is on screen: "Reset knob" sits under the colour palette (at (10, 104) in the
card, shown with the palette) and resets the edited item only; "Reset all knobs" sits at the
bottom of the Settings card (y 134). A reset of everything takes **two clicks**: the first
turns the button `ARMED` with "Click again: reset" for 3 s (closing the Settings disarms it),
the second resets. A reset of one item takes one click.

**Destructive mode (`live.text`, e.g. Store)**: like a button but `ARMED` when on, `TEXT` on it.

**Remove (`live.text` mode 0, `×`)**: transparent, 14 × 14, rounded 7, `FAINT` when inactive,
`DIM` when active, `ARMED` while pressed. Set `active 0` when there is nothing to remove.

**Tab (`live.tab`)**: `SURF` cells, selected cell `ACCENT` with `BG` text (`textoncolor`),
other cells `TEXT`; rounded 3. `focusbordercolor NONE`: Max draws the focus ring 2-3 px
wide around the whole tab and its width can't be set; the user found it too heavy.

**Number (`live.numbox`)**: `appearance 0`, `activebgcolor SURF`, `TEXT`, no border,
`focusbordercolor ACCENT`, triangle `DIM` / `ACCENT` active. `active 0` when it does nothing.

**Text field (`textedit`)**: drawn as a `panel` box (`SURF`, `BORDER` border 1, rounded 3,
`ignoreclick 1`, e.g. 250 × 20) with a transparent, borderless `textedit` inside it, 3 px in
from the left and 2 px down (244 × 17): `textedit` has no vertical centring and its text sat
high in its own box (seen in Live). The `textedit`: `TEXT` 10 pt;
`keymode 1` (Enter sends), `outputmode 1`, `lines 1`, `tabmode 1`, `wordwrap 0`,
`nosymquotes 1`. Its output starts with the word `text`: drop it (`prepend` + JS).
Max 24 characters; empty resets to the default.

**Menu (`live.menu`)**: like a button: `SURF` background, `TEXT`, triangle `DIM` / `ACCENT`
active, no border, `focusbordercolor ACCENT`; open menu `SURF` with the hovered item `ACCENT`
(`highlightcolor`, `menubghighlightcolor`). Height 17 (sidebar) or 18 (panel). Use it instead
of a tab when the choices don't fit side by side or are more than 4 (Arpeggiation Mode,
MPE Source, Ratchet Time).

**Value meter (`multislider`)**: a 2 px high horizontal bar showing a live input (an MPE
expression), `setstyle 1`, `orientation 0`, `ignoreclick 1`, `setminmax 0 1`, `bgcolor SURF`,
`slidercolor ACCENT`. Set from JS with `set`, throttled (~40 ms). Under a dial: 36 × 2 at
(12, 53) in its cell, under the name, which does not move. Hidden when nothing drives it. Every
device that shows MPE signals uses this bar.

**Static dial label**: a dial whose name never changes or gets clicked takes a centered
`live.comment` in `DIM`, 9 pt, 56 × 14 at (2, 38) in its cell, right under a dial 44 × 38 at (8, 0):
close to the control it names, far from the next row.

**Text alignment**: all the names of a row are at the same height, whatever the control above them
(dial, menu) and whatever else the cell holds (a value meter goes under the name). A name is centered
on its control. In the sidebar, the text of a label or title starts at the left edge of the control
under it: a `live.comment` has a 2 px margin, so it is placed at x 8 above a control at x 10. Where it
fits, a row's names line up with the text of a sidebar control. Test it (`bowed-string/test/test_device.py`).

**Group separator**: a 1 px `SURF` panel, y 12..152, between two groups of dials.

**Section label / list text (`live.comment`)**: see Typography. List text that reflects state
(a target name, a prompt) is set from JS with `set` and its `textcolor`.

**Status button (`live.text`, button mode, sidebar bottom, e.g. `Take LC3`)**: a status that is
also the action that changes it. Button style, at (10, 147, 84 × 17); its text and text colour
are set from JS (`text`, `texton`, `textcolor`, `activetextcolor`): `DIM` with the action
(`Take LC3`) when idle, `ACCENT` with the state (`LC3 linked`) when active, `ERROR` with the
missing setting (`No MaxForLive`). A hidden Live parameter (`parameter_invisible 2`).
(Replaces the 1.0 status line, a `live.comment` that could only be read.)

## States (set from JS)

| State | Look |
|---|---|
| Empty slot / nothing assigned | `—` in `DIM`; its other controls `active 0` |
| Assigned | name in `TEXT` |
| Waiting for the user (e.g. Map on) | prompt in `ACCENT` ("Click a parameter in Live…") |
| Refused / error | message in `ERROR`, short, says what to do ("Not a parameter: click a knob or slider") |
| Selected item | `ACCENT_BG` background, `ACCENT` text |
| Current item of a set (current preset) | `ACCENT` background, `BG` text |
| Unused item (knob controls nothing, empty preset) | `DIM` text |
| Armed destructive mode | `ARMED` background |

Keep a `THEME` object in the device's JS with the runtime colors (`text`, `dim`, `accent`,
`error`) equal to the tokens above.

## Hardware LEDs (Launch Control 3)

LED levels are linear RGB, 0-127 a channel (SysEx `01 53 <CC> R G B`). One hue per role, dim
at rest and bright when active, so a glance tells what a button does and whether it is on:

| Role | At rest | Active |
|---|---|---|
| Item colour (encoder) | its colour at 12 % (value 0 %) | full at 100 % |
| Mode button (Page Down while Shift is held: edit mode) | orange `20 5 0` while Shift is held | `127 40 0` (EDIT MAP), yellow `127 110 0` (EDIT KNOB) |
| Go to the device in Live (Page Up while Shift is held) | light violet `30 8 60` | |
| Navigation (Track < >: items of the bank; Page Up / Down: banks) | light blue `3 12 30` when it leads somewhere, off when it does not (alone in the bank, no other bank) and while Shift gives it no role | |
| Current item of a set (preset) | | orange `127 84 16` |
| Filled item (preset saved) | white `24 24 28` | |
| Assigned slot (edit mode) | | the item's colour at full brightness (grey -> white) |
| Empty slot (edit mode) | glow `2 2 3` | |
| Destructive (store with Shift, clear) | | red `127 0 0` (blinks while Shift is held) |
| Waiting for the user (slot recording, waiting for Live) | blinks in the item's colour, 250 ms | |

Item colours are screen colours: decode them to LED levels (see "Item colours"). Keep the gap
between "assigned" and "empty" large: the user could not tell two whites apart.

## Maintaining this file

This is the single source of truth for how devices look. When you build or change a device:

- Reuse tokens and components from here; do not invent new colors or sizes without need.
- When you add a component, a state or a layout pattern, describe it here with its attribute
  set, and the device that introduced it.
- When something is checked in Live (an attribute that works or not), record it in the log
  below. Replace the reference screenshot when the user sends a newer one.
- If a token changes, change it here and in every device's `build.py` and JS `THEME`, and
  rebuild them.

### Log

- 2026-12-09, **LC3 Mapper**: first version. Dark theme, sidebar + knob grid + editor card,
  rename field, auto width. Checked in Live 12.4: explicit colors on `live.*` objects,
  `setwidth` on `live.thisdevice`, `setboxattr presentation_rect` from JS, and `textedit` input
  all work.
- 2026-12-09, **LC3 Mapper**: preset buttons became momentary, mappable recall buttons (component
  "Recall button"); a separate number parameter for the current preset was judged useless and
  removed.
- 2026-12-09, **LC3 Mapper** (branch launch-control-mapping): status line for the Launch Control 3
  link (component "Status line").
- 2026-12-09, **LC3 Mapper** (branch launch-control-mapping): per-knob colours from a 16-colour
  palette ("Item colours", "Colour picker"); the card title shrinks to 56 px to make room.
- 2026-12-09, **LC3 Mapper**: white replaced by grey (`AAAAAA`), grey is the default; the chosen
  swatch is emphasised (bigger, border, others dimmed, title in its colour). Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: the swatch row became a colour button + in-device pop-over (4 × 4,
  20 px swatches): the user wanted bigger swatches and no floating window. Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: checked in Live: the pop-over did not work. Its panel drew under the
  slot controls and over its swatches, and the background panel hid the sidebar and card (all
  #151619 in a screenshot): Max draws the first box of the file in front. Boxes are now
  reversed at build, and the palette takes the place of the card's controls (2 × 8, 26 px)
  instead of covering them. Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: colour bar under each dial (component "Colour bar"), the knob's
  colour, as on Push. Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: the colour bar is clickable (a `ubutton` over it) and selects the
  knob like its name; no focus ring on the knob-count tab (too thick). Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: Settings view (gear right of the title, a Settings card in place of
  the knobs, device narrowed to 384): Main LC3 Mapper, Sticky, Learn Function (components "Icon
  button", "Setting toggle"). Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: Learn Function removed (Function is CC 31 on channel 7, hard-coded);
  each hint moved right under its toggle (the user read them as the next toggle's).
- 2026-12-09, **LC3 Mapper**: Main LC3 Mapper setting removed; Function no longer used.
- 2026-12-09, **LC3 Mapper**: knob colours decoded (gamma 2.2) for the Launch Control 3's LEDs:
  the user saw Live's red as pink there. Shift's red is now pure red (127 0 0).
- 2026-12-09, **LC3 Mapper**: LC3 edit mode (Page Up): Page Up lit orange; bottom buttons 1-4 =
  slots (knob colour mapped, dim white empty, blinking knob colour while waiting for a click),
  5-8 = clear (red when there is something to clear, off otherwise); the screen at rest shows
  `EDIT <knob>` and what to do / what happened. Push banks: knobs 8 a bank, then presets.
  Not yet checked in Live.
- 2026-12-09, **LC3 Mapper**: LC3 button LEDs get one hue per role, dim at rest and bright when
  active: Page Up orange (20 5 0 / 127 40 0: edit mode), Track < > light blue (3 12 30 /
  24 70 127: pressed). Edit-mode slots: mapped = the
  knob's colour at full brightness (grey -> white), empty = a glow (2 2 3): the user could not
  tell mapped (grey) from empty (dim white).
- 2026-12-09, **LC3 Mapper**: final pass. "Hardware LEDs" section above sums up the LC3 LED
  roles. The edit mode and gamma-decoded colours were checked in Live by the user (the
  Push banks: Live sees them, checked in the Max window; how Push 3 pages through them,
  not yet); the dim/bright Page and Track LEDs and the slot contrast are not yet.
- 2026-12-09, **LC3 Mapper**: Page Up / Down found in Live (CC 106 / 107): only Page Up's LED is
  lit now (it was lit on both guessed numbers until the first press).
- 2026-12-09, **LC3 Mapper**: Page Up = Lock (new role, light green: the LC3 stays on this LC3 Mapper
  whatever track is selected), Page Down = edit mode (orange moved there). Sticky on by
  default. Settings hints say what a setting is for in one short line.
- 2026-12-09, **LC3 Mapper**: Track < > have two colours only, the same on every LC3 Mapper: light
  blue, deeper blue while Shift is held (a modifier shows on the buttons it changes). No
  per-target or pressed colour: the user read them as changing with the selected device.
  Mode has no CC on the LC3 (its LED is the controller's). Shift + Page Up shows the linked
  LC3 Mapper in Live.
- 2026-12-09, **LC3 Mapper**: the status line (bottom left) reads `LC3: locked` instead of
  `LC3: linked` while the Lock holds the LC3: a state shown on the controller is also shown
  in the device.
- 2026-12-09, **LC3 Mapper**: help card in the Settings view (component "Help card"): every LC3
  control and what it does; the Settings view widens the device to 720.
- 2026-12-09, **LC3 Mapper**: Page Up turns light violet while Shift is held (Shift + Page Up: show
  the LC3 Mapper in Live). Rule: a button whose Shift function differs takes that function's own
  hue while Shift is held (Track < > deeper blue, Page Up violet).
- 2026-12-09, **LC3 Mapper**: device description (rule for every device): the patcher's
  `description` says in 2-3 sentences what the device does and credits the author, **MAIIRE**
  (all caps); the title label carries the same text as its `annotation`. Set in `build.py`
  (`DESCRIPTION`). Not yet checked in Live which of the two the title bar hover shows.
- 2026-12-09, **LC3 Mapper**: LC3 screen at rest in 3 lines (arrangement 2): `LC3 MAPPER`, the track,
  then the device's own name in Live (big), so renamed LC3 Mappers can be told apart; it follows
  renames of the track and the device.
- 2026-12-09, **LC3 Mapper 1.0**: version shown in the device description ("LC3 Mapper 1.0, by
  MAIIRE. …") and at the bottom of the help card (`slot_text`, `DIM`, y 148). Rule for every
  device: one `VERSION` in `build.py`, shown in both places.
- 2026-12-09, **LC3 Mapper 1.1**: colour button 24 wide; Reset knob (palette) and Reset all knobs
  (Settings, two clicks): component "Reset button".
- 2026-12-09, **LC3 Mapper**: the knob name field's text sat high: the field is now a panel box
  with a transparent textedit 2 px lower inside (component "Text field").
- 2026-12-09, **LC3 Mapper**: the reference device was renamed from Mapper (folder
  `lc3-mapper/`, `LC3 Mapper.amxd`, title `LC3 MAPPER` at 10 pt to fit left of the gear).
- 2026-12-09, **LC3 Mapper 1.2**: Track < > cycle through the LC3 Mappers again.
- 2026-12-09, **LC3 Mapper 1.2**: the Lock is a state of the LC3: moving it with Track < > keeps it on and moves it to the LC3 Mapper reached (Page Up stays bright green).
- 2026-12-09, **Arpeggiation**: components Menu, Value meter, Static dial label, Group
  separator; layout rules Wider sidebar and Item panel. Not yet checked in Live.
- 2026-12-10, **Arpeggiation**: a small toggle (`live.text` mode 1, 28 × 18, "Thru") next to a
  narrowed menu (64 wide); set `active 0` from JS while it has no effect (no source).
- 2026-12-10, **Arpeggiation**: a two-state toggle can name both states (`text` off,
  `texton` on: "Absolute" / "Relative"); a short `DIM` hint can sit right-aligned in the card
  title row (`textjustification 2`) when the card has no room for a hint line.
- 2026-12-10, **Arpeggiation**: Thru moved from each modulation to a Settings view (gear right
  of the title, components "Icon button", "Setting toggle"), one toggle per MPE dimension:
  per modulation, two modulations on one dimension could disagree. Pitch range moved there
  too. The per-modulation Thru toggle is gone (the source menu is full width again). Not yet
  checked in Live.
- 2026-12-10, **Arpeggiation**: help card right of the Settings card (the device widens from
  564 to 900 while the Settings are open), version 1.0 and device description. Not yet
  checked in Live.
- 2026-12-10, **Arpeggiation**: Reading and Dead Zone moved from each modulation to the Settings
  view, one for every modulation (the user's choice). Three small settings sit side by side
  (Reading 96, Dead Zone 48, Pitch Range 48 wide) under their labels and share one hint of up
  to 3 lines. The ratchet extras moved up to y 72 / 84 in the item panel. Not yet checked in Live.
- 2026-12-10, **Arpeggiation**: Settings view regrouped: Pitch Tracking (one 110 × 18 toggle and
  its hint), MPE Thru for Slide and Pressure only, then Reading, Dead Zone and Pitch Range in one
  row with no hint (the help card explains them; their annotations too). Ratchet panel gets a
  third row (Chance, numbox + inline `DIM` hint "of ratcheting a step"). Not yet checked in Live.
- 2026-12-10, **Arpeggiation**: Ratchet panel third row holds three numboxes side by side
  (Chance, Span, Repeat Gate at x 10, 68, 124, labels above); the inline Chance hint went
  (no room; the annotation explains it). Not yet checked in Live.
- 2026-12-11, **Arpeggiation 2.0**: step sequencer. New components, not yet checked in Live:
  **Step view** (a `v8ui` drawing with mgraphics, code embedded, patching size = presentation
  size or the mouse is off): a label column 26 wide, 7 rows of 11 px (`row` #22232A, 1 px gap),
  every other group of 4 steps shaded (white 2.5 %), active cells `ACCENT` rounded 2, a tie
  `ACCENT` at 45 % as a thinner bar, an ON row (12 high, `ACCENT` / `SURF`), a playhead
  (3 px `TEXT` bar under the step, column outlined in `TEXT` 50 %), step numbers every 4 in
  `DIM` 8 pt. All rows always look alike: no greying for what the current input lacks (the
  user found it confusing). **Lanes** in the same box: one `ACCENT` bar per step, 0..100 %,
  scale 100 / 50 / 0 in `DIM` 7.5 pt. **View tabs** (`live.tab`, 194 × 16) under the view
  switch what it shows. **Action button** (`live.text` mode 0, 24 × 15, `SURF`, `ACCENT`
  while pressed): the dice. Item panel card on two rows: the range (Min / Max) first, the MPE
  source under it, then up to 3 `DIM` 9 pt help lines (y 112, 125, 138).
- 2026-12-11, **LC3 Mapper 1.3**: LC3 edit mode records a slot: its button blinks; each parameter
  clicked in Live becomes the candidate, shown on the LC3 screen (`2? Echo > Time`) and in the
  device's slot (`→ Echo › Time`, accent); the button again maps the last one. Help row
  `1-4, click in Live, 1-4 again; 5-8 clear`.
- 2026-12-13, **LC3 Mapper 1.4**: LC3 **EDIT KNOB** page (Page Down a second time; Page Down LED
  yellow `127 110 0`). Encoder screens `S1 MIN <parameter>` / value, `COLOUR` / colour name;
  range encoders lit in the knob's colour dim at 0 %, full at 100 %; empty slots and unused
  encoders dark; buttons 5-8 yellow when a range can go back to 0-100 %. Help card: presets on
  one row, a row for the page.
- 2026-12-13, **LC3 Mapper 1.4**: the shortcut toggles of the Settings card are gone: Sticky alone
  (y 30, hint y 50), Reset all knobs at y 82. Track < > have one colour (light blue): Shift no
  longer changes them, since Shift + Track < > does the same as Track < >. Help card: a row for
  Track < > on the EDIT KNOB page in place of the Shift + Track row.
- 2026-12-13, **LC3 Mapper 1.5**: copy rules. A control with no name of its own takes its target's
  (`<device> <parameter>`, the `›` dropped, cut to the name length) when it gets its first
  target, never later. A value on a controller screen is written as Live writes the target's
  value (`str_for_value`: `1.20 kHz`, `-6.0 dB`, an item's name) when there is one target;
  a % for several targets or none. No % flashes in between when the value changes.
- 2026-12-14, **LC3 Mapper 1.6**: controller screen rules. In edit mode the main display uses
  the 3-line arrangement: title (`EDIT <knob>`), the middle line for the long text (a
  parameter's full name, or what to do), the big line for a state of a few words (`SLOT 2 ?`,
  `SET 2`, `CLEARED 2`, `REFUSED`). A text longer than its line scrolls: a pause (1 s) on its
  start, a character every 250 ms, a pause on its end, again; on an encoder's screen only for
  the encoder in use, twice, then back to its start. Line widths (main middle line 16, encoder
  name line 12) are constants in `launchcontrol.js`, to adjust once measured on the LC3.
- 2026-12-14, **LC3 Mapper 1.7**: controller screen rules. Text sent to the LC3 is ASCII: an
  accented letter loses its accent (`é` → `e`), typographic signs get their ASCII form (`›` →
  `>`, `–` → `-`, `…` → `...`), never dropped. A short line puts first what tells items apart:
  an automatic name is `<parameter> (<device>)`; an encoder's name line on the EDIT KNOB page
  is the parameter alone, its value line `MIN <value>` / `MAX <value>` as Live writes it. The
  main display echoes the last change in its big line (`MAX 8.0 kHz`), with its subject on the
  middle line (`S2 Echo > Time`). At rest, a button's effect is said in the big line for 1.5 s
  (`PRESET 3`, `STORED 3`, `LOCKED`, `UNLOCKED`), then the screen at rest comes back; never in
  edit mode. The encoder in use scrolls its name in play mode too.
- 2026-12-14, **LC3 Mapper 1.8**: controller screen rules. Each line of a 3-line screen has one
  job, never repeated by another line: top = where you are (`EDIT 1/2 MAP`, the step out of
  how many); middle = what to do or the detail (16 characters at most, only names may be
  longer and scroll); big = the subject at rest (the knob edited), else what is going on
  (`SLOT 2 ?`, `PRESS 2 = OK`). What just happened (`SET 2`, `CLEARED 2`, a refusal in words:
  `ALREADY USED`, `NOT ALLOWED`) shows for 1.5 s, then the state before it. Big-line texts: 12
  characters at most. The LC3 redraws a screen only when told to show it: a scrolling line is
  followed by a show (the main display's only when no encoder's screen covers it), and an
  encoder's screen is kept up while its name scrolls (once).
- 2026-12-16, **LC3 Mapper 2.0**: banks. Sidebar: the PRESETS block moves up (label y 71,
  buttons y 85 / 105), then Store (10, 126, 40 × 17) and a **Bank** `live.menu` beside it
  (52, 126, 42 × 17; `Bank 1`..`Bank 4`, a Live parameter saved but not automatable:
  `parameter_invisible 1`), then the **Status button** (component above) replacing the status
  line. The Settings card holds only Reset all (10, 30); Sticky and Lock are gone, with the
  green Lock LED. Arrow LED rule: an arrow is lit (light blue) only when it leads somewhere,
  off otherwise; Shift re-colours the arrows it gives a role (Page Up violet, Page Down dim
  orange) and turns off those it leaves without one (Track < >). Main display at rest: top =
  the group (`BANK 1`), middle = the place in it and the track (`2/5 Bass`), big = the device's
  name.
- 2026-12-17, **LC3 Mapper 2.1**: a `live.menu` needs about 18 px beside its text (the triangle
  and margins): at 42 wide, `Bank 1` showed as `Ban...`. Sidebar row: Store (10, 126, 32 × 17),
  Bank menu (44, 126, 50 × 17). Size a menu for its longest item plus 18 px.
- 2026-12-28, **Cello 0.9**: a device without JavaScript (Push standalone): static panel, 736 wide,
  the 100 px sidebar (Articulation menu, Quality tab), then three groups of dials in 60 × 78 cells
  (4, 3 and 3 columns) with a "Group separator" in the 11 px between them. Names are "Static dial
  label". "Value meter" under Press, Slide and Bend, fed by `snapshot~ 50` from the engine instead
  of JS. **Menu in a dial cell**: the `live.menu` 60 × 17 at (0, 21), its label at (2, 38) like the
  other names (since 1.7). When the
  dial's label is shorter than the parameter's name (`Press` for `Pad Press`), the manual gives
  both. The user tried it in Live: it works.
- 2026-12-28, **Cello 1.0**: a third sidebar section, Voices (a 1-4 `live.menu`, at the user's
  request: a number of voices is a drop-down, not a tab), label at y 124 and menu at
  y 138, ends at 155.
- 2026-12-28, **Cello 1.7**: at the user's request, names closer to their controls and all aligned, and
  value meters 2 px high. Cells 60 × 86 from y 15: the names (y 53 and 139) line up with the
  Articulation and Voices menus. Volume: a dial in dB (-60 to 12, unit `decibel`), last cell of the last
  group, since it is the end of the chain. Not yet checked in Live.
- 2026-12-29, **Bowed String 2.0** (Cello until 1.7): a choice that changes the whole device (Instrument: Violin, Cello,
  Double Bass) is a `live.menu` in the first sidebar section, right under the title, and the first control of the first
  Push bank. To make room, Voices (10, 138, 30 × 17) and Quality (48, 138, 46 × 17) share the last row. Title at 10 pt.
  Not yet checked in Live.
