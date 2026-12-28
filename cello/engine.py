"""The sound engine: the tables of the cello, and engine.genexpr expanded into plain GenExpr.

    codebox()  -> the text of the gen~ codebox

Start with the header of engine.genexpr: how the engine works, what makes it light, how to read it.

Template: `//#each <table>` ... `//#end` repeats its block for every row of a table, with $i the
row number and $NAME the row's value; @NAME@ is a constant; `@weights` and `@read` read a
delay line between samples. The repetition is unrolled (no loop at run time): values stay in registers
instead of tables, which is what keeps the device light.
"""
import re
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SLOTS = 64          # ring of MIDI messages
DL = 4096           # longest string, in samples

# Measured cello strings, C2 G2 D3 A3 (Mansour, Woodhouse and Scavone 2016, part 1, table I):
# impedance, tension, bending stiffness, inharmonicity, and three loss coefficients
STRINGS = dict(
    OPEN=[36, 43, 50, 57], ZT=[1.46, 1.00, 0.67, 0.56], TEN=[131.5, 135.5, 135.9, 171],
    EI=[6.20e-4, 1.88e-4, 2.48e-4, 3.26e-4], INH=[97.8e-6, 28.7e-6, 37.9e-6, 39.5e-6],
    LF=[12e-5, 20e-5, 23e-5, 22e-5], LB=[4.7e-2, 13e-2, 12.5e-2, 11.4e-2], LA=[.07, .04, .11, .12])
Z = STRINGS["ZT"]
STRINGS["FOPEN"] = [440 * 2 ** ((n - 69) / 12) for n in STRINGS["OPEN"]]
STRINGS["YS"] = [.5 / z + .5 / (2.6 * z) + .05 for z in Z]   # give of the string, its torsion, the bow hair
STRINGS["HZ"] = [.5 / z for z in Z]
STRINGS["HZT"] = [.5 / (2.6 * z) for z in Z]

# Bridge: main modes of the measured admittance of a cello (same paper, figure 4a, read off the
# plot): frequency, Q, peak in m/s/N
BRIDGE = dict(
    BF=[97, 160, 190, 201, 315, 385, 430, 545, 690, 770, 850, 980, 1100, 1750, 2150, 2700],
    BQ=[40, 35, 38, 38, 35, 35, 40, 35, 35, 35, 35, 40, 40, 14, 8, 6],
    BY=[.02, .025, .10, .045, .045, .045, .10, .05, .028, .033, .042, .08, .07, .022, .028, .014])

# Body: frequency, Q, gain (dB), sign. See prototype/README.md for where they come from.
BODY_MODES = [
    (97.0, 30.0, -3.9, -1), (128.0, 20.0, 9.3, 1), (160.0, 30.0, -3.3, 1),
    (190.0, 32.0, 2.9, 1), (201.0, 32.0, 19.6, -1), (231.0, 24.0, 2.2, 1),
    (268.0, 26.0, 9.6, 1), (315.0, 32.0, 1.3, 1), (350.0, 28.0, -3.6, -1),
    (385.0, 32.0, 1.8, -1), (430.0, 36.0, 1.5, 1), (480.0, 30.0, -3.1, -1),
    (545.0, 32.0, 0.7, -1), (600.0, 30.0, -7.3, 1), (645.0, 30.0, -6.5, -1),
    (690.0, 32.0, -1.3, 1), (730.0, 30.0, -6.7, 1), (770.0, 32.0, -2.4, -1),
    (810.0, 30.0, 0.8, -1), (850.0, 32.0, 3.9, -1), (910.0, 30.0, -4.0, -1),
    (980.0, 36.0, -5.3, -1), (1040.0, 30.0, -7.7, -1), (1100.0, 36.0, -4.8, 1),
    (1186.7, 24.7, 2.5, 1), (1278.8, 20.5, -4.5, -1), (1364.4, 32.2, -1.8, 1),
    (1427.9, 19.5, -8.9, -1), (1500.5, 30.4, -1.7, 1), (1598.1, 20.9, -8.4, 1),
    (1691.9, 30.1, -10.9, 1), (1790.3, 29.2, -2.8, 1), (1942.8, 29.7, -0.2, -1),
    (2052.8, 20.8, 2.0, -1), (2164.4, 26.3, -4.5, -1), (2340.6, 30.5, -9.7, -1),
    (2464.6, 32.8, 5.6, 1), (2613.8, 28.6, 4.8, -1), (2725.0, 18.6, 2.0, 1),
    (2853.6, 31.4, -0.2, -1), (3056.0, 30.5, -15.5, -1), (3267.4, 23.0, -5.3, 1),
    (3472.6, 25.8, -10.3, 1), (3750.3, 23.0, -9.9, -1), (4055.8, 25.5, -14.3, 1),
    (4373.5, 23.4, -20.6, -1), (4686.4, 20.7, -21.8, 1), (4982.3, 18.7, -22.9, 1),
    (5192.5, 15.8, -23.7, 1), (5566.5, 22.0, -19.2, -1), (6021.4, 27.4, -23.2, 1),
    (6360.4, 29.2, -20.8, -1), (6783.8, 25.9, -28.2, -1), (7173.2, 17.4, -18.6, 1),
    (7501.1, 17.0, -24.8, -1), (8004.8, 15.9, -26.3, -1), (8310.5, 26.0, -23.5, 1),
    (8660.6, 20.5, -23.9, 1), (9192.6, 22.7, -28.4, -1), (9764.4, 26.9, -27.3, 1),
    (10491.1, 21.6, -30.7, -1), (11202.6, 20.5, -31.8, -1),
]

