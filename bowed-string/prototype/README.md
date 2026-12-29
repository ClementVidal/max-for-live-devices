# Prototype of the engine, a cello

Where the sound engine of Bowed String was found and tuned, in C, when it was a cello only. The device's own
engine is `../engine.genexpr`, ported from this one (`../test/test_port.py` compares them). It has gone further
since: other instruments, another body, another pizzicato. No samples: like SWAM, a physical model is played by
a "performer" layer that turns notes and continuous controls into bow and finger gestures.

- **Strings** (`cello.c`): four strings with the impedance, losses and stiffness measured on real
  cello strings, coupled through a bridge that has the main resonances of a measured cello.
  Transverse and torsional waves, 2x oversampled.
- **Friction** (`cello.c`): follows the temperature of the rosin, a one-state simplification of
  the published thermal model, tied to the measured friction curve of rosin. It starts notes more
  reliably than the curve alone.
- **Body** (`body.py`): 62 resonances. Their gains were fitted to harmonic levels measured on
  recorded cello notes; the recordings are not used here.
- **Performer** (`cello.c`): string choice, bow changes, slurs, slides (low velocity = slow slide),
  vibrato that grows in, small irregularities, extra bow force at each note start. Modes: arco,
  spiccato and martele (curves measured on players), pizzicato, tremolo.
- **Controls**: `expr` (bow speed, main dynamic), `press`, `pos`, `vib`, `rate`, `noise`, `human`.

Render the demo phrases, dry and with a synthetic hall (needs gcc, numpy, scipy):

```bash
python render.py out
```

## Constraints for the device

It must run on Push 3 standalone (Linux, Intel i3-1115G4): one `gen~` with a single codebox, no
externals, no JavaScript, no sample files, parameters laid out in banks of 8. To keep the CPU low,
the performer runs once every 16 samples, torsion is skipped on strings the bow has left, and the
engine sleeps half a second after the sound has died away. `-DOS=1` turns oversampling off.

## Known limits

Monophonic. At very low bow pressure or full loudness, some low notes take over 120 ms to speak.
Torsion is damped more than measured, because notes start better that way. Not ported to `gen~`.

## Sources

- Mansour, Woodhouse, Scavone, Enhanced Wave-Based Modelling of Musical Strings, parts 1 and 2 (2016)
- Mansour, The bowed string and its playability, PhD thesis, McGill (2016)
- Demoucron, The Violinist's Bestiary (2010): gesture curves
- Smith and Woodhouse, The tribology of rosin (2000): friction curve and thermal model
- Schelleng, The bowed string and the player (1973): bow force limits
- Beigi and Conneely, arXiv 2609.14990 (2026): two minimum bow forces
