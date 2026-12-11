// Arpeggiation — an MPE step-sequencer arpeggiator. Embedded in Arpeggiation.amxd by build.py
// ([v8 @embed 1]); keep it ES5-compatible.
//
// The device is an MPE MIDI effect (patcher "is_mpe": 1): each held note arrives on its own
// MIDI channel, with its own pitch bend, slide (CC74) and pressure (channel pressure).
//
// The sequence: 1 to 32 steps, one per Rate. Each step is ON or OFF and has a note number
// (1..7), a velocity and a gate (0..100 %, drawn in the Velocity and Gate tabs):
//  - the note number picks a note of the held chord, counted from the lowest pitch (1) up; a
//    chord has at most 7 notes (higher ones are ignored); a number the chord doesn't have
//    plays nothing;
//  - an OFF step holds the previous note: it lasts over its step and the OFF steps after it
//    (a tie), and its gate is a share of that whole length.
// Gate and Velocity each have a knob (a Live parameter, MIDI-mappable) and can be driven by one
// MPE dimension (Pitch, Slide or Pressure):
//   value = Min + (Max - Min) * step * knob * mpe
// where step, knob and mpe are 0..1 (mpe is 1 when no MPE source is attached). Expressions are
// read at the start of each step, from the note that step plays (see mpeValue). An expression
// that drives a modulation is not sent on to the instrument, unless its Thru is on (Settings).
//
// Where the sequence is: with Retrig on, a new chord (played once every key is up) starts it
// from step 1. With Retrig off, while Live plays, the step follows Live's song position (step 1
// on bar lines when the sequence divides the bar); stopped, it starts from step 1 on the first
// key and keeps going.
//
// Timing: JS runs in Max's low-priority thread, so it never decides when a note starts. A clock
// ([metro]) beats the grid in the high-priority thread. At each beat the patch flushes a [coll]
// of prepared notes into a [pipe] (each note at its offset: swing), and starts a [delay] that
// wakes this script ("pre") a little before the next beat to prepare the next step into the
// [coll]. Note offs are sent from here (a few ms of jitter on a note's length only). When
// nothing was prepared for a beat (the first one), the step plays at once.
//
// The pattern is stored in a [pattr] that is a hidden Live parameter (saved with the Set): every
// edit sends it there, and it sends it back when the Set loads ("pattern ...").
//
// Inlet messages (from the patch, and "edit" from the step view):
//   bang                  live.thisdevice: Live API ready
//   int                   a MIDI byte from [midiin]
//   grid                  a beat of the clock (after the patch flushed the [coll])
//   pre                   the [delay] after a beat: prepare the next step
//   hold v / retrig v / rate i / steps n / swing v / prange v
//   knob m v              modulation m's knob, v in 0..100
//   src m i / lo m v / hi m v (Min, Max)
//   rel v / dz v          Settings, for every modulation: relative reading, dead zone (%)
//   thru d v              Settings: Slide (2) / Pressure (3) go on to the instrument even
//                         when they drive a modulation
//   ptrack v              Settings: the instrument gets the fingers' bend (Pitch tracking)
//   gear v                the Settings view is open (1) or closed (0)
//   sel m v               modulation m's name clicked: show it in the panel
//   tab i                 the step view shows Notes (0), Velocity (1) or Gate (2)
//   dice                  randomize what the current tab shows, over the steps in use
//   edit s f v            from the step view: step s, field f (0 on, 1 note, 2 vel, 3 gate) = v
//   pattern ...           from the [pattr]: the stored pattern (see patternList)
//
// Outlets:
//   0: unused (MIDI goes out whole through outlet 4, see send())
//   1: synced clock: "interval 16n", 1 / 0 -> [metro @quantize]
//   2: free clock:   "interval <ms>", 1 / 0 -> [metro]
//   3: "k status pitch vel offset" / "clear" -> [coll] (the next beat's notes)
//   4: "status pitch vel offset" / "clear"   -> [pipe] (notes to play now + offset)
//   5: ms -> right inlet of the [delay] that sends "pre"
//   6: "setwidth w" -> [live.thisdevice] (the Settings view is wider: help card)
//   7: the step view (v8ui): "pat ...", "steps n", "tab i", "play i" (-1: none)
//   8: the pattern list -> [pattr] (stored with the Set)

autowatch = 0;
inlets = 1;
outlets = 9;

// ---------------------------------------------------------------- constants

