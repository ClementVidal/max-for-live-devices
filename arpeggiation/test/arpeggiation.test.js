// Runs arpeggiation.js outside Max, with a fake clock, patcher and Live API.
//   node test/arpeggiation.test.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

var DIR = path.join(__dirname, "..");
var SRC = fs.readFileSync(path.join(DIR, "arpeggiation.js"), "utf8");

// ---------------------------------------------------------------- harness

function makeDevice() {
    var now = 0;
    var queue = [];                    // {at, fn, live}
    var midi = [];                     // [time, byte]
    var clocks = { 1: [], 2: [] };
    var observers = {};
    var uiState = {};
    var random = 0;                    // Math.random() result

    function Task(fn, obj) { this.fn = fn; this.obj = obj; this.live = true; }
    Task.prototype.schedule = function (ms) { var t = this; queue.push({ at: now + ms, task: t }); };
    Task.prototype.repeat = function () {};
    Task.prototype.cancel = function () { this.live = false; };

    function LiveAPI(cb, p) { this.cb = cb; this.path = p; }
    Object.defineProperty(LiveAPI.prototype, "property", {
        set: function (name) { observers[name] = this.cb; this.cb([name, name === "tempo" ? 120 : 0]); }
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

    var fakeMath = Object.create(Math);
    fakeMath.random = function () { return random; };
    var sandbox = {
        Task: Task, LiveAPI: LiveAPI, Math: fakeMath, Number: Number, String: String, isNaN: isNaN,
        post: function () {},
        outlet: function (n) {
            var rest = Array.prototype.slice.call(arguments, 1);
            if (n === 0) midi.push([now, rest[0]]);
            else clocks[n].push(rest.join(" "));
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(SRC, sandbox);
    sandbox.patcher = { getnamed: box };

    var dev = {
        js: sandbox, ui: uiState, midi: midi, clocks: clocks,
        init: function () { sandbox.bang(); return dev; },
        // advance the fake clock, running due tasks in time order
        advance: function (ms) {
            var end = now + ms;
            for (;;) {
                queue.sort(function (a, b) { return a.at - b.at; });
                if (!queue.length || queue[0].at > end) break;
                var q = queue.shift();
                now = q.at;
                if (q.task.live) q.task.fn.call(q.task.obj);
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

// Each step at 120 BPM, 1/16 = 125 ms. Steps are driven by ftick (free clock, Live stopped).
function steps(dev, n) {
    for (var i = 0; i < n; i++) { dev.js.ftick(); dev.advance(125); }
}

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
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[1].vel, 64);           // 63.5 rounded
});

test("an MPE source scales with the knob: Min + (Max - Min) * knob * mpe", function () {
    var d = makeDevice().init();
    d.js.vplay(0);
    d.js.src(1, 3);                    // Velocity <- Pressure
    d.js.min(1, 20); d.js.max(1, 120);
    d.noteOn(2, 60, 100);
    d.send(0xD1, 127);                 // pressure full on channel 2
    d.js.knob(1, 50);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 70);           // 20 + 100 * 0.5 * 1
    d.send(0xD1, 0);
    d.js.knob(1, 100);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[1].vel, 20);           // no pressure: Min
});

test("each note reads its own expression", function () {
    var d = makeDevice().init();
    d.js.vplay(0);
    d.js.src(1, 2);                    // Velocity <- Slide
    d.js.min(1, 0); d.js.max(1, 127);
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
    d.js.min(1, 0); d.js.max(1, 120);
    d.noteOn(2, 60);
    var down6 = 8192 - Math.round(6 / 48 * 8192);   // 6 semitones down, half of the 12 range
    d.send(0xE1, down6 & 127, down6 >> 7);
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi)[0].vel, 60);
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

test("ratchet with a fixed time cuts the repeats that don't fit", function () {
    var d = makeDevice().init();
    d.js.knob(2, 100);
    d.js.rtime(1);                     // 1/16: as long as the step
    d.noteOn(2, 48);
    steps(d, 1);
    assert.deepStrictEqual(pitches(d.midi), [48]);
    d.midi.length = 0;
    d.js.rtime(2);                     // 1/32: one repeat fits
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
    steps(d, 1);
    assert.strictEqual(noteOns(d.midi).length, 1);
});

test("swing delays odd steps", function () {
    var d = makeDevice().init();
    d.js.swing(100);
    d.noteOn(2, 60);
    steps(d, 2);
    assert.deepStrictEqual(noteOns(d.midi).map(function (n) { return n.t; }), [0, 125 + 62.5]);
});

test("without Hold, releasing all keys stops the arp and its notes", function () {
    var d = makeDevice().init();
    d.js.knob(0, 100);                 // long gate
    d.noteOn(2, 60);
    d.js.ftick(); d.advance(10);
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
    d.noteOn(5, 72);
    steps(d, 1);
    assert.deepStrictEqual(pitches(d.midi), [60, 64, 60]);
});

test("clocks: free clock while stopped, synced clock while Live plays", function () {
    var d = makeDevice().init();
    assert.ok(d.clocks[1].indexOf("interval 16n") >= 0);
    assert.ok(d.clocks[2].indexOf("interval 125") >= 0);
    d.noteOn(2, 60);
    assert.deepStrictEqual(last(d.clocks[2]), ["1"]);
    d.play(true);
    assert.deepStrictEqual(last(d.clocks[2]), ["0"]);
    assert.deepStrictEqual(last(d.clocks[1]), ["1"]);
    d.midi.length = 0;
    d.js.ftick();                      // ignored while playing
    d.js.tick(); d.advance(125);
    assert.deepStrictEqual(pitches(d.midi), [60]);
    d.play(false);
    assert.deepStrictEqual(last(d.clocks[1]), ["0"]);
    assert.deepStrictEqual(last(d.clocks[2]), ["1"]);
    d.js.rate(2);                      // 1/8
    assert.ok(d.clocks[2].indexOf("interval 250") >= 0);
});

test("other MIDI passes through; expression follows its channel", function () {
    var d = makeDevice().init();
    d.send(0xB0, 1, 33);               // mod wheel
    d.send(0xE2, 0, 80);               // bend on channel 3
    assert.deepStrictEqual(d.bytes(), [0xB0, 1, 33, 0xE2, 0, 80]);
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
    assert.ok(/Pitch/.test(d.ui.mod_hint));
});

test("the built device has every object the JS names, and MPE on", function () {
    var amxd = fs.readFileSync(path.join(DIR, "Arpeggiation.amxd"));
    var text = amxd.toString("latin1");
    var json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    assert.strictEqual(json.patcher.is_mpe, 1);
    var names = {};
    json.patcher.boxes.forEach(function (b) { if (b.box.varname) names[b.box.varname] = b.box; });
    var needed = ["mode", "octaves", "hold", "retrig", "rate", "swing", "prange", "rstep", "rtime",
                  "vplay", "vplay_lbl", "rstep_lbl", "rstep_hint", "rtime_lbl", "mod_title", "mod_hint", "card_meter"];
    for (var m = 0; m < 4; m++)
        needed.push("knob_" + m, "src_" + m, "min_" + m, "max_" + m, "sel_" + m, "meter_" + m);
    needed.forEach(function (n) { assert.ok(names[n], "missing " + n); });
    var code = json.patcher.boxes.filter(function (b) { return b.box.text === "v8 @embed 1"; })[0];
    assert.strictEqual(code.box.textfile.text, SRC, "embedded JS is not up to date: rebuild");
    // everything fits in Live's device height and in the device width
    var width = json.patcher.devicewidth;
    json.patcher.boxes.forEach(function (b) {
        var r = b.box.presentation_rect;
        if (!r || b.box.background) return;
        assert.ok(r[1] + r[3] <= 165, b.box.varname + " below the device");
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
