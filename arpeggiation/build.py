"""Build "Arpeggiation.amxd": an MPE step-sequencer arpeggiator (MIDI effect).

Run from anywhere:  ../.venv/bin/python build.py
The logic lives in arpeggiation.js (embedded as [v8 @embed 1]) and the step view in
stepview.js (embedded as a [v8ui], embed 1), both at the end of this script.
test/arpeggiation.test.js checks that every object the JS names exists in the built device.
"""
import os
from pathlib import Path

import maxpylang as mp
from maxpylang import load_amxd, save_amxd

HERE = Path(__file__).resolve().parent
os.chdir(HERE)  # maxpylang reads arpeggiation.js from the current folder to size the js object

DEVICE = "Arpeggiation.amxd"

# ---------------------------------------------------------------- theme (design system tokens)
BG = [0.082, 0.086, 0.098, 1.0]
SIDE = [0.114, 0.118, 0.137, 1.0]
CARD = [0.129, 0.133, 0.153, 1.0]
SURF = [0.188, 0.196, 0.22, 1.0]
TEXT = [0.88, 0.89, 0.91, 1.0]       # THEME.text in arpeggiation.js
DIM = [0.47, 0.49, 0.54, 1.0]        # THEME.dim
FAINT = [0.47, 0.49, 0.54, 0.35]
ACCENT = [1.0, 0.66, 0.26, 1.0]      # THEME.accent
ACCENT_BG = [0.33, 0.23, 0.11, 1.0]
NONE = [0.0, 0.0, 0.0, 0.0]
FONT, FONT_BOLD = "Ableton Sans Medium", "Ableton Sans Bold"

# ---------------------------------------------------------------- content (= arpeggiation.js)
RATES = ["1/4", "1/8D", "1/8", "1/8T", "1/16D", "1/16", "1/16T", "1/32", "1/32T", "1/64"]
SOURCES = ["None", "Pitch", "Slide", "Pressure"]
TABS = ["Notes", "Velocity", "Gate"]
MAX_STEPS, PATTERN_VERSION = 32, 1
# name, knob default (%), min/max range, defaults, unit, integer
MODS = [
    dict(name="Gate", knob=72, lo=1, hi=200, dlo=10, dhi=100, unit="percent", integer=False,
         help="Gate: note length, in % of the step (a tied note: of all its steps; over 100 %: legato)."),
    dict(name="Velocity", knob=100, lo=0, hi=127, dlo=0, dhi=127, unit="int", integer=True,
         help="Velocity of the notes."),
]

# ---------------------------------------------------------------- layout
# The sidebar, then the steps (header, step view, tabs), then the Gate and Velocity dials and
# the card of the selected one (see the mockup in the README).
SIDE_W = 114
STEPS_X, STEPS_W = 122, 408                      # step area: label column 26 + steps 382
STEP_VIEW = [STEPS_X, 22, STEPS_W, 122]          # = stepview.js layout
TABS_RECT = [STEPS_X + 26, 146, 194, 16]
KNOB_X, GRID_Y, CELL_W, CELL_H = STEPS_X + STEPS_W + 14, 8, 60, 78
DIAL, METER, NAME = [8, 0, 44, 46], [12, 47, 36, 3], [2, 53, 56, 16]
CARD_X, CARD_W, MARGIN = KNOB_X + 66, 238, 6
DEVICE_WIDTH = CARD_X + CARD_W + MARGIN          # 854
# Settings view: a help card right of the card, the device widens to show it (SETTINGS_WIDTH in
# arpeggiation.js). Help rows: what it is (TEXT) and what it does (DIM), one every 13 px.
HELP_X, HELP_W = DEVICE_WIDTH, 330
SETTINGS_WIDTH = HELP_X + HELP_W + MARGIN        # 1190
HELP_Y, HELP_PITCH = 30, 13
HELP = [
    ("Steps", "Each step plays a note of the chord, or holds"),
    ("Note 1 to 7", "1 = lowest note held, 7 = highest"),
    ("Missing note", "4 on a 3-note chord: the step is silent"),
    ("ON off", "The previous note holds through the step"),
    ("Rate, Steps", "Step length, and how many before it loops"),
    ("Tabs, ⚄", "Edit notes / velocity / gate; randomize the tab"),
    ("Step × Knob", "Sets Gate / Velocity from Min to Max"),
    ("Knob + MPE", "Scales the expression: 0 % none, 100 % all"),
    ("Retrig", "A new chord restarts from step 1"),
]
VERSION = "2.0"
DESCRIPTION = (f"Arpeggiation {VERSION}, by MAIIRE. An MPE step-sequencer arpeggiator: each step plays "
               "a note of the held chord (1 = lowest), with its own velocity and gate; each finger's "
               "Pitch, Slide and Pressure can drive the gate and velocity of the notes it plays.")


