"""The bodies of engine.py (BODY): what the recorded notes have that the strings of the engine, alone, do not.

    python bowed-string/measurements/extract/body.py violin|cello|bass      (numpy, scipy, gcc)

Every recorded note, bowed (notes.json) and plucked (pizz.json), is played by the engine without its body. For each
partial, recorded minus played, in dB, is a point on the curve of the body. Its median in each 24th of an octave is what
62 resonances are fitted to. Prints them as engine.py wants them, about 0 dB on average between 200 Hz and 2.5 kHz.

The strings, the bridge, the finger and the bow of the engine must be right first: the body takes the blame for the rest.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "test"))
import engine_host as host  # noqa: E402
from test_pizz import INSTRUMENTS, SR, STRINGS, played, recorded, string_of  # noqa: E402

N = 62
LOW = dict(violin=190, cello=70, bass=38)                   # nothing to see under the lowest string
BOWED_TOP = dict(violin=9000, cello=7000, bass=5000)        # above, the bow's own noise
PLUCKED_TOP = dict(violin=6500, cello=4500, bass=2600)      # above, the recording's
DYNAMICS = dict(pp=.2, mf=.5, ff=.85)
LOUD = list(DYNAMICS)
# usual Q: the low modes are broad, as air and wood move a lot (read on the measured bridges), then 20 to 28
USUAL_Q = dict(violin=([190, 280, 600], [14, 20, 26]), cello=([70, 200, 500], [14, 22, 25]), bass=([45, 110, 300, 900], [9, 8, 18, 25]))


def bowed(exe, ins, q):
    """The share of each partial, in dB, measured as notes.py does, and the level."""
    ev = ["0 set " + s for s in ("human 0", "bownoise 0", "vibrato 0", "padpress 0", "width 0", "bodymix 0",
                                 "dynamics %g" % DYNAMICS[q["dyn"]], "instrument %d" % INSTRUMENTS.index(ins))]
    x = host.run(exe, "\n".join([*ev, ".1 midi 145 %d 70" % q["midi"], "1.5 end"]) + "\n", SR)[:, 0].astype(float)
    y = x[int(.8 * SR):]
    nf = 1 << int(np.ceil(np.log2(len(y) * 4)))
    s, df = np.abs(np.fft.rfft(y * np.hanning(len(y)), nf)) ** 2, SR / nf
    f0 = 440 * 2 ** ((q["midi"] - 69) / 12)
    f0 = max((f0 * 2 ** (c / 1200) for c in np.arange(-40, 41, 2.)), key=lambda f: sum(np.log(1e-14 + s[int(round(f * k / df))]) for k in range(1, 7)))
    p = []
    for k in range(1, 41):
        z, w = f0 * k / df, max(2, int(f0 * .03 * min(k, 8) / df * .6))
        if z * 1.03 * df > SR / 2:
            break
        p.append(s[int(z) - w:int(z) + w + 1].sum())
    p = np.array(p)
    return f0, 10 * np.log10(np.maximum(p, 1e-20) / p.sum()), 20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9)


def points(ins):
    """(frequency, recorded minus played, note), all of them, each loudness of each kind brought to the same level."""
    row, exe, sets = host.engine.INSTRUMENTS[ins], host.build("body_" + ins), []
    arco = [q for q in json.loads((HERE.parent / "notes.json").read_text())[ins] if row["LO"] <= q["midi"] <= row["HI"]
            and STRINGS[ins].index(q["string"]) == string_of(ins, q["midi"])]
    pizz = recorded(ins)
    with ThreadPoolExecutor(4) as pool:
        a, b = list(pool.map(lambda q: bowed(exe, ins, q), arco)), list(pool.map(lambda q: played(exe, ins, q), pizz))
    for d in LOUD:
        got = []
        for q, (f0, p, level) in zip(arco, a):
            if q["dyn"] == d and abs(1200 * np.log2(f0 / 440) - 100 * (q["midi"] - 69)) < 30:
                r = np.array(q["partials"])
                floor = max(r.max() - 55, -70 - q["level"])
                got += [(f0 * (k + 1), r[k] + q["level"] - p[k] - level, q["midi"]) for k in range(min(len(r), len(p)))
                        if r[k] > floor and f0 * (k + 1) < BOWED_TOP[ins]]
        sets.append(np.array(got))
        got = []
        for q, (_, lv) in zip(pizz, b):
            last = -1
            for k in range(min(len(q["fs"]), len(lv)) if q["dyn"] == d else 0):
                v = q["levels"][k][1]
                if v is not None and v > q["noise"][k] + 10:
                    if k - last > 3:    # a gap: what stands out after it is noise
                        break
                    last = k
                    if q["fs"][k] < PLUCKED_TOP[ins]:
                        got.append((q["fs"][k], v - lv[k, 1], q["midi"]))
        sets.append(np.array(got))
    sets = [s for s in sets if len(s) > 60]
    grid, off = np.geomspace(max(LOW[ins], 120), 2500, 40), np.zeros(len(sets))
    near = [[np.abs(np.log(s[:, 0] / f)) < .1 for f in grid] for s in sets]
    c = np.array([[np.median(s[m, 1]) if m.sum() > 3 else np.nan for m in ms] for s, ms in zip(sets, near)])
    c = c[:, np.isfinite(c).any(0)]
    for _ in range(6):
        off = np.nanmedian(c - np.nanmean(c - off[:, None], 0), 1)
    return np.concatenate([np.c_[s[:, 0], s[:, 1] - o, s[:, 2]] for s, o in zip(sets, off)])


def response(p, f, n=N):
    f0, q, g = np.exp(p[:n]), np.exp(p[n:2 * n]), p[2 * n:]
    s = 1j * f[:, None]
    b = s * f0 / q
    return ((b / (s * s + b + f0 * f0)) * g).sum(1)


def fit(ins, a, seed, n=N, top=10500):
    lo = LOW[ins]
    e = lo * 2 ** (np.arange(0, 24 * np.log2(9000 / lo) + 1) / 24)
    cells = [(np.sqrt(u * v), a[(a[:, 0] >= u) & (a[:, 0] < v), 1]) for u, v in zip(e[:-1], e[1:])]
    f, h, w = np.array([(m, np.median(v), min(len(v), 16) ** .5 / 4) for m, v in cells if len(v) >= 3]).T
    centers = np.geomspace(f[0] * 1.02, top, n)
    c, half, rng = np.log(centers), np.log(centers[1] / centers[0]), np.random.default_rng(seed)
    lq = np.interp(c, np.log(USUAL_Q[ins][0]), np.log(USUAL_Q[ins][1]))
    # above the last point: 9 dB less per octave
    far = np.geomspace(f[-1] * 1.06, 14000, 12)
    ff, ww = np.r_[f, far], np.r_[w, np.full(12, .35)]
    hh = np.r_[h, np.median(h[f > f[-1] / 1.6]) - 9 * np.log2(far / f[-1])]
    smooth = np.array([10 * np.log10(np.mean(10 ** (hh[np.abs(np.log(ff / x)) < .2] / 10))) for x in ff])
    g0 = 10 ** (np.interp(c, np.log(ff), smooth) / 20) * rng.choice([1, -1], n) * .9
    lg = np.log(np.abs(g0))

    def gap(p):
        return np.r_[(20 * np.log10(np.abs(response(p, ff)) + 1e-6) - hh) * ww, (p[:n] - c) / half * 2, (p[n:2 * n] - lq) * 6,
                     2 * np.tanh((np.log(np.abs(p[2 * n:]) + 1e-9) - lg) / 1.5)]

    def slope(p):
        f0, q, g = np.exp(p[:n]), np.exp(p[n:2 * n]), p[2 * n:]
        s = 1j * ff[:, None]
        b = s * f0 / q
        d = s * s + b + f0 * f0
        r = b / d
        k = (20 / np.log(10) * np.conj((r * g).sum(1)) / np.abs((r * g).sum(1)) ** 2)[:, None]
        dq, df = g * (-b / d + b * b / d ** 2), g * (b / d - b * (b + 2 * f0 * f0) / d ** 2)
        j = np.c_[(k * df).real, (k * dq).real, (k * r).real] * ww[:, None]
        e, i, u = np.zeros((3 * n, 3 * n)), np.arange(n), (np.log(np.abs(g) + 1e-9) - lg) / 1.5
        e[i, i], e[n + i, n + i], e[2 * n + i, 2 * n + i] = 2 / half, 6., 2. / np.cosh(u) ** 2 / 1.5 / g
        return np.r_[j, e]

    p0 = np.r_[c + rng.uniform(-.2, .2, n) * half, lq, g0]
    s = least_squares(gap, p0, jac=slope, x_scale=np.r_[np.full(n, .01), np.full(n, .2), np.abs(g0) + 1e-3], loss="soft_l1", max_nfev=80)
    return s.cost, s.x


def main(ins):
    a = points(ins)
    p = min((fit(ins, a, seed) for seed in range(6)), key=lambda r: r[0])[1]
    odd, even = a[a[:, 2] % 2 == 1], a[a[:, 2] % 2 == 0]
    half = fit(ins, odd, 0)[1]
    error = lambda z, y: np.median(np.abs(z[:, 1] - y))
    print("# %d partials; median error %.1f dB; fitted on every other semitone and tried on the rest: %.1f dB; with no body: %.1f dB" % (
        len(a), error(a, 20 * np.log10(np.abs(response(p, a[:, 0])))), error(even, 20 * np.log10(np.abs(response(half, even[:, 0])))),
        error(even, np.median(even[:, 1]))))
    mean = 10 * np.log10(np.mean(np.abs(response(p, np.geomspace(200, 2500, 400))) ** 2))
    k = np.argsort(p[:N])
    rows = ["(%.1f, %.1f, %.1f, %d)" % (np.exp(p[i]), np.exp(p[N + i]), 20 * np.log10(max(abs(p[2 * N + i]), 1e-4)) - mean, 1 if p[2 * N + i] > 0 else -1) for i in k]
    print("    %s=[\n%s\n    ]," % (ins, "\n".join("        " + ", ".join(rows[i:i + 4]) + "," for i in range(0, N, 4))))


if __name__ == "__main__":
    main(sys.argv[1])
