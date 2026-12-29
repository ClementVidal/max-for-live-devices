"""Build "Bowed String.amxd": violin, cello and double bass played with MPE pads, physical model in one gen~ codebox.

Run from anywhere:  .venv/bin/python bowed-string/build.py
The sound and the player are in engine.genexpr (expanded by engine.py). This file makes the
device around it: controls, MIDI input, Push banks. No JavaScript, no external, no file: that is
what runs on Push standalone.
"""
import os
import sys
from pathlib import Path

import maxpylang as mp
from maxpylang import load_amxd, save_amxd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import engine  # noqa: E402

os.chdir(HERE)
DEVICE = "Bowed String.amxd"
VERSION = "2.1"
DESCRIPTION = (f"Bowed String {VERSION}, by MAIIRE. A violin, a cello and a double bass, bowed or plucked, computed in real "
               "time, without samples, up to four notes at once, made for MPE pads (Push 3): pressure draws the bow, slide moves it between fingerboard and "
               "bridge, bending and rocking the finger make glides and vibrato.")

# ---------------------------------------------------------------- theme (design system tokens)
BG = [0.082, 0.086, 0.098, 1.0]
SIDE = [0.114, 0.118, 0.137, 1.0]
SURF = [0.188, 0.196, 0.22, 1.0]
TEXT = [0.88, 0.89, 0.91, 1.0]
DIM = [0.47, 0.49, 0.54, 1.0]
ACCENT = [1.0, 0.66, 0.26, 1.0]
NONE = [0.0, 0.0, 0.0, 0.0]
FONT, FONT_BOLD = "Ableton Sans Medium", "Ableton Sans Bold"

STYLE = {
    "label": dict(textcolor=DIM, fontname=FONT_BOLD, fontsize=8.0),
    "name": dict(textcolor=DIM, fontname=FONT, fontsize=9.0, textjustification=1),
    "dial": dict(showname=0, shownumber=1, fontname=FONT, fontsize=9.0, textcolor=TEXT,
                 activedialcolor=ACCENT, dialcolor=ACCENT, activefgdialcolor=SURF, fgdialcolor=SURF,
                 activeneedlecolor=TEXT, needlecolor=TEXT, bordercolor=NONE, focusbordercolor=ACCENT),
    "menu": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                 bgcolor=SURF, activebgcolor=SURF, textcolor=TEXT, activetextcolor=TEXT,
                 tricolor=DIM, activetricolor=ACCENT, bordercolor=NONE, focusbordercolor=ACCENT,
                 menubgcolor=SURF, activemenubgcolor=SURF, menutextcolor=TEXT,
                 highlightcolor=ACCENT, menubghighlightcolor=ACCENT),
    "tab": dict(fontname=FONT, fontsize=9.0, rounded=3.0,
                bgcolor=SURF, activebgcolor=SURF, bgoncolor=ACCENT, activebgoncolor=ACCENT,
                textcolor=TEXT, textoncolor=BG, inactivetextoffcolor=DIM, inactivetextoncolor=BG,
                bordercolor=NONE, focusbordercolor=NONE),
}

