// Runs arpeggiation.js outside Max, with a fake clock, patcher and Live API.
//   node test/arpeggiation.test.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

var DIR = path.join(__dirname, "..");
var SRC = fs.readFileSync(path.join(DIR, "arpeggiation.js"), "utf8");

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
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(SRC, sandbox);
    sandbox.patcher = { getnamed: box };

    var dev = {
        js: sandbox, ui: uiState, midi: midi, clocks: clocks, coll: function () { return coll; },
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

test("Up plays held notes in pitch order, then loops", function () {
    var d = makeDevice().init();
    d.noteOn(2, 64); d.noteOn(3, 60); d.noteOn(4, 67);
    steps(d, 4);
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 67, 60]);
});

test("each arp note goes out on the channel of its key", function () {
    var d = makeDevice().init();
    d.noteOn(2, 64); d.noteOn(3, 60);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.ch; }), [3, 2]);
});

test("modes: Down, Up-Down, Down-Up, Played", function () {
    var expect = { 1: [67, 64, 60, 67], 2: [60, 64, 67, 64, 60, 64], 3: [67, 64, 60, 64, 67, 64], 4: [64, 60, 67, 64] };
    for (var m in expect) {
        var d = makeDevice().init();
        d.js.mode(Number(m));
        d.noteOn(2, 64); d.noteOn(3, 60); d.noteOn(4, 67);
        steps(d, expect[m].length);
        assert.deepStrictEqual(pitches(d.midi), expect[m], "mode " + m);
    }
});

test("octaves climb above the held notes", function () {
    var d = makeDevice().init();
    d.js.oct(1);                       // tab index 1 = 2 octaves
    d.noteOn(2, 60); d.noteOn(3, 64);
    steps(d, 5);
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 72, 76, 60]);
});

test("gate: note off after Min + (Max - Min) * knob of the step", function () {
    var d = makeDevice().init();     // gate 10..100 %, knob 72 % -> 74.8 % of 125 ms
    d.noteOn(2, 60);
    steps(d, 1);
    var on = noteOns(d.midi)[0], off = noteOffs(d.midi)[0];
    assert.ok(Math.abs((off.t - on.t) - 0.748 * 125) < 0.01, "gate " + (off.t - on.t));
});

test("velocity: knob alone, scaled by the played velocity, or absolute", function () {
    var d = makeDevice().init();
    d.noteOn(2, 60, 80);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 80);           // 0..127 at 100 % x played
    d.js.vplay(0); d.js.knob(1, 50);
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[2].vel, 64);           // 63.5 rounded
});

test("an MPE source scales with the knob: Min + (Max - Min) * knob * mpe", function () {
    var d = makeDevice().init();
    d.js.vplay(0);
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
    d.js.vplay(0);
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
    d.js.vplay(0);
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
    d.js.vplay(0);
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
    d.js.rel(0);                    // absolute: 32 / 127
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[4].vel, 32);
});

test("relative Pitch counts from the bend the note started with", function () {
    var d = makeDevice().init();
    d.js.vplay(0);
    d.js.src(1, 1); d.js.dz(0);
    d.js.lo(1, 0); d.js.hi(1, 120);
    var up3 = 8192 + Math.round(3 / 48 * 8192);
    d.send(0xE1, up3 & 127, up3 >> 7); // the note starts bent 3 semitones up
    d.noteOn(2, 60);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 1);
    d.js.rel(0);                    // absolute: 3 of 12 semitones
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi)[2].vel, 30);
});

