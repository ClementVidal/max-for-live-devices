"""Several fingers at once: does each note of a chord sound as it would alone, and obey its own finger?

    python bowed-string/test/test_poly.py     (needs numpy, gcc)
"""
import random
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from test_pads import SR, STEADY, Pads

failed = 0


def check(name, ok, text=""):
    global failed
    failed += not ok
    print("%-4s %-52s %s" % ("ok" if ok else "FAIL", name, text))


def partials(x, a, b, notes):
    """For each note: its level (dB) and its error (cents), from the partials no other note covers."""
    y = x[int(a * SR):int(b * SR)].sum(1)
    size = 1 << 19
    spec = np.abs(np.fft.rfft(y * np.hanning(len(y)), size)) / len(y)
    hz = [440 * 2 ** ((n - 69) / 12) for n in notes]
    out = []
    for i, f in enumerate(hz):
        level, cents, weight = 0., 0., 0.
        for k in range(1, 13):
            clear = min([abs(f * k - g * j) for m, g in enumerate(hz) if m != i for j in range(1, 400)] + [1e9])
            if clear < max(8., .035 * f * k):
                continue
            lo, hi = int(f * k * 2 ** (-.5 / 12) / SR * size), int(f * k * 2 ** (.5 / 12) / SR * size) + 2
            top = lo + int(spec[lo:hi].argmax()); e = spec[top] ** 2
            level += e; weight += e; cents += e * 1200 * np.log2(top * SR / size / (f * k))
        out.append((10 * np.log10(level + 1e-15), cents / max(weight, 1e-15)))
    return out


def chord(notes, press=.6, end=2., sets=(), spread=.0, vel=80):
    p = Pads(*STEADY, *sets)
    for i, n in enumerate(notes):
        p.on(.1 + i * spread, n, vel, 2 + i); p.press(.13 + i * spread, press, 2 + i)
    return p.play(end)


def alone(notes, a, b, **k):
    """The level of each note played alone, on the partials it is measured by in the chord."""
    return [partials(chord([n], **k), a, b, notes)[i][0] for i, n in enumerate(notes)]


def one_chord(a):
    notes, press = a
    x = chord(notes, press)
    alone_ = alone(notes, 1.1, 2., press=press)
    return notes, press, partials(x, 1.1, 2., notes), alone_, abs(x).max()


