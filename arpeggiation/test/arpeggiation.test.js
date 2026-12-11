// Runs arpeggiation.js (and stepview.js) outside Max, with a fake clock, patcher and Live API.
//   node test/arpeggiation.test.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

var DIR = path.join(__dirname, "..");
var SRC = fs.readFileSync(path.join(DIR, "arpeggiation.js"), "utf8");
var VIEW_SRC = fs.readFileSync(path.join(DIR, "stepview.js"), "utf8");

// ---------------------------------------------------------------- harness
// Simulates the patch around the JS: the two [metro] clocks, the [coll] flushed at each beat into
// the [pipe], the [delay] that sends "pre", and Max's low-priority thread: every message from
// the patch reaches the JS `lag` ms late, while the clocks, [delay] and [pipe] are on time.

var QUARTERS = { "4n": 1, "8nd": 0.75, "8n": 0.5, "8nt": 1 / 3, "16nd": 0.375, "16n": 0.25,
                 "16nt": 1 / 6, "32n": 0.125, "32nt": 1 / 12, "64n": 0.0625 };

function makeDevice(lag) {
    lag = lag || 0;
    var now = 0, seq = 0;
    var queue = [];                    // {at, seq, fn}
    var midi = [];                     // [time, byte]
    var clocks = { 1: [], 2: [] };
    var observers = {};
    var uiState = {};
    var random = 0;                    // Math.random() result
    var coll = [];                     // the [coll]: index -> [status, pitch, vel, offset]
    var pipeEvents = [];               // pending [pipe] outputs (cancelled by "clear")
    var delayTime = 0, delayEvent = null;
    var metro = { 1: { on: false, interval: "16n", ev: null }, 2: { on: false, interval: 125, ev: null } };
    var tempo = 120;
    var view = [];                     // messages to the step view
    var stored = [];                   // lists sent to the [pattr]

    function at(t, fn) { var e = { at: t, seq: seq++, fn: fn, live: true }; queue.push(e); return e; }
    function toJs(fn) { at(now + lag, fn); }      // the low-priority thread

    function Task(fn, obj) { this.fn = fn; this.obj = obj; this.ev = null; }
    Task.prototype.schedule = function (ms) { var t = this; t.ev = at(now + ms, function () { t.fn.call(t.obj); }); };
    Task.prototype.repeat = function () {};
    Task.prototype.cancel = function () { if (this.ev) this.ev.live = false; };

    // The song position follows the fake clock: beat 0 at time 0, as the synced [metro] grid.
    function LiveAPI(cb, p) { if (typeof cb === "string") { p = cb; cb = null; } this.cb = cb; this.path = p; }
    LiveAPI.prototype.get = function (prop) {
        if (prop === "current_song_time") return [now * tempo / 60000];
        throw new Error("unexpected get " + prop);
    };
    Object.defineProperty(LiveAPI.prototype, "property", {
        set: function (name) { observers[name] = this.cb; this.cb([name, name === "tempo" ? tempo : 0]); }
    });

    function box(name) {
        return {
            message: function (sel, v) { uiState[name] = v; },
            setattr: function (a, v) { uiState[name + "." + a] = v; },
            getvalueof: function () { return uiState.hasOwnProperty(name) ? uiState[name] : NaN; },
            set hidden(v) { uiState[name + ".hidden"] = v; },
            get hidden() { return uiState[name + ".hidden"]; }
        };
    }

    // ---- the patch
    function out(status, pitch, vel) {   // [pack] -> [iter] -> [split 0 255] -> [midiout]
        [status, pitch, vel].forEach(function (b) { if (b >= 0 && b <= 255) midi.push([now, b]); });
    }
    function pipe(status, pitch, vel, offset) {
        if (!(offset > 0)) return out(status, pitch, vel);
        var e = at(now + offset, function () {
            pipeEvents.splice(pipeEvents.indexOf(e), 1);
            out(status, pitch, vel);
        });
        pipeEvents.push(e);
    }
    function beat() {                  // [t b b b]: flush the coll, start the delay, tell the JS
        var due = coll; coll = [];
        due.forEach(function (n) { if (n) pipe(n[0], n[1], n[2], n[3]); });
        if (delayEvent) delayEvent.live = false;
        delayEvent = at(now + delayTime, function () { toJs(function () { sandbox.pre(); }); });
        toJs(function () { sandbox.grid(); });
    }
    function metroMs(k) {
        var m = metro[k];
        return k === 1 ? QUARTERS[m.interval] * 60000 / tempo : Number(m.interval);
    }
    function startMetro(k) {
        var m = metro[k];
        if (m.ev) m.ev.live = false;
        // the synced clock waits for the next beat of its grid; the free one bangs at once
        var ms = metroMs(k), first = k === 1 ? Math.ceil(now / ms - 1e-9) * ms : now;
        function tick() { beat(); m.ev = at(now + metroMs(k), tick); }
        m.ev = at(first, tick);
    }
    function clockMsg(k, args) {
        var m = metro[k];
        clocks[k].push(args.join(" "));
        if (args[0] === "interval") { m.interval = args[1]; return; }
        if (args[0] === "quantize") return;
        m.on = args[0] === 1;
        if (m.on) startMetro(k); else if (m.ev) { m.ev.live = false; m.ev = null; }
    }

    var fakeMath = Object.create(Math);
    fakeMath.random = function () { return random; };
    var sandbox = {
        Task: Task, LiveAPI: LiveAPI, Math: fakeMath, Number: Number, String: String, isNaN: isNaN,
        Date: { now: function () { return now; } },
        post: function () {},
        outlet: function (n) {
            var a = Array.prototype.slice.call(arguments, 1);
            if (n === 0) throw new Error("outlet 0 is unused: MIDI goes out through the pipe");
            else if (n === 1 || n === 2) clockMsg(n, a);
            else if (n === 3) { if (a[0] === "clear") coll = []; else coll[a[0]] = a.slice(1); }
            else if (n === 4) {
                if (a[0] === "clear") { pipeEvents.forEach(function (e) { e.live = false; }); pipeEvents = []; }
                else pipe(a[0], a[1], a[2], a[3]);
            }
            else if (n === 5) delayTime = a[0];
            else if (n === 6 && a[0] === "setwidth") uiState.width = a[1];
            else if (n === 7) view.push(a.length === 1 && Array.isArray(a[0]) ? a[0] : a);
            else if (n === 8) stored.push(a[0]);
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(SRC, sandbox);
    sandbox.patcher = { getnamed: box };

    var dev = {
        js: sandbox, ui: uiState, midi: midi, clocks: clocks, coll: function () { return coll; },
        view: view, stored: stored,
        init: function () { sandbox.bang(); midi.length = 0; return dev; },
        // run every event before now + ms, in time order
        advance: function (ms) {
            var end = now + ms;
            for (;;) {
                queue.sort(function (a, b) { return a.at - b.at || a.seq - b.seq; });
                if (!queue.length || queue[0].at >= end) break;
                var q = queue.shift();
                now = q.at;
                if (q.live) q.fn();
            }
            now = end;
        },
        bytes: function () { var b = midi.map(function (m) { return m[1]; }); midi.length = 0; return b; },
        send: function () { for (var i = 0; i < arguments.length; i++) sandbox.msg_int(arguments[i]); },
        noteOn: function (ch, p, v) { dev.send(0x90 | (ch - 1), p, v === undefined ? 100 : v); },
        noteOff: function (ch, p) { dev.send(0x80 | (ch - 1), p, 0); },
        setRandom: function (r) { random = r; },
        play: function (p) { observers.is_playing(["is_playing", p ? 1 : 0]); },
        time: function () { return now; }
    };
    return dev;
}

// Note ons in the MIDI output: [{t, ch, pitch, vel}]
function noteOns(midi) {
    var out = [];
    for (var i = 0; i < midi.length; i++) {
        var b = midi[i][1];
        if ((b & 0xF0) === 0x90 && midi[i + 2][1] > 0)
            out.push({ t: midi[i][0], ch: (b & 15) + 1, pitch: midi[i + 1][1], vel: midi[i + 2][1] });
    }
    return out;
}
function noteOffs(midi) {
    var out = [];
    for (var i = 0; i < midi.length; i++) {
        var b = midi[i][1];
        if ((b & 0xF0) === 0x80) out.push({ t: midi[i][0], ch: (b & 15) + 1, pitch: midi[i + 1][1] });
    }
    return out;
}
// last start/stop sent to a clock (ignoring interval changes)
function last(cmds) { return cmds.filter(function (c) { return !/^interval/.test(c); }).slice(-1); }
function pitches(midi) { return noteOns(midi).map(function (n) { return n.pitch; }); }

// Run n steps (120 BPM, 1/16 = 125 ms). With Live stopped, the free clock starts on the
// first key, so beats fall at 0, 125, 250... A step prepared ~30 ms before its beat, settings
// changed at a beat apply from the next one.
function steps(dev, n) { dev.advance(n * 125); }

var tests = [];
function test(name, fn) { tests.push([name, fn]); }

// ---------------------------------------------------------------- tests

// Set steps from [on, note, vel, gate] entries (missing fields keep their value), from step 0.
function setSteps(d, list) {
    list.forEach(function (st, s) {
        if (st[0] !== undefined) d.js.edit(s, 0, st[0]);
        if (st[1] !== undefined) d.js.edit(s, 1, st[1]);
        if (st[2] !== undefined) d.js.edit(s, 2, st[2]);
        if (st[3] !== undefined) d.js.edit(s, 3, st[3]);
    });
}
function lengths(midi) {         // note lengths, in the order the notes start
    var ons = noteOns(midi), offs = noteOffs(midi).slice();
    return ons.map(function (n) {
        for (var k = 0; k < offs.length; k++)
            if (offs[k].ch === n.ch && offs[k].pitch === n.pitch && offs[k].t >= n.t)
                return offs.splice(k, 1)[0].t - n.t;
        return null;
    });
}
function viewMsgs(d, sel) { return d.view.filter(function (m) { return m[0] === sel; }); }

test("the default pattern climbs the chord: notes 1 2 3, lowest first", function () {
    var d = makeDevice().init();
    d.noteOn(2, 64); d.noteOn(3, 60); d.noteOn(4, 67);
    steps(d, 4);
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 67, 60]);
});