# A player's state (engine.genexpr: @load, @save, @of), with its value before the first note. Times in
# seconds, speeds in m/s, pitches in semitones; the rest from 0 to 1 unless said otherwise.
#   the note     cur: key held (-1: none), chan: its channel, cs: its string, nvel: strike, born: order of
#                arrival, idle: time since it was let go, wake: 1 until its first pass
#   the bow      dir: direction (1 or -1), bowing: 1 while it plays, v1 v2: speed, smoothed twice in tauv,
#                tnote: time since the stroke began, tset: since the bow was set on the string, acc: accent
#                of Bite, swa swt: how much and how long the start is held back, rest: 1 when the finger's
#                pressure is gone but the pad is held, tremt: time to the next tremolo stroke, splen: length
#                of a spiccato stroke
#   the pluck    pzt: time since, pza: strength, pzs: string
#   the pad      seed: share of the strike that still stands for the pressure, seen: 1 when a pressure has
#                come, psm: pressure, smoothed, sref: slide where the finger landed (0-127), bsm: bend,
#                smoothed, blow: its slow average, fv: how much the finger rocks around it
#   smoothed     ce: dynamics, cp: position, cv: vibrato
#   vibrato      vibenv: how far it has grown, vph: phase
#   random walks np: pitch, nvw: speed, nfw: force and place, nrw: rate of the vibrato
#   results      bpos: place of the bow on the string, shape: force of a short stroke, pr: force in the
#                playable range, vforce: speed that the force goes with, vib and drift: added to the pitch
PLAYER = dict(
    v1=0, v2=0, tauv=.02, cur=-1, chan=0, cs=3, dir=-1, bowing=0, tnote=9, nvel=.6, acc=0, tremt=0, splen=.15,
    pzt=9, pza=0, pzs=0, tset=9, swa=0, swt=.05, idle=9, vibenv=0, vph=0, np=0, nvw=0, nfw=0, nrw=0,
    ce=.5, cp=.5, cv=.5, seed=1, seen=0, psm=0, bsm=0, blow=0, fv=0, sref=64, rest=0, born=0, wake=0,
    bpos=.1, shape=0, pr=0, vforce=0, vib=0, drift=0)
STATE, TYPE = list(PLAYER), list(STRINGS)
RESULTS = "bpos shape pr vforce vib drift".split()    # made anew by the player, read by its string

TL = .654           # torsional losses
CONST = dict(
    SOFT=.4, BITE=6., BSPEED=.5, BSHELF=3., LASTSLOT=SLOTS - 1, DL=DL, DLMAX=DL - 4, VC=.742, HMAX=.345, HC=3e-5,
    HSCALE=1024 / .345, TL=TL, TD=(1 - TL) / TL, TR=.867, PLSIZE=4 * len(STATE), STSIZE=4 * len(TYPE),
    TONE=1., HIGH=.5, SHORT=.7, LEVEL=.25, KNEE=.6, DIRECT=1.)


def body():
    rng = np.random.default_rng(3)
    t = dict(MF=[], MQ=[], ML=[], MR=[])
    for f, q, db, sign in BODY_MODES:
        g = sign * 10 ** (db / 20)
        # left and right drift apart as the wavelength gets shorter
        side = np.interp(np.log(f), np.log([200, 3000]), [0.08, 0.55]) * rng.uniform(-1, 1)
        for k, v in zip(t, (f, q, g * (1 + side), g * (1 - side))):
            t[k].append(float("%.5g" % v))
    return t


def number(v):
    """A float literal: gen~ reads 1 as a whole number, and 1 / 2 as 0."""
    s = format(float(v), ".10f").rstrip("0")
    s = s + "0" if s.endswith(".") else s
    return s if not s.startswith("-") else "(%s)" % s