# ---------------------------------------------------------------- controls
# engine param, Live name (Push, automation), label under the dial, low, high, initial, unit,
# exponent, factor to the engine's units, help
P = 0.01
DIALS = {
    "bow": [
        ("dynamics", "Dynamics", "Dynamics", 0, 100, 50, "percent", 1, P,
         "Dynamics: how loud the instrument plays. 0 %: a whisper. 50 %: medium. 100 %: full bow, loud and bright. "
         "With pads, your pressure moves around this level: 50 % leaves its range whole, 0 % keeps only the "
         "soft half, 100 % only the loud half."),
        ("position", "Bow Position", "Position", 0, 100, 50, "percent", 1, P,
         "Bow Position: where the bow meets the string, or the finger that plucks it. 0 %: over the fingerboard, soft "
         "and round. 50 %: the usual place. 100 %: near the bridge, louder and brilliant."),
        ("attack", "Bite", "Bite", 0, 100, 50, "percent", 1, P,
         "Bite: how a note starts, for Arco, Tremolo and Pizzicato. 0 %: the bow is laid on gently, the sound fades "
         "in over a tenth of a second or two; plucked with the soft of the finger, round and dark. 50 %: a natural "
         "start. 100 %: a hard, gritty attack; plucked with the nail, bright."),
        ("glide", "Glide", "Glide", 12, 1000, 200, "time", 2, 1,
         "Glide: longest slide between two notes joined on one string, with Voices at 1. 12 ms: no slide to "
         "be heard. 1000 ms: up to one second. A soft strike slides the longest, a hard one goes straight to "
         "the note."),
        ("vibrato", "Vibrato", "Vibrato", 0, 100, 40, "percent", 1, P,
         "Vibrato: depth of the automatic vibrato. 0 %: none. 50 %: about a sixth of a semitone each way. "
         "100 %: about a third, very wide. It gives way while you rock your finger on the pad; the mod wheel "
         "adds to it."),
        ("vibrate", "Vib Rate", "Vib Rate", 3, 9, 5.5, "hertz", 1, 1,
         "Vib Rate: speed of the automatic vibrato. 3 Hz: three slow waves a second. 5.5 Hz: the "
         "usual one. 9 Hz: fast and nervous."),
        ("vibdelay", "Vib Delay", "Vib Delay", 0, 1000, 150, "time", 1, 1,
         "Vib Delay: how long a note is held before the automatic vibrato starts to grow. 0 ms: at once. "
         "1000 ms: after one second, so short notes stay plain."),
    ],
    "pads": [
        ("padpress", "Pad Press", "Press", 0, 100, 100, "percent", 1, P,
         "Pad Press: how much the pad's pressure draws the bow. 0 %: pressure is ignored, Dynamics alone "
         "sets the loudness. 100 %: from silence to full bow under your finger; letting go lifts the bow. "
         "The bar shows the pressure received."),
        ("padslide", "Pad Slide", "Slide", 0, 100, 60, "percent", 1, P,
         "Pad Slide: how far sliding the finger up or down the pad moves what Slide To names. 0 %: not at "
         "all. 100 %: over its whole range. It counts from where the finger landed. The bar shows the slide "
         "received."),
        ("padbend", "Pad Bend", "Bend", 0, 100, 100, "percent", 1, P,
         "Pad Bend: how much moving the finger sideways bends the note. 0 %: not at all. 100 %: exactly as "
         "far as the finger goes, in tune from pad to pad; in between, less than the finger. The bar shows "
         "the bend received."),
        ("presscurve", "Press Curve", "Curve", 0, 100, 50, "percent", 1, P,
         "Press Curve: how the pad answers to pressure. 0 %: easy, half a press already plays at 70 %. 50 %: "
         "as the pad is. 100 %: firm, half a press plays at 25 %, for fine control of soft notes."),
        None,   # Slide To: a menu, below
    ],
    "tone": [
        ("bownoise", "Bow Noise", "Noise", 0, 100, 50, "percent", 1, P,
         "Bow Noise: the grain of the rosin on the string. 0 %: none, perfectly clean. 50 %: natural. 100 %: "
         "twice as rough."),
        ("human", "Human", "Human", 0, 100, 50, "percent", 1, P,
         "Human: small irregularities of pitch, bow, vibrato and plucking finger, never twice the same. 0 %: none, as steady "
         "as a machine. 50 %: a good player. 100 %: twice as unsteady."),
        ("resonance", "Resonance", "Resonance", 0, 100, 50, "percent", 1, P,
         "Resonance: how long the open strings ring, plucked, left ringing or moved by the other strings. 0 "
         "%: short, damped. 50 %: natural. 100 %: long."),
        ("bodymix", "Body", "Body", 0, 100, 100, "percent", 1, P,
         "Body: the wooden body. 0 %: the bare strings, like an electric instrument. 100 %: the whole "
         "instrument; in between, a mix."),
        ("width", "Width", "Width", 0, 100, 100, "percent", 1, P,
         "Width: stereo width of the body. 0 %: mono. 100 %: full width."),
        ("volume", "Volume", "Volume", -60, 12, 0, "decibel", 1, 1,
         "Volume: the level of the whole device, at the very end. -60 dB: silent. 0 dB: unchanged. 12 dB: four "
         "times higher, with the loudest peaks rounded off. The way the instrument plays does not change."),
    ],
}
SLIDE_TO = ["Position", "Vibrato"]
INSTRUMENTS = ["Violin", "Cello", "Double Bass"]      # as engine.INSTRUMENTS
ARTICULATIONS = ["Arco", "Spiccato", "Pizzicato", "Tremolo", "Martelé"]      # as in engine.genexpr
BANKS = [
    ("Play", ["Instrument", "Articulation", "Dynamics", "Bow Position", "Bite", "Vibrato", "Glide", "Volume"]),
    ("Touch", ["Pad Press", "Press Curve", "Pad Slide", "Slide To", "Pad Bend", "Vib Rate", "Vib Delay"]),
    ("Tone", ["Bow Noise", "Human", "Resonance", "Body", "Width", "Voices", "Quality"]),
]
METERS = {"padpress": 2, "padslide": 3, "padbend": 4}      # engine outlets

