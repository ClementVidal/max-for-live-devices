# LC3 Mapper {{VERSION}}

LC3 Mapper is a Max for Live audio effect by **MAIIRE**, made to work with the **Novation
Launch Control 3** hardware controller: it binds the Launch Control 3 to your Live Set. It gives
you up to **16 knobs**, and each knob controls **up to 4 parameters of your Live Set** at once.
The Launch Control 3 plays the knobs, shows their names and values on its screens, lights its
LEDs in their colours, and maps parameters and sets the knobs up without touching the computer.
The knobs can also be played with the mouse, with automation or with Push.

Requirements: Ableton Live 12.4 and Max 9.1.4 (macOS), and the Novation Launch Control 3
hardware controller (not the Launch Control XL). Audio passes through the device unchanged, so it can sit on any
track.

## Concepts

| Term | Meaning |
|---|---|
| Knob | One of the device's 16 dials. Each knob is a Live parameter (`Knob 1` to `Knob 16`). |
| Target | A Live parameter that a knob controls: a device parameter, a rack macro, a track's volume, pan or send. |
| Slot | One of a knob's 4 places for a target. Each slot has its own range. |
| Range | A slot's Min and Max: the target's value when its knob is at 0 % and at 100 %. |
| Preset | A saved set of values for all 16 knobs. Each LC3 Mapper has 8. |
| LC3 | The Novation Launch Control 3. It controls one LC3 Mapper at a time: the one that "has" it. |
| Bank | A group of LC3 Mappers on the LC3. There are 4 banks; each LC3 Mapper is in one (its Bank menu, bank 1 by default). On the LC3, Page Up / Down go from bank to bank and Track < > from one LC3 Mapper to the next within a bank. |

## Installation

### The device

Drag `LC3 Mapper.amxd` onto a track. It is the only file needed: the JavaScript code is built
into it. A Set can hold several LC3 Mappers, for example one per track.

### The Launch Control 3 (once)

In Live, open Settings > Link, Tempo & MIDI:

- **Control Surface**: choose `MaxForLive` in a free slot.
- **Input** and **Output** of that slot: the Launch Control 3's **DAW** port (not its main
  MIDI port).
- **No slot may use Novation's `Launch Control 3` script.** Set that Control Surface to
  `None`, not just its ports, and restart Live if needed. Otherwise the script takes the
  buttons (track mute / solo) and repaints their colours over LC3 Mapper's.

The LC3 button, at the bottom left of the device, shows the LC3's status:

| Button text | Meaning |
|---|---|
| `LC3 linked` (orange) | This LC3 Mapper has the LC3. Clicking it links the LC3 again from scratch (see Troubleshooting). |
| `Take LC3` (grey) | Another LC3 Mapper has the LC3, or none does. Click it to bring the LC3 here. |
| `No MaxForLive` (red) | The Control Surface above is missing. |

## The device in Live

Hover over any control: Live's Info View (bottom left of Live's window) says what it does.

### Left column

| Control | What it does |
|---|---|
| Gear button (right of LC3 MAPPER) | Opens the Settings and the help page. Click again to return to the knobs. |
| KNOBS 2 / 4 / 8 / 16 | How many knobs are shown; the device resizes. A hidden knob stops controlling its targets but keeps them: show it again and they come back. |
| 1 to 8 | Recall a preset: the 16 knobs jump to its values. Orange: the current preset. Greyed out: empty. Each is a Live parameter (`Preset 1` to `Preset 8`), so it can be MIDI-mapped. |
| Store | Turn it on, then click a preset to save the current knob values in it. |
| Bank (menu) | The bank this LC3 Mapper is in, 1 to 4 (see "Which LC3 Mapper has the LC3"). Saved with the Set; not automatable. |
| LC3 button | Click it to bring the LC3 to this LC3 Mapper; its bank becomes the LC3's bank. Its text is the LC3's status (see Installation). |

### Knobs

- Turn a knob to move all its targets. Knobs can be automated and MIDI-mapped like any Live
  parameter.
