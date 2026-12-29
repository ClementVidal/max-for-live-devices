"""pizz.json: how each partial of 790 recorded plucked notes dies away (University of Iowa Musical Instrument Samples).

    fetch.sh first; then, in the same folder: python pizz.py      (numpy)

Each file is a scale on one string. A note is cut where the level jumps; it starts at the first millisecond that reaches a
fifth of its peak. Its partials are looked for at n f0 sqrt(1 + B n^2), and the level of each is read at fixed times
(TIMES), in a window of three periods; "noise" is the same reading halfway between two partials.
"""
import json
import re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from notes import aiff, midi

TIMES = np.array([0, .03, .06, .1, .15, .2, .3, .4, .6, .8, 1., 1.5])


def onsets(x, sr, n):
    """Where the n notes start, roughly: the n + 3 strongest rises of the level, half a second apart at least."""
    h = int(.005 * sr)
    lv = 10 * np.log10(np.maximum(1e-12, (x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)))
    rise = np.array([lv[i:i + 6].max() - (np.median(lv[i - 12:i]) if i > 12 else lv[:max(1, i)].min()) for i in range(len(lv))])
    top = np.array([lv[i:i + 30].max() for i in range(len(lv))])
    s, out = np.where(top > np.percentile(top, 90) - 26, rise, 0), []
    while len(out) < n + 3 and s.max() >= 9:
        k = int(np.argmax(s))
        out.append(k * h)
        s[max(0, k - 100):k + 100] = 0
    return sorted(out)


def which_note(y, sr, lo, hi):
    """The note of the scale whose partials stand out most from what lies halfway between them."""
    nf = 1 << int(np.ceil(np.log2(len(y) * 4)))
    s, df, best = np.abs(np.fft.rfft(y * np.hanning(len(y)), nf)) ** 2, sr / nf, (-1e9, 0)
    for n in range(lo - 1, hi + 2):
        for c in np.arange(-45, 50, 10.):
            f = 440 * 2 ** ((n - 69 + c / 100) / 12)
            w = max(1, int(f * .02 / df))
            peak = lambda q: np.log(1e-13 + s[max(0, int(round(f * q / df)) - w):int(round(f * q / df)) + w + 1].max())
            v = np.mean([peak(q) for q in range(1, 9) if f * q < sr / 2.2]) - np.mean([peak(q + .5) for q in range(1, 8) if f * (q + .5) < sr / 2.2])
            best = max(best, (v, n))
    return best


def partials(y, sr, f0):
    """f0, B and the partials n f0 sqrt(1 + B n^2): the pair that gathers the most energy, then the peak near each."""
    nf = 1 << int(np.ceil(np.log2(len(y) * 3)))
    s, df = np.abs(np.fft.rfft(y * np.hanning(len(y)), nf)), sr / nf
    w = max(1, int(1.2 * sr / len(y) / df))
    m = np.lib.stride_tricks.sliding_window_view(np.pad(np.maximum(s, 1e-9), w, constant_values=1e-9), 2 * w + 1).max(1)
    m, n, best = np.maximum(np.log(m / np.median(m)), 0), np.arange(1, 41), (-1, 0, 0)
    for b in np.concatenate([[0], np.geomspace(2e-6, 4e-3, 60)]):
        for c in np.arange(-45, 46, 3):
            f = f0 * 2 ** (c / 1200)
            g = n * f * np.sqrt((1 + b * n * n) / (1 + b))
            best = max(best, (m[np.round(g[g < min(6000, sr * .45)] / df).astype(int)].sum(), f, b))
    _, f, b = best
    g, out = n * f * np.sqrt((1 + b * n * n) / (1 + b)), []
    for q in g[g < min(9000, sr * .45)]:
        k = int(round(q / df))
        a = max(1, k - 2 * w)
        out.append((a + int(np.argmax(s[a:k + 2 * w + 1]))) * df)
    return f, b, np.array(out)


