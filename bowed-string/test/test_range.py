"""Every note, at every pressure and slide of the pads: does the string speak, in tune?

    python bowed-string/test/test_range.py [violin|cello|bass] [attack=1 ...]     (needs numpy, gcc)
"""
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from test_pads import STEADY, Pads, db, pitch

NOTES = dict(violin=(55, 58, 62, 65, 69, 72, 76, 79, 82, 85, 88, 91, 94, 97, 100),
             cello=(36, 40, 43, 47, 50, 54, 57, 60, 64, 69, 74, 79, 84, 88, 91),
             bass=(28, 30, 33, 35, 38, 40, 43, 46, 50, 54, 58, 63, 68, 73, 79))
PRESS, SLIDE = (.08, .25, .5, .75, 1.), (4, 64, 124)


EXTRA = []      # e.g. "attack=1" on the command line: the same sweep with a control changed


def one(a):
    n, pr, s = a
    p = Pads(*STEADY, *EXTRA); p.on(.1, n, 70); p.move("press", .13, 1.7, lambda u: pr)
    p.move("slide", .3, .5, lambda u: 64 + (s - 64) * u); p.off(1.7, n)
    x = p.play(1.75)
    # an octave jump or another regime shows as a weak fundamental comb: compare with half the pitch
    y = x[int(.9 * 48000):int(1.7 * 48000), 0]
    spec = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 18)) ** 2
    f0 = 440 * 2 ** ((n - 69) / 12) / 48000 * (1 << 18)
    near = lambda f: spec[max(0, int(f - .04 * f0)):int(f + .04 * f0) + 1].max()
    whole = sum(near(f0 * k) for k in range(1, 9)); half = sum(near(f0 * (k - .5)) for k in range(1, 9))
    odd = sum(near(f0 * k) for k in (1, 3, 5, 7)) / whole
    t = np.arange(.1, 1.6, .01); lv = np.array([db(x, q, q + .02) for q in t])
    onset = t[np.nonzero(lv > lv[-30:].mean() - 6)[0][0]] - .1
    return n, pr, s, 100 * (pitch(x, .9, 1.7, n) - n), 10 * np.log10(half / whole), odd, onset, db(x, .9, 1.7)


def main():
    args = sys.argv[1:]
    name = args.pop(0) if args and args[0] in NOTES else "cello"
    EXTRA.append("0 set instrument %d" % list(NOTES).index(name))
    EXTRA.extend("0 set " + a.replace("=", " ") for a in args)
    with ThreadPoolExecutor(4) as pool:
        r = list(pool.map(one, [(n, p, s) for n in NOTES[name] for p in PRESS for s in SLIDE]))
    bad = [q for q in r if abs(q[3]) > 25 or q[4] > -15 or q[5] < .02]
    late = [q for q in r if q[6] > .15]
    for q in bad:
        print("FAIL note %d pressure %.2f slide %d: %+.0f cents, sub-octave %.0f dB, odd partials %.2f" % q[:6])
    c = [abs(q[3]) for q in r]
    print(name + ": %d of %d notes speak in tune (median error %.0f cents, worst %.0f); %d start later than 150 ms: %s"
          % (len(r) - len(bad), len(r), np.median(c), max(c), len(late), [q[:3] + (round(q[6], 2),) for q in late][:12]))
    print("mean level at each pressure:", " ".join("%.0f" % np.mean([q[7] for q in r if q[1] == p]) for p in PRESS), "dB")
    return len(bad) > .02 * len(r)


if __name__ == "__main__":
    sys.exit(main())
