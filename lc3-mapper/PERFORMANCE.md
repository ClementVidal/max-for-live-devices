# LC3 Mapper: performance report (version 2.2)

Measures redone on 2026-12-17 for the banks (2.1) and after their fix (2.2), see "Versions 2.1
and 2.2: banks". The rest of the report comes from the pass made on 2026-12-13 (version 1.4)
on `launchcontrol.js` (the link with the Launch Control 3) and `mapper.js` (the knobs and their
targets).

## In short

- **Audio is not at stake.**
  - The device's JavaScript never runs in the audio thread: Max does not allow the Live API in
    the high-priority thread.
  - Knob values go to their targets through `live.remote~`, the object made for that (no undo,
    no Live API call per value).
- **What could weigh is Live's interface.** Live API calls run on the main thread. The pass
  therefore counted these calls for each event, and reduced those that grew with the number of
  Mappers or mappings.
- **Two bugs found while measuring**, fixed:
  - after **moving** a Mapper to another track, the LC3 stayed dark (no Mapper took it back);
  - **deleting** the linked Mapper released then grabbed the LC3's 49 controls again: 98
    rebuilds of Live's MIDI map at once.
- Nothing in the device loops forever. Each repeated task has a fixed, low rate, and each walk
  through the Live API has a limit.

## How it is measured

`lc3-mapper/test/perf.js` loads 1, 4 or 16 LC3 Mappers in a fake Live Set that shares the
Global, as in Max, with a virtual clock. For each event, it counts:

| Column | What it is |
|---|---|
| api | `LiveAPI` objects created (the main cost of an access to Live) |
| get / call | Live property reads / function calls |
| cb | observer callbacks received by the JavaScript |
| task | `Task` runs (timers) |
| midi | messages sent to the LC3 |
| grab | `grab_control` / `release_control`: each makes Live rebuild its MIDI map |
| observers | active observers after the event |

These are **counts, not times**: the real duration of a Live API call can only be measured in
Live. To run the measure again:

```bash
node lc3-mapper/test/perf.js
```

## What runs all the time (Set at rest)

| What | Rate | Cost |
|---|---|---|
| Each Mapper's poll (`launchcontrol.js`) | every 100 ms | reads the shared Global, no Live call; 1 `get` per second to see whether the device was moved |
| Checking the targets' paths (`mapper.js`) | every second | 8 slots of 64 per second, 1 LiveAPI object per mapped slot; full round in 8 s |
| Sending MIDI to the LC3 | every 10 ms, **only** while messages are waiting | stops as soon as the queue is empty |
| Value LEDs | grouped every 40 ms while turning | nothing at rest |

At rest, with 16 Mappers: 160 polls per second (variable reads, about a microsecond each), 16
`get` per second, and at most 128 LiveAPI objects per second if all 16 Mappers have all 64
slots mapped. With 4 Mappers of 16 mappings: 8 per second.

### Active observers

| Who | Count | Role |
|---|---|---|
| Each Mapper | 2 | its track's name, the device's name (the selected track is no longer observed since 2.0) |
| Each Mapper (`mapper.js`) | 2 | tracks and return tracks added, deleted or moved |
| **Only** the Mapper that has the LC3 | 49 | 16 encoders, 16 touches, 8 buttons, Shift, Track / Page |

Before the pass, each Mapper that had had the LC3 once **kept its 49 observers**. In a Set of
16 Mappers gone through, that made up to 830 observers, and each encoder value called all 16
Mappers. Now they are released as soon as a Mapper lets go of the LC3: 81 observers for 16
Mappers (97 in 1.4), and an encoder value calls only one Mapper.

## Event by event (16 Mappers, version 1.4)

| Event | api before → after | Other changes |
|---|---|---|
| Opening the Set | 231 → 199 | once; 49 grabs (controls grabbed once for the whole Set) |
| Selecting a track **without** a Mapper | 81 → **0** | the selected track comes from the notification; each Mapper publishes its track in the Global |
| Selecting another Mapper's track | 109 → 56 | 56: the Mapper that takes the LC3 creates its 49 observers |
| Turning an encoder (100 values) | 0 → 0 | cb: 1 Mapper called per value instead of all those that had had the LC3 |
| Track > (to the next Mapper) | 20 → 69 | +49: the new Mapper's observers (the price of releasing them above, once per change) |
| Adding a Mapper | 11 → 9 | |
| Moving a Mapper to another track | 87 → 65 | **fixed**: the LC3 now follows the moved Mapper |
| Deleting the Mapper that has the LC3 | grabs 98 → **49** | no more DAW off / on or clearing of the LC3: it goes on as in a Track > |

## Adding, deleting, moving

**Adding a Mapper:**
- it finds its track (2 to 3 reads), registers in the Global with its bank and creates its 2
  observers;
- `mapper.js` sends the state to the 64 `live.remote~` and creates its Push banks and its 2
  observers;
- the other Mappers do nothing.

**Deleting a Mapper:**
- it removes itself from the Global, stops its observers and its 13 timers, even though Max
  frees the instance anyway;
- **if it had the LC3**, it lets go as in a Track >: LEDs and DAW mode stay, and another Mapper
  takes it within a second (the last that had it in the LC3's bank, else the first of that
  bank, else the first of the first non-empty bank). If nobody takes it within 5 s, the LC3
  goes back to its normal mode;
