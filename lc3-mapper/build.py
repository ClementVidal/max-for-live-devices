"""Build "LC3 Mapper.amxd": up to 16 knobs, each mapped to up to 4 Live parameters, 8 presets,
driven from a Novation Launch Control 3 and banked for Push.

Run from the repo root:  .venv/bin/python lc3-mapper/build.py
The logic lives in two js files, embedded in the device at the end of this script:
- mapper.js: knobs, targets, presets, layout, Push banks. It also moves objects when the
  knob count changes: the layout numbers below must match its LAYOUT (test/mapper.test.js
  checks it against the built device).
- launchcontrol.js: the Launch Control 3 (through Live's MaxForLive control surface).
See DEVELOPMENT.md for how the pieces talk to each other.
"""
import os
from pathlib import Path

import maxpylang as mp
from maxpylang import load_amxd, save_amxd

HERE = Path(__file__).resolve().parent
os.chdir(HERE)  # maxpylang reads mapper.js from the current folder to size the js object

DEVICE = "LC3 Mapper.amxd"
MAX_KNOBS, SLOTS, PRESETS = 16, 4, 8
DEFAULT_COUNT = 16          # knob count tab starts on "16"

# ---------------------------------------------------------------- theme
BG = [0.082, 0.086, 0.098, 1.0]      # device background
SIDE = [0.114, 0.118, 0.137, 1.0]    # sidebar
CARD = [0.129, 0.133, 0.153, 1.0]    # editor card
SURF = [0.188, 0.196, 0.22, 1.0]     # controls
BORDER = [0.27, 0.28, 0.31, 1.0]
TEXT = [0.88, 0.89, 0.91, 1.0]       # THEME.text in mapper.js
DIM = [0.47, 0.49, 0.54, 1.0]        # THEME.dim
FAINT = [0.47, 0.49, 0.54, 0.35]     # inactive controls
ACCENT = [1.0, 0.66, 0.26, 1.0]      # THEME.accent
ACCENT_BG = [0.33, 0.23, 0.11, 1.0]  # selected knob name
ARMED = [0.85, 0.33, 0.3, 1.0]       # Store armed
NONE = [0.0, 0.0, 0.0, 0.0]
FONT, FONT_BOLD = "Ableton Sans Medium", "Ableton Sans Bold"

# Knob colours (= mapper.js PALETTE): 16 colours of Live's clip palette
PALETTE = ["FF3636", "F66C03", "FFA529", "FFF034", "BFFB00", "1AFF2F", "25FFA8", "5CFFE8",
           "8BC5FF", "10A4EE", "5480E4", "886CE4", "D86CE4", "FF39D4", "FF94A6", "AAAAAA"]


def hex_rgba(h):
    return [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)] + [1.0]