def cell(x0, i):
    """Top-left of cell i in a column of dials starting at x0."""
    return x0, GRID_Y + i * CELL_H


def in_cell(x0, i, r):
    x, y = cell(x0, i)
    return [x + r[0], y + r[1], r[2], r[3]]


def card(x, y, w, h):
    return [CARD_X + x, y, w, h]


# ---------------------------------------------------------------- styles (see mapper/build.py)
STYLE = {
    "label": dict(textcolor=DIM, fontname=FONT_BOLD, fontsize=8.0),
    "dial": dict(showname=0, shownumber=1, fontname=FONT, fontsize=9.0, textcolor=TEXT,
                 activedialcolor=ACCENT, dialcolor=ACCENT, activefgdialcolor=SURF, fgdialcolor=SURF,
                 activeneedlecolor=TEXT, needlecolor=TEXT, bordercolor=NONE, focusbordercolor=ACCENT),
    "name": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                 bgcolor=NONE, activebgcolor=NONE, bgoncolor=ACCENT_BG, activebgoncolor=ACCENT_BG,
                 textcolor=TEXT, activetextcolor=TEXT, textoffcolor=TEXT, activetextoncolor=ACCENT,
                 bordercolor=NONE, focusbordercolor=NONE),
    "button": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                   bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                   textcolor=FAINT, activetextcolor=TEXT, textoffcolor=FAINT, activetextoncolor=BG,
                   bordercolor=NONE, focusbordercolor=ACCENT),
    "tab": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                textcolor=TEXT, textoncolor=BG, inactivetextoffcolor=DIM, inactivetextoncolor=BG,
                bordercolor=NONE, focusbordercolor=NONE),
    "menu": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                 bgcolor=SURF, activebgcolor=SURF, textcolor=TEXT, activetextcolor=TEXT,
                 tricolor=DIM, activetricolor=ACCENT, bordercolor=NONE, focusbordercolor=ACCENT,
                 menubgcolor=SURF, activemenubgcolor=SURF, menutextcolor=TEXT,
                 highlightcolor=ACCENT, menubghighlightcolor=ACCENT),
    "numbox": dict(fontname=FONT, fontsize=9.0, appearance=0,
                   activebgcolor=SURF, textcolor=TEXT, activeslidercolor=ACCENT_BG,
                   bordercolor=NONE, focusbordercolor=ACCENT, tricolor=DIM, activetricolor=ACCENT),
    # an icon button without a background: dim, accent while on (the Settings gear)
    "icon": dict(fontname=FONT, fontsize=12.0, rounded=3.0,
                 bgcolor=NONE, activebgcolor=NONE, bgoncolor=NONE, activebgoncolor=NONE,
                 textcolor=DIM, activetextcolor=DIM, textoffcolor=DIM, activetextoncolor=ACCENT,
                 bordercolor=NONE, focusbordercolor=NONE),
    # a one-shot button (the dice): SURF, TEXT, ACCENT while pressed
    "action": dict(fontname=FONT, fontsize=11.0, rounded=3.0,
                   bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                   textcolor=TEXT, activetextcolor=TEXT, textoffcolor=TEXT, activetextoncolor=BG,
                   bordercolor=NONE, focusbordercolor=ACCENT),
    "slot_text": dict(textcolor=DIM, fontname=FONT, fontsize=9.5),
    "hint": dict(textcolor=DIM, fontname=FONT, fontsize=9.0),
    "meter": dict(setstyle=1, orientation=0, ignoreclick=1, size=1, setminmax=[0.0, 1.0],
                  bgcolor=SURF, slidercolor=ACCENT, candicane2=ACCENT, drawpeaks=0),
}

patch = mp.MaxPatch()
connections = []