- Click a knob's **name** (or the colour bar above it) to select it. It is highlighted in
  orange and its targets appear in the panel on the right.
- A greyed-out name means the knob controls nothing yet.

### Right panel (the selected knob)

| Control | What it does |
|---|---|
| Name field | Type a name and press Enter (24 characters max). Leave it empty to get `Knob N` back. A knob that still has its default name takes the name of its first target when you map one: the parameter, then its device or track in brackets (for example `Feedback (Echo)`). |
| Colour button | Opens the 16 colours (Live's clip colours). The colour is used for the knob's arc and bar, the panel title and the knob's encoder LED on the LC3. |
| Reset knob | Below the colours (when they are open): clears the knob. Its targets are released, its value goes to 0, its name and colour go back to the defaults. |
| Map | Turn it on, then click a parameter in Live: it becomes this slot's target. |
| Min / Max | The target's value when the knob is at 0 % and at 100 %. Set Min above Max to reverse the direction. |
| x | Removes the target. The parameter goes back to normal. |

Each slot line shows its target as `Device > Parameter`, or `Track > Send A` for mixer
controls. A dash means the slot is empty; Min, Max and x stay greyed out until it has a target.

### Mapping rules

- A mapped target is "taken": Live shows it greyed out, and it follows the knob. Turning the
  knob adds no steps to Live's undo history.
- A parameter can be mapped only once in the Set. Mapping it again shows
  `Already on <knob name>`.
- LC3 Mapper's own parameters cannot be mapped, and a click on anything that is not a
  parameter is refused. Map stays on so you can click again.
- Targets are found again by their position in the Set, which is updated when you move tracks
  or devices. A target whose parameter is deleted disappears from its slot.

### Settings (gear button)

The Settings replace the knobs and the right panel. On their right, a help page lists what
each LC3 control does.

- **Reset all knobs**: clears the whole device. All targets are released, the knobs go to 0
  with their default names and colours, and the presets are emptied. It takes two clicks: the
  first turns the button red (`Click again: reset`) for 3 seconds. The knob count and the bank
  do not change.

## The Launch Control 3

### Quick reference

| Control | Action |
|---|---|
| Encoders | Each encoder turns the knob in the same position in the device, which shows its knobs on two rows like the LC3. With 16 knobs, encoders 1 to 16 are knobs 1 to 16. With 8 knobs, knobs 1 to 4 are on encoders 1 to 4 and knobs 5 to 8 on encoders 9 to 12. |
| Touch an encoder | Shows its screen (name and value) and selects its knob in the device. |
| Buttons 1 to 8 | Recall presets 1 to 8. |
| Shift + buttons 1 to 8 | Save the knobs' values in presets 1 to 8. |
| Track < / Track > | Move the LC3 to the previous / next LC3 Mapper of the bank. After the last comes the first. The track selected in Live does not change. (On the EDIT KNOB page: previous / next knob.) |
| Page Up / Page Down | Move the LC3 to the next / previous bank that has LC3 Mappers (empty banks are skipped; after bank 4 comes bank 1). |
| Shift + Page Up | Shows this LC3 Mapper in Live: selects its track and the device, and opens the device view. |
| Shift + Page Down | Edit mode. Then each press of Page Down (with or without Shift) goes to the next step: EDIT MAP page, EDIT KNOB page, then off. Page Up does nothing in edit mode. |
| Shift + Track < > | Nothing. |

The Mode and Function buttons are not used. The LC3 handles them itself, and pressing Mode +
Function changes the LC3's mode, which breaks the link with LC3 Mapper.

### Screens

- **Main display, at rest**: the bank (`BANK 1`); this LC3 Mapper's place in the bank and its
  track (`2/5 Bass`: the second of 5 LC3 Mappers in the bank, on the track Bass; scrolled when
  too long); then, in large type, the device's name in Live. Rename LC3 Mappers in Live to tell
  them apart here.
  - For 1.5 seconds after a button, the large line says what it did instead: `PRESET 3` (a
    preset recalled) or `STORED 3` (a preset saved).
- **Encoder screen** (when you touch or turn an encoder): the knob's name and its value.
  - A name too long for the screen shows its start. On the encoder you touch or turn, it
    scrolls once to show the whole name (its screen stays up meanwhile), then returns to the
    start.
  - A knob with **one target** shows that target's value as Live displays it (Min and Max
    taken into account): `1.20 kHz`, `-6.0 dB`, `Mid`.
  - A knob with several targets, or none, shows its position from 0 to 100 %.