test("each note goes out on the channel of its key", function () {
    var d = makeDevice().init();
    d.noteOn(2, 64); d.noteOn(3, 60);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.ch; }), [3, 2]);
});

test("a step's note number picks from the lowest; one the chord lacks is silent", function () {
    var d = makeDevice().init();
    setSteps(d, [[1, 3], [1, 5], [1, 1], [1, 2]]);
    d.js.steps(4);
    d.noteOn(2, 64); d.noteOn(3, 60); d.noteOn(4, 67);
    steps(d, 4);
    assert.deepStrictEqual(pitches(d.midi), [67, 60, 64]);   // step 2 asks for a 5th: nothing
});

test("a chord of more than 7 notes: the lowest 7 are used", function () {
    var d = makeDevice().init();
    setSteps(d, [[1, 7]]);
    d.js.steps(1);
    [60, 62, 64, 65, 67, 69, 71, 72].forEach(function (p, k) { d.noteOn(k + 2, p); });
    assert.strictEqual(d.ui.chord_info, "chord: 8 notes held, lowest 7 used");
    steps(d, 2);
    assert.deepStrictEqual(pitches(d.midi), [71, 71]);
});

test("the chord line counts the notes held", function () {
    var d = makeDevice().init();
    assert.strictEqual(d.ui.chord_info, "chord: none held");
    d.noteOn(2, 60);
    assert.strictEqual(d.ui.chord_info, "chord: 1 note held");
    d.noteOn(3, 64);
    assert.strictEqual(d.ui.chord_info, "chord: 2 notes held");
    d.noteOff(2, 60); d.noteOff(3, 64);
    assert.strictEqual(d.ui.chord_info, "chord: none held");
});