test("dead zone: the first part of the travel does nothing, the rest covers the range", function () {
    var d = makeDevice().init();
    d.js.vplay(0);
    d.js.src(1, 3);                    // Velocity <- Pressure
    d.js.dz(20);
    d.js.lo(1, 0); d.js.hi(1, 100);
    d.noteOn(2, 60);
    d.send(0xD1, 25);                  // ~20 %: inside the dead zone
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 1);
    d.send(0xD1, 127);
    steps(d, 2);                       // (the next step was already prepared)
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

test("ratchet: repeats fit in the step, transposed by the pitch step", function () {
    var d = makeDevice().init();
    d.js.knob(2, 100);                 // Ratchet 0..3 -> 3 repeats
    d.js.rstep(12);
    d.noteOn(2, 48);
    steps(d, 1);
    var ons = noteOns(d.midi);
    assert.deepStrictEqual(ons.map(function (n) { return n.pitch; }), [48, 60, 72, 84]);
    assert.deepStrictEqual(ons.map(function (n) { return n.t; }), [0, 31.25, 62.5, 93.75]);
});

test("ratchet chance: below 100 %, some ratcheting steps play a single note", function () {
    var d = makeDevice().init();
    d.js.knob(2, 100);                 // Ratchet: 3 repeats
    d.js.rchance(50);
    d.setRandom(0.7);              // 70 >= 50: no ratchet this step
    d.noteOn(2, 60);
    d.advance(100);
    var ons = d.midi.filter(function (m, i) { return m[1] === 0x91; }).length;
    assert.strictEqual(ons, 1);
    d.setRandom(0.2);                  // 20 < 50: ratchets, from the next step prepared
    d.midi.length = 0;
    d.advance(250);                    // step at 125 (prepared before: 1 note), at 250: 4
    assert.strictEqual(d.midi.filter(function (m) { return m[1] === 0x91; }).length, 5);
});

test("ratchet span squeezes the burst, repeat gate sets the repeats' length", function () {
    var d = makeDevice().init();
    d.js.knob(2, 100);                 // 3 repeats
    d.js.rstep(12);
    d.js.rspan(50);                    // the burst lasts half the step: 62.5 ms
    d.js.rgate(40);                    // repeats: 40 % of 15.625 ms
    d.noteOn(2, 48);
    d.advance(120);
    var ons = noteOns(d.midi), offs = noteOffs(d.midi);
    assert.deepStrictEqual(ons.map(function (n) { return n.t; }), [0, 15.625, 31.25, 46.875]);
    var len = {};
    offs.forEach(function (o) { len[o.pitch] = o.t; });
    ons.forEach(function (n) { len[n.pitch] -= n.t; });
    assert.ok(Math.abs(len[48] - 0.748 * 15.625) < 1e-6);   // the first note: the Gate (74.8 %)
    [60, 72, 84].forEach(function (p) { assert.ok(Math.abs(len[p] - 6.25) < 1e-6, p + ": " + len[p]); });
});

test("ratchet span cuts the fixed-time repeats that start after it", function () {
    var d = makeDevice().init();
    d.js.knob(2, 100);                 // 3 repeats
    d.js.rtime(2);                     // 1/32 = 62.5 ms at 120 BPM: repeats at 62.5, 125...
    d.js.rspan(40);                    // 50 ms: only the first note fits
    d.noteOn(2, 48);
    d.advance(120);
    assert.strictEqual(noteOns(d.midi).length, 1);
});

test("ratchet with a fixed time cuts the repeats that don't fit", function () {
    var d = makeDevice().init();
    d.js.knob(2, 100);
    d.js.rtime(1);                     // 1/16: as long as the step
    d.noteOn(2, 48);
    steps(d, 1);
    assert.deepStrictEqual(pitches(d.midi), [48]);
    d = makeDevice().init();
    d.js.knob(2, 100);
    d.js.rtime(2);                     // 1/32: one repeat fits
    d.noteOn(2, 48);
    steps(d, 1);
    assert.deepStrictEqual(pitches(d.midi), [48, 48]);
});

test("probability skips steps", function () {
    var d = makeDevice().init();
    d.js.knob(3, 50);                  // 50 %
    d.noteOn(2, 60);
    d.setRandom(0.6);                  // 60 >= 50: skipped
    steps(d, 1);
    d.setRandom(0.4);
    steps(d, 2);
    assert.strictEqual(noteOns(d.midi).length, 1);
});

test("swing delays odd steps", function () {
    var d = makeDevice().init();
    d.js.swing(100);
    d.noteOn(2, 60);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [0, 125 + 62.5]);
});

test("while Live plays, swing follows the grid, wherever the playing started", function () {
    var d = makeDevice().init();
    d.js.swing(100);
    d.js.knob(0, 30);                  // short gate: a swung note doesn't reach the next one
    d.play(true);
    d.advance(10);
    d.noteOn(2, 60);                   // first step on the "e" (beat 125): it swings
    d.advance(500);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [187.5, 250, 437.5, 500]);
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
});

test("Hold keeps released notes; a new chord replaces them", function () {
    var d = makeDevice().init();
    d.js.hold(1);
    d.noteOn(2, 60); d.noteOn(3, 64);
    d.noteOff(2, 60); d.noteOff(3, 64);
    steps(d, 2);
    assert.deepStrictEqual(pitches(d.midi), [60, 64]);
    d.advance(10);                     // the step prepared before the new chord plays
    d.midi.length = 0;
    d.noteOn(4, 67);
    steps(d, 2);
    assert.deepStrictEqual(pitches(d.midi), [67, 67]);
    d.noteOff(4, 67);
    d.js.hold(0);
    assert.strictEqual(d.js._state().notes.length, 0);
});