def place(box, x, y, raw=None, **attribs):
    obj = mp.MaxObject(box, **attribs)
    if raw:
        obj._dict["box"].update(raw)
    return patch.place(obj, starting_pos=[x, y])[0]


def hide_param(obj, visibility=2):
    """0 = automated and stored, 1 = stored only, 2 = hidden (not stored, not automatable)."""
    block = obj._dict["box"].setdefault("saved_attribute_attributes", {}).setdefault("valueof", {})
    block["parameter_invisible"] = visibility


def ui(box, rect, varname=None, style=None, raw=None, background=0, hidden=0):
    full = dict(STYLE.get(style, {}))
    full.update(raw or {})
    full.update(presentation=1, presentation_rect=list(rect), background=background)
    if hidden:
        full["hidden"] = 1
    if varname:
        full["varname"] = varname
    return place(box, rect[0] + 1000, rect[1] + 20, raw=full)


def panel(rect, color, rounded=0.0, varname=None, hidden=0):
    return ui("panel", rect, varname=varname, hidden=hidden, background=1, raw=dict(
        bgcolor=color, bgfillcolor={"type": "color", "color": color},
        border=0, bordercolor=NONE, rounded=rounded))


def label(rect, text, varname=None, style="label", hidden=0, **raw):
    return ui("live.comment", rect, varname=varname, style=style, hidden=hidden, raw=dict(text=text, **raw))


route_x = [20]


def to_js(src, prefix):
    pre = place(f"prepend {prefix}", route_x[0], 260)
    route_x[0] += 110
    connections.extend([(src.outs[0], pre.ins[0]), (pre.outs[0], arp.ins[0])])


# ---------------------------------------------------------------- MIDI and clocks
# Timing: the JS (low priority) never decides when a note starts. A clock beats the grid in the
# high-priority thread; at each beat the [coll] of notes the JS prepared is flushed into a [pipe]
# (each note at its offset), a [delay] is started that wakes the JS ("pre") a little before the
# next beat, and the JS is told ("grid"). See arpeggiation.js.
arp = place("js arpeggiation.js", 20, 400, varname="arp")
midi_in = place("midiin", 20, 330)
this_device = place("live.thisdevice", 200, 330)
# Synced clock: tempo-relative, quantized, follows Live's transport (interval set by the JS).
sync_clock = place("metro 16n @quantize 16n", 340, 460)
# Free clock: in ms, while Live is stopped (the interval follows the tempo, set by the JS).
free_clock = place("metro 125.", 500, 460)
beat = place("t b b b", 340, 500)
flush = place("t clear dump", 560, 540)          # dump first, then clear
step_notes = place("coll", 560, 580)
lead = place("delay 95", 420, 540)
pre_msg = place("prepend pre", 420, 580)
grid_msg = place("prepend grid", 340, 580)
now_notes = place("route clear", 760, 460)
clear_pipe = place("t clear", 760, 500)
split = place("unpack 0 0 0 0.", 560, 620)       # status pitch vel offset
notes_pipe = place("pipe 0 0 0 0", 560, 660)      # 3 bytes, delayed by the offset
bytes_ = place("pack 0 0 0", 560, 700)
serial = place("iter", 560, 740)
bytes_only = place("split 0 255", 560, 760)       # drops the -1 padding of short messages
midi_out = place("midiout", 20, 780)
connections += [
    (midi_in.outs[0], arp.ins[0]),
    (this_device.outs[0], arp.ins[0]), (arp.outs[6], this_device.ins[0]),
    (arp.outs[1], sync_clock.ins[0]), (arp.outs[2], free_clock.ins[0]),
    (sync_clock.outs[0], beat.ins[0]), (free_clock.outs[0], beat.ins[0]),
    (beat.outs[2], flush.ins[0]), (flush.outs[1], step_notes.ins[0]), (flush.outs[0], step_notes.ins[0]),
    (beat.outs[1], lead.ins[0]), (lead.outs[0], pre_msg.ins[0]), (pre_msg.outs[0], arp.ins[0]),
    (beat.outs[0], grid_msg.ins[0]), (grid_msg.outs[0], arp.ins[0]),
    (arp.outs[3], step_notes.ins[0]), (arp.outs[5], lead.ins[1]),
    (arp.outs[4], now_notes.ins[0]), (now_notes.outs[0], clear_pipe.ins[0]),
    (clear_pipe.outs[0], notes_pipe.ins[0]), (now_notes.outs[1], split.ins[0]),
    (step_notes.outs[0], split.ins[0]),
    (split.outs[3], notes_pipe.ins[3]), (split.outs[2], notes_pipe.ins[2]),
    (split.outs[1], notes_pipe.ins[1]), (split.outs[0], notes_pipe.ins[0]),
    (notes_pipe.outs[2], bytes_.ins[2]), (notes_pipe.outs[1], bytes_.ins[1]),
    (notes_pipe.outs[0], bytes_.ins[0]),
    (bytes_.outs[0], serial.ins[0]), (serial.outs[0], bytes_only.ins[0]),
    (bytes_only.outs[0], midi_out.ins[0]),
]

