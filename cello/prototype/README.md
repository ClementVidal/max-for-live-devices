# Cello engine prototype

Sound engine of a future Max for Live cello, written in C to judge the sound before building the
device. No samples: like SWAM, a physical model is played by a "performer" layer that turns notes
and continuous controls into bow and finger gestures.

- **Strings** (`cello.c`): four strings coupled at the bridge, so open strings ring in sympathy.
  Transverse and torsional waves, bow friction solved exactly at 2x oversampling, bow noise.
- **Body** (`body.py`): 65 resonances. Their gains were fitted to harmonic levels measured on
  recorded cello notes; the recordings are not used here.
- **Performer** (`cello.c`): string choice, bow changes, slurs, slides (low velocity = slow slide),
  vibrato that grows in, small irregularities. Modes: arco, spiccato, pizzicato, tremolo.
- **Controls**: `expr` (bow speed, main dynamic), `press`, `pos`, `vib`, `rate`, `noise`, `human`.

Render the demo phrases, dry and with a synthetic hall (needs gcc, numpy, scipy):

```bash
python render.py out
```

Known limits: monophonic, very soft low notes can take up to about 0.4 s to speak cleanly, the
force curves are tuned at the default `press` and `pos`. Not ported to `gen~` yet.