test("gate: Min + (Max - Min) * step * knob, of the step", function () {
    var d = makeDevice().init();     // gate 10..100 %, knob 72 %, step 100 % -> 74.8 %
    d.noteOn(2, 60);
    steps(d, 1);
    assert.ok(Math.abs(lengths(d.midi)[0] - 0.748 * 125) < 1e-6, "gate " + lengths(d.midi)[0]);
    d = makeDevice().init();
    setSteps(d, [[1, 1, 100, 50]]); // step at 50 %: 10 + 90 * 0.5 * 0.72 = 42.4 %
    d.noteOn(2, 60);
    steps(d, 1);
    assert.ok(Math.abs(lengths(d.midi)[0] - 0.424 * 125) < 1e-6, "gate " + lengths(d.midi)[0]);
});

test("an OFF step holds the note: the gate is a share of the whole tied length", function () {
    var d = makeDevice().init();
    setSteps(d, [[1, 1], [0], [0], [1, 2]]);
    d.js.steps(4);
    d.noteOn(2, 60); d.noteOn(3, 64);
    steps(d, 4);
    assert.deepStrictEqual(pitches(d.midi), [60, 64]);
    var on = noteOns(d.midi);
    assert.deepStrictEqual(on.map(function (n) { return n.t; }), [0, 375]);
    assert.ok(Math.abs(lengths(d.midi)[0] - 0.748 * 3 * 125) < 1e-6);   // 3 steps tied
});

test("a tie wraps round the loop", function () {
    var d = makeDevice().init();
    setSteps(d, [[0], [1, 1], [0]]);
    d.js.steps(3);
    d.js.knob(0, 100);                 // gate 100 %
    d.noteOn(2, 60);
    d.advance(510);
    // step 1 is ON, steps 2 and 0 (round the loop) hold it: 3 steps
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [125, 500]);
    assert.ok(Math.abs(lengths(d.midi)[0] - 375) < 1e-6, "length " + lengths(d.midi));
});

test("velocity: Min + (Max - Min) * step * knob", function () {
    var d = makeDevice().init();
    d.noteOn(2, 60, 80);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 127);          // not the played velocity
    d = makeDevice().init();
    setSteps(d, [[1, 1, 50]]);
    d.js.steps(1);
    d.noteOn(2, 60);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 64);           // 127 * 0.5 = 63.5
    d.js.knob(1, 50);
    d.js.lo(1, 20);
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[2].vel, 47);           // 20 + 107 * 0.25 = 46.75
});

test("an MPE source scales with the step and knob: Min + (Max - Min) * step * knob * mpe", function () {
    var d = makeDevice().init();
    d.js.steps(1);                     // one note held: a 1-step loop of note 1
    d.js.src(1, 3);                    // Velocity <- Pressure
    d.js.lo(1, 20); d.js.hi(1, 120);
    d.noteOn(2, 60, 100);
    d.send(0xD1, 127);                 // pressure full on channel 2
    d.js.knob(1, 50);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 70);           // 20 + 100 * 0.5 * 1
    d.send(0xD1, 0);
    d.js.knob(1, 100);
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[2].vel, 20);           // no pressure: Min
});

test("each note reads its own expression", function () {
    var d = makeDevice().init();
    d.js.src(1, 2);                    // Velocity <- Slide
    d.js.lo(1, 0); d.js.hi(1, 127);
    d.noteOn(2, 60); d.noteOn(3, 64);
    d.send(0xB1, 74, 127);             // slide up on the C only
    d.send(0xB2, 74, 0);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.vel; }), [127, 1]);
});

test("pitch: bend away from the note in either direction, full at Pitch Range", function () {
    var d = makeDevice().init();
    d.js.src(1, 1);
    d.js.dz(0);
    d.js.lo(1, 0); d.js.hi(1, 120);
    d.noteOn(2, 60);
    var down6 = 8192 - Math.round(6 / 48 * 8192);   // 6 semitones down, half of the 12 range
    d.send(0xE1, down6 & 127, down6 >> 7);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 60);
});

test("relative: Slide counts from where the note started; absolute: its raw value", function () {
    var d = makeDevice().init();
    d.js.steps(1);
    d.js.src(1, 2);                    // Velocity <- Slide, relative by default
    d.js.dz(0);
    d.js.lo(1, 0); d.js.hi(1, 127);
    d.send(0xB1, 74, 64);              // the finger lands mid-key (sent before the note on)
    d.noteOn(2, 60);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 1);            // no travel: no modulation
    d.send(0xB1, 74, 32);              // 32 down: half of the 64 that gives the maximum
    steps(d, 2);                       // (the next step was already prepared)
    assert.strictEqual(noteOns(d.midi)[2].vel, 64);           // 63.5
    d.js.rel(0);                       // absolute: 32 / 127
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[4].vel, 32);
});

test("dead zone: the first part of the travel does nothing, the rest covers the range", function () {
    var d = makeDevice().init();
    d.js.steps(1);
    d.js.src(1, 3);                    // Velocity <- Pressure
    d.js.dz(20);
    d.js.lo(1, 0); d.js.hi(1, 100);
    d.noteOn(2, 60);
    d.send(0xD1, 25);                  // ~20 %: inside the dead zone
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 1);
    d.send(0xD1, 127);
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[2].vel, 100);
    d.send(0xD1, Math.round(0.6 * 127));   // 60 %: (0.6 - 0.2) / 0.8 = half way
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[4].vel, 50);
});