# ---------------------------------------------------------------- layout (= mapper.js LAYOUT)
GRID_X, GRID_Y, CELL_W, CELL_H = 108, 8, 60, 78
DIAL, NAME = [8, 0, 44, 46], [2, 55, 56, 16]
BAR = [23, 45, 14, 3]          # the knob's colour, between the dial and its name (as on Push)
HIT = [16, 46, 28, 8]          # a transparent click area on the bar (too thin to click): edits the knob
CARD_GAP, CARD_W, MARGIN = 6, 270, 6
EDITOR = {
    "editor_card": [0, 6, 270, 156],
    "edit_title": [10, 12, 150, 14],
    "color_btn": [236, 10, 24, 16],    # the knob's colour; opens the colour palette
    "name_box": [10, 28, 250, 20],     # the name field's box (a panel: textedit has no
    "knob_name": [13, 30, 244, 17],    # vertical centring): the text field inside, 2 px down
    "hdr_target": [10, 54, 80, 12],
    "hdr_min": [184, 54, 30, 12],
    "hdr_max": [216, 54, 30, 12],
}
# colour palette: 2 rows of 8 (as the LC3's encoders), shown in the card in place of the
# name field and the slots, which mapper.js hides meanwhile (nothing overlaps)
SWATCH_X, SWATCH_Y, SWATCH, SWATCH_PITCH, SWATCH_COLS = 10, 36, 26, 31, 8
RESET_KNOB = [10, 104, 110, 18]   # under the palette, shown with it: resets the knob
SLOT_Y, SLOT_H = 70, 22
SLOT = {
    "slot_map_": [10, 0, 34, 18],
    "slot_name_": [48, 1, 132, 16],
    "slot_min_": [184, 0, 30, 18],
    "slot_max_": [216, 0, 30, 18],
    "slot_clear_": [250, 2, 14, 14],
}
# the Settings view (gear button): a card where the knobs are, x relative to GRID_X. mapper.js
# hides the knobs, the editor card and the palette meanwhile, and narrows the device.
SETTINGS = {
    "settings_card": [0, 6, 270, 156],
    "set_title": [10, 12, 250, 14],
    "reset_all": [10, 30, 110, 18],        # resets every knob and the presets (2 clicks)
    # help card, right of the Settings card: what each LC3 control does
    "help_card": [276, 6, 330, 156],
    "help_title": [286, 12, 310, 14],
    "help_version": [286, 148, 310, 12],
}
# help rows: the control (TEXT) and what it does (DIM), one row every 13 px
HELP = [
    ("Encoders", "Drive the knobs. Touch: edit that knob"),
    ("1-8 / Shift + 1-8", "Recall / store presets 1-8"),
    ("Track < >", "Previous / next LC3 Mapper of the bank"),
    ("Page Up / Down", "Next / previous bank (1-4)"),
    ("Shift + Page Up", "Show this LC3 Mapper in Live"),
    ("Shift + Page Down", "Edit mode. Touch a knob, then 1-4,"),
    ("", "click in Live, 1-4 again; 5-8 clear"),
    ("Page Down again", "Knob: 1-4 min, 9-12 max, 5 colour"),
    ("", "Track < >: previous / next knob"),
]
HELP_Y, HELP_PITCH = 30, 13
for _i in range(len(HELP)):
    SETTINGS[f"help_key_{_i}"] = [286, HELP_Y + _i * HELP_PITCH, 98, 12]
    SETTINGS[f"help_text_{_i}"] = [384, HELP_Y + _i * HELP_PITCH, 216, 12]