- Accented letters show without their accent (`Mélodie` shows as `Melodie`): the LC3's screens
  have no accents.

### LEDs

| Control | Normally | When active |
|---|---|---|
| Encoders | The knob's colour; the brightness follows the knob: dim at 0 % | Full brightness at 100 % |
| Buttons 1 to 8 | Grey: a saved preset. Off: an empty preset | Orange: the current preset. Blinking red while Shift is held |
| Track < > | Light blue when the bank has another LC3 Mapper, else off | Off while Shift is held |
| Page Up | Light blue when another bank has LC3 Mappers, else off | Light violet while Shift is held |
| Page Down | Light blue when another bank has LC3 Mappers, else off | Dim orange while Shift is held. Bright orange: EDIT MAP. Yellow: EDIT KNOB |

In edit mode, buttons 1 to 8 and some encoders show other things: see the two edit mode
sections below.

## Which LC3 Mapper has the LC3

The LC3 controls one LC3 Mapper at a time. It moves only when you ask: selecting a track in Live
does not move it.

**Banks.** Each LC3 Mapper is in one of 4 banks, chosen with its Bank menu (bank 1 by default).
A bank can hold any number of LC3 Mappers. Within a bank they are in Set order: those on the
master track first, then those on the tracks from left to right, then those on the return
tracks; on one track, from left to right (an LC3 Mapper inside a rack counts at the rack's
place).

- **Track < >** move the LC3 to the previous / next LC3 Mapper of its bank. They wrap around.
- **Page Up / Page Down** move the LC3 to the next / previous bank that has LC3 Mappers, skipping
  empty banks and wrapping around. The LC3 goes to the LC3 Mapper it was last on in that bank,
  or else to the bank's first. Banks remember this until you quit Live; it is not saved.
- **The LC3 button** on an LC3 Mapper brings the LC3 to it. Its bank becomes the LC3's bank.
  On the LC3 Mapper that already has the LC3, it links the LC3 again from scratch: the LC3
  goes back to DAW mode, then LC3 Mapper redraws its encoders, screens and buttons.
- **Changing the bank** (Bank menu) of the LC3 Mapper that has the LC3 takes the LC3 to that
  bank with it.
- **Opening a Set**: the first LC3 Mapper of bank 1 takes the LC3 (or, if bank 1 is empty, the
  first of the first bank that has LC3 Mappers). If no LC3 Mapper has the LC3 a few seconds
  after the Set opened, that LC3 Mapper takes it.
- **Deleting** the LC3 Mapper that has the LC3 (or its track): another LC3 Mapper takes it at
  once: the one the LC3 was last on in its bank, else the bank's first, else the first of the
  first bank that has LC3 Mappers. If it was the last LC3 Mapper in the Set, the LC3 is released
  completely and returns to its normal mode.
- **Moving** an LC3 Mapper to another track: it takes its new place in its bank.
- **Live starting**: if the `MaxForLive` Control Surface is not ready yet when the Set opens,
  the LC3 Mapper that should take the LC3 takes it as soon as the surface appears.
- **Reconnecting the LC3**: the LC3 Mapper that has the LC3 checks every 2 seconds that the
  LC3 answers. When the LC3 is switched on or plugged in after the Set opened (for example
  through a Push 3 switched on later), or when Live sets up its Control Surfaces again, it
  links the LC3 again within a few seconds.

## Edit mode, EDIT MAP page: map parameters from the LC3