var RATES = [                      // [label, Max note value, length in quarter notes]
    ["1/4", "4n", 1], ["1/8D", "8nd", 0.75], ["1/8", "8n", 0.5], ["1/8T", "8nt", 1 / 3],
    ["1/16D", "16nd", 0.375], ["1/16", "16n", 0.25], ["1/16T", "16nt", 1 / 6],
    ["1/32", "32n", 0.125], ["1/32T", "32nt", 1 / 12], ["1/64", "64n", 0.0625]
];
var SOURCES = ["None", "Pitch", "Slide", "Pressure"];
var MPE_BEND_RANGE = 48;           // semitones of a full MPE pitch bend (MPE default)
var MAX_STEPS = 32;
var MAX_NOTES = 7;                 // notes of the chord a step can pick; higher ones are ignored
var PATTERN_VERSION = 1;
var FIELDS = 4;                    // per step: on, note, velocity, gate

// Modulations: index, Live names, default range. Same order as build.py MODS.
var MODS = [
    { key: "gate", title: "GATE", unit: "%", lo: 10, hi: 100, knob: 72,
      help: ["Note length, % of the step (a tie: all its steps).",
             "Gate = Min + (Max − Min) × step × knob × MPE",
             "No MPE source: MPE = 1. Over 100 %: legato."] },
    { key: "vel", title: "VELOCITY", unit: "", lo: 0, hi: 127, knob: 100,
      help: ["Velocity of the note each step plays.",
             "Velocity = Min + (Max − Min) × step × knob × MPE",
             "No MPE source: MPE = 1."] }
];
var GATE = 0, VEL = 1;
var TABS = ["Notes", "Velocity", "Gate"];

var THEME = {
    text: [0.88, 0.89, 0.91, 1],
    dim: [0.47, 0.49, 0.54, 1],
    accent: [1.0, 0.66, 0.26, 1]
};

// ---------------------------------------------------------------- settings (from the UI)

var settings = {
    hold: false, retrig: false, rate: 5, steps: 16, swing: 0, pitchRange: 12,
    thru: [false, false, false, false],  // by MPE dimension (1 pitch, 2 slide, 3 pressure)
    rel: true, dz: 0.05,                 // MPE reading, for every modulation
    pitchTrack: false                    // the instrument gets the fingers' bend
};
var mods = [];
for (var i = 0; i < MODS.length; i++)
    mods.push({ knob: MODS[i].knob / 100, src: 0, lo: MODS[i].lo, hi: MODS[i].hi });
var selected = 0;
var tabIndex = 0;

// ---------------------------------------------------------------- the pattern

// One entry per step, MAX_STEPS of them; the first settings.steps are played.
// on: 1 / 0 (0 = tie), note: 1..7, vel and gate: 0..100 (%).
var pat = { on: [], note: [], vel: [], gate: [] };
function defaultPattern() {
    for (var s = 0; s < MAX_STEPS; s++) {
        pat.on[s] = 1;
        pat.note[s] = s % 3 + 1;   // 1 2 3 1 2 3...: up a 3-note chord
        pat.vel[s] = 100;
        pat.gate[s] = 100;
    }
}
defaultPattern();

// ---------------------------------------------------------------- MIDI state

// Expression of each channel (1..16), as last received. Pitch: 14-bit bend, centre 8192.
var chans = [];
for (var c = 0; c <= 16; c++) chans.push({ bend: 8192, slide: 0, press: 0 });

// Held notes, in the order they were played: {pitch, ch, vel, order, down, expr}
// `expr` is a frozen copy of the channel's expression once the key is up (Hold).
var notes = [];
var orderCounter = 0;
var lastTouched = null;            // note shown on the meters

var sounding = [];                 // notes planned or on: {ch, pitch, onAt, offAt, task}
var pos = 0;                       // the next step, when counted (see nextStep)
var stepCount = 0;                 // steps since the arp started (swing while Live is stopped)
var preparedStep = -1;             // the step in the [coll], shown when its beat comes

// Transport
var playing = false;
var tempo = 120;
var freeRunning = false;
var syncRunning = false;
var ready = false;
var prepared = false;              // the next beat's notes are in the [coll]
var collIndex = 0;
var MAX_LEAD = 30;                 // ms before a beat that the next step is prepared

// ---------------------------------------------------------------- scheduling
// Note offs, from here (cancellable: a retriggered note drops the previous one's off).

var pendingTasks = [];
function later(ms, fn) {
    var t = new Task(function () {
        var k = pendingTasks.indexOf(t);
        if (k >= 0) pendingTasks.splice(k, 1);
        fn();
    }, this);
    pendingTasks.push(t);
    t.schedule(Math.max(0, ms));
    return t;
}

function cancelTask(t) {
    var k = pendingTasks.indexOf(t);
    if (k >= 0) pendingTasks.splice(k, 1);
    t.cancel();
}

function cancelPending() {
    for (var k = 0; k < pendingTasks.length; k++) pendingTasks[k].cancel();
    pendingTasks = [];
}

function clockMs() { return Date.now(); }