# ---------------------------------------------------------------- backgrounds
panel([0, 0, 1400, 172], BG)
panel([0, 0, SIDE_W, 172], SIDE)
panel(card(0, 6, CARD_W, 156), CARD, rounded=6.0)
panel([HELP_X, 6, HELP_W, 156], CARD, rounded=6.0, varname="help_card", hidden=1)
panel([KNOB_X - 7, 12, 1, 140], SURF)                  # between the steps and the dials

# ---------------------------------------------------------------- sidebar
# 10 pt: "ARPEGGIATION" at 12 pt (about 92 px) would run into the gear
label([10, 9, 80, 18], "ARPEGGIATION", style=None, textcolor=ACCENT, fontname=FONT_BOLD, fontsize=10.0,
      annotation=DESCRIPTION)
gear = ui("live.text", [90, 8, 18, 18], varname="gear", style="icon",
          raw=dict(mode=1, text="⚙", texton="⚙",
                   annotation="Settings: the device's global options (Pitch tracking, MPE Thru, "
                              "Reading). Click again, or click Gate or Velocity, to go back."))
gear.parameter("Settings")
hide_param(gear)
to_js(gear, "gear")

label([10, 34, 94, 12], "RATE")
rate = ui("live.menu", [10, 48, 94, 17], varname="rate", style="menu",
          raw=dict(annotation="Rate: length of a step, synced to Live's tempo (D dotted, T triplet)."))
rate.parameter("Rate", options=RATES, initial=RATES.index("1/16"))
to_js(rate, "rate")

label([10, 74, 46, 12], "STEPS")
nsteps = ui("live.numbox", [10, 88, 44, 17], varname="steps", style="numbox",
            raw=dict(annotation="Steps: how many steps the sequence plays before it loops (1 to 32)."))
nsteps.parameter("Steps", 1, MAX_STEPS, initial=16, unit="int", integer=True)
to_js(nsteps, "steps")
label([58, 74, 46, 12], "SWING")
swing = ui("live.numbox", [58, 88, 46, 17], varname="swing", style="numbox",
           raw=dict(annotation="Swing: delays every other step. 100 % = by half a step."))
swing.parameter("Swing", 0, 100, initial=0, unit="percent")
to_js(swing, "swing")

label([10, 114, 94, 12], "PLAY")
hold = ui("live.text", [10, 128, 46, 17], varname="hold", style="button",
          raw=dict(mode=1, text="Hold", texton="Hold",
                   annotation="Hold: notes keep playing after you release the keys. A new chord replaces them."))
hold.parameter("Hold")
to_js(hold, "hold")
retrig = ui("live.text", [58, 128, 46, 17], varname="retrig", style="button",
            raw=dict(mode=1, text="Retrig", texton="Retrig",
                     annotation="Retrig on: a new chord (played once every key is up) starts the sequence "
                                "from step 1. Off: while Live plays, the steps follow the song position."))
retrig.parameter("Retrig")
to_js(retrig, "retrig")

# ---------------------------------------------------------------- steps: header, view, tabs
label([STEPS_X, 8, 40, 12], "STEPS")
label([STEPS_X + 40, 7, 200, 14], "chord: none held", varname="chord_info", style="hint")
dice = ui("live.text", [STEPS_X + STEPS_W - 24, 5, 24, 15], varname="dice", style="action",
          raw=dict(mode=0, text="⚄", texton="⚄",
                   annotation="Randomize what the tab shows over the steps in use: the notes (and which "
                              "steps are ON), the velocities or the gates."))