# ---------------------------------------------------------------- layout
GRID_Y, CELL_W, CELL_H, GAP = 15, 60, 86, 11     # the names of both rows line up with the sidebar's menus
NAME_Y = 38         # every name, whatever the control above it
GROUPS = {}
_x = 108
for _name, _cols in (("bow", 4), ("pads", 3), ("tone", 3)):
    GROUPS[_name] = (_x, _cols)
    _x += _cols * CELL_W + GAP
DEVICE_WIDTH = _x - GAP + 6

patch = mp.MaxPatch()
connections = []


def place(box, x, y, raw=None, **attribs):
    """Place a box; `raw` attributes are written as-is (theme colors, fonts, text...)."""
    obj = mp.MaxObject(box, **attribs)
    if raw:
        obj._dict["box"].update(raw)
    return patch.place(obj, starting_pos=[x, y])[0]


def ui(box, rect, varname=None, style=None, raw=None, background=0):
    full = dict(STYLE.get(style or "", {}), **(raw or {}))
    full.update(presentation=1, presentation_rect=[float(v) for v in rect], background=background)
    if varname:
        full["varname"] = varname
    return place(box, rect[0] + 1000, rect[1] + 20, raw=full)


def panel(rect, color):
    return ui("panel", rect, background=1, raw=dict(
        bgcolor=color, bgfillcolor={"type": "color", "color": color}, border=0, bordercolor=NONE, rounded=0.0))


def label(rect, text, style: str | None = "label", **raw):
    return ui("live.comment", rect, style=style, raw=dict(text=text, **raw))


# ---------------------------------------------------------------- the engine
# A stand-in with the right inlets and outlets, turned into the gen~ below
synth = patch.place(mp.MaxObject("string_engine", abstraction=True, inlets=1, outlets=5), starting_pos=[20, 500])[0]
limit = [place("clip~ -1. 1.", 20 + 110 * k, 560) for k in (0, 1)]
plug_out = place("plugout~", 20, 600)
connections += [(synth.outs[k], limit[k].ins[0]) for k in (0, 1)]
connections += [(limit[k].outs[0], plug_out.ins[k]) for k in (0, 1)]


def to_engine(src, name, x, y, factor=1, add=0):
    if factor != 1 or add:
        scale = place(f"+ {add}" if add else f"* {factor}", x, y)
        connections.append((src.outs[0], scale.ins[0]))
        src, y = scale, y + 30
    pre = place(f"prepend {name}", x, y)
    connections.extend([(src.outs[0], pre.ins[0]), (pre.outs[0], synth.ins[0])])


# ---------------------------------------------------------------- MIDI: whole messages, into the engine's ring
# ev<slot> status * 65536 + data1 * 256 + data2, then evwrite <slot>: the engine reads up to there
midi_in = place("midiin", 20, 60)
parse = place("midiparse", 20, 90)
event = place("route midievent", 20, 120)
code = place("expr $i1 * 65536 + $i2 * 256 + $i3", 20, 150)
order = place("t b i", 20, 180)
slot = place(f"counter 0 0 {engine.SLOTS - 1}", 20, 210)
pair = place("pack 0 0", 20, 240)
twice = place("t l l", 20, 270)
store = place("sprintf ev%ld %ld", 90, 300)
which = place("unpack 0 0", 20, 300)
written = place("prepend evwrite", 20, 330)
connections += [
    (midi_in.outs[0], parse.ins[0]), (parse.outs[7], event.ins[0]), (event.outs[0], code.ins[0]),
    (code.outs[0], order.ins[0]), (order.outs[1], pair.ins[1]), (order.outs[0], slot.ins[0]),
    (slot.outs[0], pair.ins[0]), (pair.outs[0], twice.ins[0]), (twice.outs[1], store.ins[0]),
    (store.outs[0], synth.ins[0]), (twice.outs[0], which.ins[0]), (which.outs[0], written.ins[0]),
    (written.outs[0], synth.ins[0])]