Press **Shift + Page Down**. The LC3's main display then has three lines, each with one job:

| Line | Shows |
|---|---|
| Top | Where you are: `EDIT 1/2 MAP` (step 1 of edit mode). |
| Middle | What to do, or the detail of what just happened: `1-4 map 5-8 clr` (buttons 1 to 4 map, 5 to 8 clear), `Click in Live`, a parameter's name. A name longer than the line (16 characters) scrolls. |
| Bottom (large) | The knob being edited, or what is going on: `SLOT 2 ?`, `PRESS 2 = OK`, `SET 2`... |

What the display shows at each step:

| Step | Middle | Bottom (large) |
|---|---|---|
| Nothing going on | `1-4 map 5-8 clr` | The knob's name |
| Button 2 pressed: waiting for a click | `Click in Live` | `SLOT 2 ?` |
| A parameter clicked: press button 2 to confirm | Its name, for example `Time (Echo)` | `PRESS 2 = OK` |
| Confirmed (1.5 seconds) | The parameter | `SET 2` |
| Confirmed with nothing clicked (1.5 seconds) | `Slot 2` | `NOTHING SET` |
| Button 6: slot 2 cleared (1.5 seconds) | The parameter removed | `CLEARED 2` |
| Refused (1.5 seconds) | The reason's detail | `ALREADY USED` (on another knob: the middle line names it), `NOT ALLOWED` (a parameter of LC3 Mapper itself), `NOT A PARAM` (not a knob or slider) |

After a 1.5-second message, the display goes back to the step before it.

1. **Touch an encoder** to choose which knob to edit.
2. **Press button 1, 2, 3 or 4** to start mapping slot 1, 2, 3 or 4. The button blinks in the
   knob's colour.
3. **Click a parameter in Live.** Its name appears on the middle line of the main display
   (for example `Time (Echo)`, with `PRESS 2 = OK` below it), but nothing is mapped yet. Click
   another parameter to replace it. If the parameter cannot be mapped, the display says why
   for 1.5 seconds (see the table above).
4. **Press the same button again** to confirm: the last parameter you clicked is mapped. If you
   clicked nothing, the slot keeps what it had. Pressing a different button 1 to 4 instead
   cancels this slot and starts that one.
5. **Buttons 5, 6, 7 and 8** clear slots 1, 2, 3 and 4. They are red when the slot has
   something to clear.

On this page, buttons 1 to 4 show the slots: the knob's colour at full brightness (white for
grey knobs) means mapped, a faint glow means empty. The encoders still play their knobs, and
Shift + a button still saves a preset. Moving the LC3 to another LC3 Mapper leaves edit mode.

## Edit mode, EDIT KNOB page: ranges and colour from the LC3

Press **Page Down** again (with or without Shift). Page Down turns yellow and the main display shows
`EDIT 2/2 RANGE` (step 2 of edit mode). Columns 1 to 4 of the LC3 match the knob's slots 1 to 4:

| Control | Columns 1 to 4 | Column 5 |
|---|---|---|
| Top encoders (1 to 5) | Min of slots 1 to 4 | The knob's colour (16 colours) |
| Bottom encoders (9 to 12) | Max of slots 1 to 4 | |
| Buttons 5 to 8 | Put slots 1 to 4 back to 0-100 % (yellow when they are not) | |

- Each encoder screen shows the parameter of its slot (for example `Time`, without its
  device), then `MIN` or `MAX` and the value as Live displays it, for example `MIN 200 Hz` or
  `MAX 8.0 kHz` (a percentage of the parameter's range while Live's value is not known). The
  colour encoder shows `COLOUR` and the colour's name. The name of the encoder you touch or
  turn scrolls once if it is too long for its screen (the screen stays up meanwhile), then
  returns to the start.
- The main display shows `EDIT 2/2 RANGE` on top. Below:
  - before you use an encoder: a reminder, `Min 1-4 Max 9-12`, and the knob's name in large
    type;
  - then: the slot and its parameter, for example `S2 Time (Echo)` (scrolled when too long),
    and in large type the last value set, for example `MAX 8.0 kHz`.
