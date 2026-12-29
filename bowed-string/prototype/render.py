"""Builds the engine and renders the demo phrases to WAV.

    python render.py <output folder>      (needs gcc, numpy, scipy)

Each phrase is written twice: dry (the instrument alone) and with a small synthetic hall.
"""
import os
import subprocess
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

import body

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 48000
NAMES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
ARCO, SPICC, PIZZ, TREM, MART = range(5)


def midi(n):
    acc = {"#": 1, "b": -1}.get(n[1], 0)
    return NAMES[n[0]] + acc + 12 * (int(n[-1]) + 1)


class Score:
    def __init__(self, bpm):
        self.b, self.ev, self.t = 60 / bpm, [], 0.15

    def add(self, t, prio, text):
        self.ev.append((t, prio, "%.5f %s" % (t, text)))

    def cc(self, name, *points):
        """points: (beat, value), relative to the current position, joined by smooth ramps."""
        bt, v = zip(*points)
        for x in np.arange(bt[0], bt[-1] + 1e-9, 0.02):
            i = min(np.searchsorted(bt, x, "right") - 1, len(bt) - 2) if len(bt) > 1 else 0
            y = v[0]
            if len(bt) > 1:
                u = (x - bt[i]) / (bt[i + 1] - bt[i])
                y = v[i] + (v[i + 1] - v[i]) * (0.5 - 0.5 * np.cos(np.pi * u))
            self.add(self.t + x * self.b, 0, "cc %s %.4f" % (name, y))

    def mode(self, m):
        self.add(self.t, 1, "mode %d" % m)

    def slur(self, notes, vel=60):
        """One bow stroke. notes: (name, beats[, velocity[, string]]), each held into the next."""
        for i, n in enumerate(notes):
            m, d = midi(n[0]), n[1] * self.b
            self.add(self.t, 3, "on %d %d %d" % (m, n[2] if len(n) > 2 else vel, n[3] if len(n) > 3 else -1))
            last = i == len(notes) - 1
            self.add(self.t + d + (0 if last else 0.02), 2, "off %d" % m)
            self.t += d

    def short(self, name, beats, gate, vel=80):
        m = midi(name)
        self.add(self.t, 3, "on %d %d" % (m, vel))
        self.add(self.t + beats * gate * self.b, 2, "off %d" % m)
        self.t += beats * self.b

    def rest(self, beats):
        self.t += beats * self.b

    def text(self, tail=2.0):
        self.add(self.t + tail, 9, "end")
        return "\n".join(e[2] for e in sorted(self.ev, key=lambda e: (e[0], e[1]))) + "\n"


def held():
    """Long notes: the expression curve alone makes the swell."""
    s = Score(60)
    for n, vib in (("D3", .5), ("A3", .6), ("C2", .3), ("E4", .65)):
        s.cc("vib", (0, vib * .5), (2, vib), (4, vib * .6))
        s.cc("expr", (0, .18), (2.2, .74), (4, .12))
        s.slur([(n, 4)], 35)
        s.rest(.6)
    return s


def melody():
    """Original slow line: legato, slides (low velocity), vibrato following the phrase."""
    s = Score(58)
    s.cc("vib", (0, .4), (4, .65), (8, .5), (13, .85), (18, .55), (24, .3))
    s.cc("rate", (0, .4), (13, .62), (24, .3))
    s.cc("expr", (0, .28), (3, .58), (4.6, .42), (8, .36), (9, .4), (13, .82), (15, .6), (18, .5), (20, .42), (24, .08))
    s.slur([("D3", 1), ("A3", 2, 70, 2), ("Bb3", .5, 80, 2), ("A3", .5, 80, 2)], 40)
    s.slur([("G3", 1), ("F3", 1, 90)], 40)
    s.slur([("E3", 1.5), ("A3", .5, 90, 2)], 35)
    s.slur([("F3", 1), ("A3", 1, 60, 2)], 45)
    s.slur([("D4", 1.5), ("F4", 1.5, 22, 3), ("E4", .5, 90, 3), ("D4", .5, 90, 3)], 55)
    s.slur([("C4", 1), ("Bb3", .5, 90, 3), ("G3", .5, 90, 2)], 50)
    s.slur([("A3", 2, 60, 2)], 45)
    s.slur([("G3", .5), ("F3", .5, 90), ("E3", 1, 90)], 40)
    s.slur([("D3", 3.6)], 35)
    return s


