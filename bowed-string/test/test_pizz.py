"""The plucked strings: do they ring like the recorded ones, in tune, and take every way of playing them?

    python bowed-string/test/test_pizz.py [violin|cello|bass]     (needs numpy, gcc)

Recorded notes: measurements/pizz.json (University of Iowa). Each is played by the engine without its body, and measured
the same way: the level of each partial, at fixed times after the pluck. What a body does to a partial does not change
while it dies, so the way it dies compares strings alone.
"""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import engine_host as host
import numpy as np
import test_pads
from test_pads import STEADY, Pads, check, db, pitch

SR = 48000
INSTRUMENTS = list(host.engine.INSTRUMENTS)
STRINGS = dict(violin="GDAE", cello="CGDA", bass="EADG")
VELOCITY = dict(pp=45, mf=80, ff=115)
RECORDED = json.loads((host.HERE.parent / "measurements" / "pizz.json").read_text())
TIMES = RECORDED["times"]
BANDS = [30, 60, 90, 130, 190, 270, 380, 540, 760, 1080, 1520, 2150, 3000]


def string_of(ins, note):
    row = host.engine.INSTRUMENTS[ins]
    return int(np.clip((note - row["LO"]) // row["STEP"], 0, 3))


def recorded(ins, every=1):
    """The notes recorded on the string that the engine takes for them."""
    row = host.engine.INSTRUMENTS[ins]
    return [q for q in RECORDED[ins] if row["LO"] <= q["midi"] <= row["HI"]
            and STRINGS[ins].index(q["string"]) == string_of(ins, q["midi"])][::every]


def play(exe, ins, note, velocity, seconds=1.7, body=0, sets=(), seed=None):
    ev = ["0 set " + s for s in ("human 0", "bownoise 0", "vibrato 0", "width 0", "instrument %d" % INSTRUMENTS.index(ins),
                                 "articulation 2", "bodymix %g" % body, *sets)]
    ev += [".1 midi 145 %d %d" % (note, velocity), "%f end" % (.1 + seconds)]
    return host.run(exe, "\n".join(ev) + "\n", SR, seed=seed)[:, 0].astype(float)


def partials(y, f0):
    """Frequencies of the partials: n f0 sqrt(1 + B n^2), with the f0 and the B that gather the most energy."""
    nf = 1 << int(np.ceil(np.log2(len(y) * 3)))
    s = np.abs(np.fft.rfft(y * np.hanning(len(y)), nf))
    df = SR / nf
    w = max(1, int(1.2 * SR / len(y) / df))
    wide = np.lib.stride_tricks.sliding_window_view(np.pad(np.maximum(s, 1e-9), w, constant_values=1e-9), 2 * w + 1).max(1)
    wide = np.maximum(np.log(wide / np.median(wide)), 0)
    n = np.arange(1, 25)
    best = -1, 0, 0
    for b in np.concatenate([[0], np.geomspace(2e-6, 4e-3, 60)]):
        for c in np.arange(-45, 46, 3):
            g = n * f0 * 2 ** (c / 1200) * np.sqrt((1 + b * n * n) / (1 + b))
            v = wide[np.round(g[g < 6000] / df).astype(int)].sum()
            if v > best[0]:
                best = v, g[0], b
    _, f, b = best
    g = n * f * np.sqrt((1 + b * n * n) / (1 + b))
    out = []
    for q in g[g < 9000]:
        k = int(round(q / df))
        a = max(1, k - 2 * w)
        out.append((a + int(np.argmax(s[a:k + 2 * w + 1]))) * df)
    return np.array(out)


def levels(x, fs, f0, on):
    """dB of each partial (rows) at TIMES: a window of three periods that starts there."""
    w = int(3 * SR / f0)
    h = np.hanning(w)
    e = 2 * h / h.sum() * np.exp(-2j * np.pi * np.outer(fs, np.arange(w)) / SR)
    s = np.array([x[on + int(t * SR):on + int(t * SR) + w] for t in TIMES if on + int(t * SR) + w <= len(x)])
    return 20 * np.log10(np.abs(e @ s.T) + 1e-7)


def played(exe, ins, q, **kw):
    x = play(exe, ins, q["midi"], VELOCITY[q["dyn"]], **kw)
    on = int(.1 * SR)
    fs = partials(x[on + int(.06 * SR):on + int(1.2 * SR)], 440 * 2 ** ((q["midi"] - 69) / 12))
    return fs, levels(x, fs, fs[0], on)


def decays(notes, sounds, ref=2):
    """By band and time, how far partials have fallen since TIMES[ref]: (recorded, played), medians in dB."""
    rows = [[] for _ in BANDS[:-1]]
    for q, (fs, a) in zip(notes, sounds):
        r = np.array([[np.nan if v is None else v for v in p] for p in q["levels"]], float)
        for k in range(min(len(r), len(a))):
            b = np.searchsorted(BANDS, q["fs"][k]) - 1
            if 0 <= b < len(rows) and r[k, ref] > q["noise"][k] + 12:
                n = a.shape[1]
                under = r[k, :n] < q["noise"][k] + 6       # lost in the noise: counts as lower than all the rest
                rows[b].append((np.where(under, -200, r[k, :n] - r[k, ref]), a[k] - a[k, ref]))
    out = np.full((2, len(rows), len(TIMES)), np.nan)
    for b, row in enumerate(rows):
        for t in range(len(TIMES)):
            v = np.array([(r[t], s[t]) for r, s in row if len(r) > t and np.isfinite(r[t])])
            if len(v) >= 6 and np.median(v[:, 0]) > -150:
                out[:, b, t] = np.median(v, 0)
    return out


def ring(exe, ins):
    notes = recorded(ins, 2)
    with ThreadPoolExecutor(int(os.environ.get("THREADS", 4))) as pool:
        r, s = decays(notes, list(pool.map(lambda q: played(exe, ins, q), notes)))
    gap = np.abs(r - s)[:, 3:9]
    check(ins + ": the partials die like the recorded ones", np.nanmedian(gap) < 2.5 and np.nanpercentile(gap, 90) < 7,
          "%d notes, %d bands and times: median gap %.1f dB, 9 out of 10 under %.1f dB"
          % (len(notes), np.isfinite(gap).sum(), np.nanmedian(gap), np.nanpercentile(gap, 90)))


def pads(ins, *sets):
    return Pads(*STEADY, "0 set instrument %d" % INSTRUMENTS.index(ins), "0 set articulation 2", *sets)


def above(x, a, b, cut=2000):
    y = x[int(a * SR):int(b * SR), 0]
    s = np.fft.rfft(y * np.hanning(len(y)))
    s[:int(cut * len(y) / SR)] = 0
    return 20 * np.log10(np.sqrt((np.fft.irfft(s, len(y)) ** 2).mean()) + 1e-9)


def own(x, a, b, n):
    """dB of the first three partials of note n: an open string that rings along, a fifth or an octave away, does not count."""
    y = x[int(a * SR):int(b * SR), 0]
    s = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 17)) * 4 / len(y)
    f = np.arange(1, 4) * 440 * 2 ** ((n - 69) / 12) * (1 << 17) / SR
    return 10 * np.log10(sum(s[int(k * .985):int(k * 1.015) + 1].max() ** 2 for k in f) + 1e-12)


