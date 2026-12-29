"""Builds and runs the device's codebox outside Max (see genexpr_to_c.py and host.c)."""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
import engine  # noqa: E402
from genexpr_to_c import translate  # noqa: E402

FOLDER = Path(tempfile.mkdtemp(prefix="bowed"))


def build(name="host", flags=()):
    (FOLDER / "codebox.h").write_text(translate(engine.codebox(), engine.SLOTS))
    exe = FOLDER / name
    subprocess.run(["gcc", "-O2", "-w", *flags, "-I", FOLDER, "-o", exe, HERE / "host.c", "-lm"], check=True)
    return exe


def run(exe, events, rate=48000, channels=2):
    out = subprocess.run([exe, str(rate)], input=events, text=False if isinstance(events, bytes) else None,
                         stdout=subprocess.PIPE, check=True).stdout if isinstance(events, bytes) else \
        subprocess.run([exe, str(rate)], input=events.encode(), stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(out, np.float32).reshape(-1, channels)
