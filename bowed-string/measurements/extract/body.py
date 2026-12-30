"""The bodies of engine.py (BODY): what the recorded notes have that the strings of the engine, alone, do not.

    python bowed-string/measurements/extract/body.py violin|cello|bass      (numpy, scipy, gcc; under two minutes)

Every recorded note, bowed (notes.json) and plucked (pizz.json), is played by the engine without its body. For each
partial, recorded minus played, in dB, is a point on the curve of the body.

In the treble many partials are lost in the noise of the recording. Leaving them out, as this script did up to 2.1, keeps
only the strongest and makes the median partial 10 to 20 dB too loud. A lost partial is a measure too: "at most this much". It counts
as very low in a median, which is right as long as more than half of the partials are heard.

Three steps. All of the range is fitted with 62 resonances, on the median in each 24th of an octave. Those under SPLIT are
kept. Above it no resonance can be told from its neighbours: new ones are drawn at random, with gains that follow the
median by third of octave behind the lowpass of the engine (AIR), and the draw whose peaks and dips are as deep as those of
real instruments is kept. Then the treble is set twice more, on all that sounds in it: high up, the hiss of the bow and a few
strong partials are heard, not the median one. Prints them as engine.py wants them, about 0 dB on average between 200 Hz
and 2.5 kHz.

The strings, the bridge, the finger and the bow of the engine must be right first: the body takes the blame for the rest.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "test"))
import engine_host as host  # noqa: E402
from test_pizz import INSTRUMENTS, SR, STRINGS, played, recorded, string_of  # noqa: E402

N = 62
LOW = dict(violin=190, cello=70, bass=38)                   # nothing to see under the lowest string
SPLIT = dict(violin=3800, cello=2250, bass=1750)            # Hz: fitted resonances below, drawn ones above
TOP = 14500                                                 # the last resonance
THIRDS = np.geomspace(2000, 16000, 10)                      # the bands of "treble" in notes.json
RELIEF = 4.8                                                # dB, spread of the peaks and dips of real bodies in the treble
LOST = -1e3                                                 # stands for "at most the noise"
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
    for k in range(1, 101):
        z, w = f0 * k / df, max(2, int(f0 * .03 * min(k, 8) / df * .6))
        if z * 1.03 * df > SR / 2:
            break
        p.append(s[int(z) - w:int(z) + w + 1].sum())
    p = np.array(p)
    return f0, 10 * np.log10(np.maximum(p, 1e-20) / p[:40].sum()), 20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9)


def missing(ins, modes):
    """All that sounds in each third of octave from 2 to 16 kHz: recorded minus played through this body, dB, loud and medium notes."""
    was, host.engine.BODY[ins] = host.engine.BODY[ins], modes
    exe = host.build("missing_" + ins)
    host.engine.BODY[ins] = was
    notes = [q for d in ("mf", "ff") for q in arco(ins) if q["dyn"] == d][::2]

    def one(q):
        ev = ["0 set " + s for s in ("vibrato 0", "padpress 0", "width 0", "dynamics %g" % DYNAMICS[q["dyn"]], "instrument %d" % INSTRUMENTS.index(ins))]
        y = host.run(exe, "\n".join([*ev, ".1 midi 145 %d 80" % q["midi"], "1.5 end"]) + "\n", SR, seed=q["midi"])[int(.7 * SR):, 0].astype(float)
        s, f = np.abs(np.fft.rfft(y * np.hanning(len(y)))) ** 2, np.fft.rfftfreq(len(y), 1 / SR)
        return q["treble"] - 10 * np.log10([s[(f >= a) & (f < b)].sum() / s[f > q["f0"] * .7].sum() + 1e-14 for a, b in zip(THIRDS[:-1], THIRDS[1:])])
    with ThreadPoolExecutor(4) as pool:
        return np.median(list(pool.map(one, notes)), 0)


def arco(ins):
    """The bowed notes recorded on the string that the engine takes for them, in tune."""
    row = host.engine.INSTRUMENTS[ins]
    return [q for q in json.loads((HERE.parent / "notes.json").read_text())[ins] if row["LO"] <= q["midi"] <= row["HI"]
            and STRINGS[ins].index(q["string"]) == string_of(ins, q["midi"]) and abs(1200 * np.log2(q["f0"] / 440) - 100 * (q["midi"] - 69)) < 60]


def points(ins):
    """(frequency, recorded minus played or LOST), all of them, every note brought to the level that agrees best with the others."""
    row, notes = host.engine.INSTRUMENTS[ins], []
    fc, row["AIR"] = row["AIR"], 1e9        # without the lowpass either: treble() puts it back
    exe = host.build("body_" + ins)
    row["AIR"] = fc
    bow, pizz = arco(ins), recorded(ins)
    with ThreadPoolExecutor(4) as pool:
        a, b = list(pool.map(lambda q: bowed(exe, ins, q), bow)), list(pool.map(lambda q: played(exe, ins, q), pizz))
    for q, (f0, p, _) in zip(bow, a):
        r = np.array(q["partials"], float)      # null: lost
        n = min(len(r), len(p))
        # those after the last one heard are lost too, up to where the notes were measured
        f, d = f0 * np.arange(1, len(p) + 1), np.full(len(p), float(LOST))
        d[:n] = np.where(np.isfinite(r[:n]), r[:n] - p[:n], LOST)
        use = (f < 14000) & ((f < 1500) | (q["dyn"] != "pp"))       # soft notes are lost first
        notes.append((f[use], d[use]))
    for q, (_, lv) in zip(pizz, b):
        n = min(len(q["fs"]), len(lv), 24)      # 6 dB over the noise, as in notes.py
        v = [LOST if x[1] is None or x[1] <= noise + 6 else x[1] - y for x, noise, y in zip(q["levels"][:n], q["noise"], lv[:n, 1])]
        f, d = np.array(q["fs"][:n]), np.array(v)
        use = f < (dict(violin=6500, cello=4500, bass=2600)[ins] if q["dyn"] != "pp" else 1500)     # above, mostly noise
        notes.append((f[use], d[use]))
    e = LOW[ins] * 2 ** (np.arange(0, 6 * np.log2(14000 / LOW[ins]) + 1) / 6)
    where, off = [np.searchsorted(e, f) - 1 for f, _ in notes], np.zeros(len(notes))
    for _ in range(12):
        c = np.full(len(e), np.nan)
        for i in range(len(e) - 1):
            v = np.concatenate([d[w == i] - o for w, (f, d), o in zip(where, notes, off)])
            c[i] = np.median(v) if len(v) > 3 else np.nan
        c[c < LOST / 2] = np.nan
        for k, (w, (f, d)) in enumerate(zip(where, notes)):
            ok = (w >= 0) & (d > LOST / 2) & (f < 2500)
            ok[ok] &= np.isfinite(c[w[ok]])
            off[k] = np.median(d[ok] - c[w[ok]]) if ok.sum() > 1 else np.nan
        notes, where, off = zip(*[(n, w, o) for n, w, o in zip(notes, where, off) if np.isfinite(o)])
        off = np.array(off)
    return np.concatenate([np.c_[f, np.where(d > LOST / 2, d - o, LOST)] for (f, d), o in zip(notes, off)])


def medians(a, lo, per):
    """The curve by cells of 1/per octave: middle, median, number of partials. Stops where half of them are lost."""
    e = lo * 2 ** (np.arange(0, per * np.log2(14000 / lo) + 1) / per)
    cells = [(np.sqrt(u * v), a[(a[:, 0] >= u) & (a[:, 0] < v), 1]) for u, v in zip(e[:-1], e[1:])]
    c = np.array([(m, np.median(v), len(v)) for m, v in cells if len(v) > 3])
    return c[c[:, 1] > LOST / 2]


def response(p, f, n=N):
    f0, q, g = np.exp(p[:n]), np.exp(p[n:2 * n]), p[2 * n:]
    s = 1j * f[:, None]
    b = s * f0 / q
    return ((b / (s * s + b + f0 * f0)) * g).sum(1)


def fit(ins, a, seed, n=N, top=10500):
    (f, h, w), last = medians(a, LOW[ins], 24).T, medians(a, LOW[ins], 3)[-1, 0]
    keep = f < last * 1.12
    f, h, w = f[keep], h[keep], np.minimum(w[keep], 16) ** .5 / 4
    centers = np.geomspace(f[0] * 1.02, top, n)
    c, half, rng = np.log(centers), np.log(centers[1] / centers[0]), np.random.default_rng(seed)
    lq = np.interp(c, np.log(USUAL_Q[ins][0]), np.log(USUAL_Q[ins][1]))
    # above the last point: 8 dB less per octave
    far = np.geomspace(f[-1] * 1.06, 14000, 12)
    ff, ww = np.r_[f, far], np.r_[w, np.full(12, .35)]
    hh = np.r_[h, np.median(h[f > f[-1] / 1.6]) - 8 * np.log2(far / f[-1])]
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


def bank(modes, f):
    """The body in dB."""
    f0, q, db, sign = np.array(modes, float).T
    return 20 * np.log10(np.abs(response(np.r_[np.log(f0), np.log(q), sign * 10 ** (db / 20)], f, len(f0))) + 1e-9)


def air(ins, f, tone):
    """The lowpass before the body, in dB; tone: how loud the note is, 0.2 at a medium loudness."""
    row = host.engine.INSTRUMENTS[ins]
    return -10 * np.log10(1 + (f / row["AIR"] / (1 + tone) ** row["AIRG"]) ** 2)


def relief(modes, lo, hi):
    f = np.geomspace(lo / 1.3, hi * 1.3, 3000)
    v, o = bank(modes, f), np.log2(f)
    r = (v - np.interp(o, o[::20], [np.median(v[np.abs(o - x) < .33]) for x in o[::20]]))[(f >= lo) & (f < hi)]
    return (np.percentile(r, 84) - np.percentile(r, 16)) / 2


def treble(ins, a, low, more, seed):
    """Resonances above SPLIT, added to those under it: how far from the wanted slope (dB), relief, all of them.
    more: what missing() found, added to the wanted slope."""
    c = medians(a, LOW[ins], 3)
    want = lambda f: (np.interp(np.log(f), np.log(c[:, 0]), c[:, 1]) - 8 * np.maximum(0, np.log2(f / c[-1, 0]))
                      + np.interp(np.log(f), np.log(np.sqrt(THIRDS[1:] * THIRDS[:-1])), more) * np.clip(np.log(f / SPLIT[ins] * 1.1) / .2, 0, 1))
    split, top, rng, n = SPLIT[ins], TOP, np.random.default_rng(seed), N - len(low)
    low = [(f, q, db - air(ins, f, 0.), s) for f, q, db, s in low]
    e = np.geomspace(split, top, n + 1)
    f0, q, sign = np.exp(rng.uniform(np.log(e[:-1]), np.log(e[1:]))), 36 * np.exp(rng.uniform(-.25, .25, n)), rng.choice([1, -1], n)
    f, x, y = np.geomspace(150, top * 1.2, 5000), np.geomspace(split * 1.05, top, 26), np.geomspace(300, split / 1.15, 12)
    smooth = lambda m, at: np.array([np.median(v) for u in [bank(m, f) + air(ins, f, .2)] for v in [u[np.abs(np.log2(f / k)) < 1 / 6] for k in at]])
    ref = np.median(smooth(low, y) - want(y))
    db = want(f0) + ref - air(ins, f0, .2)
    both = lambda: low + list(zip(f0, q, db, sign))
    for _ in range(25):
        db = np.maximum(db + .5 * np.interp(np.log(f0), np.log(x), want(x) + ref - smooth(both(), x)), db.max() - 60)
    r = relief(both(), split, split * 2), relief(both(), split * 2, top * .9)
    return np.sqrt(np.mean((smooth(both(), x) - want(x) - ref) ** 2)), r, sorted(both())


def main(ins):
    a = points(ins)
    with ProcessPoolExecutor(4) as pool:
        p = min(pool.map(fit, [ins] * 6, [a] * 6, range(6)), key=lambda r: r[0])[1]
        modes = [(np.exp(p[i]), np.exp(p[N + i]), 20 * np.log10(max(abs(p[2 * N + i]), 1e-4)), np.sign(p[2 * N + i])) for i in np.argsort(p[:N])]
        low = [m for m in modes if m[0] < SPLIT[ins]]
        more = np.zeros(len(THIRDS) - 1)
        for step in range(3):
            slope, peaks, modes = min(pool.map(treble, [ins] * 16, [a] * 16, [low] * 16, [more] * 16, range(16)),
                                      key=lambda r: r[0] + .35 * sum(abs(v - RELIEF) for v in r[1]))
            f = np.geomspace(200, 2500, 400)
            mean = 10 * np.log10(np.mean(10 ** ((bank(modes, f) + air(ins, f, 0.)) / 10)))
            modes = [(f0, q, db - mean, s) for f0, q, db, s in modes]
            left = missing(ins, modes)
            more = more + left
    print("# %d partials, %.0f %% of them lost in the noise; above %d Hz: %.1f dB from the slope, relief %.1f and %.1f dB; energy by band, 2 to 16 kHz, %s" % (
        len(a), 100 * np.mean(a[:, 1] < LOST / 2), SPLIT[ins], slope, *peaks,
        " ".join("%+.0f" % v for v in left)))
    rows = ["(%.1f, %.1f, %.1f, %d)" % (f0, q, db, s) for f0, q, db, s in modes]
    print("    %s=[\n%s\n    ]," % (ins, "\n".join("        " + ", ".join(rows[i:i + 4]) + "," for i in range(0, N, 4))))


if __name__ == "__main__":
    main(sys.argv[1])
