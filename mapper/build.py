"""Build "Mapper.amxd": up to 16 knobs, each mapped to up to 4 Live parameters.

Run from anywhere:  ../.venv/bin/python build.py
The logic lives in mapper.js (next to the device); this script only builds the patch.
"""
import os
from pathlib import Path

import maxpylang as mp
from maxpylang import load_amxd, save_amxd

HERE = Path(__file__).resolve().parent
os.chdir(HERE)  # maxpylang reads mapper.js from the current folder to size the js object

DEVICE = "Mapper.amxd"
MAX_KNOBS, SLOTS, COLS, PRESETS = 16, 4, 8, 8
DEVICE_WIDTH = 692

patch = mp.MaxPatch()


# Box attributes that clash with MaxObject's own arguments, set on the box after creation.
RAW_ATTRIBS = ("text", "texton")


def place(box, x, y, **attribs):
    raw = {key: attribs.pop(key) for key in RAW_ATTRIBS if key in attribs}
    obj = mp.MaxObject(box, **attribs)
    obj._dict["box"].update(raw)
    return patch.place(obj, starting_pos=[x, y])[0]


def hide_param(obj, visibility=2):
    """0 = automated and stored, 1 = stored only, 2 = hidden (not stored, not automatable)."""
    block = obj._dict["box"].setdefault("saved_attribute_attributes", {}).setdefault("valueof", {})
    block["parameter_invisible"] = visibility


def ui(box, rect, varname=None, **attribs):
    if varname:
        attribs["varname"] = varname
    return place(box, rect[0] + 900, rect[1] + 20, presentation=1, presentation_rect=rect, **attribs)


connections = []

# --- audio pass-through (audio effect) ------------------------------------
plug_in = place("plugin~", 20, 20)
plug_out = place("plugout~", 20, 80)
connections += [(plug_in.outs[0], plug_out.ins[0]), (plug_in.outs[1], plug_out.ins[1])]

# --- logic -----------------------------------------------------------------
mapper = place("js mapper.js", 20, 400, varname="mapper")
this_device = place("live.thisdevice", 20, 340)
connections.append((this_device.outs[0], mapper.ins[0]))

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


def to_mapper(src, prefix, x, y):
    pre = place(f"prepend {prefix}", x, y)
    connections.extend([(src.outs[0], pre.ins[0]), (pre.outs[0], mapper.ins[0])])


# --- header: knob count, presets --------------------------------------------------
count = ui("live.tab", [4, 4, 84, 16], varname="knob_count",
           annotation="Number of knobs shown: 2, 4, 8 or 16. Hidden knobs release their "
                      "targets and keep their mapping for when they are shown again.")
count.parameter("Knob Count", options=["2", "4", "8", "16"], initial=2)
hide_param(count, 1)
to_mapper(count, "count", 20, 300)

PX = 100  # preset row
for p in range(PRESETS):
    b = ui("live.text", [PX + p * 22, 4, 20, 16], varname=f"preset_{p}", mode=1,
           text=str(p + 1), texton=str(p + 1),
           annotation=f"Preset {p + 1}: click to recall the knob values saved here. "
                      "To save the current knob values here, turn Store on, then click. "
                      "Dimmed: empty.")
    b.parameter(f"Preset Button {p + 1}")
    hide_param(b)
    to_mapper(b, f"pbtn {p}", 20 + p * 110, 120)

store = ui("live.text", [PX + PRESETS * 22 + 2, 4, 40, 16], varname="preset_store", mode=1,
           text="Store", texton="Store",
           annotation="Store: turn on, then click a preset button to save the current knob values there.")
store.parameter("Store")
hide_param(store)
to_mapper(store, "store", 900, 120)

preset_param = ui("live.numbox", [PX + PRESETS * 22 + 46, 4, 30, 16], varname="preset_param",
                  annotation="Preset: the current preset (1-8). Automate it or map it to a MIDI "
                             "control to switch presets; empty presets are skipped.")
preset_param.parameter("Preset", 1, PRESETS, initial=1, integer=True, unit="int")
to_mapper(preset_param, "preset", 1010, 120)

