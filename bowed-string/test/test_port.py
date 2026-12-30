"""The bow and the strings must play like the C prototype they were ported from (prototype/cello.c).

    python bowed-string/test/test_port.py      (needs numpy, scipy, gcc)

The prototype is a cello, with a body and a pizzicato that the device has replaced since: here the cello gets the
prototype's body and level back, and no note is plucked (test_pizz.py is about that).

Both get the same notes with the pads and the tone shelf off and the random parts at zero, from the same state.
Short cases must match sample by sample, once the shortcuts that make the engine light and change the sound a little are
taken out (EXACT; the device is LATE by two samples). So whatever else differs is a mistake.
A bowed string is chaotic at bow changes: over a long phrase the prototype leaves itself when a constant moves by 1e-10.
Phrases are therefore compared by loudness (50 ms) and by spectrum, with the engine as it is.
"""
import subprocess
import sys

import engine_host as host
import numpy as np

PROTO = host.HERE.parent / "prototype"
sys.path.insert(0, str(PROTO))
import body as proto_body  # noqa: E402
import render  # noqa: E402

NAMES = {"expr": "dynamics", "pos": "position", "vib": "vibrato"}
CASES = {
    "detached": "1.1 on 50 80\n1.6 off 50\n2 on 52 80\n2.5 off 52\n3 end",
    "slur, one string": "1.1 on 52 80\n1.6 on 54 80\n1.65 off 52\n2.5 off 54\n3 end",
    "slur, two strings": "1.1 on 55 80\n1.6 on 60 80\n1.65 off 55\n2.5 off 60\n3 end",
    "back to a held key": "1.1 on 52 80\n1.6 on 54 80\n2 off 54\n2.5 off 52\n3 end",
    "bow change": "1.1 on 53 85\n1.391 off 53\n1.4 on 55 85\n2.5 off 55\n3 end",
    "changing expression": "1.1 on 53 85\n" + "".join("%.4f cc expr %.4f\n" % (1.2 + k * .0207, .5 + k * .01) for k in range(20)) + "2.5 off 53\n3 end",
    "changing vibrato": "1.1 on 53 85\n" + "".join("%.4f cc vib %.4f\n" % (1.2 + k * .0207, .5 + k * .01) for k in range(20)) + "2.5 off 53\n3 end",
    "expression": "1.1 on 52 80\n1.6 cc expr .8\n2.5 off 52\n3 end",
    "spiccato": "0 mode 1\n1.1 on 52 80\n1.2 off 52\n1.5 on 60 80\n1.7 off 60\n3 end",
    "martele": "0 mode 4\n1.1 on 52 80\n1.4 off 52\n1.5 on 60 80\n1.8 off 60\n3 end",
}

# engine.genexpr without its shortcuts ([STILL], [HALF], torsion once a pass)
EXACT = [
    ("if (odd < 0.5 && (n < 0.5 || still$i < 0.5)) {", "if (n < 0.5 || still$i < 0.5) {"),
    ("else if (n < 0.5 && (nn$i > 0.0 || tact$i > 0.0)) {", "else if (nn$i > 0.0 || tact$i > 0.0) {"),
    ("if (pk$i > 0.5 || (cc <= 0.0 && na$i <= 0.0)) {", "if (pk$i > 0.5) {"),
    ("whole$i = (still$i > 0.5 && na$i <= 0.0 && nb$i <= 0.0) ? 1.0 : 0.0;", "whole$i = 0.0;"),
]
LATE = 2            # samples, for the resonances that run at half the rate

PHRASES = ("held", "melody", "bach", "articulations")


def convert(text):
    out = ["0 set voices 1"] + ["0 set %s 0" % n for n in ("padpress", "padslide", "human", "bownoise")]
    for line in text.strip().split("\n"):
        t, kind, *a = line.split()
        if kind == "on":
            out.append("%s midi 144 %s %s" % (t, a[0], a[1]))
        elif kind == "off":
            out.append("%s midi 128 %s 64" % (t, a[0]))
        elif kind == "cc" and a[0] == "rate":
            out.append("%s set vibrate %r" % (t, 4.4 + 2.2 * float(a[1])))
        elif kind == "cc":
            out.append("%s set %s %s" % (t, NAMES[a[0]], a[1]))
        elif kind == "mode":
            out.append("%s set articulation %s" % (t, a[0]))
        else:
            out.append(t + " end")
    return "\n".join(out) + "\n"