def grid_cols(n):
    return max(1, n // 2)


def card_x(n):
    return GRID_X + grid_cols(n) * CELL_W + CARD_GAP


def layout_for(n):
    rects, cols = {}, grid_cols(n)
    for k in range(MAX_KNOBS):
        col, row = (k % cols, k // cols) if k < n else (0, 0)
        x, y = GRID_X + col * CELL_W, GRID_Y + row * CELL_H
        rects[f"knob_{k}"] = [x + DIAL[0], y + DIAL[1], DIAL[2], DIAL[3]]
        rects[f"sel_{k}"] = [x + NAME[0], y + NAME[1], NAME[2], NAME[3]]
        rects[f"bar_{k}"] = [x + BAR[0], y + BAR[1], BAR[2], BAR[3]]
        rects[f"hit_{k}"] = [x + HIT[0], y + HIT[1], HIT[2], HIT[3]]
        rects[f"hov_{k}"] = rects[f"sel_{k}"]   # the hover area (hover.js): over the name
    cx = card_x(n)
    for name, (x, y, w, h) in EDITOR.items():
        rects[name] = [cx + x, y, w, h]
    for i in range(len(PALETTE)):
        rects[f"color_{i}"] = [cx + SWATCH_X + (i % SWATCH_COLS) * SWATCH_PITCH,
                               SWATCH_Y + (i // SWATCH_COLS) * SWATCH_PITCH, SWATCH, SWATCH]
    rects["reset_knob"] = [cx + RESET_KNOB[0], RESET_KNOB[1], RESET_KNOB[2], RESET_KNOB[3]]
    for s in range(SLOTS):
        for prefix, (x, y, w, h) in SLOT.items():
            rects[f"{prefix}{s}"] = [cx + x, SLOT_Y + s * SLOT_H + y, w, h]
    for name, (x, y, w, h) in SETTINGS.items():
        rects[name] = [GRID_X + x, y, w, h]
    return rects


VERSION = "2.5"
DESCRIPTION = (f"LC3 Mapper {VERSION}, by MAIIRE. Made for the Novation Launch Control 3 hardware "
               "controller: binds the Launch Control 3 to up to 16 knobs, each mapped to up to 4 "
               "parameters anywhere in the Live Set (each with its own range), with 8 presets. The "
               "controller's encoders, screens and LEDs follow the knobs, and parameters can be "
               "mapped and set up from the hardware. Needs the MaxForLive control surface on the "
               "Launch Control 3's DAW port.")

RECTS = layout_for(DEFAULT_COUNT)
DEVICE_WIDTH = card_x(DEFAULT_COUNT) + CARD_W + MARGIN

# ---------------------------------------------------------------- styles per object kind
STYLE = {
    "label": dict(textcolor=DIM, fontname=FONT_BOLD, fontsize=8.0),
    "dial": dict(showname=0, shownumber=1, fontname=FONT, fontsize=9.0, textcolor=TEXT,
                 activedialcolor=ACCENT, dialcolor=ACCENT, activefgdialcolor=SURF, fgdialcolor=SURF,
                 activeneedlecolor=TEXT, needlecolor=TEXT, bordercolor=NONE, focusbordercolor=ACCENT),
    "name": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                 bgcolor=NONE, activebgcolor=NONE, bgoncolor=ACCENT_BG, activebgoncolor=ACCENT_BG,
                 textcolor=DIM, activetextcolor=DIM, textoffcolor=DIM, activetextoncolor=ACCENT,
                 bordercolor=NONE, focusbordercolor=NONE),
    "button": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                   bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                   textcolor=FAINT, activetextcolor=TEXT, textoffcolor=FAINT, activetextoncolor=BG,
                   bordercolor=NONE, focusbordercolor=ACCENT),
    "preset": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                   bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                   textcolor=DIM, activetextcolor=DIM, textoffcolor=DIM, activetextoncolor=BG,
                   bordercolor=NONE, focusbordercolor=ACCENT),
    # a menu: like a button, triangle dim (accent when active), the open menu in SURF
    "menu": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                 bgcolor=SURF, activebgcolor=SURF, textcolor=TEXT, activetextcolor=TEXT,
                 tricolor=DIM, activetricolor=ACCENT, bordercolor=NONE, focusbordercolor=ACCENT,
                 menubgcolor=SURF, activemenubgcolor=SURF, menutextcolor=TEXT,
                 highlightcolor=ACCENT, menubghighlightcolor=ACCENT),
    "store": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                  bgcolor=SURF, activebgcolor=SURF, bgoncolor=ARMED, activebgoncolor=ARMED,
                  textcolor=DIM, activetextcolor=TEXT, activetextoncolor=TEXT,
                  bordercolor=NONE, focusbordercolor=ACCENT),
    "clear": dict(fontname=FONT_BOLD, fontsize=10.0, rounded=7.0,
                  bgcolor=NONE, activebgcolor=NONE, bgoncolor=ARMED, activebgoncolor=ARMED,
                  textcolor=FAINT, textoffcolor=FAINT, activetextcolor=DIM, activetextoncolor=TEXT,
                  bordercolor=NONE, focusbordercolor=NONE),
    "tab": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                textcolor=TEXT, textoncolor=BG, inactivetextoffcolor=DIM, inactivetextoncolor=BG,
                # no focus ring: Max draws it 2-3 px wide, too heavy here (its width can't be set)
                bordercolor=NONE, focusbordercolor=NONE),
    "numbox": dict(fontname=FONT, fontsize=9.0, appearance=0,
                   activebgcolor=SURF, textcolor=TEXT, activeslidercolor=ACCENT_BG,
                   bordercolor=NONE, focusbordercolor=ACCENT, tricolor=DIM, activetricolor=ACCENT),
    "swatch": dict(rounded=3.0, bordercolor=NONE, focusbordercolor=NONE),
    # an icon button without a background: dim, accent while on (the gear)
    "icon": dict(fontname=FONT, fontsize=12.0, rounded=3.0,
                 bgcolor=NONE, activebgcolor=NONE, bgoncolor=NONE, activebgoncolor=NONE,
                 textcolor=DIM, activetextcolor=DIM, textoffcolor=DIM, activetextoncolor=ACCENT,
                 bordercolor=NONE, focusbordercolor=NONE),
    "slot_text": dict(textcolor=DIM, fontname=FONT, fontsize=9.5),
}

patch = mp.MaxPatch()
connections = []