// ---------------------------------------------------------------- math

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

function quarterMs() { return 60000 / (tempo > 0 ? tempo : 120); }
function stepMs() { return RATES[settings.rate][2] * quarterMs(); }
// How long before a beat its step is prepared: room for this thread to be late.
function leadMs() { return Math.min(MAX_LEAD, stepMs() / 2); }

// The MPE input of modulation m for a note, 0..1.
//  - Pitch: the bend away from the note's pitch (relative: from the bend the note started
//    with), in either direction, reaching 1 at `pitchRange` semitones.
//  - Slide: CC74 / 127 (relative: the distance from where the note started, 1 at 64 away).
//  - Pressure: channel pressure / 127, always absolute.
// Then the dead zone: the first `dz` of the travel gives 0, the rest is spread over 0..1.
function expressionOf(note) {
    if (note.down || !note.expr) return chans[note.ch];
    return note.expr;
}

function mpeValue(note, m) {
    var md = mods[m], src = md.src;
    if (!src) return 1;
    var e = expressionOf(note), base = settings.rel && note.base ? note.base : null;
    var x;
    if (src === 1) {
        var semis = Math.abs(e.bend - (base ? base.bend : 8192)) / 8192 * MPE_BEND_RANGE;
        x = semis / Math.max(1, settings.pitchRange);
    } else if (src === 2) {
        x = base ? Math.abs(e.slide - base.slide) / 64 : e.slide / 127;
    } else {
        x = e.press / 127;
    }
    x = clamp(x, 0, 1);
    var dz = clamp(settings.dz, 0, 0.99);
    return x <= dz ? 0 : (x - dz) / (1 - dz);
}

// The value of modulation m for a note on a step: Min + (Max - Min) * step * knob * mpe
// (step: the step's own value, 0..1; 1 when not given).
function modValue(m, note, stepValue) {
    var md = mods[m];
    var t = (stepValue === undefined ? 1 : stepValue) * md.knob * mpeValue(note, m);
    return md.lo + (md.hi - md.lo) * t;
}

// ---------------------------------------------------------------- MIDI output

// A MIDI message out, whole, through the [pipe] (no delay): the pipe sends it from Max's
// high-priority thread, as it sends the notes. Sent byte by byte from here (the low-priority
// thread), its bytes could interleave with a note's and corrupt both (a note-off landing with
// the next note-on, at gate 100 %; an MPE bend with a note). Missing bytes are -1, dropped
// after the pipe by [split 0 255].
function send(a, b, c) {
    outlet(4, a, b === undefined ? -1 : b, c === undefined ? -1 : c, 0);
}

// Is this MPE dimension (1 pitch, 2 slide, 3 pressure) kept from the instrument? Pitch: unless
// Pitch tracking is on (off by default: the notes keep their pitch). Slide and pressure: when
// they drive a modulation and their Thru (a device setting) is off.
function blocked(dim) {
    if (dim === 1) return !settings.pitchTrack;
    if (settings.thru[dim]) return false;
    for (var m = 0; m < mods.length; m++)
        if (mods[m].src === dim) return true;
    return false;
}

var NEUTRAL = { bend: 8192, slide: 64, press: 0 };

// A channel's expression as the instrument should get it: neutral where it is blocked.
function sendExpression(ch, e) {
    var s = ch - 1;
    var bend = blocked(1) ? NEUTRAL.bend : e.bend;
    send(0xE0 | s, bend & 0x7F, (bend >> 7) & 0x7F);
    send(0xB0 | s, 74, blocked(2) ? NEUTRAL.slide : e.slide);
    send(0xD0 | s, blocked(3) ? NEUTRAL.press : e.press);
}

// After a change of source or Thru: reset what is now blocked, resend what is let through.
var lastBlocked = [false, false, false, false];
function applyThru(force) {
    var changed = !!force;
    for (var d = 1; d <= 3; d++) {
        var b = blocked(d);
        if (b !== lastBlocked[d]) changed = true;
        lastBlocked[d] = b;
    }
    if (!changed) return;
    for (var ch = 1; ch <= 16; ch++) sendExpression(ch, chans[ch]);
}

// A note event `offset` ms after the beat being prepared (buffered), or after now.
function emit(buffered, offset, status, pitch, vel) {
    if (buffered) outlet(3, collIndex++, status, pitch, vel, offset);
    else outlet(4, status, pitch, vel, offset);
}

function findSounding(ch, pitch) {
    for (var k = 0; k < sounding.length; k++)
        if (sounding[k].ch === ch && sounding[k].pitch === pitch) return k;
    return -1;
}