- Encoders of empty slots, and the encoders not listed above, stay dark and do nothing.
- **Track < >** select the previous / next knob. Touching an encoder does not change the knob
  on this page.
- Press **Page Down** a third time to leave edit mode: the encoders play their knobs again.

## Presets

- Each LC3 Mapper has 8 presets. A preset holds the values of all 16 knobs.
- **Recall**: buttons 1 to 8 on the device or on the LC3. The knobs move, so a knob with
  automation has it suspended (Live's "Re-Enable Automation" button lights up), as with any
  Live parameter.
- **Save**: Store then a preset on the device, or Shift + a button on the LC3.

## Push

On Push, the device's parameters come in banks of 8: `Knobs` (or `Knobs 1-8` and `Knobs 9-16`
with 16 knobs), then `Presets`. Push shows the Live parameter names (`Knob 1`...), not the
names given in the device, and not their colours: Live reads parameter names only when the
device loads.

## What is saved

Targets, ranges, names, colours, presets and the bank are saved with the Set and in the
device's Live presets. Which LC3 Mapper each bank was last on is not saved.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| The LC3 button shows `No MaxForLive` | No `MaxForLive` Control Surface on the LC3's DAW port. See Installation. |
| LC3 buttons change colour by themselves, or mute / solo tracks | Novation's `Launch Control 3` script is active. Set its Control Surface to `None` and restart Live. |
| A parameter is refused when mapping | It is already on another knob (`Already on ...`), or it belongs to LC3 Mapper itself. |
| The LC3 stopped controlling LC3 Mapper after Mode + Function | Those buttons switch the LC3 to another of its own modes. Do not use them with LC3 Mapper. Click the LC3 button on an LC3 Mapper to link it again. |
| The LC3 is plugged in and in its normal mode, but the LC3 button says `LC3 linked` | The LC3 was unplugged or switched off, and restarted in its normal mode. Click `LC3 linked`: the LC3 is linked again. |
| Something did not work as expected | Open the Max Console (click Edit on LC3 Mapper's title bar, then in Max: *Window > Max Console*, Cmd+M): each LC3 Mapper writes there one line per event, with the time (see *The log*). Copy the last lines and send them with a description of what you did. |
| Track < > or Page Up / Down are off and do nothing | There is nowhere to go: no other LC3 Mapper in this bank, or no other bank with LC3 Mappers. |

### The log

Each LC3 Mapper writes what happens in the Max Console (Max's window of messages), one line per event: when it starts,
links or hands over the LC3, a turn, a button or an arrow on the LC3, a target mapped or
cleared, a preset recalled or stored. A line starts with `LC3M`, the device's id (each LC3
Mapper has its own), `L` (the LC3) or `M` (the device), and the time. When Live keeps Max for
Live waiting, for example while a device is added, a `stall` line says for how long. Moving a
knob with the mouse or by automation writes nothing.

## Version history

- **2.5** (2026-12-20): each LC3 Mapper writes a log of what happens in the Max Console (see
  *The log*, under Troubleshooting).

- **2.4** (2026-12-19): the LC3 is linked again after it is unplugged or switched off.
  - Clicking `LC3 linked` links the LC3 again from scratch (before, it did nothing).
  - When the LC3 is switched on or plugged in after the Set opened, or Live sets up its Control
    Surfaces again, the LC3 Mapper that has the LC3 links it again within a few seconds.
  - When Live starts and the `MaxForLive` Control Surface comes up after the Set has opened,
    the LC3 is taken as soon as the surface appears.
- **2.3** (2026-12-18): the device's description (Live's Info View) says it is made for the
  Launch Control 3 hardware controller.
- **2.2** (2026-12-17): less work for Live when the LC3 moves between LC3 Mappers and when a
  Set opens, with many LC3 Mappers.