# ---------------------------------------------------------------- Push banks
# live.banks keeps them with the device: at load, delete what is there, then make them again. Live
# can hold one more empty bank than it said: asked again half a second later (seen with LC3 Mapper).
quote = lambda n: '"%s"' % n if " " in n else n
names = {d[1] for g in DIALS.values() for d in g if d} | {"Instrument", "Articulation", "Slide To", "Quality", "Voices"}
assert {n for _, b in BANKS for n in b} == names
new_banks = ", ".join("new %d %s %s" % (i, name, " ".join(quote(p) for p in params + ["-"] * (8 - len(params))))
                      for i, (name, params) in enumerate(BANKS))
this_device = place("live.thisdevice", 400, 60)
later = place("deferlow", 400, 90)
load_order = place("t b b", 400, 120)
ask = place("message", 460, 150, raw=dict(text="getcount"))
banks = place("live.banks", 460, 180)
count = place("route count", 460, 210)
count_order = place("t b i i", 460, 240)
from_last = place("!- 0", 520, 300)
each = place("uzi", 520, 270)
remove = place("prepend delete", 520, 330)
make = place("message", 400, 360, raw=dict(text=new_banks))
wait = place("delay 500", 640, 150)
ask_again = place("message", 640, 180, raw=dict(text="getcount"))
banks_again = place("live.banks", 640, 210)
count_again = place("route count", 640, 240)
extra = place(f"> {len(BANKS)}", 640, 270)
too_many = place("sel 1", 640, 300)
remove_extra = place("message", 640, 330, raw=dict(text=f"delete {len(BANKS)}"))
connections += [
    (this_device.outs[0], later.ins[0]), (later.outs[0], load_order.ins[0]),
    (load_order.outs[1], ask.ins[0]), (load_order.outs[0], wait.ins[0]),
    (ask.outs[0], banks.ins[0]), (banks.outs[0], count.ins[0]), (count.outs[0], count_order.ins[0]),
    (count_order.outs[2], from_last.ins[1]), (count_order.outs[1], each.ins[0]), (count_order.outs[0], make.ins[0]),
    (each.outs[2], from_last.ins[0]), (from_last.outs[0], remove.ins[0]), (remove.outs[0], banks.ins[0]),
    (make.outs[0], banks.ins[0]),
    (wait.outs[0], ask_again.ins[0]), (ask_again.outs[0], banks_again.ins[0]), (banks_again.outs[0], count_again.ins[0]),
    (count_again.outs[0], extra.ins[0]), (extra.outs[0], too_many.ins[0]), (too_many.outs[0], remove_extra.ins[0]),
    (remove_extra.outs[0], banks_again.ins[0])]

# ---------------------------------------------------------------- the panel, back to front
panel([0, 0, 1200, 172], BG)
panel([0, 0, 100, 172], SIDE)
# 10 pt, not 12: the name is long
label([8, 8, 91, 18], "BOWED STRING", style=None, textcolor=ACCENT, fontname=FONT_BOLD, fontsize=10.0, annotation=DESCRIPTION)

label([8, 38, 86, 12], "INSTRUMENT")
instrument = ui("live.menu", [10, 52, 84, 17], "instrument", "menu", raw=dict(annotation=(
    "Instrument: Violin, from G2 to E6. Cello, from C1 to G5. Double Bass, from E0 to G4, at the pitch it sounds. "
    "Notes outside its range are silent. Changing it stops the notes that sound.")))
instrument.parameter("Instrument", options=INSTRUMENTS, initial=1)
to_engine(instrument, "instrument", 980, 400)

label([8, 81, 86, 12], "ARTICULATION")
articulation = ui("live.menu", [10, 95, 84, 17], "articulation", "menu", raw=dict(annotation=(
    "Articulation: Arco, the bow on the string, legato when notes overlap. Spiccato, short bounced strokes. "
    "Pizzicato, plucked. Tremolo, fast strokes for as long as the note is held. Martelé, a hard accent, then "
    "the bow lets go.")))
articulation.parameter("Articulation", options=ARTICULATIONS, initial=0)
to_engine(articulation, "articulation", 1100, 400)

label([46, 124, 52, 12], "QUALITY")
quality = ui("live.tab", [48, 138, 46, 17], "quality", "tab", raw=dict(annotation=(
    "Quality: Full computes the strings at twice the sample rate. Eco does not: about a quarter less CPU, a "
    "slightly rougher attack. Above 70 kHz both are the same.")))
quality.parameter("Quality", options=["Full", "Eco"], initial=0)
to_engine(quality, "eco", 1220, 400)