// Plan a note: on at base + offset (played by the patch, on time), off `len` ms later (sent
// from here). `base` is when the beat lands, in clockMs() time.
function planNote(buffered, base, offset, ch, pitch, vel, len) {
    var onAt = base + offset;
    var k = findSounding(ch, pitch);
    if (k >= 0 && sounding[k].offAt > onAt) {
        // the same key still sounds then: cut it just before, and drop its own off
        var old = sounding[k];
        sounding.splice(k, 1);
        if (old.task) cancelTask(old.task);
        emit(buffered, offset, 0x80 | (ch - 1), pitch, 0);
        offset += 0.2;
        onAt += 0.2;
    }
    var n = { ch: ch, pitch: pitch, onAt: onAt, offAt: onAt + len, task: null };
    sounding.push(n);
    emit(buffered, offset, 0x90 | (ch - 1), pitch, vel);
    n.task = later(n.offAt - clockMs(), function () { noteOff(n); });
}

function noteOff(n) {
    var k = sounding.indexOf(n);
    if (k < 0) return;             // already cut by a retrigger or a stop
    sounding.splice(k, 1);
    send(0x80 | (n.ch - 1), n.pitch, 0);
}

function allNotesOff() {
    cancelPending();
    outlet(4, "clear");
    outlet(3, "clear");
    prepared = false;
    while (sounding.length) {
        var n = sounding.pop();
        send(0x80 | (n.ch - 1), n.pitch, 0);
    }
}

// ---------------------------------------------------------------- the step

// The chord a step picks from: the held notes from the lowest pitch up, at most MAX_NOTES.
function chord() {
    var c = notes.slice();
    c.sort(function (a, b) { return a.pitch - b.pitch || a.order - b.order; });
    return c.slice(0, MAX_NOTES);
}

// How many steps a note started on step s lasts: its own and the OFF steps after it (a tie),
// within the steps in use (it can wrap round to the start; never more than the whole loop).
function tieLength(s) {
    var n = settings.steps, len = 1;
    while (len < n && !pat.on[(s + len) % n]) len++;
    return len;
}

// The step to play next. With Retrig off while Live plays: from Live's song position (the beat
// being planned: leadMs() from now when prepared, now otherwise). Else counted from step 1.
function nextStep(buffered) {
    var n = settings.steps;
    if (playing && !settings.retrig && songApi) {
        var beats = Number(songApi.get("current_song_time"));
        if (!isNaN(beats)) {
            var at = beats + (buffered ? leadMs() / quarterMs() : 0);
            var k = Math.round(at / RATES[settings.rate][2]);
            var s = ((k % n) + n) % n;
            pos = (s + 1) % n;
            return s;
        }
    }
    if (pos >= n) pos = 0;
    var t = pos;
    pos = (pos + 1) % n;
    return t;
}

// Plan one step. buffered: into the [coll], for the beat leadMs() from now; else at once.
// Returns the step played (shown by the playhead), or -1 when nothing is held.
function step(buffered) {
    if (!notes.length) return -1;
    var s = nextStep(buffered);
    var stepLen = stepMs();
    var offset = swungStep(buffered) ? settings.swing / 100 * stepLen / 2 : 0;
    stepCount++;
    if (!pat.on[s]) return s;                  // a tie: the previous note goes on
    var c = chord(), n = pat.note[s];
    if (n < 1 || n > c.length) return s;           // the chord has no such note: silent
    var note = c[n - 1];

    var gate = modValue(GATE, note, pat.gate[s] / 100) / 100;
    var vel = clamp(Math.round(modValue(VEL, note, pat.vel[s] / 100)), 1, 127);
    var len = Math.max(1, gate * tieLength(s) * stepLen);
    var base = clockMs() + (buffered ? leadMs() : 0);

    // the key's expression goes now, so it lands before the note
    if (note.down) sendExpression(note.ch, chans[note.ch]);
    planNote(buffered, base, offset, note.ch, note.pitch, vel, len);
    return s;
}

// Swing delays the steps that fall between the strong ones. While Live plays, that is decided
// by the step's place on Live's grid (odd steps counted from the start of the song, so the
// "e" and "a" of 1/16), whenever the playing started. Stopped, there is no grid: every other
// step from the first one.
function swungStep(buffered) {
    if (playing && songApi) {
        var beats = Number(songApi.get("current_song_time"));
        if (!isNaN(beats)) {
            var at = beats + (buffered ? leadMs() / quarterMs() : 0);
            var k = Math.round(at / RATES[settings.rate][2]);
            return k % 2 === 1;
        }
    }
    return stepCount % 2 === 1;
}

// A beat. The patch has just flushed the [coll]: what was prepared for it is playing.
function grid() {
    if (prepared) showStep(preparedStep);
    else if (notes.length) showStep(step(false));  // nothing prepared (first beat): now
    prepared = false;
}

