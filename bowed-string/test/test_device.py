"""Checks the built Bowed String.amxd: is it the current engine, wired as it should be?

    .venv/bin/python bowed-string/test/test_device.py
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import engine  # noqa: E402
from maxpylang import load_amxd  # noqa: E402

top = load_amxd(str(HERE.parent / "Bowed String.amxd"))["patcher"]
boxes = {b["box"]["id"]: b["box"] for b in top["boxes"]}
cords = [(c["patchline"]["source"], c["patchline"]["destination"]) for c in top["lines"]]
failed = 0


def check(name, ok, text=""):
    global failed
    failed += not ok
    print("%-4s %s %s" % ("ok" if ok else "FAIL", name, text))


def text(b):
    return b.get("text", b["maxclass"])


def by(start):
    return [i for i, b in boxes.items() if text(b).startswith(start)]


def param(b):
    return b.get("saved_attribute_attributes", {}).get("valueof", {})


gen, = by("gen~")
inner = [b["box"] for b in boxes[gen]["patcher"]["boxes"]]
code = [b["code"] for b in inner if b["maxclass"] == "codebox"]
check("one codebox, the current engine", code == [engine.codebox()], "%d characters" % len(code[0]))
check("nothing Push standalone can't run", not [text(b) for b in boxes.values() if re.match(r"(js|v8|jsui|v8ui|node|buffer~|poly~|vst~|jit)", text(b))])
check("an MPE device", top.get("is_mpe") == 1)

# every Live parameter reaches a param of the engine, within its range
ranges = {m[1]: (float(m[2]), float(m[3])) for m in re.finditer(r"Param (\w+)\([-\d.]+, min=([-\d.]+), max=([-\d.]+)\)", code[0])}
params, seen = {i: param(b) for i, b in boxes.items() if param(b).get("parameter_longname")}, set()
for i, p in params.items():
    low, high = p.get("parameter_mmin", 0), p.get("parameter_mmax", 127)
    if p.get("parameter_enum"):
        low, high = 0, len(p["parameter_enum"]) - 1
    at, factor, add = i, 1, 0
    for _ in range(3):
        nxt = [d[0] for s, d in cords if s == [at, 0]]
        if len(nxt) != 1 or nxt[0] == gen:
            break
        at = nxt[0]
        if text(boxes[at]).startswith("* "):
            factor = float(text(boxes[at])[2:])
        if text(boxes[at]).startswith("+ "):
            add = float(text(boxes[at])[2:])
    name = text(boxes[at]).replace("prepend ", "")
    ok = nxt == [gen] and name in ranges and ranges[name][0] <= low * factor + add and high * factor + add <= ranges[name][1] + 1e-9
    seen.add(name)
    if not ok:
        check("parameter " + p["parameter_longname"], False, "%s %s" % (name, ranges.get(name)))
check("each control drives one param of the engine", seen == set(ranges), str(set(ranges) ^ seen or ""))
check("each control explains itself", all(boxes[i].get("annotation") for i in params), "%d controls" % len(params))
UNITS = {5: "%", 3: "Hz", 2: "ms", 4: "dB"}
silent = [p["parameter_longname"] for i, p in params.items() if boxes[i]["maxclass"] == "live.dial" and not all(
    re.search(r"(?<![-\d.])%g %s" % (p.get(k, d), UNITS[p["parameter_unitstyle"]]), boxes[i]["annotation"]) for k, d in (("parameter_mmin", 0), ("parameter_mmax", 127)))]
check("each dial says what its lowest and highest values do", not silent, str(silent or ""))
check("no two controls share a name", len({p["parameter_longname"] for p in params.values()}) == len(params))

menu, = [p for p in params.values() if p["parameter_longname"] == "Instrument"]
check("the menu lists the engine's instruments", [n.split()[-1].lower() for n in menu["parameter_enum"]] == list(engine.INSTRUMENTS), str(menu["parameter_enum"]))

# Push banks: 8 at most each, only names that exist
make = [text(b) for b in boxes.values() if "new 0" in text(b)][0]
banks = [re.findall(r'"[^"]+"|\S+', m)[3:] for m in make.split(",")]
listed = [n.strip('"') for b in banks for n in b if n != "-"]
check("Push banks hold every control once", all(len(b) == 8 for b in banks) and sorted(listed) == sorted(p["parameter_longname"] for p in params.values()))

# MIDI: midiin to the ring of the engine
chain = ["midiin", "midiparse", "route midievent", "expr", "t b i", "counter", "pack", "t l l"]
links = {(s[0], d[0]) for s, d in cords}
check("MIDI reaches the engine", all(any((a, b) in links for a in by(p) for b in by(q)) for p, q in zip(chain, chain[1:])) and (by("sprintf")[0], gen) in links and (by("prepend evwrite")[0], gen) in links)

# every name under a control at the same height in its row, 9 pt, centered on its control
names = [b["presentation_rect"] for b in boxes.values() if b["maxclass"] == "live.comment" and b.get("textjustification") == 1]
heads = [b["presentation_rect"] for b in boxes.values() if b["maxclass"] in ("live.dial", "live.menu") and b["presentation_rect"][0] > 100]
check("the names line up, right under their controls", len({n[1] for n in names}) == 2 and all(
    any(h[1] + h[3] == n[1] and h[0] + h[2] / 2 == n[0] + n[2] / 2 for h in heads) for n in names), "%d names" % len(names))

# layout: nothing overlaps, everything inside
rects = [(text(b)[:20], b["presentation_rect"]) for b in boxes.values() if b.get("presentation") and b["maxclass"] != "panel"]
hits = [(a[0], b[0]) for k, a in enumerate(rects) for b in rects[k + 1:]
        if a[1][0] < b[1][0] + b[1][2] and b[1][0] < a[1][0] + a[1][2] and a[1][1] < b[1][1] + b[1][3] and b[1][1] < a[1][1] + a[1][3]]
check("the layout has no overlaps", not hits, str(hits[:4] or ""))
check("the layout fits", all(r[0] + r[2] <= top["devicewidth"] and r[1] + r[3] <= 165 for _, r in rects), "%d px" % top["devicewidth"])
sys.exit(failed)