def place(box, x, y, raw=None, **attribs):
    """Place a box; `raw` attributes are written as-is (theme colors, fonts, text...)."""
    obj = mp.MaxObject(box, **attribs)
    if raw:
        obj._dict["box"].update(raw)
    return patch.place(obj, starting_pos=[x, y])[0]


def hide_param(obj, visibility=2):
    """0 = automated and stored, 1 = stored only, 2 = hidden (not stored, not automatable)."""
    block = obj._dict["box"].setdefault("saved_attribute_attributes", {}).setdefault("valueof", {})
    block["parameter_invisible"] = visibility


def ui(box, rect, varname=None, style=None, raw=None, background=0, **attribs):
    """A presentation object at `rect` (or at its layout rect when rect is None)."""
    rect = rect or RECTS[varname]
    full = dict(STYLE.get(style, {}))
    full.update(raw or {})
    full.update(presentation=1, presentation_rect=list(rect), background=background)
    if varname:
        full["varname"] = varname
    return place(box, rect[0] + 1000, rect[1] + 20, raw=full, **attribs)


def panel(rect, color, varname=None, rounded=0.0, hidden=0):
    return ui("panel", rect, varname=varname, background=1, raw=dict(
        bgcolor=color, bgfillcolor={"type": "color", "color": color},
        border=0, bordercolor=NONE, rounded=rounded, hidden=hidden))


def label(rect, text, varname=None, style="label", **raw):
    return ui("live.comment", rect, varname=varname, style=style, raw=dict(text=text, **raw))


def to_mapper(src, prefix, x, y):
    to_mapper_from(src.outs[0], prefix, x, y)


def to_mapper_from(outlet, prefix, x, y):
    pre = place(f"prepend {prefix}", x, y)
    connections.extend([(outlet, pre.ins[0]), (pre.outs[0], mapper.ins[0])])


# ---------------------------------------------------------------- audio pass-through
plug_in = place("plugin~", 20, 20)
plug_out = place("plugout~", 20, 80)
connections += [(plug_in.outs[0], plug_out.ins[0]), (plug_in.outs[1], plug_out.ins[1])]

# ---------------------------------------------------------------- logic
mapper = place("js mapper.js", 20, 400, varname="mapper")
this_device = place("live.thisdevice", 20, 340)
connections += [(this_device.outs[0], mapper.ins[0]),
                (mapper.outs[3], this_device.ins[0])]   # setwidth

# Push banks: mapper.js makes them (knobs 8 a bank, then presets) through live.banks, which
# answers getcount with "count n" (see sendBanks in mapper.js)
push_banks = place("live.banks", 20, 600)
connections += [(mapper.outs[5], push_banks.ins[0])]
to_mapper_from(push_banks.outs[0], "banks", 20, 640)

# Launch Control 3: launchcontrol.js links the LC3's encoders and screen to the knobs while
# the selected track holds this device (through a MaxForLive control surface).
lc3 = place("js launchcontrol.js", 200, 520, varname="launchcontrol")
lc3_defer = place("deferlow", 200, 560)    # encoder moves come from a Live notification
connections += [(this_device.outs[0], lc3.ins[0]), (mapper.outs[4], lc3.ins[0]),
                (lc3.outs[0], lc3_defer.ins[0]), (lc3_defer.outs[0], mapper.ins[0])]
# The LC3 Mappers of the Set hand the LC3 to each other (Track buttons): launchcontrol.js sends
# "takeover <device id>" with messnamed to this name, every LC3 Mapper hears it. (Not the
# name of the Global they share: a named Global receives the messages sent to its name.)
lc3_takeover = place("receive mapper_lc3_handover", 400, 520)
connections += [(lc3_takeover.outs[0], lc3.ins[0])]

# The mapping state is saved in the Live Set by a pattr bound to the js (getvalueof /
# setvalueof), in Parameter Mode as a Blob (type 3), Stored Only (visibility 1).
# For an object box Max reads parameter_enable from saved_object_attributes.
state = place("pattr mapstate @bindto mapper", 200, 340)
state._dict["box"].setdefault("saved_object_attributes", {})["parameter_enable"] = 1
state._dict["box"]["parameter_enable"] = 1
state_block = state._dict["box"].setdefault("saved_attribute_attributes", {}).setdefault("valueof", {})
state_block.update(parameter_longname="Mapping State", parameter_shortname="Mapping State",
                   parameter_type=3, parameter_invisible=1)

