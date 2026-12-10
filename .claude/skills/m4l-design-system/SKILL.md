---
name: m4l-design-system
description: Design system for this repo's Max for Live devices (dark theme, colors, fonts, spacing, layout, component styles, UI states and copy). Use whenever you build, restyle or review the UI of a device (build.py presentation objects, colors set from JS), so that every device looks like the others. Update it when a device adds a component or a rule.
---

# Max for Live design system

Every device in this repo shares one look: a dark, flat panel, a single orange accent, small
Ableton Sans text, and controls that dim when they do nothing. The reference is **Mapper**
(`mapper/`), validated in Live 12.4 on 2026-12-09:
[reference/mapper-16-knobs.png](reference/mapper-16-knobs.png).

Read `mapper/build.py` (`STYLE`, `ui()`, `panel()`, `label()`) for working code of everything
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
6. **Every control explains itself** in Live's Info View through `annotation`.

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

## Typography

- Font: `Ableton Sans Medium`; bold: `Ableton Sans Bold`. Nothing else.
- Sizes (pt): device title **12 bold** `ACCENT`, all caps (10 when it must fit left of the
  gear: `ARPEGGIATION`); section label **8 bold** `DIM`, all
  caps (`KNOBS`, `PRESETS`, `TARGET`, `MIN`, `MAX`); card title **9 bold** `ACCENT`, caps
  (`KNOB 1`); controls and names **9**; list text (target names) **9.5**; text field **10**;
  remove `×` **10 bold**.
- Copy: sentence case for messages ("Click a parameter in Live…"), title case for item names
  ("Knob 3"). Use the real characters: `…` ellipsis, `—` empty, `›` path separator
  (`Device › Parameter`, `Track › Send A`), `×` remove.

## Spacing and layout

All numbers are presentation pixels. Live's device height is fixed: keep everything within
**y 0..~165** (Mapper ends at 162).

- **Outer margin** 6 (device edge to card), **inner padding** 10 (panel edge to its content).
- **Sidebar**: x 0..100, `SIDE`. Content x 10..94 (width 84). Order, top to bottom: device title
  (y 8, h 18), then sections, each a label (h 12) with its controls 14 px below and 12 px of
  space before the next label.
- **Main area** starts at x 108 (sidebar + 8).
- **Control grid** (knobs): cell 60 × 78; dial 44 × 46 at (8, 0) in the cell, name 56 × 16 at
  (2, 49). Always **2 rows**; columns = count / 2.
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
- **Settings view**: a gear (component "Icon button") right of the device title opens the
  device's global settings in place of the card's content (same card, same width): the item
  panel's controls are hidden from JS and the settings shown. The gear again, or selecting an
  item, brings the item panel back (and turns the gear off). Inside: card title `SETTINGS`,
  then each setting as a section label, its control(s) 12 px under it and a `slot_text` hint
  right under them (2 px), 12 px before the next label. A setting that belongs to the device,
  not to one item (Arpeggiation's MPE Thru, Pitch range), goes here, never in the item panel.
  A **help card** sits right of the card (330 wide, same y), and the device widens to show it
  (`setwidth` on `live.thisdevice`, sent again at every init): title `<DEVICE>: HOW IT WORKS`,
  then one row every 13 px from y 30, what it is at x 10 (98 wide, `slot_text` in `TEXT`) and
  what it does at x 108 (216 wide, `slot_text`, `DIM`), one short line each, up to 9 rows;
  `<Device> <VERSION>, by MAIIRE` at y 148. Static text from `HELP` in `build.py`. The
  patcher's `description` (and the title's `annotation`) says what the device does.
- **Device width** = last element's right edge + 6. Set `devicewidth` in the patcher for the
  default state, and when content changes size, move objects with
  `setboxattr("presentation_rect", …)` from JS and send `setwidth W` to `live.thisdevice`
  (works in Live 12.4; not saved, so send it again at every init). Keep the layout numbers in
  one place per language (Python `layout_for`, JS `layoutFor`) and test that they agree
  against the built `.amxd` (see `mapper/test/mapper.test.js`).
- Objects shown later (more knobs) are saved with `hidden 1` and shown from JS, so nothing
  overlaps before the JS runs.

## Panels (z-order)

Place backgrounds first, with `background 1`: a `panel` of the full device size in `BG`
(make it wider than any width the device can take), the sidebar in `SIDE`, then cards in
`CARD`. A panel needs both `bgcolor` and `bgfillcolor {"type": "color", "color": …}`, `border 0`,
`bordercolor NONE`.

