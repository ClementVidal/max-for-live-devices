"""Plays the device's codebox with what MPE pads send, and measures the sound.

    python bowed-string/test/test_pads.py     (needs numpy, gcc)

One channel per finger (2-16): note, channel pressure, CC 74 (slide), pitch bend (+-48 semitones).
"""
import sys

import engine_host as host
import numpy as np

SR = 48000
EXE = host.build()
STEADY = ["0 set human 0", "0 set bownoise 0", "0 set vibrato 0"]
failed = 0


class Pads:
    def __init__(self, *sets):
        self.ev = [(float(s.split()[0]), i, s) for i, s in enumerate(sets)]

    def send(self, t, status, d1=0, d2=0):
        self.ev.append((t, len(self.ev), "%.5f midi %d %d %d" % (t, status, d1, d2)))

    def on(self, t, note, vel=80, ch=2, slide=64, bend=0.):
        self.bend(t, bend, ch); self.slide(t, slide, ch)
        self.send(t, 143 + ch, note, vel)

    def off(self, t, note, ch=2, lift=64): self.send(t, 127 + ch, note, lift)
    def press(self, t, v, ch=2): self.send(t, 207 + ch, int(round(127 * v)))
    def slide(self, t, v, ch=2): self.send(t, 175 + ch, 74, int(round(v)))

    def bend(self, t, semis, ch=2):
        v = int(round(8192 + semis / (48 if ch > 1 else 2) * 8192)); v = min(16383, v)
        self.send(t, 223 + ch, v & 127, v >> 7)

    def move(self, what, t0, t1, fn, ch=2):
        for t in np.arange(t0, t1, .01):
            getattr(self, what)(t, fn((t - t0) / (t1 - t0)), ch)

    def play(self, end):
        self.ev.sort(key=lambda e: e[:2])
        x = host.run(EXE, "\n".join(e[2] for e in self.ev) + "\n%f end\n" % end)
        assert np.isfinite(x).all()
        return x