def phrase(name):
    x = getattr(render, name)()
    lines = [q.split() for q in (x if isinstance(x, str) else x.text()).strip().split("\n")]
    # a string can't be asked for over MIDI, and human / noise are off here
    lines = [q[:4] if q[1] == "on" else q for q in lines if len(q) < 3 or q[2] not in ("human", "noise")]
    if ["mode", "2"] in [q[1:3] for q in lines]:       # up to the plucked notes
        lines = lines[:[q[1:3] for q in lines].index(["mode", "2"])] + [["%s" % lines[[q[1:3] for q in lines].index(["mode", "2"])][0], "end"]]
    return "\n".join(" ".join([str(round(float(q[0]) + 1, 4))] + q[1:]) for q in lines)


def spread(modes):
    """The gains left and right as the prototype has them; those of the device are its own."""
    rng, t = np.random.default_rng(3), dict(MF=[], MQ=[], ML=[], MR=[])
    for f, q, db, sign in modes:
        g, side = sign * 10 ** (db / 20), np.interp(np.log(f), np.log([200, 3000]), [.08, .55]) * rng.uniform(-1, 1)
        for k, v in zip(t, (f, q, g * (1 + side), g * (1 - side))):
            t[k].append(float("%.5g" % v))
    return t


def main():
    source = (PROTO / "cello.c").read_text()
    a, b = "{.5, .5, .5, .5, .5, .5, .5}", "{.5, .5, .5, .5, .5, 0, 0}"
    assert a in source
    (host.FOLDER / "proto.c").write_text(source.replace(a, b))
    subprocess.run([sys.executable, PROTO / "body.py"], check=True)
    proto = host.FOLDER / "proto"
    subprocess.run(["gcc", "-O2", "-w", "-I", PROTO, "-o", proto, host.FOLDER / "proto.c", "-lm"], check=True)
    host.engine.CONST.update(TONE=0., TONEP=0., HIGH=0., SHORT=1., KNEE=1e6)      # the device's own additions, off
    host.engine.INSTRUMENTS["cello"]["AIR"] = 1e9                                 # its treble lowpass too
    host.engine.BODY["cello"] = proto_body.MODES
    host.engine.body = spread
    host.engine.INSTRUMENTS["cello"].update(GAIN=1)
    whole = host.build("whole")
    deep, host.engine.DEEP = host.engine.DEEP, 0
    exact = host.build("exact", EXACT)
    host.engine.DEEP = deep
    failed = 0
    cases = dict(CASES, **{n: phrase(n) for n in PHRASES})
    for name, text in cases.items():
        want = np.frombuffer(subprocess.run([proto], input=(text + "\n").encode(), stdout=subprocess.PIPE,
                                            check=True).stdout, np.float32).reshape(-1, 2)
        got = host.run(whole if name in PHRASES else exact, convert(text)) / host.engine.CONST["LEVEL"]
        same = len(want) == len(got)
        got = got[LATE:]
        n = min(len(want), len(got))
        d = np.abs(want[:n] - got[:n]).max() / np.abs(want).max()
        ok = d < 1e-5 and same
        if name in PHRASES:
            lev = [20 * np.log10(np.sqrt((x[:n // 2400 * 2400, 0].reshape(-1, 2400) ** 2).mean(1)) + 1e-3) for x in (want, got)]
            spec = [np.log10(np.abs(np.fft.rfft(x[:n, 0])) ** 2 + 1e-9) for x in (want, got)]
            spec = [10 * np.log10((10 ** x[:n // 2 // 400 * 400]).reshape(-1, n // 2 // 400).mean(1)) for x in spec]
            heard = spec[0][:160] > spec[0].max() - 60             # up to 9.6 kHz, what is not far below the rest
            dl, ds = np.abs(lev[0] - lev[1]).mean(), np.abs(spec[0] - spec[1])[:160][heard].mean()
            ok = dl < 1 and ds < 1
            failed += not ok
            print("%-4s %-20s loudness %.2f dB apart, spectrum %.2f dB" % ("ok" if ok else "FAIL", name, dl, ds))
            continue
        failed += not ok
        where = np.nonzero(np.abs(want[:n] - got[:n]).max(1) > 1e-5 * np.abs(want).max())[0]
        print("%-4s %-20s largest difference %.1e %s" % ("ok" if ok else "FAIL", name, d,
                                                         "from %.4f s" % (where[0] / 48000) if len(where) else ""))
    return failed


if __name__ == "__main__":
    sys.exit(main())