test("an MPE dimension drives one modulation only", function () {
    var d = makeDevice().init();
    d.js.src(0, 3);
    d.js.src(1, 3);
    var s = d.js._state();
    assert.strictEqual(s.mods[0].src, 0);
    assert.strictEqual(s.mods[1].src, 3);
    assert.strictEqual(d.ui.src_0, 0);
});

test("Steps sets the loop length", function () {
    var d = makeDevice().init();
    d.js.steps(2);
    d.noteOn(2, 60); d.noteOn(3, 64); d.noteOn(4, 67);
    steps(d, 5);
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 60, 64, 60]);
    assert.deepStrictEqual(viewMsgs(d, "steps").slice(-1)[0], ["steps", 2]);
});

test("swing delays odd steps", function () {
    var d = makeDevice().init();
    d.js.steps(1);                     // one note held: a 1-step loop of note 1
    d.js.swing(100);
    d.noteOn(2, 60);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [0, 125 + 62.5]);
});

test("while Live plays, swing follows the grid, wherever the playing started", function () {
    var d = makeDevice().init();
    d.js.steps(1);                     // one note held: a 1-step loop of note 1
    d.js.swing(100);
    d.js.knob(0, 30);                  // short gate: a swung note doesn't reach the next one
    d.play(true);
    d.advance(10);
    d.noteOn(2, 60);                   // first step on the "e" (beat 125): it swings
    d.advance(500);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [187.5, 250, 437.5, 500]);
});

test("Retrig off, while Live plays: the step follows the song position", function () {
    var d = makeDevice().init();
    d.js.steps(4);
    setSteps(d, [[1, 1], [1, 2], [1, 3], [1, 4]]);
    d.play(true);
    d.advance(260);                    // beats at 0, 125, 250: the next is the 4th 1/16 (step 4)
    [60, 62, 64, 65].forEach(function (p, k) { d.noteOn(k + 2, p); });
    d.advance(375);                    // 375, 500, 625: steps 4, 1, 2
    assert.deepStrictEqual(pitches(d.midi), [65, 60, 62]);
});

test("Retrig on: a new chord restarts from step 1, while Live plays too", function () {
    var d = makeDevice().init();
    d.js.retrig(1);
    d.js.steps(4);
    setSteps(d, [[1, 1], [1, 2], [1, 3], [1, 4]]);
    d.play(true);
    d.advance(260);
    [60, 62, 64, 65].forEach(function (p, k) { d.noteOn(k + 2, p); });
    d.advance(250);                    // 375, 500: steps 1, 2
    assert.deepStrictEqual(pitches(d.midi), [60, 62]);
});

test("Retrig needs a new chord: a key added to the held ones doesn't restart", function () {
    var d = makeDevice().init();
    d.js.retrig(1);
    d.noteOn(2, 60); d.noteOn(3, 64); d.noteOn(4, 67);
    steps(d, 2);                       // steps 1, 2 (C, E)
    d.advance(10);                     // step 3 was prepared before the new key
    d.noteOn(5, 72);
    d.advance(240);                    // 250: step 3 (G), 375: step 4 (note 1: C)
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 67, 60]);
});

test("Hold keeps released notes; a new chord replaces them (with Retrig: from step 1)", function () {
    var d = makeDevice().init();
    d.js.hold(1);
    d.js.retrig(1);
    d.noteOn(2, 60); d.noteOn(3, 64);
    d.noteOff(2, 60); d.noteOff(3, 64);
    steps(d, 2);
    assert.deepStrictEqual(pitches(d.midi), [60, 64]);
    d.advance(10);                     // the step prepared before the new chord plays
    d.midi.length = 0;
    d.noteOn(4, 67);
    d.advance(240);
    assert.deepStrictEqual(pitches(d.midi), [67]);            // step 1: note 1 of the new chord
    d.noteOff(4, 67);
    d.js.hold(0);
    assert.strictEqual(d.js._state().notes.length, 0);
});

test("without Hold, releasing all keys stops the arp and its notes", function () {
    var d = makeDevice().init();
    d.js.knob(0, 100);                 // long gate
    d.noteOn(2, 60);
    d.advance(10);
    d.noteOff(2, 60);
    assert.strictEqual(noteOffs(d.midi).length, 1);
    assert.deepStrictEqual(last(d.clocks[2]), ["0"]);
    assert.strictEqual(d.js._state().freeRunning, false);
    assert.deepStrictEqual(viewMsgs(d, "play").slice(-1)[0], ["play", -1]);
});

test("the playhead follows the step each beat plays", function () {
    var d = makeDevice().init();
    d.view.length = 0;
    d.noteOn(2, 60);
    steps(d, 3);
    assert.deepStrictEqual(viewMsgs(d, "play").map(function (m) { return m[1]; }), [0, 1, 2]);
});

test("clocks: free clock while stopped, synced clock while Live plays", function () {
    var d = makeDevice().init();
    d.js.steps(1);                     // one note held: a 1-step loop of note 1
    assert.ok(d.clocks[1].indexOf("interval 16n") >= 0);
    assert.ok(d.clocks[2].indexOf("interval 125") >= 0);
    d.advance(40);
    d.noteOn(2, 60);                   // stopped: the arp starts at once
    assert.deepStrictEqual(last(d.clocks[2]), ["1"]);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [40, 165]);
    d.midi.length = 0;
    d.play(true);                      // now 290: the synced clock waits for the 1/16 grid
    assert.deepStrictEqual(last(d.clocks[2]), ["0"]);
    assert.deepStrictEqual(last(d.clocks[1]), ["1"]);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [375, 500]);
    d.play(false);
    assert.deepStrictEqual(last(d.clocks[1]), ["0"]);
    assert.deepStrictEqual(last(d.clocks[2]), ["1"]);
    d.js.rate(2);                      // 1/8
    assert.ok(d.clocks[2].indexOf("interval 250") >= 0);
});