// A little before the next beat: prepare its step.
function pre() {
    collIndex = 0;
    outlet(3, "clear");
    if (!notes.length) return;
    preparedStep = step(true);
    prepared = true;
}

// The playhead of the step view (-1: none).
var shownStep = -1;
function showStep(s) {
    if (s === shownStep) return;
    shownStep = s;
    outlet(7, "play", s);
}

// ---------------------------------------------------------------- clock

function updateClocks() {
    if (!ready) return;
    outlet(1, "interval", RATES[settings.rate][1]);
    outlet(1, "quantize", RATES[settings.rate][1]);   // steps land on the grid of their value
    outlet(2, "interval", stepMs());
    outlet(5, stepMs() - leadMs());
    var wantSync = playing;
    var wantFree = !playing && notes.length > 0;
    if (wantSync !== syncRunning) { syncRunning = wantSync; outlet(1, wantSync ? 1 : 0); }
    if (wantFree !== freeRunning) {
        freeRunning = wantFree;
        if (wantFree) { stepCount = 0; }
        outlet(2, wantFree ? 1 : 0);   // starting a metro bangs at once: the first step
    }
}

function setPlaying(p) {
    p = !!p;
    if (p === playing) return;
    playing = p;
    stepCount = 0;
    if (p) {                       // the free clock stops; notes wait for the grid
        freeRunning = false;
        outlet(2, 0);
    }
    updateClocks();
}

function setTempo(t) {
    if (t > 0) tempo = t;
    if (ready) { outlet(2, "interval", stepMs()); outlet(5, stepMs() - leadMs()); }
}

// ---------------------------------------------------------------- MIDI input

var midiBuf = [];
var runningStatus = 0;
var inSysex = false;

function msg_int(b) {
    b = b & 0xFF;
    if (b >= 0xF8) { send(b); return; }                      // realtime: through
    if (b === 0xF0) { inSysex = true; send(b); return; }
    if (inSysex) { send(b); if (b === 0xF7) inSysex = false; return; }
    if (b >= 0xF0) { send(b); runningStatus = 0; return; }   // other system: through
    if (b & 0x80) { runningStatus = b; midiBuf = []; return; }
    if (!runningStatus) return;
    midiBuf.push(b);
    var type = runningStatus & 0xF0;
    var need = (type === 0xC0 || type === 0xD0) ? 1 : 2;
    if (midiBuf.length < need) return;
    var d = midiBuf;
    midiBuf = [];
    midiMessage(type, (runningStatus & 0x0F) + 1, d[0], d[1]);
}

function midiMessage(type, ch, a, b) {
    var st = chans[ch];
    if (type === 0x90 && b > 0) return keyDown(ch, a, b);
    if (type === 0x80 || type === 0x90) return keyUp(ch, a);
    if (type === 0xE0) { st.bend = a | (b << 7); if (!blocked(1)) send(0xE0 | (ch - 1), a, b); }
    else if (type === 0xB0 && a === 74) { st.slide = b; if (!blocked(2)) send(0xB0 | (ch - 1), a, b); }
    else if (type === 0xD0) { st.press = a; if (!blocked(3)) send(0xD0 | (ch - 1), a); }
    else if (type === 0xC0) send(0xC0 | (ch - 1), a);
    else send(type | (ch - 1), a, b);                        // other CCs, poly pressure
    meterDirty = true;
}

function anyDown() {
    for (var k = 0; k < notes.length; k++) if (notes[k].down) return true;
    return false;
}

function findNote(ch, pitch) {
    for (var k = 0; k < notes.length; k++)
        if (notes[k].ch === ch && notes[k].pitch === pitch) return k;
    return -1;
}

function keyDown(ch, pitch, vel) {
    var fresh = !anyDown();        // a new chord: no key was down
    // Hold: a new chord replaces the held one
    if (settings.hold && fresh) notes = [];
    var k = findNote(ch, pitch);
    if (k >= 0) notes.splice(k, 1);
    var e = chans[ch];             // MPE sends a note's expression before its note on
    var n = { pitch: pitch, ch: ch, vel: vel, order: orderCounter++, down: true, expr: null,
              base: { bend: e.bend, slide: e.slide, press: e.press } };
    notes.push(n);
    lastTouched = n;
    if (settings.retrig && fresh) { pos = 0; stepCount = 0; }   // Retrig: from step 1
    meterDirty = true;
    updateChordInfo();
    updateClocks();
}

function keyUp(ch, pitch) {
    var k = findNote(ch, pitch);
    if (k < 0) return;
    var n = notes[k];
    if (settings.hold) {
        var e = chans[ch];
        n.down = false;
        n.expr = { bend: e.bend, slide: e.slide, press: e.press };
    } else {
        notes.splice(k, 1);
        if (lastTouched === n) lastTouched = null;
    }
    if (!notes.length) stopSequence();
    updateChordInfo();
    updateClocks();
}