# --- knobs -------------------------------------------------------------------
for k in range(MAX_KNOBS):
    row, col = divmod(k, COLS)
    x, y = 4 + col * 48, 26 + row * 70
    dial = ui("live.dial", [x, y, 44, 48], varname=f"knob_{k}",
              annotation=f"Knob {k + 1}: controls the Live parameters mapped to it. "
                         "Click edit below to choose them.")
    dial.parameter(f"Knob {k + 1}", 0, 100, initial=0, unit="percent")
    to_mapper(dial, f"knob {k}", 20 + k * 110, 200)

    edit = ui("live.text", [x, y + 49, 44, 14], varname=f"sel_{k}", mode=1, text="edit", texton="edit",
              annotation=f"Show the targets of knob {k + 1} in the panel on the right. "
                         "The number is how many parameters it controls.")
    edit.parameter(f"Edit {k + 1}")
    hide_param(edit)
    to_mapper(edit, f"sel {k}", 20 + k * 110, 240)

# --- editor for the selected knob ----------------------------------------------
EX = 400
ui("live.line", [EX - 10, 4, 5, 156], orientation=0)
ui("live.comment", [EX, 4, 186, 18], varname="edit_title", text="Knob 1 targets")
ui("live.comment", [EX + 190, 4, 40, 18], text="Min")
ui("live.comment", [EX + 230, 4, 40, 18], text="Max")
for s in range(SLOTS):
    y = 26 + s * 32
    m = ui("live.text", [EX, y, 36, 16], varname=f"slot_map_{s}", mode=1, text="Map", texton="...",
           annotation="Map: turn on, then click any parameter in Live (device knob, rack macro, "
                      "volume, send...). It then follows this knob.")
    m.parameter(f"Map {s + 1}")
    hide_param(m)
    to_mapper(m, f"map {s}", 20 + s * 110, 560)

    ui("live.comment", [EX + 40, y, 146, 16], varname=f"slot_name_{s}", text="empty: click Map")

    lo = ui("live.numbox", [EX + 190, y, 36, 16], varname=f"slot_min_{s}",
            annotation="Min: the target's value when the knob is at 0 %. Min above Max reverses the knob.")
    lo.parameter(f"Min {s + 1}", 0, 100, initial=0, unit="percent")
    hide_param(lo)
    to_mapper(lo, f"rmin {s}", 20 + s * 110, 600)

    hi = ui("live.numbox", [EX + 230, y, 36, 16], varname=f"slot_max_{s}",
            annotation="Max: the target's value when the knob is at 100 %.")
    hi.parameter(f"Max {s + 1}", 0, 100, initial=100, unit="percent")
    hide_param(hi)
    to_mapper(hi, f"rmax {s}", 20 + s * 110, 640)

    c = ui("live.text", [EX + 272, y, 16, 16], varname=f"slot_clear_{s}", mode=0, text="x",
           annotation="Remove this target: the parameter is released and works normally again.")
    c.parameter(f"Clear {s + 1}")
    hide_param(c)
    to_mapper(c, f"clear {s}", 20 + s * 110, 680)

# --- 64 live.remote~ (one per knob x slot) ---------------------------------------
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
# - open in presentation, fixed width;
# - embed mapper.js in the device: the [js mapper.js] box (used above so maxpylang knows its
#   inlets and outlets) becomes [v8 @embed 1] holding the code, as Max 9 saves it. The .amxd
#   is then a single file: no .js next to it, no Freeze needed.
data = load_amxd(DEVICE)
data["patcher"].update(openinpresentation=1, devicewidth=float(DEVICE_WIDTH))
code = (HERE / "mapper.js").read_text()
for entry in data["patcher"]["boxes"]:
    box = entry["box"]
    if str(box.get("text", "")).startswith("js ") and box["text"].endswith("mapper.js"):
        box.update(text="v8 @embed 1", filename="none",
                   saved_object_attributes={"embed": 1, "parameter_enable": 0},
                   textfile={"text": code, "filename": "none", "flags": 1, "embed": 1, "autowatch": 1})
        break
else:
    raise RuntimeError("js mapper.js box not found")
save_amxd(data, DEVICE, device_type="audio_effect")
print("built", HERE / DEVICE)