test("notes land on the beat even when the JS thread is late", function () {
    var d = makeDevice(20).init();     // every message reaches the JS 20 ms late
    d.js.steps(1);                     // one note held: a 1-step loop of note 1
    d.noteOn(2, 60);
    steps(d, 3);
    var t = noteOns(d.midi).map(function (n) { return n.t; });
    // the first step can't be prepared: it plays when the JS hears the first beat
    assert.deepStrictEqual(t, [20, 125, 250]);
});

test("a key that sounds again is cut just before, and keeps its new length", function () {
    var d = makeDevice().init();
    d.js.steps(1);                     // one note held: a 1-step loop of note 1
    d.js.knob(0, 100); d.js.hi(0, 200);   // gate 200 %: notes overlap the next step
    d.noteOn(2, 60);
    steps(d, 3);
    var on = noteOns(d.midi), off = noteOffs(d.midi);
    assert.deepStrictEqual(on.map(function (n) { return n.t; }), [0, 125.2, 250.2]);
    // each note cut by the next one; its own off (250 ms later) is dropped, not sent twice
    assert.deepStrictEqual(off.map(function (n) { return n.t; }), [125, 250]);
});

test("an edit is stored with the Set and shown; a stored pattern comes back", function () {
    var d = makeDevice().init();
    d.js.edit(3, 1, 6);
    var list = d.stored.slice(-1)[0];
    assert.strictEqual(list.length, 1 + 32 * 4);
    assert.strictEqual(list[0], 1);                            // version
    assert.strictEqual(list[1 + 3 * 4 + 1], 6);
    assert.strictEqual(viewMsgs(d, "pat").slice(-1)[0][1 + 3 * 4 + 1], 6);
    var e = makeDevice().init();
    e.js.pattern.apply(null, list);    // the Set loads: the [pattr] sends it back
    assert.strictEqual(e.js._state().pattern.note[3], 6);
    e.js.pattern(1, 2, 3);             // anything else is ignored
    assert.strictEqual(e.js._state().pattern.note[3], 6);
    e.js.edit(40, 1, 3); e.js.edit(0, 1, 9);                  // out of range: clamped / ignored
    assert.strictEqual(e.js._state().pattern.note[0], 7);
});

test("the stored pattern is read when the device loads", function () {
    var d = makeDevice();
    var list = [1];
    for (var s = 0; s < 32; s++) list.push(s === 0 ? 0 : 1, 4, 50, 25);
    d.ui.pattern_store = list;
    d.init();
    var p = d.js._state().pattern;
    assert.strictEqual(p.on[0], 0);
    assert.strictEqual(p.note[5], 4);
    assert.strictEqual(p.gate[5], 25);
});

test("the dice randomizes only what the tab shows, over the steps in use", function () {
    var d = makeDevice().init();
    d.js.steps(4);
    d.setRandom(0.99);
    d.noteOn(2, 60); d.noteOn(3, 64);  // 2 notes held: note numbers 1..2
    d.js.dice(1);
    var p = d.js._state().pattern;
    function a(x) { return JSON.parse(JSON.stringify(x)); }
    assert.deepStrictEqual(a(p.note.slice(0, 5)), [2, 2, 2, 2, 2]);
    assert.deepStrictEqual(a(p.on.slice(0, 2)), [1, 0]);          // the first step always ON
    d.setRandom(0);
    d.js.dice(1);
    assert.deepStrictEqual(a(p.note.slice(0, 6)), [1, 1, 1, 1, 2, 3]);   // steps 5, 6 untouched
    assert.deepStrictEqual(a(p.vel.slice(0, 2)), [100, 100]);
    d.js.tab(1);
    d.js.dice(1);
    assert.deepStrictEqual(a(p.vel.slice(0, 5)), [25, 25, 25, 25, 100]);
    d.js.dice(0);                      // the button's release does nothing
    assert.strictEqual(d.stored.length, 3);
});

test("the Velocity and Gate tabs show their modulation in the panel", function () {
    var d = makeDevice().init();
    d.js.tab(1);
    assert.strictEqual(d.ui.mod_title, "VELOCITY");
    assert.deepStrictEqual(viewMsgs(d, "tab").slice(-1)[0], ["tab", 1]);
    d.js.tab(2);
    assert.strictEqual(d.ui.mod_title, "GATE");
    d.js.tab(0);
    assert.strictEqual(d.ui.mod_title, "GATE");
});

test("the panel shows the selected modulation, its range and help", function () {
    var d = makeDevice().init();
    d.js.sel(1, 1);
    assert.strictEqual(d.ui.mod_title, "VELOCITY");
    assert.strictEqual(d.ui["src_1.hidden"], 0);
    assert.strictEqual(d.ui["min_1.hidden"], 0);
    assert.strictEqual(d.ui["src_0.hidden"], 1);
    assert.ok(/step × knob × MPE/.test(d.ui.mod_help_1));
    d.js.sel(1, 0);                    // clicking the selected one keeps it selected
    assert.strictEqual(d.ui.sel_1, 1);
    assert.strictEqual(d.ui.mod_hint, "Step × Knob");
    d.js.src(1, 3);
    assert.strictEqual(d.ui["meter_1.hidden"], 0);
    assert.strictEqual(d.ui.mod_hint, "Step × Knob × Pressure");
});