def ways(exe, ins):
    row = host.engine.INSTRUMENTS[ins]
    lo, hi = row["LO"], row["HI"]
    notes = np.linspace(lo, hi - 12, 12).round().astype(int)

    def one(n):
        p = pads(ins); p.on(.1, n, 90); p.off(1.2, n); x = p.play(1.7)
        return 100 * (pitch(x, .12, .12 + min(.6, 60 / (440 * 2 ** ((n - 69) / 12))), n) - n), db(x, .1, .25), db(x, 1.1, 1.2), db(x, 1.4, 1.5)
    with ThreadPoolExecutor(4) as pool:
        r = np.array(list(pool.map(one, notes)))
    check(ins + ": in tune", np.abs(r[:, 0]).max() < 18, "cents: " + " ".join("%+.0f" % v for v in r[:, 0]))
    check(ins + ": as loud all along the range", np.ptp(r[:, 1]) < 22 and np.abs(np.diff(r[:, 1])).max() < 15, "dB: " + " ".join("%.0f" % v for v in r[:, 1]))

    # not an octave or a fifth of an open string: those ring on by themselves, as on the real thing
    n = lo + 13
    p = pads(ins); p.on(.1, n, 100); a = p.play(1.); p = pads(ins); p.on(.1, n, 100); p.off(.4, n); b = p.play(1.)
    check(ins + ": the finger stops the note", own(b, .6, .7, n) < own(a, .6, .7, n) - 6 and db(b, .6, .7) < db(b, .1, .2) - 30,
          "200 ms after the release: %.0f dB, held: %.0f dB" % (own(b, .6, .7, n), own(a, .6, .7, n)))

    r = []
    for v in (20, 70, 120):
        p = pads(ins); p.on(.1, n, v); x = p.play(.6); r.append((db(x, .1, .3), above(x, .1, .3) - db(x, .1, .3)))
    check(ins + ": a stronger strike is louder and brighter", r[0][0] < r[1][0] - 6 < r[2][0] - 9 and r[0][1] < r[2][1],
          "dB: %.0f %.0f %.0f, share above 2 kHz: %.1f %.1f %.1f" % (*[q[0] for q in r], *[q[1] for q in r]))
    r = []
    for bite in (0, .5, 1):
        p = pads(ins, "0 set attack %g" % bite); p.on(.1, n, 90); x = p.play(.6); r.append(above(x, .1, .2, 1000) - db(x, .1, .2))
    check(ins + ": Bite goes from flesh to nail", r[0] < r[1] - .8 and r[1] < r[2] - 2, "share above 1 kHz: " + " ".join("%.0f dB" % q for q in r))

    # a string that rings loudly, plucked again very softly: the finger silences it, with no click
    p = pads(ins); p.on(.1, n, 120); p.off(.45, n); p.on(.5, n, 1); x = p.play(1.)
    before, during, after = above(x, .45, .5), above(x, .5, .505), db(x, .6, .7) - db(x, .4, .5)
    check(ins + ": plucking a string that rings does not click", during < before + 12 and after < -10,
          "above 2 kHz: %.0f dB, then %.0f; the old note %.0f dB lower" % (before, during, after))

    # with Human, eight plucks of the same note differ, but not in loudness or in pitch to be noticed; without it they are the same
    def eight(human):
        with ThreadPoolExecutor(4) as pool:
            return list(pool.map(lambda k: play(exe, ins, n, 90, .4, 1, ["human %g" % human], seed=k), range(8)))
    r = []
    for human in (0, .5):
        x = [y[:, None] for y in eight(human)]
        r.append((np.std([above(y, .1, .2, 1000) for y in x]), np.std([db(y, .1, .25) for y in x])))
    check(ins + ": with Human no two plucks are alike", r[1][0] > r[0][0] + .4 and r[1][1] < 2.5 and r[0][1] < .5,
          "spread above 1 kHz: %.1f dB, %.1f without; of the level: %.1f dB, %.1f without" % (r[1][0], r[0][0], r[1][1], r[0][1]))

    # the first note out of silence starts like those that follow it, knock included
    p = pads(ins); p.on(.1, n, 100); p.off(.4, n); p.on(1., n, 100); p.off(1.3, n); p.on(4.5, n, 100); x = p.play(5.)
    r = [above(x, t, t + .06, 1000) - db(x, t, t + .06) for t in (.1, 1., 4.5)]
    check(ins + ": the first note starts like the next ones", np.ptp(r) < 4, "share above 1 kHz: " + " ".join("%.1f dB" % q for q in r))

    # as fast as fingers go, on every string at once
    p = pads(ins, "0 set voices 4")
    for k in range(60):
        for j, m in enumerate((lo + 3, lo + 3 + row["STEP"], lo + 3 + 2 * row["STEP"], lo + 3 + 3 * row["STEP"])):
            t = .1 + .07 * k + .003 * j; p.ev.append((t, 0, "%f midi %d %d 127" % (t, 145 + j, m))); p.ev.append((t + .05, 0, "%f midi %d %d 0" % (t + .05, 129 + j, m)))
    x = p.play(6.)
    check(ins + ": chords plucked 14 times a second stay in hand", np.abs(x).max() <= 1 and db(x, 5.8, 6) < -40, "peak %.2f, then %.0f dB" % (np.abs(x).max(), db(x, 5.8, 6)))

    # the bow takes a string that was plucked, and the finger one that was bowed
    p = pads(ins); p.on(.1, n, 100); p.off(.4, n); p.ev.append((.45, 0, ".45 set articulation 0")); p.on(.5, n, 80); p.press(.52, .5); p.off(1.5, n)
    p.ev.append((1.6, 0, "1.6 set articulation 2")); p.on(1.7, n, 100); x = p.play(2.6); r = pitch(x, 1., 1.5, n) - n, pitch(x, 1.75, 2.2, n) - n
    check(ins + ": bow and finger one after the other", max(map(abs, r)) < .15, "cents: %+.0f, %+.0f" % (100 * r[0], 100 * r[1]))


