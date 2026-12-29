# Plucked double bass: a trial

Work in progress, not part of the device. `trial.diff` changes the engine of 2.0 and its test host (apply it in
`bowed-string/` with `patch -p1`); `bass.json` holds the settings of the double bass, read from the environment
variable `BASS`. Violin and cello have no settings yet, so their pizzicato is wrong with this patch. Bowed notes are
the same to the last bit.

What recorded notes (445, two basses) do that 2.0 does not, and what the trial adds:

- **Each partial falls fast, then slowly.** The two directions of vibration now have losses of their own (PLO PHI,
  QLO QHI), as a shelf: they rise with frequency up to a plateau, as measured.
- **The string leaves the finger more smoothly.** A second lowpass on the force (PSOFT).
- **The body knocks.** A short noise goes straight into the body (KN KF KH KD), more so for strong plucks.
- **No two plucks are alike.** Slip, place, angle, knock and losses vary with Human (VS VT VP VA VK VL).

Measured on loud notes, 28 to 50: distance to the recorded notes in the features of YAMNet (a public sound
recognition network), with the recordings' hiss added to ours: 5.4 for 2.0, 2.3 for the trial, 0.9 for one of the two
recorded sets. Mean difference of the spectrum by third of octave, 45 to 4000 Hz: 3 dB. CPU: 1 to 5 % more on four
plucked strings.