# Click-to-map: live.map listens for a click on a Live parameter (strict: not this device).
# Its id outlet goes through deferlow, since the Live API can't be used in the high-priority thread.
picker = place("live.map @strict 1", 200, 400)
picked = place("prepend picked", 200, 440)
defer = place("deferlow", 200, 470)
connections += [(mapper.outs[2], picker.ins[0]), (picker.outs[1], picked.ins[0]),
                (picked.outs[0], defer.ins[0]), (defer.outs[0], mapper.ins[0])]

# ---------------------------------------------------------------- backgrounds (bottom layer first)
panel([0, 0, 1400, 172], BG)
panel([0, 0, 100, 172], SIDE)
panel(None, CARD, varname="editor_card", rounded=6.0)
panel(None, CARD, varname="settings_card", rounded=6.0, hidden=1)
ui("panel", None, varname="name_box", background=1, raw=dict(
    bgcolor=SURF, bgfillcolor={"type": "color", "color": SURF}, border=1, bordercolor=BORDER,
    rounded=3.0, ignoreclick=1))
panel(None, CARD, varname="help_card", rounded=6.0, hidden=1)

# ---------------------------------------------------------------- sidebar: title, knob count, presets
# 10 pt: "LC3 MAPPER" at 12 pt (about 73 px) ran into the gear at x 76
label([10, 9, 66, 18], "LC3 MAPPER", style=None, textcolor=ACCENT, fontname=FONT_BOLD, fontsize=10.0,
      annotation=DESCRIPTION)
gear = ui("live.text", [76, 8, 18, 18], varname="gear", style="icon",
          raw=dict(mode=1, text="\u2699", texton="\u2699",
                   annotation="Settings: what each Launch Control 3 control does, and Reset all knobs. "
                              "Click again to go back to the knobs."))
gear.parameter("Settings")
hide_param(gear)
to_mapper(gear, "gear", 1340, 120)

label([10, 34, 84, 12], "KNOBS")
count = ui("live.tab", [10, 48, 84, 17], varname="knob_count", style="tab",
           raw=dict(annotation="Number of knobs: 2, 4, 8 or 16. The device resizes to fit. Hidden "
                               "knobs release their targets and keep their mapping."))
count.parameter("Knob Count", options=["2", "4", "8", "16"], initial=3)   # 16
hide_param(count, 1)
to_mapper(count, "count", 20, 300)