label([8, 124, 38, 12], "VOICES")
voices = ui("live.menu", [10, 138, 30, 17], "voices", "menu", raw=dict(annotation=(
    "Voices: how many notes can sound together, each with its own bow and its own finger. 1: one at a time, "
    "notes that overlap are joined in one bow stroke, with slides: for melodies. 4: chords of up to four notes.")))
voices.parameter("Voices", options=["1", "2", "3", "4"], initial=3)
to_engine(voices, "voices", 1340, 400, add=1)       # a menu counts from 0

for g, (name, dials) in enumerate(DIALS.items()):
    gx, cols = GROUPS[name]
    if g:
        panel([gx - GAP / 2 - .5, GRID_Y, 1, 141], SURF)
    for i, d in enumerate(dials):
        x, y = gx + i % cols * CELL_W, GRID_Y + i // cols * CELL_H
        px, py = 1100 + i * 100, 480 + g * 120
        if d is None:
            label([x + 2, y + NAME_Y, 56, 14], "Slide To", style="name")
            menu = ui("live.menu", [x, y + 21, 60, 17], "slideto", "menu", raw=dict(annotation=(
                "Slide To: what sliding the finger up the pad raises, and down the pad lowers. Position: from soft "
                "to brilliant. Vibrato: from none to very wide.")))
            menu.parameter("Slide To", options=SLIDE_TO, initial=0)
            to_engine(menu, "slideto", px, py)
            continue
        param, live_name, text, lo, hi, initial, unit, exponent, factor, help_ = d
        dial = ui("live.dial", [x + 8, y, 44, 38], param, "dial", raw=dict(annotation=help_))
        dial.parameter(live_name, lo, hi, initial=initial, unit=unit, exponent=exponent)
        to_engine(dial, param, px, py, factor)
        label([x + 2, y + NAME_Y, 56, 14], text, style="name")
        if param in METERS:     # what the pad sends, live
            out = METERS[param]
            reading = place("snapshot~ 50", 20 + out * 110, 560)
            meter = ui("multislider", [x + 12, y + 53, 36, 2], param + "_meter", raw=dict(
                setstyle=1, orientation=0, ignoreclick=1, setminmax=[0.0, 1.0], bgcolor=SURF, slidercolor=ACCENT,
                parameter_enable=0))
            connections += [(synth.outs[out], reading.ins[0]), (reading.outs[0], meter.ins[0])]

patch.connect(*connections)
patch.save(DEVICE, device_type="instrument")

# ---------------------------------------------------------------- finish the saved device
data = load_amxd(DEVICE)
top = data["patcher"]
top.update(openinpresentation=1, devicewidth=float(DEVICE_WIDTH), description=DESCRIPTION,
           is_mpe=1)     # Live sends each finger on its own channel, with its own pressure, slide and bend


def gen_patcher(code):
    boxes = [dict(maxclass="newobj", text="in 1", id="obj-1", numinlets=0, numoutlets=1, outlettype=[""],
                  patching_rect=[20.0, 20.0, 30.0, 22.0]),
             dict(maxclass="codebox", code=code, id="obj-2", numinlets=1, numoutlets=5, outlettype=[""] * 5,
                  fontface=0, fontname="<Monospaced>", fontsize=12.0, patching_rect=[20.0, 60.0, 760.0, 480.0])]
    boxes += [dict(maxclass="newobj", text="out %d" % (k + 1), id="obj-%d" % (k + 3), numinlets=1, numoutlets=0,
                   patching_rect=[20.0 + 150 * k, 560.0, 37.0, 22.0]) for k in range(5)]
    lines = [("obj-1", 0, "obj-2")] + [("obj-2", k, "obj-%d" % (k + 3)) for k in range(5)]
    return dict(fileversion=1, appversion=top["appversion"], classnamespace="dsp.gen", rect=[100.0, 100.0, 820.0, 640.0],
                boxes=[dict(box=b) for b in boxes],
                lines=[dict(patchline=dict(source=[a, k], destination=[b, 0])) for a, k, b in lines])


for entry in top["boxes"]:
    box = entry["box"]
    if box.get("text") == "string_engine":
        box.update(maxclass="newobj", text="gen~", numinlets=1, numoutlets=5, outlettype=["signal"] * 5,
                   patcher=gen_patcher(engine.codebox()))
        break
else:
    raise RuntimeError("engine box not found")
# Max draws the first box of the file in front: boxes were placed from back to front
top["boxes"].reverse()
save_amxd(data, DEVICE, device_type="instrument")
print("built", HERE / DEVICE, "%d px wide" % DEVICE_WIDTH)
