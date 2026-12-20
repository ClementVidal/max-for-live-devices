# LC3 Mapper: the log

Every LC3 Mapper writes what happens in the **Max Console** (click Edit on the device's title
bar, then in Max: *Window > Max Console*, Cmd+M): one line per event. Copy the last lines and read them with this
page to see what the user did and whether the devices did what they should.

## Line format

```
LC3M 1234.L 20:47:03.120 turn: knob 3 (encoder 3), from 42 %
     |    |  |            |
     |    |  |            the event
     |    |  local time, to the millisecond
     |    L: launchcontrol.js (the LC3), M: mapper.js (knobs, targets, presets)
     the device's Live id (one per LC3 Mapper; it changes when the Set is reopened)
```

Max may put the object's name (`v8` or `js`) before the line. Two devices of the same Set have
different ids: follow one id to follow one LC3 Mapper. An L line and an M line with the same id
are the same device.

One line per **action**, never one per value. A turn is one line when it starts; automation
and the mouse moving the knobs write nothing.

## Events

### Life of a device

| Line | Meaning |
|---|---|
| `L start: N LC3 Mappers in the Set, LC3 with X` | The device is loaded (Set opened, device added, duplicated). X: the id of the LC3 Mapper that had the LC3, or `nobody`. |
| `M start: N knobs, R live.remote~ of 64 with a target` | Its mapping is ready: R knobs x slots drive a parameter. |
| `M saved state loaded: R targets found[, F not found (knob/slot k/s ...)]` | The mapping saved in the Set. "Not found": the parameter's path no longer leads anywhere (device deleted or moved while the Set was closed). |
| `L deleted [(it had the LC3)]` | The device (or its track) is deleted. |
| `L moved to another track` | The device was moved. |
| `L stall: Live busy for T ms (N LC3 Mappers in the Set)` | Live kept Max's low-priority thread busy for T ms: everything in Max for Live waited (LC3, screens, the Live API). Logged once per freeze. After a `start` or `deleted`: the time Live took to add or delete a device. |
| `L error in <task>: <message>` | A bug: report it. |

### Who has the LC3

| Line | Meaning |
|---|---|
| `the LC3 goes to the first LC3 Mapper of bank B` | At Set open: this one takes it. |
| `nobody has the LC3 since the Set opened: taking it` | A later check found it free (an LC3 Mapper slow to load). |
| `linked: K knobs on encoder CCs ..., bank B` | This one has the LC3 now: DAW mode, controls grabbed, LEDs and screens painted. |
| `unlinked: the LC3 left in DAW mode for another LC3 Mapper` | Handed over (arrows, LC3 button elsewhere). The next one should write `linked` within a second. |
| `unlinked: the LC3 back to standalone` | The last LC3 Mapper deleted: the LC3 is back in its own mode. |
| `another LC3 Mapper (X) has the LC3: released` | X took it (its LC3 button). |
| `taking the LC3 (handed over)` | It receives the LC3 from an arrow. |
| `the LC3 Mapper X did not take the LC3: taken back` | A hand-over failed: the LC3 came back. |
| `the LC3 Mapper that had the LC3 was deleted: taking it` | Taken after the owner was deleted. |
| `no LC3 Mapper took the LC3: back to standalone` | Handed over to nobody. |
| `the LC3 Mapper X that had the LC3 is gone: the LC3 is free` | A closed Set's owner was still in Max's memory. |
| `LC3 button: taking the LC3` / `LC3 button: linking the LC3 again ...` | The device's LC3 button was clicked (M writes `LC3 button clicked` first). |
| `Live's control surfaces changed: linking the LC3 again` | Live set up its Control Surfaces again (LC3 unplugged and plugged back, MIDI preferences). |
| `a control surface came up: taking the LC3` | The `MaxForLive` surface appeared late (Live starting). |
| `no MaxForLive control surface (surfaces: ...)` | No `MaxForLive` Control Surface in Live's preferences. |
| `LC3 probe: ...` | The LC3's first answer to the presence check (once). |
| `the LC3 does not answer (switched off or unplugged?)` | Two checks unanswered (every 2 s). |
| `the LC3 answers again (switched on or plugged in): linking it again` | It came back: linked again. |
| `moved to bank B, the LC3 with it` | The Bank menu changed while it had the LC3. |

### What the user does on the LC3 (L)

| Line | Meaning |
|---|---|
| `turn: knob k (encoder e), from v %` | A turn starts (a second without moving ends it). |
| `button p: preset` / `preset (empty)` | Bottom button p: recall preset p (nothing if empty). |
| `button p: store preset` | Shift + button p: save the knobs in preset p. |
| `button p: map slot s` / `clear slot s` | Edit mode, EDIT MAP page. |
| `button p: EDIT KNOB` | Edit mode, EDIT KNOB page (5-8: a range back to 0-100 %). |
| `key Track > / Track < / Page Up / Page Down [with Shift] [(EDIT MAP / EDIT KNOB)]` | An arrow. Then a hand-over line (`Track >: LC3 handed to ...`), or `no other LC3 Mapper ...`. |
| `edit mode: EDIT MAP / EDIT KNOB / off` | Shift + Page Down, then Page Down. |
| `EDIT KNOB turn: encoder e` | A turn on the EDIT KNOB page (a range or the colour). |
| `Shift + Page Up: this LC3 Mapper shown in Live` | |

### What changes in the device (M)

| Line | Meaning |
|---|---|
| `knob k slot s mapped: Device > Parameter (R live.remote~ with a target)` | A target was set (mouse or LC3). |
| `knob k slot s not mapped: <reason>` | A click refused (not a parameter, already used, LC3 Mapper itself). |
| `knob k slot s cleared: ...` | A target removed. |
| `knob k slot s: its target is gone (...)` | Its parameter was deleted in Live. |
| `preset p: recalled / stored / empty, nothing done` | A preset button (device, LC3, MIDI mapping, automation). |
| `preset p: stored (Shift on the LC3)` | |
| `knob count: N`, `bank: B`, `knob k renamed: ...`, `knob k reset`, `all knobs reset, ...` | Settings and the knob panel. |
| `Push: Live sees N banks: ...` | The banks shown on Push. |

## What normal looks like

- **Set opened** (3 LC3 Mappers): three `L start` and three `M start` lines (plus `saved state
  loaded`), then `the LC3 goes to the first LC3 Mapper of bank 1` and `linked` from one of
  them, within a second or two. `stall` lines while the Set loads are expected.
- **Arrow (Track >)**: `key Track >`, `Track >: LC3 handed to the LC3 Mapper X`, `unlinked: ...
  for another LC3 Mapper`, then from X: `taking the LC3 (handed over)`, `linked`. All within
  about a second.
- **Device added**: other devices may write `stall: Live busy for T ms`, then the new one
  writes `start`. T is the cost of adding it.
- **LC3 switched on after the Set**: `the LC3 does not answer` (it was off), then `the LC3
  answers again ...`, `linked`.

## Signs of a problem

- `unlinked: ... for another LC3 Mapper` with no `linked` from another id after it.
- `linked` from two ids without an `unlinked` or `released` between them.
- A `turn` or `button` line while the LC3 seems to do nothing: the LC3 Mapper got it, look at
  what followed. No line at all: the LC3's messages did not reach this LC3 Mapper (another mode
  on the LC3, the control surface, or another LC3 Mapper has it).
- `stall` lines of several seconds outside a Set load or a device added or deleted.
- `error in ...`, `could not register ...`, `saved state loaded: ... not found`.