dice.parameter("Randomize")
hide_param(dice)
to_js(dice, "dice")
tabs = ui("live.tab", TABS_RECT, varname="tab", style="tab",
          raw=dict(annotation="Notes: the note number of each step (1 = lowest note held). Velocity, "
                              "Gate: each step's own value (100 % by default), scaled by the knob and "
                              "the MPE source."))
tabs.parameter("Step View", options=TABS, initial=0)
hide_param(tabs, 1)
to_js(tabs, "tab")

# ---------------------------------------------------------------- step view and pattern store
# The step view: a [v8ui] running stepview.js, placed after the backgrounds (in front of them). maxpylang doesn't know v8ui: a stand-in
# abstraction with its inlet and outlet is placed and wired, and swapped for the v8ui after saving.
view_stub = mp.MaxObject("arpstepview", abstraction=True, inlets=1, outlets=1)
view_stub._dict["box"].update(varname="step_view")
view = patch.place(view_stub, starting_pos=[STEP_VIEW[0] + 1000, STEP_VIEW[1] + 20])[0]
# The pattern, kept with the Set: a [pattr] that is a hidden, stored Live parameter (a blob).
# The JS sends it every edit (thru 0: nothing comes back); it sends the stored one when the Set
# loads, to the JS ("pattern ...").
initial = [PATTERN_VERSION]
for s in range(MAX_STEPS):
    initial += [1, s % 3 + 1, 100, 100]
store = place("pattr pattern_store @thru 0", 20, 820, raw=dict(varname="pattern_store"))
store._dict["box"]["saved_object_attributes"] = {"parameter_enable": 1, "parameter_mappable": 0}
store._dict["box"]["restore"] = initial
store._dict["box"]["saved_attribute_attributes"] = {"valueof": {
    "parameter_longname": "Pattern", "parameter_shortname": "Pattern", "parameter_type": 3,
    "parameter_invisible": 1, "parameter_initial_enable": 1, "parameter_initial": initial}}
store_msg = place("prepend pattern", 20, 860)
connections += [
    (arp.outs[7], view.ins[0]), (view.outs[0], arp.ins[0]),
    (arp.outs[8], store.ins[0]), (store.outs[0], store_msg.ins[0]), (store_msg.outs[0], arp.ins[0]),
]

# ---------------------------------------------------------------- modulation knobs
for m, md in enumerate(MODS):
    d = ui("live.dial", in_cell(KNOB_X, m, DIAL), varname=f"knob_{m}", style="dial",
           raw=dict(annotation=md["help"] + " = Min + (Max - Min) x step x knob x MPE. Without MPE the "
                               "knob sets it from Min to Max; with an MPE source it scales the source. "
                               "Click the name to edit."))
    d.parameter(md["name"], 0, 100, initial=md["knob"], unit="percent")
    to_js(d, f"knob {m}")

    meter = ui("multislider", in_cell(KNOB_X, m, METER), varname=f"meter_{m}", style="meter",
               hidden=1, raw=dict(annotation="MPE input driving this knob."))
    name = ui("live.text", in_cell(KNOB_X, m, NAME), varname=f"sel_{m}", style="name",
              raw=dict(mode=1, text=md["name"], texton=md["name"],
                       annotation=f"Click to edit {md['name']}: its range and MPE source, in the panel on the right."))
    name.parameter(f"Edit {md['name']}")
    hide_param(name)
    to_js(name, f"sel {m}")

# ---------------------------------------------------------------- panel (selected modulation)
# Min and Max first (the range), then the MPE source and its meter, then 3 lines of help.
label(card(10, 12, 90, 14), "GATE", varname="mod_title", style=None,
      textcolor=ACCENT, fontname=FONT_BOLD, fontsize=9.0)
label(card(10, 30, 60, 12), "MIN", varname="lbl_min")
label(card(76, 30, 60, 12), "MAX", varname="lbl_max")
label(card(10, 68, 126, 12), "MPE SOURCE", varname="lbl_src")
ui("multislider", card(10, 101, 126, 3), varname="card_meter", style="meter", hidden=1,
   raw=dict(annotation="MPE input of the last key played."))
