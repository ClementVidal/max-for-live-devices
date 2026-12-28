# Cello

## Summary

A bowed cello computed in real time, without samples, played with the MPE pads of Push 3.

## Description

Cello is a Max for Live instrument that computes the sound of a bowed cello instead of playing
recordings: four strings, bows with rosin, a bridge and a wooden body, simulated from measurements
of real instruments. It plays up to four notes at once, each with its own bow. It is made for MPE
pads: pressure draws the bow, sliding moves it between the fingerboard and the bridge, bending
glides from note to note and rocking the finger is the vibrato. It also plays from any keyboard or
clip, and it is built to run on Push 3 standalone.

## Details

### Strings and bow

The strings carry waves, as real ones do, and the bow catches and releases them hundreds of times a
second. Attacks, bow changes and the ring of open strings come out of the simulation, with
the stiffness, losses and bridge measured on real cellos.

### Pads

Each finger's pressure, slide and bend shape its own note. Letting the pressure go without leaving
the pad lifts the bow; pressing again is a new stroke. Bars under the dials show what the pads send.

### Voices

Up to four notes sound together, each with its own string, bow and finger, through one shared bridge
and body. With one voice, the cello plays melodies: overlapping notes are joined in one bow stroke.

### The player

Between the notes and the strings, a layer does what a player does: it chooses the string, turns the
bow, joins overlapping notes, slides slowly after a soft strike and grows a vibrato, which gives
way when your finger makes its own.

### Articulations

Arco, spiccato, pizzicato, tremolo and martelé. The short strokes follow the movements measured
on players' bows.

### Push

The 22 controls come in three banks: Bow, Pads and Tone. All of them can be automated and
MIDI-mapped.

## Requirements

- Ableton Live 12.4 Suite (or Standard with Max for Live), Max 9.1.4
- macOS, or Push 3 standalone (not yet tried on the hardware)
- Optional: MPE pads or keys, such as Push 3

## Links

- Download (latest version, device and manual): <https://github.com/ClementVidal/max-for-live-devices/releases/download/cello-latest/Cello.zip>
- Manual: [Cello Manual.pdf](Cello%20Manual.pdf)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Development: [DEVELOPMENT.md](DEVELOPMENT.md)