def main():
    # chords of all sorts, close clusters in the low register included: each note must be there, in tune
    rnd = random.Random(4)
    cases = [((36, 43, 50, 57), .6), ((36, 38, 41, 43), .6), ((62, 65, 69, 72), .6), ((48, 52, 55, 60), .2),
             ((48, 52, 55, 60), 1.), ((76, 79, 83, 88), .6), ((37, 38), .6), ((60, 61), .6)]
    cases += [(tuple(sorted(rnd.sample(range(36, 85), rnd.choice((2, 3, 4))))), rnd.choice((.25, .5, .8))) for _ in range(40)]
    with ThreadPoolExecutor(4) as pool:
        done = list(pool.map(one_chord, cases))
    drops, cents, bad = [], [], 0
    for notes, press, got, solo, peak in done:
        for n, (lv, c), al in zip(notes, got, solo):
            if lv < -140:
                continue            # every partial is shared with another note: not measurable
            drops.append(lv - al); cents.append(abs(c))
            if lv < al - 12 or abs(c) > 25:
                bad += 1
                print("     note %d of %s, pressure %.2f: %.0f dB against alone, %+.0f cents" % (n, notes, press, lv - al, c))
    check("%d chords: every note speaks, in tune" % len(done), bad <= .03 * len(drops),
          "%d of %d notes off; median %.0f cents, %.0f dB against alone; peak %.2f"
          % (bad, len(drops), np.median(cents), np.median(drops), max(d[4] for d in done)))

    # each finger has its own pressure
    p = Pads(*STEADY)
    for i, n in enumerate((50, 57)):
        p.on(.1, n, 80, 2 + i); p.press(.13, .5, 2 + i)
    p.move("press", 1.5, 2., lambda u: .5 - .35 * u, 3); p.move("press", 1.5, 2., lambda u: .5 + .4 * u, 2)
    x = p.play(3.5); a, b = partials(x, .8, 1.5, (50, 57)), partials(x, 2.5, 3.5, (50, 57))
    check("each finger's own pressure", b[0][0] - a[0][0] > 2 and b[1][0] - a[1][0] < -4, "%+.0f and %+.0f dB" % (b[0][0] - a[0][0], b[1][0] - a[1][0]))

    # one finger bends, the other notes stay
    p = Pads(*STEADY)
    for i, n in enumerate((48, 55, 64)):
        p.on(.1, n, 80, 2 + i); p.press(.13, .5, 2 + i)
    p.move("bend", 1., 1.5, lambda u: 2 * u, 4); p.bend(1.5, 2, 4)
    r = partials(p.play(3.), 2., 3., (48, 55, 66))
    check("one finger bends, the others stay", max(abs(c) for _, c in r) < 15 and min(l for l, _ in r) > r[0][0] - 25, "%s cents" % [round(c) for _, c in r])

    # one finger leaves: its note ends, the others go on
    p = Pads(*STEADY)
    for i, n in enumerate((48, 55, 64)):
        p.on(.1, n, 80, 2 + i); p.press(.13, .5, 2 + i)
    p.off(1.5, 55, 3); x = p.play(4.); a, b = partials(x, .8, 1.5, (48, 55, 64)), partials(x, 3., 4., (48, 55, 64))
    d = [v[0] - u[0] for u, v in zip(a, b)]
    check("one finger leaves, the others go on", d[1] < -20 and abs(d[0]) < 4 and abs(d[2]) < 4, "%s dB" % [round(v) for v in d])

    # more fingers than voices: the oldest note gives its place
    for voices, notes in ((2, (48, 55, 64)), (3, (48, 55, 64, 70)), (4, (45, 49, 55, 64, 71))):
        p = Pads("0 set voices %d" % voices, *STEADY)
        for i, n in enumerate(notes):
            p.on(.1 + .5 * i, n, 80, 2 + i); p.press(.13 + .5 * i, .5, 2 + i)
        t = .1 + .5 * len(notes); r = [l for l, _ in partials(p.play(t + 2.5), t + 1.5, t + 2.5, notes)]
        d = [u - v for u, v in zip(r, alone(notes, 1.1, 2., press=.5))]
        check("%d voices, one finger more: the oldest gives way" % voices, d[0] < -18 and min(d[1:]) > -12, "%s dB against alone" % [round(v) for v in d])

    # every articulation plays chords; short ones are heard just after the strike
    for mode, name in enumerate(("arco", "spiccato", "pizzicato", "tremolo", "martele")):
        kw = dict(press=.6, end=1.2, sets=["0 set articulation %d" % mode]); x = chord((48, 55, 64, 70), **kw)
        r = [l - m for (l, _), m in zip(partials(x, .11, .5, (48, 55, 64, 70)), alone((48, 55, 64, 70), .11, .5, **kw))]
        check("a chord, " + name, min(r) > -12 and abs(x).max() < 1, "%s dB against alone, peak %.2f" % ([round(v) for v in r], abs(x).max()))

    # a keyboard: everything on channel 1, no pressure
    p = Pads(*STEADY)
    for n in (48, 55, 64):
        p.send(.1, 144, n, 90)
    p.send(1.5, 144, 55, 0); x = p.play(3.5)
    a, b = partials(x, .6, 1.5, (48, 55, 64)), partials(x, 2.6, 3.5, (48, 55, 64)); d = [v[0] - u[0] for u, v in zip(a, b)]
    check("a keyboard on one channel", d[1] < -15 and abs(d[0]) < 4 and abs(d[2]) < 4 and min(l for l, _ in a) > -70, "%s dB" % [round(v) for v in d])

    # polyphonic aftertouch reaches its own key
    p = Pads(*STEADY)
    for n in (50, 57):
        p.send(.1, 144, n, 60); p.send(.12, 160, n, 60)
    p.send(1.5, 160, 57, 120); p.send(1.5, 160, 50, 20); x = p.play(3.5)
    a, b = partials(x, .8, 1.5, (50, 57)), partials(x, 2.5, 3.5, (50, 57))
    check("polyphonic aftertouch, key by key", b[0][0] - a[0][0] < -4 and b[1][0] - a[1][0] > 2, "%+.0f and %+.0f dB" % (b[0][0] - a[0][0], b[1][0] - a[1][0]))

    # nothing hangs: changing the number of voices or 'all notes off' stops everything
    for name, last in (("changing Voices stops the notes", "1.5 set voices 1"), ("all notes off", "1.5 midi 176 123 0")):
        p = Pads(*STEADY)
        for i, n in enumerate((48, 55, 64, 69)):
            p.on(.1, n, 80, 2 + i); p.press(.13, .6, 2 + i)
        p.ev.append((1.5, 9999, last)); x = p.play(9.)
        check(name, np.sqrt((x[int(8.5 * SR):] ** 2).mean()) < 1e-3 * np.sqrt((x[SR:int(1.5 * SR)] ** 2).mean()))

    # a crowd: 400 random notes, pressures and slides
    p = Pads(); t = .1
    for k in range(400):
        ch = 2 + k % 7; n = rnd.randrange(30, 100)
        p.on(t, n, rnd.randrange(1, 128), ch); p.press(t + .01, rnd.random(), ch); p.slide(t + .03, rnd.randrange(128), ch)
        p.off(t + rnd.uniform(.02, .6), n, ch, rnd.randrange(128)); t += rnd.choice((0, .01, .05, .1))
    x = p.play(t + 8.)
    check("400 random notes: no overload, silence after", abs(x).max() < 1 and abs(x[-SR // 2:]).max() < 1e-3, "peak %.2f, end %.0e" % (abs(x).max(), abs(x[-SR // 2:]).max()))
    return failed


if __name__ == "__main__":
    sys.exit(main())