// Nothing held any more: silence, and the sequence starts again from step 1.
function stopSequence() {
    pos = 0;
    allNotesOff();
    showStep(-1);
}

// ---------------------------------------------------------------- UI

// The patcher, taken from `this` in bang() (see mapper.js).
var thePatcher = null;
function ui(name) { return thePatcher ? thePatcher.getnamed(name) : null; }
function uiShow(name, show) { var o = ui(name); if (o) o.hidden = show ? 0 : 1; }
function uiSet(name, v) { var o = ui(name); if (o) o.message("set", v); }
function uiText(name, text, color) {
    var o = ui(name);
    if (!o) return;
    o.message("set", text);
    if (color) o.setattr("textcolor", color);
}

// Controls of the panel that belong to one modulation (varname prefix + index)
var PER_MOD = ["src_", "min_", "max_"];
// The rest of the modulation panel, hidden while the Settings view is open
var PANEL = ["mod_title", "mod_hint", "lbl_src", "lbl_min", "lbl_max", "mod_help_0", "mod_help_1",
             "mod_help_2"];
// The Settings view (gear), in place of the modulation panel
var SETTINGS_VIEW = ["set_title", "set_ptrack_lbl", "ptrack", "set_ptrack_hint",
                     "set_thru_lbl", "set_thru_2", "set_thru_3", "set_thru_hint",
                     "set_rel_lbl", "rel", "set_dz_lbl", "dz", "set_prange_lbl", "prange",
                     "help_card", "help_title", "help_version"];
var HELP_ROWS = 9;                 // help_key_i / help_text_i, = len(HELP) in build.py
for (var hr = 0; hr < HELP_ROWS; hr++) SETTINGS_VIEW.push("help_key_" + hr, "help_text_" + hr);
var DEVICE_WIDTH = 854, SETTINGS_WIDTH = 1190;   // = build.py
var settingsOpen = false;

function hintFor(m) {
    var src = mods[m].src;
    return "Step × Knob" + (src ? " × " + SOURCES[src] : "");
}

function refreshPanel() {
    var panel = !settingsOpen;
    for (var m = 0; m < MODS.length; m++) {
        var show = panel && m === selected;
        for (var k = 0; k < PER_MOD.length; k++) uiShow(PER_MOD[k] + m, show);
        uiSet("sel_" + m, show ? 1 : 0);
        uiShow("meter_" + m, mods[m].src > 0);
    }
    for (var p = 0; p < PANEL.length; p++) uiShow(PANEL[p], panel);
    for (var q = 0; q < SETTINGS_VIEW.length; q++) uiShow(SETTINGS_VIEW[q], !panel);
    uiText("mod_title", MODS[selected].title);
    uiText("mod_hint", hintFor(selected));
    for (var h = 0; h < 3; h++) uiText("mod_help_" + h, MODS[selected].help[h]);
    uiShow("card_meter", panel && mods[selected].src > 0);
    sendWidth();
    meterDirty = true;
}

// Above the steps: how many notes are held (a step asking for more plays nothing).
function updateChordInfo() {
    var n = notes.length;
    var text = !n ? "chord: none held" : "chord: " + n + " note" + (n > 1 ? "s" : "") + " held" +
        (n > MAX_NOTES ? ", lowest " + MAX_NOTES + " used" : "");
    uiText("chord_info", text);
}

// Meters: the MPE value of each attached source, for the last key touched.
var meterDirty = false;
var meterTask = null;
function updateMeters() {
    if (!meterDirty) return;
    meterDirty = false;
    var note = lastTouched;
    for (var m = 0; m < MODS.length; m++) {
        if (!mods[m].src) continue;
        var v = note ? mpeValue(note, m) : 0;
        uiSet("meter_" + m, v);
        if (m === selected) uiSet("card_meter", v);
    }
}

// ---------------------------------------------------------------- the pattern, stored and shown

// The pattern as a list: version, then on, note, vel, gate of each of the MAX_STEPS steps.
function patternList() {
    var a = [PATTERN_VERSION];
    for (var s = 0; s < MAX_STEPS; s++)
        a.push(pat.on[s], pat.note[s], pat.vel[s], pat.gate[s]);
    return a;
}

function applyPatternList(a) {
    if (a.length !== 1 + MAX_STEPS * FIELDS || Number(a[0]) !== PATTERN_VERSION) return false;
    for (var s = 0; s < MAX_STEPS; s++) {
        var k = 1 + s * FIELDS;
        pat.on[s] = Number(a[k]) ? 1 : 0;
        pat.note[s] = clamp(Math.round(Number(a[k + 1])) || 1, 1, MAX_NOTES);
        pat.vel[s] = clamp(Number(a[k + 2]) || 0, 0, 100);
        pat.gate[s] = clamp(Number(a[k + 3]) || 0, 0, 100);
    }
    return true;
}