test("Pitch tracking off (default): the bend never reaches the synth; on: it does", function () {
    var d = makeDevice();
    d.js.bang();                       // load: a neutral bend on every channel
    assert.deepStrictEqual(d.bytes().slice(0, 3), [0xE0, 0, 64]);
    d.send(0xE1, 0, 100);              // a bend on channel 2, driving nothing: kept all the same
    d.send(0xB1, 74, 90);              // slide, driving nothing: passes
    assert.deepStrictEqual(d.bytes(), [0xB1, 74, 90]);
    d.noteOn(2, 60);
    d.advance(1);
    // before the note: neutral bend, the key's slide and pressure
    assert.deepStrictEqual(d.bytes().slice(0, 8), [0xE1, 0, 64, 0xB1, 74, 90, 0xD1, 0]);
    d.js.src(1, 1); d.js.rel(0);       // Velocity <- Pitch: still read, still kept from the synth
    assert.ok(d.js.mpeValue(d.js._state().notes[0], 1) > 0);
    d.js.ptrack(1);                    // Pitch tracking on: the held bend is sent at once
    var b = d.bytes();
    assert.deepStrictEqual(b.slice(8, 11), [0xE1, 0, 100]);   // channel 2 (8 bytes per channel)
    d.send(0xE1, 0, 101);
    assert.deepStrictEqual(d.bytes(), [0xE1, 0, 101]);
});

test("other MIDI passes through; expression follows its channel", function () {
    var d = makeDevice().init();
    d.send(0xB0, 1, 33);               // mod wheel
    d.send(0xE2, 0, 80);               // bend on channel 3: kept (Pitch tracking off)
    d.send(0xD2, 40);                  // pressure on channel 3: 2 bytes, whole
    assert.deepStrictEqual(d.bytes(), [0xB0, 1, 33, 0xD2, 40]);
    d.js.ptrack(1);
    d.bytes();
    d.send(0xE2, 0, 81);
    assert.deepStrictEqual(d.bytes(), [0xE2, 0, 81]);
});

test("Reading and Dead Zone apply to every modulation", function () {
    var d = makeDevice().init();
    d.js.src(0, 3); d.js.src(1, 2);    // Gate <- Pressure, Velocity <- Slide
    d.js.dz(20);
    d.send(0xD1, 51);                  // pressure 51 / 127 = 0.4 -> (0.4 - 0.2) / 0.8 = 0.25
    d.send(0xB1, 74, 20);
    d.noteOn(2, 60);
    var note = d.js._state().notes[0];
    d.send(0xB1, 74, 52);              // slide moved by 32 from the start: relative 0.5
    assert.ok(Math.abs(d.js.mpeValue(note, 0) - (51 / 127 - 0.2) / 0.8) < 1e-9);
    assert.ok(Math.abs(d.js.mpeValue(note, 1) - (0.5 - 0.2) / 0.8) < 1e-9);
    d.js.rel(0);                       // absolute: 52 / 127, for every modulation
    assert.ok(Math.abs(d.js.mpeValue(note, 1) - (52 / 127 - 0.2) / 0.8) < 1e-9);
});

test("Thru is set per MPE dimension, whichever modulation it drives", function () {
    var d = makeDevice().init();
    d.js.thru(2, 1);                   // Slide Thru on
    d.js.src(0, 2);                    // Gate <- Slide
    d.bytes();
    d.send(0xB1, 74, 90);
    assert.deepStrictEqual(d.bytes(), [0xB1, 74, 90]);   // passes
    d.js.src(1, 2);                    // Slide moves to Velocity: still passes
    d.bytes();
    d.send(0xB1, 74, 91);
    assert.deepStrictEqual(d.bytes(), [0xB1, 74, 91]);
    d.js.thru(2, 0);                   // off: kept, and the synth's slide is reset at once
    assert.deepStrictEqual(d.bytes().slice(3, 6), [0xB0, 74, 64]);
    d.send(0xB1, 74, 92);
    assert.deepStrictEqual(d.bytes(), []);
});

test("the gear swaps the modulation panel for the Settings view", function () {
    var d = makeDevice().init();
    assert.strictEqual(d.ui["ptrack.hidden"], 1);
    assert.strictEqual(d.ui.width, 854);
    d.js.gear(1);
    assert.strictEqual(d.ui.width, 1190);          // widened for the help card
    assert.strictEqual(d.ui["help_card.hidden"], 0);
    assert.strictEqual(d.ui["help_text_8.hidden"], 0);
    assert.strictEqual(d.ui["ptrack.hidden"], 0);
    assert.strictEqual(d.ui["set_thru_2.hidden"], 0);
    assert.strictEqual(d.ui["prange.hidden"], 0);
    assert.strictEqual(d.ui["rel.hidden"], 0);
    assert.strictEqual(d.ui["dz.hidden"], 0);
    assert.strictEqual(d.ui["src_0.hidden"], 1);
    assert.strictEqual(d.ui["mod_title.hidden"], 1);
    assert.strictEqual(d.ui["mod_help_0.hidden"], 1);
    assert.strictEqual(d.ui.sel_0, 0);              // no modulation highlighted
    d.js.sel(1, 1);                    // a modulation's name brings its panel back
    assert.strictEqual(d.ui.gear, 0);
    assert.strictEqual(d.ui["ptrack.hidden"], 1);
    assert.strictEqual(d.ui["help_card.hidden"], 1);
    assert.strictEqual(d.ui.width, 854);
    assert.strictEqual(d.ui["src_1.hidden"], 0);
});

test("deleting the device releases every note and stops the clocks", function () {
    var d = makeDevice().init();
    d.noteOn(2, 60);
    d.advance(10);                     // a note is sounding
    assert.strictEqual(d.js._state().sounding.length, 1);
    d.bytes();
    d.js.notifydeleted();
    assert.deepStrictEqual(d.bytes(), [0x81, 60, 0]);
    assert.strictEqual(d.js._state().sounding.length, 0);
    assert.ok(!d.js._state().freeRunning && !d.js._state().syncRunning);
    d.advance(1000);                   // nothing plays afterwards
    assert.deepStrictEqual(d.bytes(), []);
});

