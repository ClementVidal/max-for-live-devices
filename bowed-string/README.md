# Bowed String

## Summary

A violin, a cello and a double bass computed in real time, without samples, bowed or plucked with the MPE pads of Push 3.

## Description

Bowed String is a Max for Live instrument that computes the sound of a violin, a cello or a double
bass instead of playing recordings: strings, bow, rosin, plucking finger, bridge and wooden body,
simulated from measurements of real instruments. It plays up to four notes at once, each with its
own bow and finger. It is made for MPE pads: pressure draws the bow, sliding moves it between the
fingerboard and the bridge, bending glides from note to note and rocking the finger is the vibrato.
It also plays from any keyboard or clip, and it runs on Push 3 standalone.

## Details

### Three instruments

Violin, cello and double bass each have their own strings, bridge, body, bow and range. A menu
changes from one to the other; every control stays where it is.

### Strings and bow

The strings carry waves, as real ones do, and the bow catches and releases them many times a second.
Attacks, bow changes and the ring of open strings come out of the simulation.

### Pizzicato

The finger holds the string aside and lets it slip off its flesh, in the time measured on recorded
notes, and the body gives a short knock. The string then rings in two directions at once, and dies
away as the recorded ones do: long on the double bass, short on the violin. No two plucks are alike.

### Pads

Each finger's pressure, slide and bend shape its own note. Letting the pressure go without leaving
the pad lifts the bow; pressing again is a new stroke. Thin bars under the dials show what the pads send.

### The player

A layer between the notes and the strings does what a player does: it chooses the string, turns the
bow, joins overlapping notes, and grows a vibrato that gives way when your finger makes its own. It
plays arco, spiccato, pizzicato, tremolo and martelé.

### Push

The 22 controls come in three banks: Play, Touch and Tone. All of them can be automated and
MIDI-mapped.

## Requirements

- Ableton Live 12.4 Suite (or Standard with Max for Live), Max 9.1.4
- macOS, or Push 3 standalone
- Optional: MPE pads or keys, such as Push 3

## Links

- Download (latest version, device and manual): <https://github.com/ClementVidal/max-for-live-devices/releases/download/bowed-string-latest/Bowed-String.zip>
- Manual: [Bowed String Manual.pdf](Bowed%20String%20Manual.pdf)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Development: [DEVELOPMENT.md](DEVELOPMENT.md)