// After an edit: keep it with the Set ([pattr]) and redraw the step view.
function storePattern() {
    var a = patternList();
    outlet(8, a);
    showPattern(a);
}

function showPattern(a) { outlet(7, ["pat"].concat((a || patternList()).slice(1))); }

function showView() {
    outlet(7, "steps", settings.steps);
    outlet(7, "tab", tabIndex);
    showPattern();
    outlet(7, "play", shownStep);
}

// ---------------------------------------------------------------- inlet messages

function bang() {
    if (this && this.patcher) thePatcher = this.patcher;
    readSettings();
    ready = true;
    observeLive();
    if (!meterTask) {
        meterTask = new Task(updateMeters, this);
        meterTask.interval = 40;
        meterTask.repeat();
    }
    syncRunning = false;
    freeRunning = false;
    outlet(1, 0);
    outlet(2, 0);
    refreshPanel();
    updateChordInfo();
    showView();
    applyThru(true);               // the synth may hold any expression: set it straight
    updateClocks();
}

// Values of the Live parameters when the device loads (they don't all send their value).
function readSettings() {
    function val(name, dflt) {
        var o = ui(name);
        if (!o) return dflt;
        var v = Number(o.getvalueof());
        return isNaN(v) ? dflt : v;
    }
    settings.hold = !!val("hold", settings.hold ? 1 : 0);
    settings.retrig = !!val("retrig", settings.retrig ? 1 : 0);
    settings.rate = clamp(val("rate", settings.rate), 0, RATES.length - 1);
    settings.steps = clamp(val("steps", settings.steps), 1, MAX_STEPS);
    settings.swing = val("swing", settings.swing);
    settings.pitchRange = val("prange", settings.pitchRange);
    settings.rel = !!val("rel", settings.rel ? 1 : 0);
    settings.dz = val("dz", settings.dz * 100) / 100;
    settings.pitchTrack = !!val("ptrack", settings.pitchTrack ? 1 : 0);
    for (var d = 2; d <= 3; d++) settings.thru[d] = !!val("set_thru_" + d, settings.thru[d] ? 1 : 0);
    settingsOpen = !!val("gear", 0);
    tabIndex = clamp(val("tab", tabIndex), 0, TABS.length - 1);
    for (var m = 0; m < MODS.length; m++) {
        mods[m].knob = val("knob_" + m, mods[m].knob * 100) / 100;
        mods[m].src = val("src_" + m, mods[m].src);
        mods[m].lo = val("min_" + m, mods[m].lo);
        mods[m].hi = val("max_" + m, mods[m].hi);
    }
    var store = ui("pattern_store");
    if (store) {
        var a = store.getvalueof();
        if (a && a.length) applyPatternList(a);
    }
}

function observeLive() {
    if (typeof LiveAPI === "undefined") return;
    var t = new LiveAPI(function (args) {
        if (args[0] === "tempo") setTempo(Number(args[1]));
    }, "live_set");
    t.property = "tempo";
    var p = new LiveAPI(function (args) {
        if (args[0] === "is_playing") setPlaying(Number(args[1]) === 1);
    }, "live_set");
    p.property = "is_playing";
    observers = [t, p];            // keep them alive
    songApi = new LiveAPI("live_set");
}
var observers = [];
var songApi = null;                // current_song_time: where the steps and swung steps are

function hold(v) {
    settings.hold = !!v;
    if (!settings.hold) {          // drop the notes whose key is up
        var kept = [];
        for (var k = 0; k < notes.length; k++) if (notes[k].down) kept.push(notes[k]);
        notes = kept;
        if (!notes.length) stopSequence();
        updateChordInfo();
        updateClocks();
    }
}
function retrig(v) { settings.retrig = !!v; }
function rate(i) {
    settings.rate = clamp(i | 0, 0, RATES.length - 1);
    updateClocks();
}
function steps(n) {
    settings.steps = clamp(n | 0, 1, MAX_STEPS);
    if (pos >= settings.steps) pos = 0;
    outlet(7, "steps", settings.steps);
}
function swing(v) { settings.swing = clamp(Number(v), 0, 100); }
function prange(v) { settings.pitchRange = clamp(Number(v), 1, 48); meterDirty = true; }

function knob(m, v) { if (mods[m]) mods[m].knob = clamp(Number(v), 0, 100) / 100; }
// Min and Max. Not named min/max: `max` is a global of Max's JS (the application) and
// declaring it stops the whole script from loading.
function lo(m, v) { if (mods[m]) mods[m].lo = Number(v); }
function hi(m, v) { if (mods[m]) mods[m].hi = Number(v); }