for h in range(3):
    label(card(10, 112 + h * 13, 218, 12), "", varname=f"mod_help_{h}", style="hint")

for m, md in enumerate(MODS):
    hidden = 0 if m == 0 else 1
    s = ui("live.menu", card(10, 80, 126, 18), varname=f"src_{m}", style="menu", hidden=hidden,
           raw=dict(annotation=f"MPE dimension driving {md['name']}. Each one drives a single "
                               "modulation: choosing it here releases it elsewhere."))
    s.parameter(f"{md['name']} Source", options=SOURCES, initial=0)
    hide_param(s, 1)
    to_js(s, f"src {m}")

    for key, x, dflt, word in (("min", 10, md["dlo"], "Min"), ("max", 76, md["dhi"], "Max")):
        nb = ui("live.numbox", card(x, 42, 60, 18), varname=f"{key}_{m}", style="numbox", hidden=hidden,
                raw=dict(annotation=f"{md['name']} {word}: the value with the step, the knob (and the "
                                    f"MPE source) at {'0' if key == 'min' else '100'} %. Min above Max "
                                    "reverses it."))
        nb.parameter(f"{md['name']} {word}", md["lo"], md["hi"], initial=dflt, unit=md["unit"],
                     integer=md["integer"])
        # "lo"/"hi", not "min"/"max": `max` is a global of Max's JS, it can't be redeclared
        to_js(nb, f"{'lo' if key == 'min' else 'hi'} {m}")

label(card(100, 12, 128, 14), "Step × Knob", varname="mod_hint", style="hint", textjustification=2)

# ---------------------------------------------------------------- Settings view (gear)
# Hidden until the gear opens it, in place of the modulation panel (arpeggiation.js).
label(card(10, 12, 218, 14), "SETTINGS", varname="set_title", style=None, hidden=1,
      textcolor=ACCENT, fontname=FONT_BOLD, fontsize=9.0)
# Pitch tracking: does the instrument get the fingers' bend at all (off by default)
label(card(10, 30, 218, 12), "PITCH TRACKING", varname="set_ptrack_lbl", hidden=1)
ptrack = ui("live.text", card(10, 42, 110, 18), varname="ptrack", style="button", hidden=1,
            raw=dict(mode=1, text="Pitch tracking", texton="Pitch tracking", activetextcolor=TEXT,
                     annotation="Pitch tracking. Off (default): the instrument never gets the "
                                "fingers' bend, the notes keep their pitch (Pitch can still drive a "
                                "modulation). On: the notes follow the bend of their key."))
ptrack.parameter("Pitch Tracking", initial=0)
hide_param(ptrack, 1)
to_js(ptrack, "ptrack")
label(card(10, 62, 218, 12), "Off: the notes keep their pitch whatever the bend.",
      varname="set_ptrack_hint", style="slot_text", hidden=1)
# Slide and Pressure: does the instrument get them while they drive a modulation
label(card(10, 80, 218, 12), "MPE THRU", varname="set_thru_lbl", hidden=1)
for d, dim in ((2, "Slide"), (3, "Pressure")):
    t = ui("live.text", card(10 + (d - 2) * 76, 92, 70, 18), varname=f"set_thru_{d}", style="button",
           hidden=1, raw=dict(mode=1, text=dim, texton=dim, activetextcolor=TEXT,
                              annotation=f"{dim} Thru. Off: when {dim} drives a modulation, the "
                                         f"instrument doesn't get it. On: the instrument gets {dim} "
                                         "too. Not driving anything, it always passes."))
    t.parameter(f"{dim} Thru")
    hide_param(t, 1)
    to_js(t, f"thru {d}")
label(card(10, 112, 218, 12), "Off: kept from the instrument while in use.",
      varname="set_thru_hint", style="slot_text", hidden=1)
# MPE reading, for every modulation: Reading, Dead Zone, Pitch Range side by side (help card: hint)
label(card(10, 128, 96, 12), "READING", varname="set_rel_lbl", hidden=1)
label(card(112, 128, 56, 12), "DEAD ZONE", varname="set_dz_lbl", hidden=1)
label(card(172, 128, 60, 12), "PITCH RANGE", varname="set_prange_lbl", hidden=1)
rel = ui("live.text", card(10, 140, 96, 18), varname="rel", style="button", hidden=1,
         raw=dict(mode=1, text="Absolute", texton="Relative", activetextoncolor=BG,
                  annotation="Relative: Pitch and Slide count from where the note started, so a "
                             "note starts unmodulated wherever the finger lands. Absolute: their "
                             "raw value. Pressure is always absolute. For every modulation."))
