"""Smoke test: generate a minimal Max patch (cycle~ 440 -> ezdac~) with MaxPyLang."""
from pathlib import Path

import maxpylang as mp
from maxpylang.objects import cycle_tilde, ezdac_tilde

out = Path(__file__).with_name("hello_world.maxpat")
patch = mp.MaxPatch()
osc = patch.place(cycle_tilde(440))[0]
dac = patch.place(ezdac_tilde)[0]
patch.connect((osc.outs[0], dac.ins[0]))
patch.save(str(out))