- if it was the **last** Mapper of the Set, the LC3 is given back to Live (controls released,
  normal mode).

**Moving a Mapper:**
- on the same track: nothing to do;
- to another track: it notices within a second (1 read per second). It then follows its new
  track's name and takes its new place in its bank;
- the paths of the mapped parameters, saved with the Set to find the targets again when it
  reopens, are checked again at once when tracks move, and otherwise within 8 s.

**Dragging a range** (device field or encoder in EDIT KNOB): the Set's state is saved once the
gesture is over (300 ms), no longer at each step.

**Value on the LC3's screen** (1.5): only the Mapper that has the LC3 works it out, and only for
a knob with one target. One Live API call (`str_for_value`) per knob that moves, at most every
40 ms (25 per second while turning), from a Task (never in the high-priority thread, where
automation moves the knobs). Nothing when the value has not changed; the parameter's min / max
is read once. Mappers without the LC3 do nothing, even with automation.

## Versions 2.1 and 2.2: banks

Since 2.0 the LC3 no longer follows the selected track: **selecting a track no longer costs any
Live call** (only the usual poll). The arrows move the LC3 from one Mapper to another within a
bank (Track < >) or from one bank to another (Page Up / Down).

LiveAPI objects created (api) with 16 Mappers (half of them in bank 2), in 2.1 then in 2.2; the
other columns do not change between the two:

| Event | api 2.1 | api 2.2 | get | call | midi | grab |
|---|---|---|---|---|---|---|
| Opening the Set | 933 | **197** | 131 | 356 | 209 | 49 |
| At rest, 10 s | 30 | 30 | 160 | 0 | 0 | 0 |
| 8 Mappers moved to bank 2 | 48 | 16 | 16 | 9 | 9 | 0 |
| Selecting a track | 0 | **0** | 16 | 0 | 0 | 0 |
| Turning an encoder (100 values) | 0 | 0 | 0 | 1 | 1 | 0 |
| Track > (next Mapper of the bank) | 213 | **53** | 35 | 255 | 206 | 0 |
| Page Up (bank 2) | 340 | **68** | 19 | 255 | 206 | 0 |
| Take LC3 button (on another Mapper) | 150 | 54 | 35 | 246 | 197 | 0 |
| Adding a Mapper | 61 | 27 | 40 | 9 | 9 | 0 |
| Moving a Mapper to another track | 61 | 27 | 25 | 9 | 9 | 0 |
| Deleting the Mapper that has the LC3 | 213 | 69 | 35 | 304 | 206 | 49 |

**Regression of 2.0, fixed in 2.2**: compared with 1.4, opening the Set (199 → 933 LiveAPI
objects), Track > (69 → 213) and Page Up (340) created many more. The cause:
`orderedMappers()` (the order of a bank's Mappers) created one LiveAPI object per Mapper of the
Set on every call, and it was called several times per event: when the Set opens, each of the
16 Mappers looks for who should take the LC3; after a hand-over, the Mapper that has the LC3
redraws the screen and the 4 arrows, and Page Up goes through up to 3 banks. These objects are
created on the main thread, not the audio thread, and none piles up (observers stay at 81).
2.2 keeps this order in the Global, shared by all Mappers: it is worked out again when the list
of Mappers or the banks change, and after 1 s at most (`ORDER_MS`: a track moved in Live
changes the order without telling anyone). An event therefore costs at most one read of the
order (16 LiveAPI objects with 16 Mappers). In `perf.js`, events follow each other within less
than a second of real time: each benefits from the order kept by the one before, and in Live a
lone event can cost these 16 objects on top.

## Version 2.4: Live parameters

Each LC3 Mapper declared **81 Live parameters**: the 16 knobs, the 8 presets, the Bank menu, the
knob count and the mapping state (saved), and 57 hidden ones, the buttons of the interface and
the Min / Max boxes. Hidden parameters are neither saved nor automatable, but Live still knows
them: with 16 LC3 Mappers, about 1300 parameters. 2.4 makes the 46 interface buttons plain
controls (`parameter_enable 0`): **35 parameters** per LC3 Mapper (560 with 16). The 8 Min / Max
boxes stay hidden parameters (their range is a parameter attribute).

Whether this makes adding and deleting devices faster in Live cannot be measured here. To
check: add and delete a few devices in a Set with many LC3 Mappers in 2.3 and in 2.4, and in a
copy of the Set with none.

## What cannot be checked here

- **Real times** in Live: the measure counts the calls, it does not time them. To check:
  1. open a Set with many Mappers;
  2. turn an encoder, run through Track < > and Page Up / Down quickly;
  3. watch whether Live's interface stays smooth (Live's CPU meter measures audio, not the
     interface).
- **Moving a device in Live**: the Cycling '74 docs do not say whether Live keeps the
  JavaScript instance or creates it again. Both cases are handled: if it is created again, it
  is an addition plus a deletion, and the LC3 is taken over again.
- **Observers stopped** with `property = ""`: this is common practice, but the docs do not
  describe it. If Live did not stop them, the cost would go back to what it was (callbacks
  ignored by the Mappers without the LC3), without a bug.