test("Retrig restarts from the first step on a new note", function () {
    var d = makeDevice().init();
    d.js.retrig(1);
    d.noteOn(2, 60); d.noteOn(3, 64); d.noteOn(4, 67);
    steps(d, 2);
    d.advance(10);                     // beat 250: E, prepared before the new note
    d.noteOn(5, 72);
    d.advance(125);                    // beat 375: back to the first step (72 without Retrig)
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 67, 60]);
});

test("clocks: free clock while stopped, synced clock while Live plays", function () {
    var d = makeDevice().init();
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
    d.js.knob(2, 100);                 // 3 ratchets per step
    d.noteOn(2, 60);
    steps(d, 3);
    var t = noteOns(d.midi).map(function (n) { return n.t; });
    // the first step can't be prepared: it plays when the JS hears the first beat
    assert.deepStrictEqual(t, [20, 51.25, 82.5, 113.75, 125, 156.25, 187.5, 218.75, 250, 281.25, 312.5, 343.75]);
});

test("a key that sounds again is cut just before, and keeps its new length", function () {
    var d = makeDevice().init();
    d.js.knob(0, 100); d.js.hi(0, 200);   // gate 200 %: notes overlap the next step
    d.noteOn(2, 60);
    steps(d, 3);
    var on = noteOns(d.midi), off = noteOffs(d.midi);
    assert.deepStrictEqual(on.map(function (n) { return n.t; }), [0, 125.2, 250.2]);
    // each note cut by the next one; its own off (250 ms later) is dropped, not sent twice
    assert.deepStrictEqual(off.map(function (n) { return n.t; }), [125, 250]);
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

test("the panel shows the selected modulation", function () {
    var d = makeDevice().init();
    d.js.sel(2, 1);
    assert.strictEqual(d.ui.mod_title, "RATCHET");
    assert.strictEqual(d.ui["src_2.hidden"], 0);
    assert.strictEqual(d.ui["src_0.hidden"], 1);
    assert.strictEqual(d.ui["rtime.hidden"], 0);
    assert.strictEqual(d.ui["vplay.hidden"], 1);
    d.js.sel(2, 0);                    // clicking the selected one keeps it selected
    assert.strictEqual(d.ui.sel_2, 1);
    d.js.src(2, 1);
    assert.strictEqual(d.ui["meter_2.hidden"], 0);
    d.js.src(2, 3);
    assert.ok(/Pressure/.test(d.ui.mod_hint));
});

test("Reading and Dead Zone apply to every modulation", function () {
    var d = makeDevice().init();
    d.js.src(0, 3); d.js.src(2, 2);    // Gate <- Pressure, Ratchet <- Slide
    d.js.dz(20);
    d.send(0xD1, 51);                  // pressure 51 / 127 = 0.4 -> (0.4 - 0.2) / 0.8 = 0.25
    d.send(0xB1, 74, 20);
    d.noteOn(2, 60);
    var note = d.js._state().notes[0];
    d.send(0xB1, 74, 52);              // slide moved by 32 from the start: relative 0.5
    assert.ok(Math.abs(d.js.mpeValue(note, 0) - (51 / 127 - 0.2) / 0.8) < 1e-9);
    assert.ok(Math.abs(d.js.mpeValue(note, 2) - (0.5 - 0.2) / 0.8) < 1e-9);
    d.js.rel(0);                       // absolute: 52 / 127, for every modulation
    assert.ok(Math.abs(d.js.mpeValue(note, 2) - (52 / 127 - 0.2) / 0.8) < 1e-9);
});

test("Thru is set per MPE dimension, whichever modulation it drives", function () {
    var d = makeDevice().init();
    d.js.thru(2, 1);                   // Slide Thru on
    d.js.src(0, 2);                    // Gate <- Slide
    d.bytes();
    d.send(0xB1, 74, 90);
    assert.deepStrictEqual(d.bytes(), [0xB1, 74, 90]);   // passes
    d.js.src(3, 2);                    // Slide moves to Probability: still passes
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
    assert.strictEqual(d.ui["prange.hidden"], 1);
    assert.strictEqual(d.ui.width, 564);
    d.js.gear(1);
    assert.strictEqual(d.ui.width, 900);           // widened for the help card
    assert.strictEqual(d.ui["help_card.hidden"], 0);
    assert.strictEqual(d.ui["help_text_8.hidden"], 0);
    assert.strictEqual(d.ui["ptrack.hidden"], 0);
    assert.strictEqual(d.ui["set_thru_2.hidden"], 0);
    assert.strictEqual(d.ui["prange.hidden"], 0);
    assert.strictEqual(d.ui["rel.hidden"], 0);       // Reading and Dead Zone live here now
    assert.strictEqual(d.ui["dz.hidden"], 0);
    assert.strictEqual(d.ui["src_0.hidden"], 1);
    assert.strictEqual(d.ui["mod_title.hidden"], 1);
    assert.strictEqual(d.ui["lbl_src.hidden"], 1);
    assert.strictEqual(d.ui.sel_0, 0);              // no modulation highlighted
    d.js.sel(1, 1);                    // a modulation's name brings its panel back
    assert.strictEqual(d.ui.gear, 0);
    assert.strictEqual(d.ui["ptrack.hidden"], 1);
    assert.strictEqual(d.ui["help_card.hidden"], 1);
    assert.strictEqual(d.ui.width, 564);
    assert.strictEqual(d.ui["src_1.hidden"], 0);
    assert.strictEqual(d.ui["vplay.hidden"], 0);
    d.js.gear(1);
    d.js.gear(0);
    assert.strictEqual(d.ui["src_1.hidden"], 0);
});

test("deleting the device releases every note and stops the clocks", function () {
    var d = makeDevice().init();
    d.js.gear(0);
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

test("the built device has every object the JS names, and MPE on", function () {
    var amxd = fs.readFileSync(path.join(DIR, "Arpeggiation.amxd"));
    var text = amxd.toString("latin1");
    var json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    assert.strictEqual(json.patcher.is_mpe, 1);
    var names = {};
    json.patcher.boxes.forEach(function (b) { if (b.box.varname) names[b.box.varname] = b.box; });
    var needed = ["mode", "octaves", "hold", "retrig", "rate", "swing", "prange", "rstep", "rtime",
                  "vplay", "vplay_lbl", "rstep_lbl", "rstep_hint", "rtime_lbl", "mod_title", "mod_hint", "card_meter",
                  "gear", "lbl_src", "lbl_min", "lbl_max", "set_title", "rel", "dz", "set_rel_lbl", "set_dz_lbl",
                  "set_thru_lbl", "set_thru_2", "set_thru_3", "set_thru_hint", "set_ptrack_lbl", "ptrack",
                  "set_ptrack_hint", "rchance", "rchance_lbl", "rspan", "rspan_lbl", "rgate", "rgate_lbl",
                  "set_prange_lbl",
                  "help_card", "help_title", "help_version"];
    for (var h = 0; h < 9; h++) needed.push("help_key_" + h, "help_text_" + h);
    assert.ok(!names.help_key_9, "help rows: update HELP_ROWS in arpeggiation.js");
    assert.ok(/MAIIRE/.test(json.patcher.description));
    for (var m = 0; m < 4; m++)
        needed.push("knob_" + m, "src_" + m, "min_" + m, "max_" + m, "sel_" + m, "meter_" + m);
    needed.forEach(function (n) { assert.ok(names[n], "missing " + n); });
    // backgrounds last in the file (Max draws the first box in front)
    var order = json.patcher.boxes.map(function (b) { return b.box.varname || b.box.maxclass; });
    assert.ok(order.indexOf("help_card") > order.indexOf("ptrack"), "boxes not reversed: backgrounds in front");
    var code = json.patcher.boxes.filter(function (b) { return b.box.text === "v8 @embed 1"; })[0];
    assert.strictEqual(code.box.textfile.text, SRC, "embedded JS is not up to date: rebuild");
    // everything fits in Live's device height and in the device width (help: the Settings width)
    assert.ok(/DEVICE_WIDTH = 564, SETTINGS_WIDTH = 900/.test(SRC));
    assert.strictEqual(json.patcher.devicewidth, 564);
    json.patcher.boxes.forEach(function (b) {
        var r = b.box.presentation_rect;
        if (!r || b.box.background) return;
        assert.ok(r[1] + r[3] <= 165, b.box.varname + " below the device");
        var width = /^help_/.test(b.box.varname || "") ? 900 : 564;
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