def bach():
    """J. S. Bach, Cello Suite no. 1, Prelude, bars 1 to 4 (public domain)."""
    s = Score(66)
    s.cc("vib", (0, .08))
    rng = np.random.default_rng(5)
    bars = ["G2 D3 B3 A3 B3 D3 B3 D3", "G2 E3 C4 B3 C4 E3 C4 E3", "G2 F#3 C4 B3 C4 F#3 C4 F#3", "G2 G3 B3 A3 B3 G3 B3 F#3"]
    s.cc("expr", (0, .5), (4, .56), (8, .64), (12, .62), (14, .5), (16.8, .3))
    for bar in bars:
        for _ in range(2):
            n = bar.split()
            # the bass note is leaned on, the rest flows
            s.slur([(n[0], .25 * 1.18)] + [(x, .25 * (.974 + .02 * rng.uniform(-1, 1)), 100) for x in n[1:4]], 72)
            s.slur([(x, .25 * (1 + .025 * rng.uniform(-1, 1)), 100) for x in n[4:]], 45)
    s.cc("vib", (0, .1), (1, .35), (2.5, .2))
    s.slur([("G2", 2.6)], 60)
    return s


def articulations():
    """Detache, spiccato, martele, tremolo, pizzicato."""
    s = Score(100)
    s.cc("vib", (0, .15))
    s.cc("expr", (0, .62))
    for n in "D3 E3 F3 G3 A3 G3 F3 E3".split():
        s.short(n, .5, .97, 85)
    s.slur([("D3", 1.5)], 80)
    s.rest(.8)
    s.mode(SPICC)
    for i, n in enumerate("D3 D3 F3 F3 A3 A3 D4 D4 C4 A3 F3 A3 D3".split()):
        s.short(n, .25 if i < 12 else 1, .8 if i < 12 else .3, 95 if i % 4 == 0 else 70)
    s.rest(.8)
    s.mode(MART)
    for n in "D3 A3 F3 D3".split():
        s.short(n, .75, .9, 100)
    s.rest(.6)
    s.mode(TREM)
    s.cc("expr", (0, .25), (3, .8), (4, .3))
    s.slur([("A2", 2), ("Bb2", 2, 100)], 70)
    s.rest(1)
    s.mode(PIZZ)
    s.cc("expr", (0, .5))
    for n, d, v in (("D2", 1, 100), ("A2", .5, 80), ("D3", .5, 85), ("F3", .5, 80), ("A3", .5, 90), ("D4", 1, 100), ("D2", 2, 110)):
        s.short(n, d, .95, v)
    return s


def hall(seconds=1.7):
    """Synthetic stereo impulse response: a few reflections, then noise that darkens as it decays."""
    rng = np.random.default_rng(1)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for lo, hi, rt in ((80, 400, 1.5), (400, 1500, 1.35), (1500, 4000, 1.0), (4000, 9000, .55)):
        noise = rng.normal(size=(n, 2))
        band = sosfilt(butter(2, (lo, hi), "band", fs=SR, output="sos"), noise, axis=0)
        ir += band * (10 ** (-3 * t / rt) * np.clip((t - .022) / .03, 0, 1))[:, None]
    ir /= np.sqrt((ir ** 2).sum(0))
    for _ in range(14):
        k = int(rng.uniform(.009, .06) * SR)
        ir[k] += rng.uniform(-1, 1, 2) * .012 * SR / 3000 * np.exp(-k / SR / .03)
    return ir


def engine(folder):
    body.write()
    exe = os.path.join(folder, "cello_engine")
    subprocess.check_call(["gcc", "-O3", "-ffast-math", "-Wall", "-o", exe, os.path.join(HERE, "cello.c"), "-lm"])
    return lambda text: np.frombuffer(subprocess.run([exe], input=text.encode(), capture_output=True, check=True).stdout, "f4").reshape(-1, 2)


def main(folder):
    os.makedirs(folder, exist_ok=True)
    play, ir = engine(folder), hall()
    for name, phrase in (("1-notes-tenues", held), ("2-melodie-legato", melody), ("3-bach-prelude", bach), ("4-articulations", articulations)):
        dry = play(phrase().text())
        wet = np.stack([fftconvolve(dry[:, c], ir[:, c]) for c in (0, 1)], 1)
        wet = wet * .42
        wet[:len(dry)] += dry
        for kind, x in (("sec", dry), ("salle", wet)):
            x = x / abs(x).max() * .89
            wavfile.write(os.path.join(folder, "%s-%s.wav" % (name, kind)), SR, (x * 32767).astype("<i2"))
        print(name, "%.1f s" % (len(dry) / SR), "peak %.2f" % abs(dry).max(), "nan" if np.isnan(dry).any() else "ok")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out")
