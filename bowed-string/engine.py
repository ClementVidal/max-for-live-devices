"""The sound engine: the tables of the three instruments, and engine.genexpr expanded into plain GenExpr.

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

# The instruments, in the order of the device's menu. Strings from the lowest: OPEN note, ZT impedance (kg/s),
# TEN tension (N), INH inharmonicity of the open string (partial n at n f0 sqrt(1 + INH n^2)), EI bending stiffness
# (N m^2), LF LB LA three loss coefficients. Sources in measurements/README.md.
#   cello: Mansour, Woodhouse and Scavone 2016, part 1, table I
#   violin, double bass: impedance and tension from Guettler. INH is a choice, as the published values (up to 10 times
#   higher) and the recorded plucked notes (PINH, below) disagree; LF LB LA are close to those of the cello's upper strings
STRINGS = dict(
    violin=dict(OPEN=[55, 62, 69, 76], ZT=[.335, .246, .192, .186], TEN=[43, 47, 55, 80], INH=[5e-5, 6e-5, 5e-5, 3e-5],
                LF=[20e-5] * 4, LB=[13e-2] * 4, LA=[.07] * 4),
    cello=dict(OPEN=[36, 43, 50, 57], ZT=[1.46, 1.00, 0.67, 0.56], TEN=[131.5, 135.5, 135.9, 171],
               EI=[6.20e-4, 1.88e-4, 2.48e-4, 3.26e-4], INH=[97.8e-6, 28.7e-6, 37.9e-6, 39.5e-6],
               LF=[12e-5, 20e-5, 23e-5, 22e-5], LB=[4.7e-2, 13e-2, 12.5e-2, 11.4e-2], LA=[.07, .04, .11, .12]),
    bass=dict(OPEN=[28, 33, 38, 43], ZT=[3.557, 2.584, 1.874, 1.374], TEN=[311, 301, 292, 286], INH=[8e-5, 5e-5, 2.5e-5, 1.4e-5],
              LF=[20e-5] * 4, LB=[13e-2] * 4, LA=[.07] * 4))
# LO HI: lowest and highest note; STEP: semitones between strings; LEN: length of the strings (m); HAIR: impedance of
# the bow hair (kg/s; Mansour's thesis); GAIN: level
# AIR: a lowpass between the bridge and the body (Hz, at a medium loudness), as 62 resonances cannot fall as fast as real
#   bodies do in the treble; AIRG: how much it opens when louder
# The bow, set so that every note speaks in tune (test/test_range.py):
#   HILO: the note from which it gets lighter (HIGH)
#   LOWF LOWB LOWV: on the lowest string, its force against the others, how much further from the bridge it goes (share
#     of the string), and how much faster
#   TUNEH TUNEL: semitones added to the highest and to the lowest notes, which it pulls off; SAG: the same on the
#     notes just above the lowest string, when loud
# The pluck, set on recorded notes (measurements/README.md, "The pluck"):
#   PF: strongest force of the finger (N); PT: time the string takes to slip off it (s), times PTV for the strongest
#     strike; PD: how far from the bridge it is (m)
#   TILT: share of the pull that is up and down; CU: how much the bridge feels that direction, 1 being as much as the
#     other; APART: how much longer the string is in that direction
#   PINH: inharmonicity of a plucked string; POFF: more losses when the left hand lets go, in dB a second
#   PLO PHI: losses across, in dB a second, at the bottom and, added to it, above PFH Hz; QLO QHI: the same up and down;
#     times (pitch / pitch of the open string) to the power PEXP
#   PSOFT: a second lowpass on the finger's force (Hz). Both lowpasses are 2^PUP faster an octave higher
#   KN: strength of the knock on the body; KF KH: its lowpass and highpass (Hz); KD: time it takes to fall (s)
INSTRUMENTS = dict(
    violin=dict(LO=55, HI=100, STEP=7, LEN=.328, HAIR=7.9, HILO=82, LOWF=1, LOWB=0, LOWV=0, SAG=0, TUNEH=.12, TUNEL=0, GAIN=3.4,
                AIR=6000, AIRG=1.6,
                PF=1.4, PT=1.2e-4, PTV=.58, PD=.075, CU=.25, TILT=.39, APART=.002, PINH=1.7e-5, POFF=300, PUP=1, PEXP=.32,
                PLO=48, PHI=710, PFH=2800, QLO=7.2, QHI=360, PSOFT=1300, KN=.11, KF=630, KH=130, KD=.013),
    cello=dict(LO=36, HI=91, STEP=7, LEN=.69, HAIR=10, HILO=72, LOWF=1, LOWB=0, LOWV=0, SAG=0, TUNEH=0, TUNEL=0, GAIN=1.5,
               AIR=3000, AIRG=1.6,
               PF=3.5, PT=4.1e-4, PTV=.27, PD=.18, CU=.35, TILT=.52, APART=.002, PINH=1e-5, POFF=300, PUP=.15, PEXP=.83,
               PLO=38, PHI=177, PFH=3000, QLO=6.3, QHI=100, PSOFT=700, KN=1, KF=1900, KH=120, KD=.04),
    bass=dict(LO=28, HI=79, STEP=5, LEN=1.06, HAIR=28, HILO=60, LOWF=.3, LOWB=.06, LOWV=1.2, SAG=1, TUNEH=0, TUNEL=-.12, GAIN=.46,
              AIR=2400, AIRG=.4,
              PF=12, PT=3.6e-3, PTV=.68, PD=.22, CU=.25, TILT=1.9, APART=.002, PINH=9e-6, POFF=300, PUP=.4, PEXP=.45,
              PLO=30, PHI=200, PFH=1600, QLO=13, QHI=60, PSOFT=360, KN=2.6, KF=440, KH=200, KD=.036))
for _k, _s in STRINGS.items():
    _i = INSTRUMENTS[_k]
    _s["FOPEN"] = [440 * 2 ** ((n - 69) / 12) for n in _s["OPEN"]]
    _s.setdefault("EI", [b * t * _i["LEN"] ** 2 / np.pi ** 2 for b, t in zip(_s["INH"], _s["TEN"])])
    _s["YS"] = [.5 / z + .5 / (2.6 * z) + .5 / _i["HAIR"] for z in _s["ZT"]]    # give of the string, its torsion, the bow hair
    _s["HZ"] = [.5 / z for z in _s["ZT"]]
    _s["HZT"] = [.5 / (2.6 * z) for z in _s["ZT"]]
TYPES = {k: sum((s[k] for s in STRINGS.values()), []) for k in STRINGS["cello"]}     # the 12 strings one after the other

# Bridge: main modes of the measured admittance: frequency, Q, peak in m/s/N. Cello: Mansour 2016, figure 4a. Violin:
# Maestre 2013. Double bass: up to 200 Hz from the recorded plucked notes, above from Askenfelt 1982, set to the same level
BRIDGE = dict(
    violin=dict(
        BF=[108, 141, 159, 181, 278, 430, 498, 566, 871, 1027, 1116, 1536, 1660, 2138, 2499, 3540],
        BQ=[13, 47, 120, 118, 26, 37, 16, 31, 5, 27, 49, 28, 50, 5, 19, 4],
        BY=[0.0126, 0.0050, 0.0001, 0.0004, 0.0234, 0.0974, 0.1298, 0.0642, 0.0177, 0.0750, 0.0742, 0.0813, 0.0243, 0.1289, 0.0564, 0.0328]),
    cello=dict(
        BF=[97, 160, 190, 201, 315, 385, 430, 545, 690, 770, 850, 980, 1100, 1750, 2150, 2700],
        BQ=[40, 35, 38, 38, 35, 35, 40, 35, 35, 35, 35, 40, 40, 14, 8, 6],
        BY=[.02, .025, .10, .045, .045, .045, .10, .05, .028, .033, .042, .08, .07, .022, .028, .014]),
    bass=dict(
        BF=[60.6, 103, 120, 141, 166, 190, 213, 290, 338, 382, 419, 459, 536, 740, 1086, 1500],
        BQ=[11, 5, 40, 30, 8, 12, 6, 24, 12, 22, 12, 37, 6, 8, 8, 6],
        BY=[.0194, .0192, .012, .004, .004, .0038, .0045, .0213, .0077, .009, .009, .007, .0165, .006, .004, .004]))

# Body: frequency, Q, gain (dB), sign, of 62 resonances. Below 3.8 kHz (violin), 2.25 kHz (cello), 1.75 kHz (double bass) fitted
# to recorded notes, bowed and plucked; above, drawn at random and set on all that sounds in the treble: see measurements/README.md
BODY = dict(violin=[
        (209.2, 15.2, -16.8, -1), (223.2, 16.1, -15.6, 1), (237.0, 17.3, -15.3, -1), (251.6, 18.6, -9.9, -1),
        (272.2, 19.2, -1.4, 1), (285.5, 20.4, -1.1, -1), (298.9, 20.7, -5.5, -1), (325.3, 21.1, -8.5, 1),
        (346.1, 21.3, -3.4, -1), (369.8, 22.2, -7.1, 1), (397.8, 23.4, -0.2, 1), (422.9, 23.4, -0.7, 1),
        (442.6, 23.0, 8.2, -1), (473.2, 26.7, 1.7, 1), (509.0, 26.6, -5.2, 1), (554.1, 27.1, -7.3, 1),
        (593.3, 30.1, 1.3, 1), (622.3, 28.6, -6.5, 1), (678.6, 26.8, -9.7, 1), (716.1, 26.6, -5.8, 1),
        (750.1, 26.5, -3.1, 1), (825.7, 26.2, 1.3, -1), (841.4, 25.9, 2.0, -1), (910.2, 26.4, -1.9, 1),
        (969.3, 30.0, 1.9, 1), (1028.9, 27.2, -2.9, 1), (1095.9, 26.4, -3.3, 1), (1186.6, 32.1, -0.1, -1),
        (1291.4, 27.1, -10.6, -1), (1357.7, 26.8, -2.8, -1), (1429.5, 26.5, -4.8, -1), (1535.9, 26.5, -1.9, -1),
        (1567.3, 23.2, 8.0, 1), (1750.7, 26.6, 0.1, 1), (1924.5, 27.2, 3.7, 1), (1934.0, 25.4, 1.8, -1),
        (2158.8, 25.9, 4.9, -1), (2325.0, 28.4, 10.9, -1), (2421.7, 26.2, 6.1, -1), (2527.4, 26.1, 8.8, 1),
        (2674.1, 28.6, 8.2, -1), (2848.0, 26.6, 5.9, -1), (3129.3, 25.6, 5.0, -1), (3246.6, 26.4, -1.4, 1),
        (3591.6, 26.8, 7.3, 1), (3991.8, 41.7, 8.3, -1), (4412.5, 38.3, -4.7, -1), (4728.7, 46.0, 12.2, -1),
        (4899.1, 31.2, -9.5, 1), (5332.1, 30.4, -9.7, -1), (6035.6, 38.1, -17.3, 1), (6098.6, 28.7, -17.1, 1),
        (7036.5, 28.5, 5.2, 1), (7598.7, 36.3, -9.8, -1), (8011.1, 35.4, -5.4, -1), (8555.8, 44.3, -0.6, -1),
        (9239.1, 38.4, -7.5, 1), (9977.8, 36.3, -4.1, -1), (10958.5, 35.9, -1.4, 1), (11912.3, 31.7, -3.9, -1),
        (12938.4, 28.2, -7.0, -1), (14494.9, 30.9, 1.1, 1),
    ], cello=[
        (74.6, 14.6, -27.9, 1), (84.7, 15.2, -19.3, 1), (89.8, 15.6, -13.7, 1), (96.7, 16.0, -15.2, -1),
        (102.4, 16.6, -14.9, -1), (109.8, 17.3, -16.8, -1), (118.4, 17.8, -14.3, -1), (131.5, 18.3, -16.3, 1),
        (141.4, 19.0, -9.9, 1), (159.8, 20.5, -9.1, -1), (169.9, 21.2, -4.8, 1), (183.9, 21.2, -5.2, 1),
        (194.9, 21.9, -5.6, -1), (210.8, 20.8, 2.3, -1), (233.3, 22.9, -9.2, -1), (243.2, 22.2, -4.5, 1),
        (285.4, 23.9, -6.0, -1), (296.7, 23.4, -9.7, -1), (319.0, 23.8, -2.9, 1), (358.5, 24.3, -5.7, -1),
        (374.6, 23.9, -16.8, -1), (420.8, 15.9, 7.8, -1), (434.8, 25.2, 8.3, 1), (480.0, 27.5, -1.2, 1),
        (544.1, 24.4, 0.7, -1), (586.5, 25.1, -2.0, 1), (593.8, 24.8, -6.4, -1), (672.5, 24.9, -5.5, -1),
        (720.2, 23.0, 2.5, -1), (762.6, 24.8, 2.1, -1), (852.6, 25.0, -8.6, 1), (928.7, 27.2, 7.3, 1),
        (997.8, 25.0, 0.4, -1), (1087.2, 23.6, 0.1, -1), (1157.8, 24.8, 0.6, -1), (1233.8, 24.8, -5.3, -1),
        (1353.5, 24.5, -4.8, -1), (1477.1, 25.8, -5.5, 1), (1661.9, 22.0, 6.1, 1), (1756.3, 25.3, 7.2, -1),
        (1820.3, 25.7, 9.8, 1), (2025.7, 28.7, 9.8, -1), (2191.8, 17.6, 6.9, 1), (2308.5, 30.8, 0.2, 1),
        (2555.5, 33.3, 6.8, -1), (2965.1, 36.2, -0.2, 1), (3046.9, 43.8, -8.0, 1), (3532.6, 41.3, 5.0, 1),
        (3946.0, 32.9, -10.8, -1), (4127.8, 44.5, -5.6, 1), (4494.2, 35.5, -8.7, -1), (5065.3, 39.7, -2.1, 1),
        (5800.7, 29.6, -8.6, -1), (6338.9, 29.5, -8.3, 1), (6715.1, 31.0, -9.5, 1), (7615.0, 43.6, -2.2, 1),
        (8596.9, 39.4, -22.9, -1), (9256.1, 42.9, -9.6, -1), (10422.7, 38.7, -8.7, 1), (11879.7, 34.4, -16.8, -1),
        (12743.3, 36.3, -15.0, -1), (13660.2, 37.7, -1.9, 1),
    ], bass=[
        (49.6, 9.0, -9.7, -1), (54.1, 9.0, -6.3, -1), (60.7, 9.0, 4.0, -1), (63.7, 8.7, 3.0, 1),
        (69.5, 8.7, 0.8, 1), (76.2, 8.8, -1.0, 1), (86.4, 8.5, -8.2, 1), (97.1, 8.8, 6.9, 1),
        (98.9, 8.5, 7.0, 1), (110.6, 7.6, 10.6, -1), (123.0, 8.9, 6.9, 1), (128.4, 9.4, 6.3, -1),
        (139.7, 9.8, 0.7, -1), (155.7, 10.8, 3.1, 1), (176.3, 11.4, 3.3, 1), (190.3, 12.4, 6.6, 1),
        (197.0, 13.5, 6.9, -1), (215.6, 13.9, 7.0, -1), (246.1, 15.1, -1.1, 1), (253.4, 16.2, -1.1, -1),
        (291.0, 23.0, 0.8, -1), (308.9, 18.7, -13.2, -1), (334.7, 20.1, 2.3, -1), (376.8, 19.9, 0.3, -1),
        (394.7, 20.0, 6.9, 1), (440.5, 21.1, 7.1, -1), (488.7, 20.4, -4.1, 1), (524.5, 21.2, 1.0, 1),
        (586.7, 20.5, 5.2, -1), (649.0, 23.2, -10.5, -1), (693.9, 24.0, -4.8, -1), (748.6, 23.2, -8.1, 1),
        (811.8, 23.7, 2.6, 1), (930.4, 26.2, 3.8, -1), (1003.8, 25.1, 2.3, 1), (1035.3, 25.9, 3.0, -1),
        (1159.2, 25.3, -4.2, 1), (1236.9, 26.6, -7.4, 1), (1419.7, 20.8, 7.0, 1), (1542.6, 24.9, 0.1, 1),
        (1667.1, 25.1, -1.8, 1), (1897.8, 32.1, 4.0, -1), (2099.4, 43.5, -1.0, 1), (2254.4, 29.0, -0.2, 1),
        (2436.3, 39.4, -2.7, 1), (2632.2, 43.3, -5.4, 1), (3009.2, 31.4, -14.1, -1), (3336.4, 43.9, -1.3, -1),
        (3557.4, 43.4, -20.1, -1), (3935.6, 28.3, 2.0, 1), (4789.6, 39.9, 7.3, -1), (5115.2, 28.1, -10.1, -1),
        (5424.0, 36.1, 0.5, 1), (6120.9, 34.9, -0.3, -1), (7147.1, 31.0, 9.5, 1), (7843.6, 33.0, 3.5, 1),
        (8627.9, 42.0, -0.4, -1), (9117.5, 32.8, 0.8, -1), (10186.1, 30.2, 10.3, 1), (11475.4, 39.8, 4.7, -1),
        (11928.0, 35.1, 3.7, -1), (13865.5, 41.8, 5.8, 1),
    ])

# A player's state (engine.genexpr: @load, @save, @of), with its value before the first note. Times in
# seconds, speeds in m/s, pitches in semitones; the rest from 0 to 1 unless said otherwise.
#   the note     cur: key held (-1: none), chan: its channel, cs: its string, nvel: strike, born: order of
#                arrival, idle: time since it was let go, wake: 1 until its first pass
#   the bow      dir: direction (1 or -1), bowing: 1 while it plays, v1 v2: speed, smoothed twice in tauv,
#                tnote: time since the stroke began, tset: since the bow was set on the string, acc: accent
#                of Bite, swa swt: how much and how long the start is held back, rest: 1 when the finger's
#                pressure is gone but the pad is held, tremt: time to the next tremolo stroke, splen: length
#                of a spiccato stroke
#   the pluck    pzt: time since, pza: strength (N), pzl: time the string takes to slip off the finger,
#                pzs: how sharp the finger is (Bite; 1: as recorded)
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
    pzt=9, pza=0, pzl=.001, pzs=1, tset=9, swa=0, swt=.05, idle=9, vibenv=0, vph=0, np=0, nvw=0, nfw=0, nrw=0,
    ce=.5, cp=.5, cv=.5, seed=1, seen=0, psm=0, bsm=0, blow=0, fv=0, sref=64, rest=0, born=0, wake=0,
    bpos=.1, shape=0, pr=0, vforce=0, vib=0, drift=0)
STATE, TYPE, INST = list(PLAYER), list(TYPES), [k for k in INSTRUMENTS["cello"] if k != "HAIR"]
RESULTS = "bpos shape pr vforce vib drift".split()    # made anew by the player, read by its string

TL = .654           # torsional losses
CONST = dict(
    SOFT=.4, BITE=6., BSPEED=.5, BSHELF=3., LASTSLOT=SLOTS - 1, DL=DL, DLMAX=DL - 4, VC=.742, HMAX=.345, HC=3e-5,
    HSCALE=1024 / .345, TL=TL, TD=(1 - TL) / TL, TR=.867, PLSIZE=4 * len(STATE), STSIZE=12 * len(TYPE), INSIZE=3 * len(INST),
    VT=.2, VS=.7, VP=.25, VA=.5, VL=.25, VK=.6,    # how much two plucks differ, Human at its middle: see the pluck in engine.genexpr
    PLOUD=1.,                                     # the finger is sharper on a stronger pluck
    TONE=9.6, TONEP=14., HIGH=.5, SHORT=.7, LEVEL=.25, KNEE=.6, DIRECT=1.)

DEEP = 40           # resonances of the body that run at half the rate: up to 1.5 kHz (double bass) or 2.5 kHz (violin)


def body(modes):
    """The gains left and right. Two microphones apart hear the same thing at the bottom, where the wavelength is longer
    than the instrument, and less and less so above 300 Hz (measurements/README.md, "Left and right"). The sum of the two is
    the gain in BODY; two resonances in a row lean to opposite sides, so that no part of the range does."""
    rng = np.random.default_rng(27)
    lean = [(u * s, -u * s) for u, s in zip(rng.uniform(.3, 1, (len(modes) + 1) // 2), rng.choice([1, -1], (len(modes) + 1) // 2))]
    t = dict(MF=[], MQ=[], ML=[], MR=[])
    for (f, q, db, sign), u in zip(modes, [v for pair in lean for v in pair]):
        g = sign * 10 ** (db / 20)
        side = np.interp(np.log(f), np.log([250, 1200, 3000]), [.08, .5, .75]) * u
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


def codebox(changes=()):
    """engine.genexpr with its blocks repeated, its @words replaced and its comments taken out. changes: pairs of texts, the
    second put in place of the first (test/test_port.py)."""
    # a table of each instrument side by side: BF of the violin is BF0, of the cello BF1, of the double bass BF2
    beside = lambda t: {"%s%d" % (k, i): v for i, n in enumerate(INSTRUMENTS) for k, v in t[n].items()}
    tables = dict(string=dict(X=[0] * 4), type=TYPES, instrument=dict(X=[0] * 3), bridge=beside(BRIDGE),
                  body=beside({k: body(v) for k, v in BODY.items()}), slot=dict(X=[0] * SLOTS), four=dict(IN=["xa", "xb", "xc", "xd"]))
    tables["deep"] = {k: v[:DEEP] for k, v in tables["body"].items()}
    tables["high"] = {k: v[DEEP:] for k, v in tables["body"].items()}
    start = dict(high=DEEP)                               # $i goes on where "deep" stops
    out: list[str] = []
    block: list[str] = []
    first = 0
    table: dict = {}
    source = (HERE / "engine.genexpr").read_text()
    for old, new in changes:
        assert source.count(old) == 1, old
        source = source.replace(old, new)
    source = re.sub(r"@pick\((\w+)\)", r"(ins < 0.5 ? $\g<1>0 : (ins < 1.5 ? $\g<1>1 : $\g<1>2))", source)
    source = re.sub(r"@ins\((\w+)\)", lambda m: "peek(inst, ins * %d.0 + %d.0)" % (len(INST), INST.index(m[1])), source)
    for line in source.split("\n"):
        s = line.strip()
        if s.startswith("//#each"):
            table, block, first = tables[s.split()[1]], [], start.get(s.split()[1], 0)
        elif s == "//#end":
            for i in range(len(next(iter(table.values())))):
                row = re.sub(r"\$([A-Z]+[0-9]?)", lambda m: table[m[1]][i] if isinstance(table[m[1]][i], str) else number(table[m[1]][i]), "\n".join(block))
                out.append(row.replace("$i", str(first + i)))
            table = {}
        else:
            (block if table else out).append(line)
    text = re.sub(r"//.*", "", "\n".join(out))
    n, m_ = len(STATE), len(TYPE)
    text = text.replace("@initplayers", "\n".join("poke(pl, %s, k * %d.0 + %d.0);" % (number(v), n, i)
                                                  for i, v in enumerate(PLAYER.values())))
    text = re.sub(r"@pokeins (\d);", lambda m: "\n".join("poke(inst, %s, %d.0);" % (number(v[k]), int(m[1]) * len(INST) + j)
                  for v in [list(INSTRUMENTS.values())[int(m[1])]] for j, k in enumerate(INST)), text)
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
                                             and m[1] not in ("LEVEL", "DIRECT", "KNEE", "TONE", "TONEP", "VT", "VS", "VP", "VA", "VL", "VK", "HIGH", "SHORT", "SOFT", "BITE", "BSPEED", "BSHELF") else number(CONST[m[1]])), text)
    # comments and indentation stay in engine.genexpr: the codebox only needs the code
    lines = [x.strip() for x in text.split("\n")]
    return "\n".join(x for x in lines if x) + "\n"


if __name__ == "__main__":
    print(codebox())