// ---------------------------------------------------------------- the step view (stepview.js)
// Runs it with a fake mgraphics that records what is drawn.
function makeView() {
    var drawn = [], out = [];
    var mg = {
        size: [408, 122], relative_coords: 0, autofill: 0,
        init: function () {}, redraw: function () {},
        set_source_rgba: function (c) { this.color = c; },
        rectangle: function (x, y, w, h) { this.r = [x, y, w, h]; },
        rectangle_rounded: function (x, y, w, h) { this.r = [x, y, w, h]; },
        fill: function () { drawn.push({ r: this.r, c: this.color }); },
        stroke: function () {}, set_line_width: function () {},
        select_font_face: function () {}, set_font_size: function () {},
        text_measure: function (t) { return [t.length * 5, 8]; },
        move_to: function () {}, show_text: function (t) { drawn.push({ text: t }); }
    };
    var sb = {
        mgraphics: mg, Math: Math, String: String,
        arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
        outlet: function () { out.push(Array.prototype.slice.call(arguments, 1)); }
    };
    vm.createContext(sb);
    vm.runInContext(VIEW_SRC, sb);
    return { js: sb, drawn: drawn, out: out, paint: function () { drawn.length = 0; sb.paint(); return drawn; } };
}
function isAcc(c) { return !!c && c[0] === 1 && c[1] === 0.66 && c[3] === 1; }

test("step view: draws a step per step in use, the notes and the ON row", function () {
    var v = makeView();
    v.js.steps(4);
    var flat = [];
    for (var s = 0; s < 32; s++) flat.push(s === 1 ? 0 : 1, s === 2 ? 7 : 1, 100, 100);
    v.js.pat.apply(null, flat);
    var d = v.paint();
    var cells = d.filter(function (e) { return isAcc(e.c) && e.r[3] === 8; });     // note cells
    assert.strictEqual(cells.length, 3);                       // step 2 is OFF
    var top = cells.filter(function (e) { return e.r[1] === 2 + 1; });            // row 7
    assert.strictEqual(top.length, 1);
    var tie = d.filter(function (e) { return e.c && e.c[3] === 0.45; });
    assert.strictEqual(tie.length, 1);                         // step 2 holds step 1's note
    var labels = d.filter(function (e) { return e.text; }).map(function (e) { return e.text; });
    ["1", "7", "ON"].forEach(function (t) { assert.ok(labels.indexOf(t) >= 0, t); });
});

test("step view: clicking edits and sends the edit to the device", function () {
    var v = makeView();
    v.js.steps(4);                     // a step is (408 - 26) / 4 = 95.5 wide
    var x = 26 + 95.5 * 1.5;           // step 2
    v.js.onclick(x, 2 + 11 * 2 + 5);   // row 5 (from the top: 7, 6, 5)
    assert.deepStrictEqual(v.out.slice(-1)[0], ["edit", 1, 1, 5]);
    v.js.onclick(x, 2 + 11 * 2 + 5);   // its own note again: OFF
    assert.deepStrictEqual(v.out.slice(-1)[0], ["edit", 1, 0, 0]);
    v.js.onclick(x, 88);               // the ON row: back on
    assert.deepStrictEqual(v.out.slice(-1)[0], ["edit", 1, 0, 1]);
    v.js.ondrag(26 + 95.5 * 2.5, 88, 1);   // dragging on: step 3 was on, nothing to send
    assert.strictEqual(v.out.length, 3);
    v.js.tab(1);                       // Velocity: the height sets the value
    v.js.onclick(26 + 10, 2 + 74 / 2 + 1);
    assert.deepStrictEqual(v.out.slice(-1)[0], ["edit", 0, 2, 50]);
    v.js.ondrag(26 + 95.5 + 10, 77 - 0.8 * 74, 1);             // drawn on to step 2, at 80 %
    assert.deepStrictEqual(v.out.slice(-1)[0], ["edit", 1, 2, 80]);
    v.js.onclick(400, 300);            // outside: nothing
    assert.strictEqual(v.out.length, 5);
});

test("step view: the lanes draw a bar per ON step", function () {
    var v = makeView();
    v.js.steps(2);
    v.js.tab(2);
    var flat = [];
    for (var s = 0; s < 32; s++) flat.push(1, 1, 100, s === 0 ? 50 : 100);
    v.js.pat.apply(null, flat);
    var bars = v.paint().filter(function (e) { return isAcc(e.c) && e.r[1] < 84 && e.r[3] > 8; });
    assert.deepStrictEqual(bars.map(function (e) { return e.r[3]; }), [37, 74]);
});

// Names Max's JS defines and a script can't redeclare (docs.cycling74.com, "JavaScript in Max").
// Declaring one (e.g. a `function max`) stops the whole script from loading: nothing works.
// docs.cycling74.com/apiref/js/ (globals, global functions) and /apiref/js/jsthis/ (read-only).
var MAX_GLOBALS = ["max", "patcher", "box", "messagename", "jsarguments", "inlet", "console",
                   "mgraphics", "sketch", "post", "cpost", "error", "messnamed", "setTimeout",
                   "setInterval", "setImmediate", "clearTimeout", "clearInterval", "clearImmediate",
                   "queueMicrotask", "fetch", "require", "compile"];
// Other names Max gives a meaning to: only the handlers below may be defined.
var MAX_NAMES = ["autowatch", "editfontsize", "inlets", "outlets", "outlettypes", "multitouch",
                 "anything", "arrayfromargs", "assist", "declareattribute", "embedmessage",
                 "getvalueof", "setvalueof", "hittest", "list", "loadbang", "msg_array",
                 "msg_dictionary", "msg_float", "msg_string", "notifyclients", "outlet",
                 "outlet_array", "outlet_dictionary", "outlet_string", "paint", "refresh", "save"];
