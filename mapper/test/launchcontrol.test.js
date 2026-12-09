// Runs launchcontrol.js outside Max, against a fake Live set and MaxForLive surface.
// node test/launchcontrol.test.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

// ---- fake Live set: id -> object
var live = {
    1: { type: "Application", path: "live_app", control_surfaces: [0, 50] },
    2: { type: "SongView", path: "live_set view" },
    10: { type: "Track", name: "Bass", devices: [30], parent: 0 },
    11: { type: "Track", name: "Drums", devices: [], parent: 0 },
    30: { type: "MaxDevice", name: "Mapper", parent: 10 },
    50: { type: "MaxForLive" }
};
var selected = 10;
var midi = [];                 // what the surface sent to the LC3
var grabbed = {};
var registered = {};           // name -> {id, status, cc}
var nextId = 100;
var observers = [];
var posts = [];

function LiveAPI(a, b) {
    var cb = typeof a === "function" ? a : null;
    var p = cb ? b : a;
    var id = 0;
    if (/^id /.test(p)) id = Number(p.slice(3));
    else if (p === "this_device") id = 30;
    else for (var k in live) if (live[k].path === p) id = Number(k);
    if (!live[id]) id = 0;
    this.id = String(id);
    this.type = id ? live[id].type : undefined;
    this.cb = cb;
    var prop = "";
    var self = this;
    Object.defineProperty(this, "property", {
        get: function () { return prop; },
        set: function (v) { prop = v; if (v) { observers.push(self); self.notify(); } }
    });
}
LiveAPI.prototype.notify = function () {
    if (!this.cb || !this.property) return;
    var o = live[Number(this.id)];
    if (this.property === "selected_track") this.cb(["selected_track", "id", selected]);
    else if (this.property === "value") this.cb(["value", o.value || 0]);
};
LiveAPI.prototype.get = function (prop) {
    var o = live[Number(this.id)];
    if (prop === "name") return [o.name];
    if (prop === "canonical_parent") return ["id", o.parent || 0];
    if (prop === "selected_track") return ["id", selected];
    if (prop === "devices" || prop === "control_surfaces") {
        var out = [];
        (o[prop] || []).forEach(function (i) { out.push("id", i); });
        return out;
    }
    throw new Error("unexpected get " + prop);
};
LiveAPI.prototype.call = function (fn) {
    var a = Array.prototype.slice.call(arguments, 1);
    assert.strictEqual(this.id, "50", "calls go to the MaxForLive surface");
    if (fn === "send_midi") { midi.push(a); return; }
    if (fn === "get_control") return registered[a[0]] ? ["id", registered[a[0]].id] : ["id", 0];
    if (fn === "register_midi_control") {
        assert.ok(!registered[a[0]], "a name is registered once (MaxForLive raises otherwise)");
        assert.ok([0x90, 0xB0, 0xE0].indexOf(a[1] & 0xF0) >= 0 && a[2] >= 0 && a[2] <= 127);
        var id = nextId++;
        registered[a[0]] = { id: id, status: a[1], cc: a[2] };
        live[id] = { type: "MidiControl", value: 99 };
        return ["id", id];
    }
    // MxDCore takes one argument: the control's name (or the control itself)
    if (fn === "grab_control") { assert.ok(registered[a[0]], "grab a registered name"); grabbed[a[0]] = true; return; }
    if (fn === "release_control") { assert.strictEqual(a.length, 1); delete grabbed[a[0]]; return; }
    throw new Error("unexpected call " + fn);
};

var tasks = [];
function Task(fn, obj) { this.fn = fn; this.obj = obj; tasks.push(this); }
Task.prototype.schedule = function () { this.due = true; };
// a repeating Task (the MIDI queue) runs until it cancels itself: time passes instantly
Task.prototype.repeat = function () {
    this.running = true;
    for (var guard = 0; this.running && guard < 10000; guard++) this.fn.call(this.obj);
    assert.ok(!this.running, "the MIDI queue drains");
};
Task.prototype.cancel = function () { this.running = false; };
function runTasks() { tasks.forEach(function (t) { if (t.due) { t.due = false; t.fn.call(t.obj); } }); }

var ui = {};
var toMapper = [];
var sandbox = {
    LiveAPI: LiveAPI, Task: Task, JSON: JSON, Math: Math, Number: Number, String: String,
    outlet: function (n) { toMapper.push(Array.prototype.slice.call(arguments, 1)); },
    arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
    post: function (t) { posts.push(t); }
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "launchcontrol.js"), "utf8"), sandbox);
sandbox.patcher = { getnamed: function (n) {
    return { message: function (s, v) { ui[n] = v; }, setattr: function () {} };
} };
var m = sandbox;