rel.parameter("Relative", initial=1)
hide_param(rel, 1)
to_js(rel, "rel")
dz = ui("live.numbox", card(112, 140, 48, 18), varname="dz", style="numbox", hidden=1,
        raw=dict(annotation="Dead zone: the first part of each expression does nothing (a resting "
                            "finger, a slight wobble), then the rest covers the full range. For "
                            "every modulation."))
dz.parameter("Dead Zone", 0, 50, initial=5, unit="percent")
hide_param(dz, 1)
to_js(dz, "dz")
label([HELP_X + 10, 12, HELP_W - 20, 14], "ARPEGGIATION: HOW IT WORKS", varname="help_title",
      style=None, hidden=1, textcolor=ACCENT, fontname=FONT_BOLD, fontsize=9.0)
for i, (key, text) in enumerate(HELP):
    y = HELP_Y + i * HELP_PITCH
    label([HELP_X + 10, y, 98, 12], key, varname=f"help_key_{i}", style="slot_text", hidden=1, textcolor=TEXT)
    label([HELP_X + 108, y, 216, 12], text, varname=f"help_text_{i}", style="slot_text", hidden=1)
label([HELP_X + 10, 148, HELP_W - 20, 12], f"Arpeggiation {VERSION}, by MAIIRE", varname="help_version",
      style="slot_text", hidden=1)
prange = ui("live.numbox", card(172, 140, 48, 18), varname="prange", style="numbox", hidden=1,
            raw=dict(annotation="Pitch range: how far a note must bend (in semitones, either way) for "
                                "the Pitch source to reach its maximum."))
prange.parameter("Pitch Range", 1, 48, initial=12, unit="semitones", integer=True)
to_js(prange, "prange")

patch.connect(*connections)
patch.save(DEVICE, device_type="midi_effect")

# Post-process: open in presentation, width, MPE on, embed arpeggiation.js as [v8 @embed 1] and
# swap the step view's stand-in for a [v8ui] with stepview.js embedded.
data = load_amxd(DEVICE)
data["patcher"].update(openinpresentation=1, devicewidth=float(DEVICE_WIDTH), is_mpe=1,
                       description=DESCRIPTION)
code = (HERE / "arpeggiation.js").read_text()
view_code = (HERE / "stepview.js").read_text()
found = set()
for entry in data["patcher"]["boxes"]:
    box = entry["box"]
    text = str(box.get("text", ""))
    if text.startswith("js ") and text.endswith("arpeggiation.js"):
        box.update(text="v8 @embed 1", filename="none",
                   saved_object_attributes={"embed": 1, "parameter_enable": 0},
                   textfile={"text": code, "filename": "none", "flags": 1, "embed": 1, "autowatch": 1})
        found.add("arp")
    elif text == "arpstepview":
        # v8ui: mouse positions are right only when the patching and presentation sizes match
        rect = list(STEP_VIEW)
        for k in ("text",):
            box.pop(k, None)
        box.update(maxclass="v8ui", numinlets=1, numoutlets=1, outlettype=[""],
                   patching_rect=[float(rect[0] + 1000), float(rect[1] + 20), float(rect[2]), float(rect[3])],
                   presentation=1, presentation_rect=[float(v) for v in rect],
                   embed=1, filename="none", parameter_enable=0, varname="step_view",
                   textfile={"text": view_code, "filename": "none", "flags": 0, "embed": 1, "autowatch": 1})
        found.add("view")
    elif text.startswith("pattr pattern_store"):
        box["varname"] = "pattern_store"
        found.add("store")
if found != {"arp", "view", "store"}:
    raise RuntimeError(f"boxes not found: {{'arp', 'view', 'store'}} - {found}")
# Max draws the first box of the file in front (seen in Live 12.4 with LC3 Mapper: a background
# panel placed first hid everything after it). Boxes are placed above from back to front: reverse.
data["patcher"]["boxes"].reverse()
save_amxd(data, DEVICE, device_type="midi_effect")
print("built", HERE / DEVICE)