test("no top-level name of the script is one of Max's", function () {
    var clash = [];
    SRC.replace(/^(?:function|var)\s+([A-Za-z_$][\w$]*)/gm, function (_, n) {
        if (MAX_GLOBALS.indexOf(n) >= 0 || MAX_NAMES.indexOf(n) >= 0) clash.push(n);
    });
    assert.deepStrictEqual(clash, []);
});
test("the script loads where Max's own globals can't be redeclared", function () {
    var ctx = {};
    MAX_GLOBALS.forEach(function (n) {
        Object.defineProperty(ctx, n, { value: {}, writable: false, configurable: false, enumerable: true });
    });
    vm.createContext(ctx);
    vm.runInContext(SRC, ctx);
});

test("the step view's script loads where Max's globals can't be redeclared, and names none", function () {
    var clash = [];
    VIEW_SRC.replace(/^(?:function|var)\s+([A-Za-z_$][\w$]*)/gm, function (_, n) {
        if (n === "paint") return;     // the view's own drawing handler
        if (MAX_GLOBALS.indexOf(n) >= 0 || MAX_NAMES.indexOf(n) >= 0) clash.push(n);
    });
    assert.deepStrictEqual(clash, []);
});

test("the built device has every object the JS names, and MPE on", function () {
    var amxd = fs.readFileSync(path.join(DIR, "Arpeggiation.amxd"));
    var text = amxd.toString("latin1");
    var json = JSON.parse(amxd.toString("utf8").slice(text.indexOf("{"), amxd.toString("utf8").lastIndexOf("}") + 1));
    assert.strictEqual(json.patcher.is_mpe, 1);
    var names = {};
    json.patcher.boxes.forEach(function (b) { if (b.box.varname) names[b.box.varname] = b.box; });
    var needed = ["hold", "retrig", "rate", "steps", "swing", "prange", "tab", "dice", "chord_info",
                  "step_view", "pattern_store", "mod_title", "mod_hint", "card_meter",
                  "gear", "lbl_src", "lbl_min", "lbl_max", "mod_help_0", "mod_help_1", "mod_help_2",
                  "set_title", "rel", "dz", "set_rel_lbl", "set_dz_lbl",
                  "set_thru_lbl", "set_thru_2", "set_thru_3", "set_thru_hint", "set_ptrack_lbl", "ptrack",
                  "set_ptrack_hint", "set_prange_lbl", "help_card", "help_title", "help_version"];
    for (var h = 0; h < 9; h++) needed.push("help_key_" + h, "help_text_" + h);
    assert.ok(!names.help_key_9, "help rows: update HELP_ROWS in arpeggiation.js");
    assert.ok(/MAIIRE/.test(json.patcher.description));
    for (var m = 0; m < 2; m++)
        needed.push("knob_" + m, "src_" + m, "min_" + m, "max_" + m, "sel_" + m, "meter_" + m);
    needed.forEach(function (n) { assert.ok(names[n], "missing " + n); });
    assert.ok(!names.knob_2, "only Gate and Velocity");
    // backgrounds last in the file (Max draws the first box in front)
    var order = json.patcher.boxes.map(function (b) { return b.box.varname || b.box.maxclass; });
    assert.ok(order.indexOf("help_card") > order.indexOf("ptrack"), "boxes not reversed: backgrounds in front");
    var code = json.patcher.boxes.filter(function (b) { return b.box.text === "v8 @embed 1"; })[0];
    assert.strictEqual(code.box.textfile.text, SRC, "embedded JS is not up to date: rebuild");
    var view = names.step_view;
    assert.strictEqual(view.maxclass, "v8ui");
    assert.strictEqual(view.textfile.text, VIEW_SRC, "embedded step view is not up to date: rebuild");
    // mouse positions are only right when both sizes match; the view's layout is 408 x 122
    assert.deepStrictEqual(view.patching_rect.slice(2), view.presentation_rect.slice(2));
    assert.deepStrictEqual(view.presentation_rect.slice(2), [408, 122]);
    // the pattern: a stored, hidden Live parameter (a blob) whose initial value the JS accepts
    var store = names.pattern_store;
    assert.strictEqual(store.saved_object_attributes.parameter_enable, 1);
    var p = store.saved_attribute_attributes.valueof;
    assert.strictEqual(p.parameter_type, 3);
    assert.strictEqual(p.parameter_invisible, 1);
    var d = makeDevice().init();
    d.js.edit(0, 1, 7);
    d.js.pattern.apply(null, p.parameter_initial);
    assert.strictEqual(d.js._state().pattern.note[0], 1, "initial pattern refused by the JS");
    // everything fits in Live's device height and in the device width (help: the Settings width)
    assert.ok(/DEVICE_WIDTH = 854, SETTINGS_WIDTH = 1190/.test(SRC));
    assert.strictEqual(json.patcher.devicewidth, 854);
    json.patcher.boxes.forEach(function (b) {
        var r = b.box.presentation_rect;
        if (!r || b.box.background) return;
        assert.ok(r[1] + r[3] <= 165, b.box.varname + " below the device");
        var width = /^help_/.test(b.box.varname || "") ? 1190 : 854;
        assert.ok(r[0] + r[2] <= width, (b.box.varname || b.box.text) + " past the device width");
    });
});

// ---------------------------------------------------------------- run
var failed = 0;
tests.forEach(function (t) {
    try { t[1](); console.log("ok   " + t[0]); }
    catch (e) { failed++; console.log("FAIL " + t[0] + "\n     " + (e.stack || e).split("\n").slice(0, 12).join("\n     ")); }
});
console.log(failed ? failed + " failed" : "all " + tests.length + " passed");
process.exit(failed ? 1 : 0);
