# LC3 Mapper

## Summary

Map up to 16 knobs to any parameters of a Live Set, and play them from a Novation Launch Control 3.

## Description

LC3 Mapper is a Max for Live audio effect that gathers the parameters you play the most onto
up to 16 knobs. Each knob drives up to 4 Live parameters anywhere in the Set (device
parameters, rack macros, volume, pan, sends), each with its own range, and 8 presets recall
the knobs' values. It binds itself to a Novation Launch Control 3, whose encoders, screens and
LEDs follow the knobs, so most of the mapping can be done without the mouse. Audio passes
through unchanged, so it can sit on any track, and it comes as a single file to drag into Live.

## Details

### Knobs and targets

Choose 2, 4, 8 or 16 knobs, then select a knob and click Map, then a parameter in Live. A
target has a min and a max (min above max reverses it); a parameter can belong to one knob only.
Each knob gets a name and one of Live's 16 clip colours, and is a Live parameter
(`Knob 1` … `Knob 16`) that can be automated or MIDI-mapped.

### Presets

8 presets store the values of all the knobs: turn Store on and press a preset to save, press it
to recall. They are Live parameters too, and the LC3's 8 bottom buttons play them.

### Launch Control 3

Set the LC3's DAW port on a `MaxForLive` control surface in Live's settings. Its encoders play
the knobs, their LEDs take the knobs' colours, and its screens show each knob's name and value
as Live writes it (`1.20 kHz`, `-6.0 dB`).

### Banks

Each LC3 Mapper is in one of 4 banks. Track < > moves the LC3 to the previous or next LC3
Mapper of the bank, in Set order; Page Up / Down moves it to another bank.

### Edit mode

Shift + Page Down maps parameters from the LC3: touch an encoder, press a slot button, click a
parameter in Live, press again to confirm. A second page sets each target's range and the
knob's colour with the encoders.

### Push and saving

On Push the knobs and presets come in banks of 8. Mappings, ranges, names, colours, presets
and bank are saved with the Set and in the device's presets.

## Requirements

- Ableton Live 12.4 Suite (or Standard with Max for Live), Max 9.1.4
- macOS
- Optional: Novation Launch Control 3 (not the XL), on Live's `MaxForLive` control surface
- Optional: Ableton Push

## Links

- Download (latest version, device and manual): <https://github.com/ClementVidal/max-for-live-devices/releases/download/lc3-mapper-latest/LC3-Mapper.zip>
- Manual: [LC3 Mapper Manual.pdf](LC3%20Mapper%20Manual.pdf)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Development: [DEVELOPMENT.md](DEVELOPMENT.md)