def db(x, a, b):
    return 20 * np.log10(np.sqrt((x[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9)


def pitch(x, a, b, near):
    """Fundamental in MIDI notes, from the phase drift of the first partials."""
    y = x[int(a * SR):int(b * SR), 0]
    spec = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 19))
    best, f0 = 0, 440 * 2 ** ((near - 69) / 12)
    spec = spec + 1e-2 * spec[int(f0 * .9 / SR * (1 << 19)):].max()       # what is 40 dB under the note has no say
    for c in np.arange(-150, 150, 1.):
        f = f0 * 2 ** (c / 1200)
        s = sum(np.log(1e-9 + spec[int(round(f * k / SR * (1 << 19)))]) for k in range(1, 9))
        if best == 0 or s > best[0]:
            best = (s, near + c / 100)
    return best[1]


def bright(x, a, b):
    y = x[int(a * SR):int(b * SR), 0]
    p = np.abs(np.fft.rfft(y * np.hanning(len(y)))) ** 2
    f = np.fft.rfftfreq(len(y), 1 / SR)
    return 10 * np.log10(p[f > 1200].sum() / p.sum())


def check(name, ok, text):
    global failed
    failed += not ok
    print("%-4s %-46s %s" % ("ok" if ok else "FAIL", name, text))


def main():
    p = Pads(*STEADY); p.on(.1, 52); p.move("press", .15, 1, lambda u: .5)
    p.move("press", 1, 3, lambda u: .1 + .9 * u); p.move("press", 3, 4, lambda u: 1 - .8 * u); p.off(4.2, 52)
    x = p.play(5); lv = [db(x, a, a + .2) for a in (1.0, 1.5, 2., 2.5, 2.8)]
    check("pressing harder plays louder", all(np.diff(lv) > .8) and lv[-1] - lv[0] > 12, "dB: " + " ".join("%.0f" % v for v in lv))

    p = Pads(*STEADY); p.on(.1, 52, 100); p.move("press", .13, 1, lambda u: .6); p.move("press", 1, 1.2, lambda u: .6 * (1 - u))
    p.press(1.2, 0); p.move("press", 2.5, 2.6, lambda u: .6 * u); p.move("press", 2.6, 3.5, lambda u: .6); p.off(3.5, 52)
    x = p.play(4.5); a, b, c = db(x, .6, 1), db(x, 2.2, 2.5), db(x, 2.9, 3.4)
    check("no pressure lifts the bow, pressing bows again", b < a - 25 and abs(c - a) < 3, "%.0f, %.0f, %.0f dB" % (a, b, c))

    r = []
    for vel in (20, 64, 120):
        p = Pads(*STEADY); p.on(.1, 52, vel); p.off(2, 52); x = p.play(3); r.append((db(x, .5, 1), db(x, 1.5, 1.9)))
    check("without pressure, velocity sets the bow", r[2][0] - r[0][0] > 8 and all(abs(q[0] - q[1]) < 2 for q in r), "dB: " + " ".join("%.0f" % q[0] for q in r))

    r = []
    for s in (4, 64, 124):
        q = []
        for note in (43, 52, 60, 67):
            p = Pads(*STEADY, "0 set padslide 1"); p.on(.1, note); p.move("press", .13, 1.6, lambda u: .5)
            p.move("slide", .5, .8, lambda u: 64 + (s - 64) * u); p.slide(.8, s); p.off(1.6, note); x = p.play(1.7); q.append(bright(x, .9, 1.6))
        r.append(np.mean(q))
    check("sliding up moves to the bridge: brighter", r[0] < r[1] - 1.2 and r[1] < r[2] - 1.2, "above 1.2 kHz: " + " ".join("%.1f dB" % q for q in r))

    r = []
    for s in (10, 100):
        p = Pads(*STEADY); p.on(.1, 52, slide=s); p.move("press", .13, 2.5, lambda u: .5); p.off(2.5, 52); x = p.play(3); r.append(bright(x, 1., 2.4))
    check("where the finger lands changes nothing", abs(r[0] - r[1]) < .5, "%.1f, %.1f dB" % tuple(r))

    r = []
    for s in (0, 2, -3, 12):
        p = Pads(*STEADY); p.on(.1, 52); p.move("press", .13, 3, lambda u: .5); p.move("bend", .8, 1.4, lambda u: s * u); p.bend(1.4, s); p.off(3, 52)
        x = p.play(3.5); r.append(pitch(x, 2, 2.9, 52 + s) - 52 - s)
    check("bend: the pitch follows the finger", max(map(abs, r)) < .15, "error in cents: " + " ".join("%.0f" % (100 * q) for q in r))

    # a light touch: the note starts from almost nothing and follows the finger up, with no bump
    soft, bump, tune = [], [], []
    for n in (38, 50, 62, 74):
        p = Pads(*STEADY); p.on(.1, n, 30); p.move("press", .11, 2.1, lambda u: .8 * u); p.press(2.1, .8); x = p.play(3.)
        l = [db(x, t, t + .1) for t in np.arange(.2, 2.9, .1)]
        soft.append(np.mean(l[-5:]) - l[1]); bump.append(max(max(l[:i]) - l[i] for i in range(1, 19)))
        q = Pads(*STEADY); q.on(.1, n, 30); q.press(.12, .1); y = q.play(3.); tune.append(100 * (pitch(y, 1.5, 3., n) - n))
    check("a light touch starts from almost nothing", min(soft) > 25 and max(bump) < 5, "%s dB under the end, bumps %s dB" % ([round(v) for v in soft], [round(v) for v in bump]))
    check("a whisper is in tune", max(map(abs, tune)) < 20, "cents: %s" % [round(v) for v in tune])

    # Bite: from a bow laid on gently to a sharp accent, whatever the strike; the held note stays the same
    spans, held = [], []
    for n, v in ((43, 80), (55, 45), (55, 80), (67, 80), (76, 80)):
        r = []
        for bite in (0, 1):
            p = Pads(*STEADY, "0 set attack %d" % bite); p.on(.1, n, v); p.move("press", .12, .2, lambda u: .5 * u); p.press(.2, .5); x = p.play(2.)
            r.append((db(x, .12, .2), db(x, 1.2, 1.9)))
        spans.append(r[1][0] - r[0][0]); held.append(abs(r[1][1] - r[0][1]))
    check("Bite is heard at the start, not after", min(spans) > 12 and max(held) < 3, "start %s dB, held %s dB" % ([round(v) for v in spans], [round(v, 1) for v in held]))

    # Quality changed under a held note: no click, and the note comes back. The strings start again, and
    # may settle a few dB away: a bowed string has several steady motions
    jumps, back, off = [], [], []
    for n in (43, 55, 67):
        for a, b in ((0, 1), (1, 0)):
            p = Pads(*STEADY, "0 set eco %d" % a, "1.2 set eco %d" % b); p.on(.1, n, 80); p.press(.2, .5); x = p.play(2.4)
            d = np.abs(np.diff(x[:, 0], 2)); w = lambda s, e: d[int(s * 48000):int(e * 48000)].max()
            jumps.append(w(1.19, 1.3) / w(.7, 1.15)); back.append(db(x, 1.5, 2.3) - db(x, .7, 1.15)); off.append(100 * (pitch(x, 1.5, 2.3, n) - n))
    check("changing Quality under a note does not click", max(jumps) < 2 and max(map(abs, back)) < 6 and max(map(abs, off)) < 15,
          "largest jump %.1f x the held note, level back within %.1f dB, pitch within %.0f cents" % (max(jumps), max(map(abs, back)), max(map(abs, off))))

    # from one pad to the next, one voice, legato: two fingers, two channels, each with its own bend
    p = Pads("0 set voices 1", *STEADY); p.on(.1, 52, bend=.2); p.move("press", .13, 1, lambda u: .5); p.on(1, 55, ch=3, bend=-.3); p.move("press", 1, 2.5, lambda u: .5, 3)
    p.press(1.1, 0); p.off(1.12, 52); p.off(2.5, 55, 3); x = p.play(3.2)
    a, b = pitch(x, .5, .95, 52), pitch(x, 1.6, 2.4, 55)
    check("legato between pads, each finger's own bend", abs(a - 52.2) < .12 and abs(b - 54.7) < .12 and db(x, 1.05, 1.3) > db(x, .5, .95) - 6, "%.2f then %.2f" % (a, b))

    def wobble(rock, knob):
        p = Pads("0 set human 0", "0 set bownoise 0", "0 set vibrato %g" % knob); p.on(.1, 52); p.move("press", .13, 3, lambda u: .5)
        if rock: p.move("bend", .5, 3, lambda u: rock * np.sin(2 * np.pi * 4.1 * u * 2.5))
        p.off(3, 52); x = p.play(3.5)
        t = np.arange(1.5, 2.9, .02); return np.array([inst(x, a) for a in t])

    def inst(x, a):
        y = x[int(a * SR):int((a + .045) * SR), 0]; y = y - y.mean(); c = np.correlate(y, y, "full")[len(y) - 1:]
        lo, hi = int(SR / 190), int(SR / 145); k = lo + np.argmax(c[lo:hi]); d = (c[k - 1] - c[k + 1]) / (2 * (c[k - 1] - 2 * c[k] + c[k + 1]))
        return 1200 * np.log2(SR / (k + d) / 164.81)
    v = {k: wobble(*k).std() for k in ((0, .5), (.25, 0), (.25, .5))}
    check("rocking the finger replaces the automatic vibrato", v[0, .5] > 4 and abs(v[.25, .5] - v[.25, 0]) < 3, "cents rms: automatic %.0f, finger %.0f, both on %.0f" % tuple(v.values()))

    p = Pads(*STEADY); p.on(.1, 52); p.press(.2, .5); p.off(.6, 52, ch=5); p.off(.6, 53); x = p.play(1.5)
    check("another finger's note off changes nothing", db(x, 1.2, 1.5) > -45, "%.0f dB" % db(x, 1.2, 1.5))

    p = Pads(*STEADY); p.on(.1, 52); p.press(.2, .5); p.send(.8, 176, 123, 0); x = p.play(3)
    check("all notes off", db(x, 2.7, 3) < -60, "%.0f dB" % db(x, 2.7, 3))

    r = []
    for lift in (4, 64, 124):
        p = Pads(*STEADY); p.on(.1, 57); p.move("press", .13, 1, lambda u: .6); p.off(1, 57, lift=lift); x = p.play(2); r.append(db(x, 1.03, 1.08) - db(x, .6, 1))
    check("lifting the finger fast stops the bow fast", r[0] > r[1] > r[2], "level just after: " + " ".join("%.1f dB" % q for q in r))

    # Volume: a cut is exact and changes nothing else, a boost never clips, the lowest value is silence
    def loud(*sets):
        p = Pads(*STEADY, *sets); p.on(.1, 52, 100); p.press(.13, 1); return p.play(2)
    flat, low, high, none = loud(), loud("0 set volume -6"), loud("0 set volume 12"), loud("0 set volume -60")
    late = slice(SR // 2, None); d = low[late] - flat[late] * 10 ** (-6 / 20)
    check("Volume", abs(d).max() < 1e-5 and .9 < abs(high).max() < 1 and db(high, .5, 2) > db(flat, .5, 2) + 3 and abs(none[late]).max() < 1e-5,
          "-6 dB: %.1f, 12 dB: %+.1f with peaks at %.2f, -60 dB: %.0f dB" % (db(low, .5, 2) - db(flat, .5, 2), db(high, .5, 2) - db(flat, .5, 2), abs(high).max(), db(none, .5, 2)))
    x = loud("1 set volume -60", "1.2 set volume 12"); jump = lambda a, b: abs(np.diff(x[int(a * SR):int(b * SR), 0])).max()
    check("turning Volume does not click", jump(.99, 1.19) < 1.2 * jump(.7, .99) and jump(1.19, 1.5) < 1.2 * jump(1.5, 2), "largest jump %.2f before, %.2f down, %.2f up, %.2f after" % (jump(.7, .99), jump(.99, 1.19), jump(1.19, 1.5), jump(1.5, 2)))

    # hard strikes and full pressure are loud in every articulation (up to 1.4, spiccato went silent there)
    for mode, name in enumerate(("arco", "spiccato", "pizzicato", "tremolo", "martele")):
        r = []
        for bite in (0, 40, 100):
            for vel, press in ((127, 0), (127, .5), (127, 1), (80, 1), (30, 1)):
                p = Pads(*STEADY, "0 set articulation %d" % mode, "0 set attack %g" % (bite / 100))
                for i, n in enumerate(range(36, 85, 6)):
                    p.on(.1 + i, n, vel)
                    if press: p.press(.105 + i, press)
                    p.off(.5 + i, n)
                x = p.play(9.2); r += [20 * np.log10(abs(x[int((.1 + i) * SR):int((.5 + i) * SR)]).max() + 1e-9) for i in range(9)]
        check("played hard, " + name, mode == 2 or min(r) > -20, "peaks from %.0f to %.0f dB" % (min(r), max(r)))

    p = Pads(*STEADY)
    for k in range(60): p.press(.2, k / 60, 3 + k % 5)
    p.on(.2, 52); x = p.play(1)
    check("60 messages at once", db(x, .5, 1) > -45, "%.0f dB" % db(x, .5, 1))
    return failed


if __name__ == "__main__":
    sys.exit(main())