label([10, 71, 84, 12], "PRESETS")
for p in range(PRESETS):
    # Momentary buttons, and real Live parameters ("Preset 1".."Preset 8"): each can be
    # MIDI-mapped to a pad. mapper.js colors the current preset (bgcolor / activebgcolor).
    b = ui("live.text", [10 + (p % 4) * 21, 85 + (p // 4) * 20, 19, 17], varname=f"preset_{p}",
           style="preset", raw=dict(mode=0, text=str(p + 1), texton=str(p + 1),
           annotation=f"Preset {p + 1}: recall the knob values saved here (orange: current, dimmed: "
                      "empty). Turn Store on first to save the current values here instead. "
                      "MIDI-map it to recall from a controller."))
    b.parameter(f"Preset {p + 1}")
    to_mapper(b, f"pbtn {p}", 20 + p * 110, 120)

store = ui("live.text", [10, 126, 32, 17], varname="preset_store", style="store",
           raw=dict(mode=1, text="Store", texton="Store",
                    annotation="Store: turn on, then press a preset to save the current knob values there."))
store.parameter("Store")
hide_param(store)
to_mapper(store, "store", 900, 120)

# Launch Control 3: this device's bank, and the button that brings the LC3 here (its text says
# where the LC3 is: launchcontrol.js sets it)
# 50 wide: at 42 the arrow left 26 px for the text and "Bank 1" showed as "Ban..."
bank = ui("live.menu", [44, 126, 50, 17], varname="lc3_bank", style="menu",
          raw=dict(annotation="Bank: the Launch Control 3 bank this LC3 Mapper is in (1 to 4). On "
                              "the LC3, Page Up / Down go from bank to bank, Track < > from one LC3 "
                              "Mapper to the next in the bank (master, tracks left to right, then "
                              "return tracks)."))
bank.parameter("Bank", options=["Bank 1", "Bank 2", "Bank 3", "Bank 4"], initial=0)
hide_param(bank, 1)                      # saved, not automatable
to_mapper(bank, "bankmenu", 1340, 200)
lc3 = ui("live.text", [10, 147, 84, 17], varname="lc3_status", style="button",
         raw=dict(mode=0, text="Take LC3", texton="Take LC3",
                  annotation="Launch Control 3: click to bring the LC3 here (its bank becomes this "
                             "one's). Says LC3 linked while the LC3 is here: click it then to link the LC3 "
                             "again (after it was unplugged or switched off). Needs the MaxForLive "
                             "control surface on the LC3's DAW port (Live Settings > Link, Tempo & "
                             "MIDI): No MaxForLive otherwise."))
lc3.parameter("Take LC3")
hide_param(lc3)
to_mapper(lc3, "takelc3", 1340, 240)

# ---------------------------------------------------------------- knobs
for k in range(MAX_KNOBS):
    hidden = 1 if k >= DEFAULT_COUNT else 0   # mapper.js shows them when the count goes up
    dial = ui("live.dial", None, varname=f"knob_{k}", style="dial",
              raw=dict(hidden=hidden, annotation=f"Knob {k + 1}: controls the Live parameters mapped to it. "
                                  "Click its name below to edit them."))
    dial.parameter(f"Knob {k + 1}", 0, 100, initial=0, unit="percent")
    to_mapper(dial, f"knob {k}", 20 + k * 110, 200)

    grey = hex_rgba(PALETTE[15])   # default colour; mapper.js sets the knob's
    ui("panel", None, varname=f"bar_{k}", raw=dict(
        bgcolor=grey, bgfillcolor={"type": "color", "color": grey}, border=0, bordercolor=NONE,
        rounded=1.5, hidden=hidden, ignoreclick=1))
    # the bar is 3 px high: a click area around it, invisible, does what the name does
    hit = ui("ubutton", None, varname=f"hit_{k}", raw=dict(
        hilite=0, hltcolor=NONE, hidden=hidden,
        annotation="Click to edit this knob: its name and its targets, in the panel on the right."))
    to_mapper_from(hit.outs[1], f"sel {k}", 20 + k * 110, 220)   # outlet 1: mouse down

    name = ui("live.text", None, varname=f"sel_{k}", style="name",
              raw=dict(mode=1, text=f"Knob {k + 1}", texton=f"Knob {k + 1}", hidden=hidden,
                       annotation="Click to edit this knob: its name and its targets, in the panel on the right."))
    name.parameter(f"Edit {k + 1}")
    hide_param(name)
    to_mapper(name, f"sel {k}", 20 + k * 110, 240)
    # the hover area over the name: a v8ui (hover.js), added to the file below (MaxPyLang does
    # not know v8ui); its messages go to mapper.js through this prepend
    hov = place(f"prepend hov {k}", 20 + k * 110, 300)
    connections.append((hov.outs[0], mapper.ins[0]))

# ---------------------------------------------------------------- editor card
label(None, "KNOB 1", varname="edit_title", style=None, textcolor=ACCENT, fontname=FONT_BOLD, fontsize=9.0)
name_field = ui("textedit", None, varname="knob_name", raw=dict(
    keymode=1, outputmode=1, lines=1, tabmode=1, wordwrap=0, nosymquotes=1, border=0.0, rounded=0.0,
    bgcolor=NONE, bordercolor=NONE, textcolor=TEXT, fontname=FONT, fontsize=10.0,
    annotation="Knob name: type a new name, then press Enter. Empty resets it."))
to_mapper(name_field, "rename", 1120, 120)
DEFAULT_COLOR = hex_rgba(PALETTE[15])   # grey (= mapper.js DEFAULT_COLOR)
cbtn = ui("live.text", None, varname="color_btn", style="swatch",
          raw=dict(mode=0, text="\u25be", texton="\u25be", fontname=FONT, fontsize=9.0,
                   textcolor=BG, activetextcolor=BG, textoffcolor=BG, activetextoncolor=BG,
                   bgcolor=DEFAULT_COLOR, activebgcolor=DEFAULT_COLOR, bordercolor=BORDER,
                   bgoncolor=TEXT, activebgoncolor=TEXT,
                   annotation="Knob colour: click to choose it. It colours the knob's arc here and "
                              "its encoder's LED on the Launch Control 3."))
cbtn.parameter("Color")
hide_param(cbtn)
to_mapper(cbtn, "colorpop", 1230, 120)
label(None, "TARGET", varname="hdr_target")
label(None, "MIN", varname="hdr_min")
label(None, "MAX", varname="hdr_max")

for s in range(SLOTS):
    m = ui("live.text", None, varname=f"slot_map_{s}", style="button",
           raw=dict(mode=1, text="Map", texton="Map", activetextcolor=TEXT,
                    annotation="Map: turn on, then click any parameter in Live (device knob, rack "
                               "macro, volume, send...). It then follows this knob."))
    m.parameter(f"Map {s + 1}")
    hide_param(m)
    to_mapper(m, f"map {s}", 20 + s * 110, 560)

    label(None, "—", varname=f"slot_name_{s}", style="slot_text")

    lo = ui("live.numbox", None, varname=f"slot_min_{s}", style="numbox",
            raw=dict(annotation="Min: the target's value when the knob is at 0 %. Min above Max reverses the knob."))
    lo.parameter(f"Min {s + 1}", 0, 100, initial=0, unit="percent")
    hide_param(lo)
    to_mapper(lo, f"rmin {s}", 20 + s * 110, 600)

    hi = ui("live.numbox", None, varname=f"slot_max_{s}", style="numbox",
            raw=dict(annotation="Max: the target's value when the knob is at 100 %."))
    hi.parameter(f"Max {s + 1}", 0, 100, initial=100, unit="percent")
    hide_param(hi)
    to_mapper(hi, f"rmax {s}", 20 + s * 110, 640)

    c = ui("live.text", None, varname=f"slot_clear_{s}", style="clear",
           raw=dict(mode=0, text="×", texton="×",
                    annotation="Remove this target: the parameter is released and works normally again."))
    c.parameter(f"Clear {s + 1}")
    hide_param(c)
    to_mapper(c, f"clear {s}", 20 + s * 110, 680)

# ---------------------------------------------------------------- colour palette
# Hidden until the colour button opens it; mapper.js then hides what it would cover.
for i, h in enumerate(PALETTE):
    c = hex_rgba(h)
    sw = ui("live.text", None, varname=f"color_{i}", style="swatch",
            raw=dict(mode=0, text="", texton="", bgcolor=c, activebgcolor=c, bgoncolor=c, activebgoncolor=c,
                     hidden=1, annotation="Click to give this colour to the knob."))
    sw.parameter(f"Color {i + 1}")
    hide_param(sw)
    to_mapper(sw, f"pickcolor {i}", 20 + i * 70, 720)

rk = ui("live.text", None, varname="reset_knob", style="button",
        raw=dict(mode=0, text="Reset knob", texton="Reset knob", hidden=1,
                 annotation="Reset knob: back to a new knob. Its targets are released, its value "
                            "goes to 0, its name and colour back to the defaults. The other knobs "
                            "and the presets do not change."))
rk.parameter("Reset Knob")
hide_param(rk)
to_mapper(rk, "resetknob", 1340, 120)

# ---------------------------------------------------------------- Settings view
# Hidden until the gear opens it; mapper.js then hides the knobs and the editor card.
label(None, "SETTINGS", varname="set_title", style=None, textcolor=ACCENT,
      fontname=FONT_BOLD, fontsize=9.0, hidden=1)
label(None, "LAUNCH CONTROL 3: WHAT EACH CONTROL DOES", varname="help_title", style=None,
      textcolor=ACCENT, fontname=FONT_BOLD, fontsize=9.0, hidden=1)
label(None, f"LC3 Mapper {VERSION}, by MAIIRE", varname="help_version", style="slot_text", hidden=1)
for i, (key, text) in enumerate(HELP):
    label(None, key, varname=f"help_key_{i}", style="slot_text", textcolor=TEXT, hidden=1)
    label(None, text, varname=f"help_text_{i}", style="slot_text", hidden=1)
ra = ui("live.text", None, varname="reset_all", style="button",
        raw=dict(mode=0, text="Reset all knobs", texton="Reset all knobs", hidden=1,
                 annotation="Reset all knobs: the device as new. Every target is released, every "
                            "knob goes to 0 with its default name and colour, the presets are "
                            "emptied. Click twice: the first click asks to confirm. The knob count "
                            "and the bank do not change."))
ra.parameter("Reset All")
hide_param(ra)
to_mapper(ra, "resetall", 1340, 160)

# ---------------------------------------------------------------- 64 live.remote~ (one per knob x slot)
n = MAX_KNOBS * SLOTS
indices = " ".join(str(i) for i in range(n))
values = place(f"route {indices}", 20, 460)
ids = place(f"route {indices}", 20, 500)
connections += [(mapper.outs[0], values.ins[0]), (mapper.outs[1], ids.ins[0])]
for r in range(n):
    remote = place("live.remote~ @normalized 1", 20 + (r % 16) * 90, 760 + (r // 16) * 40)
    connections += [(values.outs[r], remote.ins[0]), (ids.outs[r], remote.ins[1])]

patch.connect(*connections)
patch.save(DEVICE, device_type="audio_effect")

# Post-process the saved device:
# - open in presentation, width for the default knob count (mapper.js resizes it at init);
# - embed mapper.js in the device: the [js mapper.js] box (used above so maxpylang knows its
#   inlets and outlets) becomes [v8 @embed 1] holding the code, as Max 9 saves it. The .amxd
#   is then a single file: no .js next to it, no Freeze needed.
data = load_amxd(DEVICE)
# The device's description: Live's Info View shows it when the device's title bar is hovered
data["patcher"].update(openinpresentation=1, devicewidth=float(DEVICE_WIDTH), description=DESCRIPTION)
# Max draws the first box of the file in front (seen in Live: the background panel hid the
# sidebar and card placed after it). Boxes are placed above from back to front: reverse them.
data["patcher"]["boxes"].reverse()
# The hover areas, in front of everything (the first boxes are drawn in front), over the names
HOVER_CODE = (HERE / "hover.js").read_text()
prepends = {str(e["box"].get("text", "")): e["box"]["id"] for e in data["patcher"]["boxes"]}
rects0 = layout_for(DEFAULT_COUNT)
for k in range(MAX_KNOBS):
    hid = f"obj-hov-{k}"
    data["patcher"]["boxes"].insert(0, {"box": {
        "id": hid, "maxclass": "v8ui", "numinlets": 1, "numoutlets": 1, "outlettype": [""],
        "patching_rect": [20.0 + k * 110, 270.0, 56.0, 16.0],
        "presentation": 1, "presentation_rect": rects0[f"hov_{k}"], "varname": f"hov_{k}",
        "hidden": 1 if k >= DEFAULT_COUNT else 0, "border": 0, "background": 0,
        "annotation": "Click to edit this knob: its name and its targets, in the panel on the "
                      "right. Hover a long name to read it whole.",
        "filename": "none", "embed": 1, "parameter_enable": 0,
        "saved_object_attributes": {"embed": 1, "parameter_enable": 0},
        "textfile": {"text": HOVER_CODE, "filename": "none", "flags": 1, "embed": 1, "autowatch": 1}}})
    data["patcher"]["lines"].append({"patchline": {
        "source": [hid, 0], "destination": [prepends[f"prepend hov {k}"], 0]}})
embedded = set()
for entry in data["patcher"]["boxes"]:
    box = entry["box"]
    text = str(box.get("text", ""))
    if text.startswith("js ") and text.endswith(".js"):
        source = text.split()[-1]
        code = (HERE / source).read_text()
        box.update(text="v8 @embed 1", filename="none",
                   saved_object_attributes={"embed": 1, "parameter_enable": 0},
                   textfile={"text": code, "filename": "none", "flags": 1, "embed": 1, "autowatch": 1})
        embedded.add(source)
if embedded != {"mapper.js", "launchcontrol.js"}:
    raise RuntimeError(f"js boxes embedded: {sorted(embedded)}")
save_amxd(data, DEVICE, device_type="audio_effect")
print("built", HERE / DEVICE)