- **2.1** (2026-12-17): the Bank menu is wider, so it shows the whole bank name (`Bank 1`).
- **2.0** (2026-12-16): banks replace following the selected track.
  - Each LC3 Mapper is in one of 4 banks (the new Bank menu, bank 1 by default). Track < > go
    through the LC3 Mappers of a bank (master, tracks, return tracks); Page Up / Down go from
    bank to bank, back to the LC3 Mapper last used there. All four arrows wrap around.
  - Edit mode is now Shift + Page Down; in edit mode, Page Down goes to the next step and Page
    Up does nothing. Shift + Track < > do nothing.
  - The LC3 no longer follows the track selected in Live. Lock and Sticky are removed.
  - The device's status line became the LC3 button: click it to bring the LC3 here.
  - Main display at rest: the bank, the place in the bank and the track, the device's name.
    The arrows light up only when they lead somewhere.
- **1.9** (2026-12-14): opening a Set always links the LC3. An LC3 Mapper of a Set closed
  before could still count as the one that had the LC3 (even locked), so no LC3 Mapper of the
  new Set took it. Such a leftover is now ignored, and the LC3 is checked again a few seconds
  after the Set opens.
- **1.8** (2026-12-14): clearer edit-mode display on the LC3.
  - Each line has one job: the step (`EDIT 1/2 MAP`, `EDIT 2/2 RANGE`), what to do or the
    detail (16 characters at most), and in large type the knob edited or what is going on.
  - `SET 2`, `CLEARED 2` and refusals show for 1.5 seconds, then the display goes back.
  - Scrolling fixed: the main display was not redrawn, and an encoder's screen went away
    before its name moved.
- **1.7** (2026-12-14): clearer LC3 screens.
  - Accented letters show without their accent instead of disappearing.
  - A knob's automatic name puts the parameter first: `Feedback (Echo)`.
  - The name of the encoder in use scrolls when it is too long, when playing too.
  - EDIT KNOB page: each encoder shows its slot's parameter and its Min or Max as Live displays
    it; the main display shows the slot, its parameter and the last value set.
  - Short messages on the main display at rest: `PRESET 3`, `STORED 3`, `LOCKED`, `UNLOCKED`.
- **1.6** (2026-12-14): in edit mode, the LC3's main display uses three lines. The full name of
  the parameter clicked gets its own line and scrolls when it is too long; the state
  (`SLOT 2 ?`, `SET 2`, `REFUSED`) is shown large below it. On the EDIT KNOB page, the name of
  the encoder in use scrolls too.
- **1.5** (2026-12-13)
  - A knob with its default name takes the name of its first target when it is mapped, from
    the device or from the LC3.
  - On the LC3, a knob with one target shows that target's value as Live displays it
    (`1.20 kHz`, `-6.0 dB`) instead of a percentage.
- **1.4** (2026-12-13)
  - New EDIT KNOB page on the LC3 (Page Down twice): set each slot's Min and Max and the knob's
    colour with the encoders.
  - Pin A / Pin B removed. Shift + Track < > now do the same as Track < >.
  - Performance pass: much less work for Live with many LC3 Mappers in a Set.
  - Moving an LC3 Mapper to another track is followed. Deleting the LC3 Mapper that has the LC3
    hands it to another one.
- **1.3** (2026-12-11)
  - EDIT MAP: a button starts mapping, the parameter clicked in Live appears on the LC3's
    screen, the same button confirms.
  - Deleting the LC3 Mapper that has the LC3 hands it to another LC3 Mapper; deleting the last
    one releases the LC3.
- **1.2** (2026-12-09): Track < > move the LC3 to the previous / next LC3 Mapper; the Lock
  follows.
- **1.1** (2026-12-09): renamed LC3 Mapper (it was Mapper). 16 knobs by default. Reset knob and
  Reset all knobs.
- **1.0** (2026-12-09): first release. 2 to 16 knobs with 4 targets each, ranges, names and
  colours, 8 presets, the Launch Control 3 (screens, LEDs, presets, navigation, Lock, edit
  mode, Sticky), Push banks, Settings and help page.