def levels(x, sr, fs, f0, on):
    w = int(3 * sr / f0)
    h = np.hanning(w)
    e = 2 * h / h.sum() * np.exp(-2j * np.pi * np.outer(fs, np.arange(w)) / sr)
    out = np.full((len(fs), len(TIMES)), np.nan)
    for i, t in enumerate(TIMES):
        s = x[on + int(t * sr):on + int(t * sr) + w]
        if len(s) == w:
            out[:, i] = 20 * np.log10(np.abs(e @ s) + 1e-7)
    return out


def one(path):
    string, dyn = re.search(r"\.sul([A-G])", path)[1], re.search(r"\.(pp|mf|ff)\.", path)[1]
    g = re.search(r"\.([A-G]b?\d)([A-G]b?\d)?\.(?:stereo\.)?aiff?$", path)
    if not g:
        return []
    lo, (x, sr) = midi(g[1]), aiff(path)
    hi, x = midi(g[2]) if g[2] else lo, x - x.mean()
    if sr > 50000:      # 96 kHz files: down to 48
        k = int(round(sr / 48000))
        s = np.fft.rfft(x)
        s[int(len(s) / k * .98):] = 0
        x, sr = np.fft.irfft(s, len(x))[::k], sr / k
    starts, out, ms = onsets(x, sr, hi - lo + 1), [], int(.001 * sr)
    for i, o in enumerate(starts):
        end, a = starts[i + 1] - int(.03 * sr) if i + 1 < len(starts) else len(x), max(0, o - int(.03 * sr))
        z = np.abs(x[a:o + int(.08 * sr)])
        z = z[:len(z) // ms * ms].reshape(-1, ms).max(1)
        on = a + int(np.argmax(z > .2 * z.max())) * ms
        y = x[on + int((.06 if hi < 60 else .015) * sr):min(end, on + int((1.2 if hi < 60 else .5) * sr))]
        if len(y) < .08 * sr:
            continue
        clear, n = which_note(y, sr, lo, hi)
        if clear < .8 or not lo <= n <= hi:
            continue
        f0, b, fs = partials(y, sr, 440 * 2 ** ((n - 69) / 12))
        lv, noise = levels(x[:end], sr, fs, f0, on), np.nanmedian(levels(x[:end], sr, fs + f0 / 2, f0, on), 1)
        above = [k for k in range(len(fs)) if np.nanmax(lv[k, :2]) > noise[k] + 6]
        k = min(24, above[-1] + 1 if above else 0)
        out.append(dict(string=string, dyn=dyn, midi=n, f0=round(float(f0), 2), B=float("%.3g" % b),
                        level=round(float(20 * np.log10(np.sqrt((x[on:on + int(.3 * sr)] ** 2).mean()))), 1),
                        fs=[round(q) if q > 300 else round(q, 1) for q in fs[:k]], noise=[round(q) for q in noise[:k]],
                        levels=[[None if np.isnan(v) else round(v) for v in row] for row in lv[:k]]))
    # the file is a scale going up: keep the longest rising run
    best = []
    for i, q in enumerate(out):
        c = max((best[j] for j in range(i) if out[j]["midi"] < q["midi"]), key=len, default=[])
        best.append(c + [i])
    return [out[i] for i in max(best, key=len, default=[])]


if __name__ == "__main__":
    rows = ['{"times": %s' % json.dumps(TIMES.tolist())]
    for ins in ("violin", "cello", "bass"):
        with ProcessPoolExecutor(4) as pool:
            notes = sorted(sum(pool.map(one, sorted(map(str, Path("pizz/" + ins).glob("*.aif*")))), []), key=lambda q: (q["midi"], q["dyn"], q["string"]))
        print(ins, len(notes), "notes")
        rows.append('"%s": [\n%s\n]' % (ins, ",\n".join(json.dumps(q, separators=(",", ":")) for q in notes)))
    Path("pizz.json").write_text(",\n".join(rows) + "}\n")
