# LC3 Mapper

## Summary

The Max for Live device made for the Novation Launch Control 3 hardware: binds the controller to up to 16 knobs, each driving any parameters of a Live Set.

## Description

LC3 Mapper is made to work with the **Novation Launch Control 3** hardware controller: it is
the Max for Live device that binds the Launch Control 3 to your Live Set. It gathers the
parameters you play the most onto up to 16 knobs, each driving up to 4 Live parameters anywhere
in the Set, with its own range, and 8 presets. The Launch Control 3's encoders, screens and
LEDs follow the knobs, and most of the mapping is done from the hardware, without the mouse.

## Details

### Knobs and targets

Choose 2, 4, 8 or 16 knobs, then select a knob and click Map, then a parameter in Live. A
target has a min and a max (min above max reverses it); a parameter can belong to one knob only.
Each knob gets a name and one of Live's 16 clip colours, and is a Live parameter under that
name (in automation lanes and on Push) that can be automated or MIDI-mapped.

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

- Novation Launch Control 3 hardware controller (not the XL), on Live's `MaxForLive` control surface
- Ableton Live 12.4 Suite (or Standard with Max for Live), Max 9.1.4
- macOS
- Optional: Ableton Push

## Links

- Download (latest version, device and manual): <https://github.com/ClementVidal/max-for-live-devices/releases/download/lc3-mapper-latest/LC3-Mapper.zip>
- Manual: [LC3 Mapper Manual.pdf](LC3%20Mapper%20Manual.pdf)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Development: [DEVELOPMENT.md](DEVELOPMENT.md)