# Reading a delay line between samples: cubic interpolation, or linear in the first samples of the line.
# _a .. _d are the weights of four values in a row, _k the delay of the second one. Only the newest of the
# four is read from the line: the other three (_p, _q, _r) were read on the turns before, and are kept
# ([WINDOW] in engine.genexpr). When the delay goes past a whole sample they are no longer the right ones,
# and are read again; engine.genexpr sets _k to 0 to ask for the same at the start of a pass. A delay below 2 is
# read as one of 2 with other weights, since the value before it is not written yet.
#   in the line:   ... _r  _q  _p  newest ...  (written later ->)     delays: _k + 2, _k + 1, _k, _k - 1
# The lines are rings: an index below 0 comes back at the end. No comments inside these texts: they are
# put in after the comments have been taken out.
WEIGHTS = """	knew = floor({d}); dfr = {d} - knew;
	if (knew > 1.5) {{
		dm = dfr - 1.0; dn = dfr - 2.0; dp = dfr + 1.0;
		{i}_a = dfr * dm * dn * (-0.16666666666666666); {i}_b = dp * dn * dm * 0.5; {i}_c = dp * dn * dfr * (-0.5); {i}_d = dfr * dm * dp * 0.16666666666666666;
	}}
	else {{ knew = 2.0; {i}_a = 1.0 - dfr; {i}_b = dfr; {i}_c = 0.0; {i}_d = 0.0; }}
	if (knew != {i}_k) {{
		{i}_k = knew;
		dix1 = wp - {i}_k; dix1 = dix1 < 0.0 ? dix1 + @DL@.0 : dix1; {i}_p = peek({b}, dix1);
		dix2 = dix1 < 0.5 ? @DL@.0 - 1.0 : dix1 - 1.0; {i}_q = peek({b}, dix2);
		dix3 = dix2 < 0.5 ? @DL@.0 - 1.0 : dix2 - 1.0; {i}_r = peek({b}, dix3);
	}}"""
READ = """	dix = wp - {i}_k + 1.0; dix = dix < 0.0 ? dix + @DL@.0 : dix;
	newest = peek({b}, dix);
	{r} = newest * {i}_a + {i}_p * {i}_b + {i}_q * {i}_c + {i}_r * {i}_d;
	{i}_r = {i}_q; {i}_q = {i}_p; {i}_p = newest;"""


def codebox():
    """engine.genexpr with its blocks repeated, its @words replaced and its comments taken out."""
    tables = dict(string=STRINGS, bridge=BRIDGE, body=body(), slot=dict(X=[0] * SLOTS), four=dict(IN=["xa", "xb", "xc", "xd"]))
    out: list[str] = []
    block: list[str] = []
    table: dict = {}
    for line in (HERE / "engine.genexpr").read_text().split("\n"):
        s = line.strip()
        if s.startswith("//#each"):
            table, block = tables[s.split()[1]], []
        elif s == "//#end":
            for i in range(len(next(iter(table.values())))):
                row = re.sub(r"\$([A-Z]+)", lambda m: table[m[1]][i] if isinstance(table[m[1]][i], str) else number(table[m[1]][i]), "\n".join(block))
                out.append(row.replace("$i", str(i)))
            table = {}
        else:
            (block if table else out).append(line)
    text = re.sub(r"//.*", "", "\n".join(out))
    n, m_ = len(STATE), len(TYPE)
    text = text.replace("@initplayers", "\n".join("poke(pl, %s, k * %d.0 + %d.0);" % (number(v), n, i)
                                                  for i, v in enumerate(PLAYER.values())))
    # a player's turn: read what its lines use, write back what they change
    a, b = text.index("@load q;"), text.index("@save q;")
    turn = text[a + 8:b]
    row = lambda v: "q * %d.0 + %d.0" % (n, STATE.index(v))
    uses = [v for v in STATE if v not in RESULTS and re.search(r"\b%s\b" % v, turn)]
    sets = [v for v in STATE if re.search(r"\b%s = " % v, turn)]
    text = (text[:a] + "\n".join("%s = peek(pl, %s);" % (v, row(v)) for v in uses) + turn
            + "\n".join("poke(pl, %s, %s);" % (v, row(v)) for v in sets) + text[b + 8:])
    text = re.sub(r"@put\((\w+), (\w+), ([^;]*)\);",
                  lambda m: "poke(pl, %s, %s * %d.0 + %d.0);" % (m[3], m[2], n, STATE.index(m[1])), text)
    text = re.sub(r"@of\((\w+), ([\w.]+)\)",
                  lambda m: "peek(pl, %s * %d.0 + %d.0)" % (m[2], n, STATE.index(m[1])), text)
    text = re.sub(r"@type\((\w+), (\w+)\)",
                  lambda m: "peek(strt, %s * %d.0 + %d.0)" % (m[2], m_, TYPE.index(m[1])), text)
    text = re.sub(r"@at\((\w+), ([\w.]+)\)", lambda m: "%s * %d.0 + %d.0" % (m[2], m_, TYPE.index(m[1])), text)
    text = re.sub(r"@read (\w+) (\w+) (\w+);",
                  lambda m: READ.format(r=m[1], b=m[2], i=m[3]), text)
    text = re.sub(r"@weights (\w+) (\w+) (\w+);", lambda m: WEIGHTS.format(b=m[1], i=m[2], d=m[3]), text)
    text = re.sub(r"@([A-Z0-9]+)@", lambda m: (str(CONST[m[1]]) if isinstance(CONST[m[1]], int)
                                             and m[1] not in ("LEVEL", "DIRECT", "KNEE", "TONE", "HIGH", "SHORT", "SOFT", "BITE", "BSPEED", "BSHELF") else number(CONST[m[1]])), text)
    # comments and indentation stay in engine.genexpr: the codebox only needs the code
    lines = [x.strip() for x in text.split("\n")]
    return "\n".join(x for x in lines if x) + "\n"


if __name__ == "__main__":
    print(codebox())