function sysexes(cmd) {
    return midi.filter(function (b) { return b[0] === 0xF0 && b[6] === cmd; });
}
function text(target, field) {
    var hits = sysexes(0x06).filter(function (b) { return b[7] === target && b[8] === field; });
    if (!hits.length) return null;
    return String.fromCharCode.apply(null, hits[hits.length - 1].slice(9, -1));
}
function leds(cc) {
    return sysexes(0x01).filter(function (b) { return b[7] === 0x53 && b[8] === cc; })
        .map(function (b) { return b.slice(9, 12).join(" "); });
}
function pressButton(p, v) {
    var id = registered["Mapper_Button_" + (p + 1)].id;
    live[id].value = v;
    observers.filter(function (o) { return o.id === String(id) && o.property === "value"; })
        .forEach(function (o) { o.notify(); });
}
function isEncoder(name) { return /Encoder/.test(name); }
function controlFor(e) { return registered["Mapper_Encoder_" + (e + 1)]; }
function moveEncoder(e, cc) {
    var id = controlFor(e).id;
    live[id].value = cc;
    observers.filter(function (o) { return o.id === String(id) && o.property === "value"; })
        .forEach(function (o) { o.notify(); });
}

// ---- mapper.js sends the knobs (8 by default), then live.thisdevice bangs
m.knobcount(8);
m.knobname(0, "Filter", "Sweep");
m.knobname(5, "Délai");          // non-ASCII is dropped on the LC3 screen
m.knobvalue(0, 50);
m.presetstate(0, 1); m.presetstate(2, 2);
m.bang();
assert.strictEqual(Object.keys(registered).filter(isEncoder).length, 0, "link waits a moment (another Mapper may release)");
runTasks();

// DAW mode on, 8 encoders registered: CC 13-16 and 21-24 on channel 16 (2 rows of 4)
assert.deepStrictEqual(midi[0], [0x9F, 0x0C, 0x7F], "DAW mode on");
var ccs = Object.keys(registered).filter(isEncoder).map(function (n) { return registered[n].cc; }).sort(function (a, b) { return a - b; });
assert.deepStrictEqual(ccs, [13, 14, 15, 16, 21, 22, 23, 24]);
assert.strictEqual(registered["Mapper_Encoder_1"].status, 0xBF, "CC on channel 16");
assert.strictEqual(Object.keys(grabbed).filter(isEncoder).length, 8, "all grabbed");
assert.ok(midi.some(function (b) { return b.join() === [0xBF, 13, 64].join(); }), "encoder 1 set to 50 %");
assert.strictEqual(text(13, 0), "Filter Sweep", "name on the LC3 screen");
assert.strictEqual(text(13, 1), "50 %");
assert.strictEqual(text(22, 0), "Dlai", "knob 6 of 8 = row 2, column 2: CC 22");
assert.strictEqual(ui.lc3_status, "LC3: linked");
assert.ok(midi.some(function (b) { return b.join() === [0xB6, 0x48, 0x00].join(); }), "row 2 absolute");
assert.strictEqual(leds(13)[leds(13).length - 1], "127 82 20", "linked encoder: its knob colour (default amber)");
assert.strictEqual(leds(13).length, 2, "LEDs sent twice (after the LC3 has redrawn)");
assert.strictEqual(leds(17).length, 0, "encoder 5 not linked with 8 knobs");
var waitAt = midi.findIndex(function (b) { return b[0] === 0xF0; });
assert.ok(waitAt > 0 && midi.slice(0, waitAt).every(function (b) { return b[0] !== 0xF0; }),
    "DAW mode and row settings first, then the screen and LEDs");

// ---- preset buttons: CC 37-44 on channel 1, LEDs follow the presets
assert.strictEqual(registered["Mapper_Button_1"].cc, 37);
assert.strictEqual(registered["Mapper_Button_8"].cc, 44);
assert.strictEqual(registered["Mapper_Button_1"].status, 0xB0, "CC on channel 1");
assert.ok(grabbed["Mapper_Button_8"]);
assert.strictEqual(leds(37).pop(), "24 24 28", "filled preset: grey");
assert.strictEqual(leds(39).pop(), "127 84 16", "current preset: orange");
assert.strictEqual(leds(38).pop(), "0 0 0", "empty preset: off");
pressButton(4, 127);
assert.deepStrictEqual(toMapper[toMapper.length - 1], ["pbtn", 4], "press recalls preset 5");
var nb = toMapper.length;
pressButton(4, 0);
assert.strictEqual(toMapper.length, nb, "release does nothing");
m.presetstate(2, 1); m.presetstate(4, 2);
assert.strictEqual(leds(41).pop(), "127 84 16");
assert.strictEqual(leds(39).pop(), "24 24 28");
toMapper = [];
assert.ok(midi.every(function (b) { return b.every(function (x) { return x >= 0 && x <= 255; }); }));
assert.ok(sysexes(0x06).every(function (b) { return b.slice(1, -1).every(function (x) { return x < 128; }); }),
    "SysEx data bytes are 7-bit");