// Each MPE dimension drives one modulation: taking it releases it elsewhere.
function src(m, i) {
    if (!mods[m]) return;
    i = clamp(i | 0, 0, SOURCES.length - 1);
    mods[m].src = i;
    if (i) {
        for (var o = 0; o < MODS.length; o++) {
            if (o === m || mods[o].src !== i) continue;
            mods[o].src = 0;
            var menu = ui("src_" + o);
            if (menu) menu.message("set", 0);
        }
    }
    applyThru();
    refreshPanel();
}

// Settings, for every modulation: Pitch and Slide relative to the note's start; dead zone.
function rel(v) { settings.rel = !!v; meterDirty = true; }
function dz(v) { settings.dz = clamp(Number(v), 0, 50) / 100; meterDirty = true; }

// Settings: do Slide (2) / Pressure (3) go on to the instrument when they drive a modulation?
function thru(d, v) {
    d = d | 0;
    if (d < 2 || d > 3) return;
    settings.thru[d] = !!v;
    applyThru();
}

// Settings: the instrument gets the fingers' bend (the notes follow it), or a neutral bend.
function ptrack(v) {
    settings.pitchTrack = !!v;
    applyThru();
}

function gear(v) {
    settingsOpen = !!v;
    refreshPanel();
}

// Not saved by Live: sent at every init and whenever the view changes.
function sendWidth() { outlet(6, "setwidth", settingsOpen ? SETTINGS_WIDTH : DEVICE_WIDTH); }

function sel(m, v) {
    if (!mods[m]) return;
    if (v || m === selected) selected = m;   // one is always selected
    if (settingsOpen) {            // a modulation's name brings its panel back
        settingsOpen = false;
        uiSet("gear", 0);
    }
    refreshPanel();
}

// The step view's tab. Velocity and Gate also show their modulation in the panel.
function tab(i) {
    tabIndex = clamp(i | 0, 0, TABS.length - 1);
    outlet(7, "tab", tabIndex);
    var m = tabIndex === 1 ? VEL : (tabIndex === 2 ? GATE : -1);
    if (m >= 0 && m !== selected) {
        selected = m;
        refreshPanel();
    }
}

// A step edited in the step view: f 0 on, 1 note, 2 velocity, 3 gate.
function edit(s, f, v) {
    s = s | 0; f = f | 0; v = Number(v);
    if (s < 0 || s >= MAX_STEPS || isNaN(v)) return;
    if (f === 0) pat.on[s] = v ? 1 : 0;
    else if (f === 1) pat.note[s] = clamp(Math.round(v), 1, MAX_NOTES);
    else if (f === 2) pat.vel[s] = clamp(v, 0, 100);
    else if (f === 3) pat.gate[s] = clamp(v, 0, 100);
    else return;
    storePattern();
}

// The dice: new random values for what the tab shows, over the steps in use. Notes: steps
// mostly ON (the first always), note numbers the held chord has (1..4 with nothing held).
function dice(v) {
    if (v === 0) return;           // a button's release
    var n = settings.steps;
    var size = notes.length ? Math.min(notes.length, MAX_NOTES) : 4;
    for (var s = 0; s < n; s++) {
        if (tabIndex === 0) {
            pat.on[s] = s === 0 || Math.random() < 0.8 ? 1 : 0;
            pat.note[s] = 1 + Math.floor(Math.random() * size);
        } else if (tabIndex === 1) {
            pat.vel[s] = Math.round(25 + Math.random() * 75);
        } else {
            pat.gate[s] = Math.round(15 + Math.random() * 85);
        }
    }
    storePattern();
}

// The pattern restored by the [pattr] (the Set loads, or an undo).
function pattern() {
    var a = Array.prototype.slice.call(arguments);
    if (applyPatternList(a)) showPattern(a);
}

// The device is deleted (or its Set closed): stop the clocks and release every note now, or
// the instrument could keep one held. Max calls this before it frees the object.
function notifydeleted() {
    if (meterTask) { meterTask.cancel(); meterTask = null; }
    syncRunning = false;
    freeRunning = false;
    outlet(1, 0);
    outlet(2, 0);
    notes = [];
    allNotesOff();
}

// ---------------------------------------------------------------- for tests
function _state() {
    return {
        notes: notes, sounding: sounding, settings: settings, mods: mods, chans: chans,
        playing: playing, tempo: tempo, selected: selected, settingsOpen: settingsOpen,
        freeRunning: freeRunning, syncRunning: syncRunning, pattern: pat, tab: tabIndex,
        pos: pos, shownStep: shownStep
    };
}