## Components

Attribute sets as in `mapper/build.py` `STYLE`. Every control also gets `presentation 1`, its
`presentation_rect`, a `varname` if JS touches it, and an `annotation`.

**Dial (`live.dial`)**: `showname 0`, `shownumber 1`, 9 pt `TEXT` value under the dial;
arc `dialcolor`/`activedialcolor` `ACCENT`, track `fgdialcolor`/`activefgdialcolor` `SURF`,
needle `TEXT`, `bordercolor NONE`, `focusbordercolor ACCENT`. The name is a separate control
below (not `showname`), so it can be renamed and clicked.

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

**Destructive mode (`live.text`, e.g. Store)**: like a button but `ARMED` when on, `TEXT` on it.

**Remove (`live.text` mode 0, `×`)**: transparent, 14 × 14, rounded 7, `FAINT` when inactive,
`DIM` when active, `ARMED` while pressed. Set `active 0` when there is nothing to remove.

**Icon button (`live.text` mode 1, e.g. the Settings gear `⚙`)**: a glyph, no background
(`bgcolor`/`bgoncolor` `NONE`), 12 pt, `DIM`, `ACCENT` while on; no border, no focus border;
18 × 18, at y 8 right of the device title (Arpeggiation: title 80 px at 10 pt, gear at x 90).
Not a Live parameter users see (`parameter_invisible 2`). Check the glyph in Live: Ableton
Sans may lack it (then Max falls back on another font).

**Setting toggle (`live.text` mode 1, in the Settings view)**: the Button / toggle style
with `activetextcolor TEXT`. Toggles of one setting sit side by side, 6 px apart, and share
one hint (Arpeggiation MPE Thru: Pitch, Slide, Pressure, 70 × 18 each).

**Tab (`live.tab`)**: `SURF` cells, selected cell `ACCENT` with `BG` text (`textoncolor`),
other cells `TEXT`; rounded 3.

**Number (`live.numbox`)**: `appearance 0`, `activebgcolor SURF`, `TEXT`, no border,
`focusbordercolor ACCENT`, triangle `DIM` / `ACCENT` active. `active 0` when it does nothing.

**Text field (`textedit`)**: `SURF` background, `BORDER` border 1, rounded 3, `TEXT` 10 pt;
`keymode 1` (Enter sends), `outputmode 1`, `lines 1`, `tabmode 1`, `wordwrap 0`,
`nosymquotes 1`. Its output starts with the word `text`: drop it (`prepend` + JS).
Max 24 characters; empty resets to the default.

**Menu (`live.menu`)**: like a button: `SURF` background, `TEXT`, triangle `DIM` / `ACCENT`
active, no border, `focusbordercolor ACCENT`; open menu `SURF` with the hovered item `ACCENT`
(`highlightcolor`, `menubghighlightcolor`). Height 17 (sidebar) or 18 (panel). Use it instead
of a tab when the choices don't fit side by side or are more than 4 (Arpeggiation Mode,
MPE Source, Ratchet Time).

**Value meter (`multislider`)**: a 3 px horizontal bar showing a live input (an MPE
expression), `setstyle 1`, `orientation 0`, `ignoreclick 1`, `setminmax 0 1`, `bgcolor SURF`,
`slidercolor ACCENT`. Set from JS with `set`, throttled (~40 ms). Under a dial: 36 × 3 at
(12, 47) in its cell, name moved to (2, 53). Hidden when nothing drives it.

**Static dial label**: a dial whose name never changes or gets clicked takes a centered
`live.comment` in `DIM`, 9 pt, at the name's place (Arpeggiation Rate, Swing).

**Group separator**: a 1 px `SURF` panel, y 12..152, between two groups of dials.

**Section label / list text (`live.comment`)**: see Typography. List text that reflects state
(a target name, a prompt) is set from JS with `set` and its `textcolor`.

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

- 2026-12-09, **Mapper**: first version. Dark theme, sidebar + knob grid + editor card,
  rename field, auto width. Checked in Live 12.4: explicit colors on `live.*` objects,
  `setwidth` on `live.thisdevice`, `setboxattr presentation_rect` from JS, and `textedit` input
  all work.
- 2026-12-09, **Mapper**: preset buttons became momentary, mappable recall buttons (component
  "Recall button"); a separate number parameter for the current preset was judged useless and
  removed.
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