// ---- turning an encoder drives the knob; the stale value at observe time was ignored
assert.strictEqual(toMapper.length, 0, "no move on link");
moveEncoder(0, 64);              // the LC3 sends back the position just set: not a move
assert.strictEqual(toMapper.length, 0, "position echo ignored");
assert.strictEqual(posts.filter(function (t) { return /encoder 1 /.test(t); }).length, 0,
    "no diagnostic line before a real move");
moveEncoder(0, 127);
assert.deepStrictEqual(toMapper[0], ["ctl", 0, 100]);
assert.strictEqual(posts.filter(function (t) { return /encoder 1 \(CC 13\) -> knob 1/.test(t); }).length, 1);
midi = [];
m.knobvalue(0, 100);             // mapper.js echoes the value
assert.ok(!midi.some(function (b) { return b[0] === 0xBF; }), "no position echo to the encoder being turned");
assert.strictEqual(text(13, 1), "100 %");
m.knobvalue(0, 20);              // preset recall: the encoder follows
assert.ok(midi.some(function (b) { return b.join() === [0xBF, 13, 25].join(); }));

// knob 5 (index 4) of 8 is row 2, first column: encoder 9, CC 21
moveEncoder(8, 0);                // position echo (knob 5 is at 0): ignored
moveEncoder(8, 127);
assert.deepStrictEqual(toMapper[toMapper.length - 1], ["ctl", 4, 100]);

// ---- knob colour while linked: the encoder's LED follows; unlinked knobs: stored only
m.knobcolor(0, 13, 63, 127);
assert.strictEqual(leds(13).pop(), "13 63 127");
var nl = leds(17).length;
m.knobcolor(4, 127, 0, 0);       // knob 5 is on encoder 9 (CC 21) with 8 knobs
assert.strictEqual(leds(21).pop(), "127 0 0");
assert.strictEqual(leds(17).length, nl);

// ---- rename while linked
m.knobname(0, "Cutoff");
assert.strictEqual(text(13, 0), "Cutoff");

// ---- 16 knobs: re-linked on all 16 encoders, in the same order as the device
m.knobcount(16);
assert.strictEqual(Object.keys(grabbed).filter(isEncoder).length, 16);
assert.strictEqual(leds(13).pop(), "13 63 127", "colours kept across a relink");
moveEncoder(8, 127);
assert.deepStrictEqual(toMapper[toMapper.length - 1], ["ctl", 8, 100], "16 knobs: encoder 9 = knob 9");
assert.strictEqual(toMapper.filter(function (o) { return o[1] === 4; }).length, 1,
    "encoder 9 no longer drives knob 5 (its knob with 8 knobs)");
var n0 = toMapper.length;
moveEncoder(8, 30);
assert.strictEqual(toMapper.length, n0 + 1, "one knob per encoder move");

// ---- another track selected: released, DAW mode off
midi = [];
selected = 11;
observers[0].notify();
assert.strictEqual(Object.keys(grabbed).filter(isEncoder).length, 16, "nothing changes inside the notification");
runTasks();
assert.strictEqual(Object.keys(grabbed).filter(isEncoder).length, 0, "released");
assert.strictEqual(sysexes(0x01).filter(function (b) { return b[7] === 0x53 && b[9] === 0 && b[10] === 0 && b[11] === 0; }).length, 24,
    "LEDs off: 16 encoders, 8 buttons");
assert.ok(!grabbed["Mapper_Button_1"], "buttons released");
nb = toMapper.length;
pressButton(0, 127);
assert.strictEqual(toMapper.length, nb, "released buttons recall nothing");
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x00].join(); }), "DAW mode off");
assert.strictEqual(ui.lc3_status, "LC3: idle");
var before = toMapper.length;
moveEncoder(0, 10);
assert.strictEqual(toMapper.length, before, "released encoders don't drive the knobs");

// ---- back on the track: linked again, controls reused (not registered twice)
selected = 10;
observers[0].notify();
runTasks();
assert.strictEqual(Object.keys(grabbed).filter(isEncoder).length, 16);
assert.strictEqual(Object.keys(registered).filter(isEncoder).length, 16);

// ---- a second Mapper earlier on the same track takes over
live[31] = { type: "MaxDevice", name: "Mapper", parent: 10 };
live[10].devices = [31, 30];
observers[0].notify();
runTasks();
assert.strictEqual(Object.keys(grabbed).filter(isEncoder).length, 0, "not the first Mapper on the track: released");

// ---- no MaxForLive surface: says so
live[10].devices = [30];
live[1].control_surfaces = [0];
observers[0].notify();
runTasks();
assert.strictEqual(ui.lc3_status, "LC3: set MaxForLive");

console.log("launchcontrol.js: all tests passed");