def change():
    """Another instrument while notes ring: no click, nothing stuck, in tune on the new one."""
    p = Pads(*STEADY, "0 set instrument 2", "0 set articulation 2")
    p.on(.1, 45, 110)
    p.ev.append((.4, 0, ".4 set instrument 0")); p.on(.6, 69, 100); p.off(1.2, 69)
    p.ev.append((1.5, 0, "1.5 set instrument 1")); p.on(1.501, 49, 100); x = p.play(2.6)    # this note comes with the change: it waits
    r = pitch(x, .65, .9, 69) - 69, pitch(x, 1.6, 2.1, 49) - 49
    jump = above(x, .4, .43)
    check("changing the instrument", max(map(abs, r)) < .15 and jump < above(x, .1, .13) - 20 and db(x, .55, .6) < -90,
          "cents: %+.0f, %+.0f; above 2 kHz at the change: %.0f dB; left of the old note: %.0f dB" % (100 * r[0], 100 * r[1], jump, db(x, .55, .6)))


def main():
    names = [a for a in sys.argv[1:] if a in INSTRUMENTS] or INSTRUMENTS
    exe = host.build("pizz")
    for ins in names:
        ring(exe, ins)
        ways(exe, ins)
    change()
    return test_pads.failed


if __name__ == "__main__":
    sys.exit(main())
