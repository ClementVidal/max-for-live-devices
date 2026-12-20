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
    3: { type: "AppView", path: "live_app view" },
    10: { type: "Track", name: "Bass", devices: [30], parent: 0 },
    11: { type: "Track", name: "Drums", devices: [], parent: 0 },
    30: { type: "MaxDevice", name: "LC3 Mapper", parent: 10, path: "live_set tracks 1 devices 0" },
    50: { type: "MaxForLive" }
};
var selected = 10;
var midi = [];                 // what the surface sent to the LC3
var grabbed = {};
var registered = {};           // name -> {id, status, cc}
var nextId = 100;
var grabCalls = 0;             // grab_control / release_control: each rebuilds Live's MIDI map
var observers = [];
var posts = [];
var viewCalls = [];
var probes = [];               // send_receive_sysex: the device asks the LC3 who it is            // Live's views: set / call on the Song and Application views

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
    this.unquotedpath = id ? (live[id].path || "") : "";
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
    else if (this.property === "name") this.cb(["name", o.name]);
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
LiveAPI.prototype.set = function (prop) {
    var a = Array.prototype.slice.call(arguments, 1);
    assert.strictEqual(this.id, "2", "only the Song view is set");
    viewCalls.push(["set", prop].concat(a));
    if (prop === "selected_track") {
        selected = Number(a[a.length - 1]);
        observers.forEach(function (o) { if (o.property === "selected_track") o.notify(); });
    }
};
LiveAPI.prototype.call = function (fn) {
    var a = Array.prototype.slice.call(arguments, 1);
    if (this.id === "2" || this.id === "3") { viewCalls.push([fn].concat(a)); return; }
    assert.ok(live[Number(this.id)] && live[Number(this.id)].type === "MaxForLive", "calls go to the MaxForLive surface");
    if (fn === "send_midi") { midi.push(a); return; }
    if (fn === "send_receive_sysex") { probes.push(a); return; }   // the answer: by the callback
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
    if (fn === "grab_control" || fn === "release_control") grabCalls++;
    if (fn === "grab_control") { assert.ok(registered[a[0]], "grab a registered name"); grabbed[a[0]] = true; return; }
    if (fn === "release_control") { assert.strictEqual(a.length, 1); delete grabbed[a[0]]; return; }
    throw new Error("unexpected call " + fn);
};

var tasks = [];
function Task(fn, obj) { this.fn = fn; this.obj = obj; tasks.push(this); }
Task.prototype.schedule = function (ms) { this.due = true; this.delay = ms || 0; };
// a repeating Task (the MIDI queue) runs until it cancels itself: time passes instantly
Task.prototype.repeat = function () {
    this.running = true;
    if (this.interval === vm.runInContext("SCROLL_MS", sandbox)) return;   // scrolling: run by hand
    for (var guard = 0; this.running && guard < 10000; guard++) this.fn.call(this.obj);
    assert.ok(!this.running, "the MIDI queue drains");
};
Task.prototype.cancel = function () { this.running = false; this.due = false; };
// runs the scheduled tasks due within `within` ms (default 500): runTasks(2000) lets time pass
function runTasks(within) {
    var limit = within === undefined ? 500 : within;
    for (var i = 0; i < tasks.length; i++) {      // (a task made meanwhile runs too)
        var t = tasks[i];
        if (t.due && t.delay <= limit) { t.due = false; t.fn.call(t.obj); }
    }
}

var sent = [];                 // messnamed: messages to the other LC3 Mappers
var globals = {};               // Max's Global: shared by name between all JS instances
function Global(name) { return globals[name] || (globals[name] = {}); }

var ui = {};
var toMapper = [];
var sandbox = {
    LiveAPI: LiveAPI, Task: Task, Global: Global, JSON: JSON, Math: Math, Number: Number, String: String,
    outlet: function (n) { toMapper.push(Array.prototype.slice.call(arguments, 1)); },
    arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
    post: function (t) { posts.push(t); },
    messnamed: function () { sent.push(Array.prototype.slice.call(arguments)); }
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "launchcontrol.js"), "utf8"), sandbox);
sandbox.patcher = { getnamed: function (n) {
    return { message: function (s, v) { ui[n] = v; }, setattr: function (a, v) { if (a === "text") ui[n] = v; } };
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
function notifyControl(name, v) {
    var id = registered[name].id;
    live[id].value = v;
    observers.filter(function (o) { return o.id === String(id) && o.property === "value"; })
        .forEach(function (o) { o.notify(); });
}
function isEncoder(name) { return /Encoder/.test(name); }
// encoders driven now (grabs are kept from one LC3 Mapper to the next: not a sign of a link)
function linkedCount() { return vm.runInContext("linked ? links.length : 0", sandbox); }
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
m.knobname(5, "Délai");          // accents: the plain letter on the LC3 screen
m.knobvalue(0, 50);
m.presetstate(0, 1); m.presetstate(2, 2);
m.bang();
assert.strictEqual(Object.keys(registered).filter(isEncoder).length, 0, "link runs from a Task, not from the notification");
runTasks();
runTasks(1000);                  // the Set-open check (600 ms): the track's own LC3 Mapper has it
var shared = globals["mapper_launchcontrol3"];
assert.strictEqual(shared.owner, 30, "the LC3's owner is shared with the other LC3 Mappers");

// DAW mode on, 8 encoders registered: CC 13-16 and 21-24 on channel 16 (2 rows of 4)
assert.deepStrictEqual(midi[0], [0x9F, 0x0C, 0x7F], "DAW mode on");
var ccs = Object.keys(registered).filter(isEncoder).map(function (n) { return registered[n].cc; }).sort(function (a, b) { return a - b; });
assert.deepStrictEqual(ccs, [13, 14, 15, 16, 21, 22, 23, 24]);
assert.strictEqual(registered["Mapper_Encoder_1"].status, 0xBF, "CC on channel 16");
assert.strictEqual(linkedCount(), 8, "all grabbed");
assert.ok(midi.some(function (b) { return b.join() === [0xBF, 13, 64].join(); }), "encoder 1 set to 50 %");
assert.strictEqual(text(13, 0), "Filter Sweep", "name on the LC3 screen");
assert.strictEqual(text(13, 1), "50 %");
assert.strictEqual(text(13, 2), null, "2 lines: name, value");
assert.ok(sysexes(0x04).some(function (b) { return b[7] === 13 && b[8] === 0x61; }),
    "encoder screen: name, value (arrangement 1), on change and touch");
assert.strictEqual(text(22, 0), "Delai", "knob 6 of 8 = row 2, column 2: CC 22");
assert.strictEqual(ui.lc3_status, "LC3 linked");
assert.ok(midi.some(function (b) { return b.join() === [0xB6, 0x48, 0x00].join(); }), "row 2 absolute");
var modeAt = midi.findIndex(function (b) { return b.join() === [0xB6, 0x1E, 0x02].join(); });
assert.ok(modeAt > 0, "surface mode DAW Control selected (the LC3 keeps its last mode)");
assert.ok(modeAt < midi.findIndex(function (b) { return b[0] === 0xF0; }), "before the LEDs and screens");
assert.ok(midi.some(function (b) { return b.join() === [0xB6, 0x47, 0x7F].join(); }), "touch events on");
// the screen at rest: the bank, the place in the bank and the track, the device's name (3 lines)
assert.strictEqual(text(0x35, 0), "BANK 1");
assert.strictEqual(text(0x35, 1), "1/1 Bass", "1st of 1 in the bank, on the track Bass");
assert.strictEqual(text(0x35, 2), "LC3 Mapper", "this device's name in Live, in the big line");
assert.ok(sysexes(0x04).some(function (b) { return b[7] === 0x35 && b[8] === 0x02; }), "3-line arrangement");
// the device renamed in Live: the screen follows
live[30].name = "Toto";
observers.filter(function (o) { return o.property === "name" && o.id === "30"; })[0].notify();
for (var t = 0; t < 20; t++) runTasks();
assert.strictEqual(text(0x35, 2), "Toto", "renamed: shown");
live[30].name = "LC3 Mapper";
observers.filter(function (o) { return o.property === "name" && o.id === "30"; })[0].notify();
assert.strictEqual(leds(13)[leds(13).length - 1], "48 48 48", "linked encoder: its knob colour (default grey), at 50 %");
assert.strictEqual(leds(14)[leds(14).length - 1], "10 10 10", "at 0 %: dim");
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
assert.strictEqual(posts.filter(function (t) { return /turn:/.test(t); }).length, 0,
    "no turn logged before a real move");
moveEncoder(0, 127);
assert.deepStrictEqual(toMapper[0], ["ctl", 0, 100]);
assert.strictEqual(posts.filter(function (t) { return /^LC3M \d+\.L \d\d:\d\d:\d\d\.\d{3} turn: knob 1 \(encoder 1\), from \d+ %\n$/.test(t); }).length, 1,
    "one log line when the turn starts");
moveEncoder(0, 120); moveEncoder(0, 110);
assert.strictEqual(posts.filter(function (t) { return / turn: knob 1 /.test(t); }).length, 1,
    "the rest of the turn: no more lines");
midi = [];
m.knobvalue(0, 100);             // mapper.js echoes the value
assert.ok(!midi.some(function (b) { return b[0] === 0xBF; }), "no position echo to the encoder being turned");
assert.strictEqual(text(13, 1), "100 %");
assert.strictEqual(leds(13).length, 0, "LEDs follow values in batches, a bit later");
runTasks();
assert.deepStrictEqual(leds(13), ["85 85 85"], "at 100 %: full colour");
// a fast turn: the encoder sends several values before mapper.js sends the first back
moveEncoder(0, 90); moveEncoder(0, 100); moveEncoder(0, 110); moveEncoder(0, 120);
midi = [];
[90, 100, 110, 120].forEach(function (cc) { m.knobvalue(0, cc / 1.27); });
assert.ok(!midi.some(function (b) { return b[0] === 0xBF; }),
    "values sent back late are not sent to the encoder (it jumped back)");
moveEncoder(0, 100); moveEncoder(0, 80);
midi = [];
m.knobvalue(0, 100 / 1.27);      // late, while the encoder is already at 80
assert.ok(!midi.some(function (b) { return b[0] === 0xBF; }), "turning back fast: no jump either");
m.knobvalue(0, 80 / 1.27);
m.knobvalue(0, 20);              // preset recall: the encoder follows
assert.ok(midi.some(function (b) { return b.join() === [0xBF, 13, 25].join(); }));

// knob 5 (index 4) of 8 is row 2, first column: encoder 9, CC 21
moveEncoder(8, 0);                // position echo (knob 5 is at 0): ignored
moveEncoder(8, 127);
assert.deepStrictEqual(toMapper[toMapper.length - 1], ["ctl", 4, 100]);

// ---- knob colour while linked: the encoder's LED follows; unlinked knobs: stored only
m.knobvalue(0, 100); runTasks();
m.knobcolor(0, 13, 63, 127);
assert.strictEqual(leds(13).pop(), "1 27 127", "screen RGB decoded to LED levels (gamma 2.2)");
m.knobcolor(0, 127, 27, 27);      // Live's red FF3636: the small channels go: a red, not a pink
assert.strictEqual(leds(13).pop(), "127 4 4");
m.knobcolor(0, 13, 63, 127);
var nl = leds(17).length;
m.knobcolor(4, 127, 0, 0);       // knob 5 is on encoder 9 (CC 21) with 8 knobs, at 0 %
assert.strictEqual(leds(21).pop(), "15 0 0", "dim at 0 %");
assert.strictEqual(leds(17).length, nl);

// ---- rename while linked
m.knobname(0, "Cutoff");
assert.strictEqual(text(13, 0), "Cutoff");
// a long name: its start; turned, the encoder in use shows it whole (scrolled, twice)
m.knobname(0, "Frequency", "(Instrument", "Rack)"); flushMidi();
assert.strictEqual(text(13, 0), "Frequency (I", "a long name: its start");
assert.ok(!vm.runInContext("scrolls['13 0']", sandbox), "not scrolled until used");
moveEncoder(0, 40); midi = []; ticks(5); flushMidi();
assert.strictEqual(text(13, 0), "requency (In", "turned: its name scrolls");
for (var n0 = 0; n0 < 200 && vm.runInContext("scrolls['13 0']", sandbox); n0++) ticks(1);
assert.ok(n0 < 200, "one pass, then it rests");
m.knobname(0, "Cutoff"); flushMidi();

// ---- the screen at rest does not change with presets, names or moves
var nRest = sysexes(0x06).filter(function (b) { return b[7] === 0x35; }).length;
m.presetstate(4, 1); m.presetstate(1, 2); m.presetstate(1, 1);
m.knobname(5, "Delay"); moveEncoder(9, 127);
assert.strictEqual(sysexes(0x06).filter(function (b) { return b[7] === 0x35; }).length, nRest,
    "presets, names and moves leave the screen at rest alone");

// ---- touching an encoder: its screen comes up, the knob is selected in the device
assert.strictEqual(registered["Mapper_Touch_1"].status, 0xBE, "touch: CC on channel 15");
assert.strictEqual(registered["Mapper_Touch_1"].cc, 13);
assert.ok(grabbed["Mapper_Touch_9"]);
midi = []; toMapper = [];
notifyControl("Mapper_Touch_2", 127);
assert.deepStrictEqual(toMapper.pop(), ["sel", 1], "touch selects knob 2");
assert.ok(sysexes(0x04).some(function (b) { return b[7] === 14 && b[8] === 0x7F; }), "its screen comes up");
notifyControl("Mapper_Touch_2", 0);
assert.strictEqual(toMapper.length, 0, "release does nothing");
assert.ok(!registered["Mapper_Touch_5"], "encoder 5 drives nothing with 8 knobs: no touch");

// ---- no control on the surface mode CC: its value sent back (feedback) changed the LC3's mode
assert.ok(!Object.keys(registered).some(function (n) { return registered[n].status === 0xB6 && registered[n].cc === 0x1E; }));

// ---- Shift held: buttons blink red, a button saves its preset
assert.strictEqual(registered["Mapper_Shift"].status, 0xB6, "Shift: CC 3Fh on channel 7");
assert.strictEqual(registered["Mapper_Shift"].cc, 0x3F);
midi = [];
notifyControl("Mapper_Shift", 127);
assert.strictEqual(leds(37).pop(), "127 0 0", "blink: red");
runTasks();
assert.strictEqual(leds(37).pop(), "24 24 28", "blink: back to its state");
runTasks();
assert.strictEqual(leds(38).pop(), "127 0 0");
midi = [];
pressButton(3, 127); flushMidi();
assert.deepStrictEqual(toMapper.pop(), ["storepreset", 3], "Shift + button 4 saves preset 4");
assert.strictEqual(text(0x35, 2), "STORED 4", "the screen says it, big, for a moment");
pressButton(3, 0);
notifyControl("Mapper_Shift", 0);
assert.strictEqual(leds(37).pop(), "24 24 28", "released: the preset colours");
var nLeds = leds(37).length;
runTasks();
assert.strictEqual(leds(37).length, nLeds, "blinking stopped");
m.presetstate(3, 1);
midi = [];
pressButton(3, 127); flushMidi();
assert.deepStrictEqual(toMapper.pop(), ["pbtn", 3], "without Shift: recall");
assert.strictEqual(text(0x35, 2), "PRESET 4", "the screen says which preset");
pressButton(3, 0);
midi = []; runTasks(2000); flushMidi();
assert.ok(!vm.runInContext("flashing", sandbox), "1.5 s later: over");
assert.notStrictEqual(text(0x35, 2), "PRESET 4", "the screen at rest again");
midi = [];
pressButton(5, 127); pressButton(5, 0); flushMidi();
assert.deepStrictEqual(toMapper.pop(), ["pbtn", 5]);
assert.strictEqual(text(0x35, 2), null, "an empty preset: nothing recalled, nothing said");

// ---- 16 knobs: re-linked on all 16 encoders, in the same order as the device
function ctlsFor(k) { return toMapper.filter(function (o) { return o[0] === "ctl" && o[1] === k; }).length; }
var knob5Moves = ctlsFor(4);
m.knobcount(16);
assert.strictEqual(linkedCount(), 16);
assert.strictEqual(leds(13).pop(), "1 27 127", "colours kept across a relink");
moveEncoder(8, 127);
assert.deepStrictEqual(toMapper[toMapper.length - 1], ["ctl", 8, 100], "16 knobs: encoder 9 = knob 9");
assert.strictEqual(ctlsFor(4), knob5Moves,
    "encoder 9 no longer drives knob 5 (its knob with 8 knobs)");
var n0 = toMapper.length;
moveEncoder(8, 30);
assert.strictEqual(toMapper.length, n0 + 1, "one knob per encoder move");

// ---- let go (handed over) and nobody takes it: released, back to standalone a bit later
function linkedNow() { return linkedCount() > 0; }
function said(msg) { return toMapper.some(function (o) { return o.join(" ") === msg; }); }
function pressCC(cc, v) { notifyControl("Mapper_Button_CC" + cc, v); }
function shiftOn() { notifyControl("Mapper_Shift", 127); }     // (let go with the link)
assert.strictEqual(vm.runInContext("typeof selObserver + typeof stickyOn + typeof lockOn", sandbox),
    "undefinedundefinedundefined", "no selection following, no Sticky, no Lock");
assert.ok(!observers.some(function (o) { return o.property === "selected_track"; }), "Live's selection not observed");
midi = [];
vm.runInContext("unlink()", sandbox);
assert.strictEqual(linkedCount(), 0, "released");
assert.ok(!midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x00].join(); }),
    "no DAW off at once: it raced with the next LC3 Mapper's DAW on (LC3 left in a Custom mode)");
runTasks(2000);                  // no LC3 Mapper took it: back to standalone
assert.strictEqual(sysexes(0x01).filter(function (b) { return b[7] === 0x53 && b[9] === 0 && b[10] === 0 && b[11] === 0; }).length, 28,
    "LEDs off: 16 encoders, 8 buttons, 2 Track buttons, Page Up / Down");
assert.ok(!grabbed["Mapper_Button_1"], "buttons released");
nb = toMapper.length;
pressButton(0, 127);
assert.strictEqual(toMapper.length, nb, "released buttons recall nothing");
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x00].join(); }), "DAW mode off");
assert.ok(!grabbed["Mapper_Touch_1"] && !grabbed["Mapper_Shift"], "touch and Shift released");
assert.ok(midi.some(function (b) { return b.join() === [0xB6, 0x47, 0x00].join(); }), "touch events off");
assert.strictEqual(ui.lc3_status, "Take LC3");
var before = toMapper.length;
moveEncoder(0, 10);
assert.strictEqual(toMapper.length, before, "released encoders don't drive the knobs");
assert.strictEqual(shared.owner, 0, "released for the other LC3 Mappers");
assert.ok(shared.busyUntil > Date.now(), "they wait until the release has been sent");

// ---- handed the LC3 while another LC3 Mapper holds it: wait for it, then link
live[999] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set tracks 9 devices 0" };   // (it exists: not a stale owner)
shared.owner = 999; shared.busyUntil = 0; shared.busyBy = 999;
m.takeover(30);
runTasks();
assert.strictEqual(linkedCount(), 0, "waits while another LC3 Mapper holds the LC3");
shared.owner = 0;
shared.busyUntil = Date.now() + 1000;
runTasks();
assert.strictEqual(linkedCount(), 0, "waits while its release is being sent");
shared.busyUntil = 0;
runTasks();
assert.strictEqual(linkedCount(), 16, "then links (controls reused)");
assert.strictEqual(Object.keys(registered).filter(isEncoder).length, 16);

// ---- an LC3 Mapper that never releases (crashed): taken over after a few tries
vm.runInContext("unlink()", sandbox); runTasks();
shared.owner = 999; shared.busyUntil = 0; shared.busyBy = 999;
m.takeover(30);
for (var t = 0; t < 30; t++) runTasks();
assert.strictEqual(linkedCount(), 16, "taken over after a few tries");
// let go without a word to the LC3: nothing to wait for when coming back
vm.runInContext("unlink()", sandbox); runTasks();
assert.ok(!(shared.busyUntil > Date.now() && shared.busyBy !== 30));
m.takeover(30); runTasks();
assert.strictEqual(linkedCount(), 16, "back at once after its own release");

// ---- banks: Track < > go round the LC3 Mappers of the bank, Live's selection unchanged
assert.strictEqual(shared.mappers, "30", "each LC3 Mapper registers itself for the others");
assert.strictEqual(shared.banks[30], 1, "and its bank (1 by default)");
assert.strictEqual(registered["Mapper_Button_CC103"].cc, 103, "Track < (CC 103, channel 1)");
assert.strictEqual(registered["Mapper_Button_CC102"].status, 0xB0);
assert.ok(grabbed["Mapper_Button_CC102"]);
live[60] = { type: "MaxDevice", name: "LC3 Mapper", parent: 11, path: "live_set tracks 3 devices 2" };
live[61] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set return_tracks 0 devices 0" };
live[62] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set tracks 0 devices 4" };
live[63] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set master_track devices 0" };
live[64] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set tracks 5 devices 0" };
shared.mappers = "30 61 60 62 77 63 64";   // 77: deleted since
shared.banks[60] = 1; shared.banks[61] = 1; shared.banks[62] = 1; shared.banks[63] = 1;
shared.banks[64] = 3;                      // banks 2 and 4: empty
shared.bankRev++;
midi = []; sent = [];
runTasks(); flushMidi();
assert.deepStrictEqual(Array.prototype.slice.call(vm.runInContext("bankMembers(1)", sandbox)), [63, 62, 30, 60, 61],
    "bank 1 in order: the master, the tracks left to right, the return tracks");
assert.strictEqual(text(0x35, 1), "3/5 Bass", "the screen follows: 3rd of 5 in the bank");
assert.strictEqual(leds(102).pop(), "3 12 30", "Track < > light blue: others in the bank");
assert.strictEqual(leds(106).pop(), "3 12 30", "Page Up light blue: another bank has LC3 Mappers");
assert.strictEqual(leds(107).pop(), "3 12 30", "Page Down too");
pressCC(102, 127);
assert.strictEqual(linkedCount(), 16, "nothing changes inside the notification");
runTasks();
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]], "Track >: the next LC3 Mapper of the bank");
assert.strictEqual(shared.mappers, "63 62 30 60 64 61", "deleted LC3 Mappers dropped, list in order");
assert.strictEqual(linkedCount(), 0, "released for it");
assert.ok(!midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x00].join(); }),
    "the LC3 stays in DAW mode for the next LC3 Mapper (no redraw)");
assert.strictEqual(selected, 10, "the track selected in Live does not change");
assert.ok(posts.some(function (t) { return /Track >: LC3 handed to the LC3 Mapper 60/.test(t); }));
assert.notStrictEqual(sent[0][0], "mapper_launchcontrol3", "not the Global's name: a named Global takes those messages");
assert.strictEqual(shared.handTo, 60, "also written in the Global, for the other LC3 Mapper's poll");
// LC3 Mapper 60 takes it (its link sets the owner): no give-back then
shared.owner = 60; shared.handTo = 0;
runTasks();
assert.strictEqual(linkedCount(), 0, "the other LC3 Mapper has it");
// the other LC3 Mapper (60) hands it back with Track <: this one takes it
midi = [];
m.takeover(60);                  // not this one: ignored
runTasks();
assert.strictEqual(linkedCount(), 0);
shared.owner = 0;                // 60 released it
m.takeover(30);
runTasks();
assert.strictEqual(linkedCount(), 16, "takes the LC3 when handed it");
assert.ok(!midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "already in DAW mode");
// nobody takes it within a second: this LC3 Mapper takes it back (the LC3 is not left dark)
sent = [];
pressCC(102, 127); runTasks();
assert.strictEqual(linkedCount(), 0);
runTasks();
assert.strictEqual(linkedCount(), 0, "not before a second");
runTasks(2000);                  // the give-back check (1 s later)
assert.strictEqual(linkedCount(), 16, "taken back");
assert.ok(posts.some(function (t) { return /did not take the LC3: taken back/.test(t); }));
assert.strictEqual(shared.handTo, 0);
// handed over through the Global only (the message lost): its poll takes it
pressCC(102, 127); runTasks();
shared.owner = 0;
shared.handTo = 30;              // as if LC3 Mapper 60 handed it back this way
runTasks();
assert.strictEqual(linkedCount(), 16, "the poll takes it");
assert.strictEqual(shared.handTo, 0, "hand-over consumed");
sent = [];
pressCC(103, 127); runTasks();
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 62]], "Track <: the previous one");
m.takeover(30); runTasks();
pressCC(103, 0);
// the order is worked out once and shared, while the list and the banks stay the same
var apiCount = 0, RealLiveAPI = sandbox.LiveAPI;
sandbox.LiveAPI = function (a, b) { apiCount++; return new RealLiveAPI(a, b); };
vm.runInContext("bankMembers(1); bankMembers(2); otherBank(1); showNav(); showIdle()", sandbox);
assert.strictEqual(apiCount, 0, "kept: no LiveAPI made again");
shared.orderAt = 0;                 // a second later: read again (a track moved in Live)
vm.runInContext("bankMembers(1); bankMembers(2)", sandbox);
assert.strictEqual(apiCount, 6, "read again once: one LiveAPI per LC3 Mapper");
sandbox.LiveAPI = RealLiveAPI;
// round: from the first of the bank, Track < goes to the last
shared.banks[63] = 2; shared.banks[62] = 2; shared.bankRev++;     // bank 1: 30, 60, 61
sent = [];
pressCC(103, 127); runTasks(); pressCC(103, 0);
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 61]], "Track < from the first: the last");
m.takeover(30); runTasks();
// Shift + Track < >: nothing
sent = [];
shiftOn(); pressCC(102, 127); runTasks(); pressCC(102, 0);
assert.deepStrictEqual(sent, [], "Shift + Track >: nothing");
assert.ok(linkedNow());
notifyControl("Mapper_Shift", 0); flushMidi();
midi = [];
notifyControl("Mapper_Shift", 127); flushMidi();
assert.strictEqual(leds(102).pop(), "0 0 0", "Shift held: Track < > off");
notifyControl("Mapper_Shift", 0); flushMidi();
assert.strictEqual(leds(102).pop(), "3 12 30", "Shift released: light blue again");

// ---- Page Up / Down: the next / previous bank with LC3 Mappers (empty ones skipped), to the
// last LC3 Mapper that had the LC3 there, else its first
sent = [];
pressCC(106, 127); runTasks(); pressCC(106, 0);
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 63]], "Page Up: bank 2, its first (the master's)");
assert.strictEqual(shared.last[1], 30, "bank 1 remembers this one");
m.takeover(30); runTasks();
sent = [];
pressCC(107, 127); runTasks(); pressCC(107, 0);
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 64]], "Page Down: bank 4 empty, bank 3");
m.takeover(30); runTasks();
shared.last[2] = 62;             // 62 had the LC3 in bank 2
sent = [];
pressCC(106, 127); runTasks(); pressCC(106, 0);
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 62]], "Page Up: back to the last one of bank 2");
m.takeover(30); runTasks();
// alone in the only bank: the arrows lead nowhere, off
shared.mappers = "30"; shared.bankRev++;
midi = []; runTasks(); flushMidi();
assert.strictEqual(leds(102).pop(), "0 0 0", "alone in its bank: Track < > off");
assert.strictEqual(leds(106).pop(), "0 0 0", "no other bank: Page Up off");
assert.strictEqual(leds(107).pop(), "0 0 0", "Page Down off");
assert.strictEqual(text(0x35, 1), "1/1 Bass");
sent = [];
pressCC(106, 127); runTasks(); pressCC(106, 0);
pressCC(102, 127); runTasks(); pressCC(102, 0);
assert.deepStrictEqual(sent, [], "nowhere to go: kept");
assert.ok(linkedNow());

// ---- the device's Bank menu: moved to another bank, the LC3 goes along
midi = [];
m.bank(2); flushMidi();
assert.strictEqual(shared.banks[30], 2, "published");
assert.strictEqual(shared.bank, 2, "the LC3's bank");
assert.strictEqual(shared.last[2], 30);
assert.strictEqual(text(0x35, 0), "BANK 2", "the screen says it");
m.bank(1); flushMidi();
assert.strictEqual(text(0x35, 0), "BANK 1");

// ---- the device's LC3 button takes the LC3 from the LC3 Mapper that has it
shared.mappers = "30 60"; shared.bankRev++;
shared.owner = 60; runTasks();
assert.ok(!linkedNow(), "60 took it: let go");
midi = []; toMapper = [];
shared.daw = true;
m.takelc3(); runTasks();
assert.ok(linkedNow(), "taken");
assert.strictEqual(shared.owner, 30);
assert.ok(!midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "from another LC3 Mapper: no DAW on (no redraw)");
assert.strictEqual(ui.lc3_status, "LC3 linked");
assert.ok(posts.some(function (t) { return /LC3 button: taking the LC3/.test(t); }));
m.takelc3(); runTasks();
assert.ok(linkedNow(), "already here: stays");

// ---- the LC3 unplugged and plugged back (or switched off and on): it starts in its standalone
// mode while the device still has it. The LC3 button links it again, DAW mode first.
midi = []; posts = [];
m.takelc3(); runTasks();
assert.ok(linkedNow(), "still linked");
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "DAW on sent again");
assert.ok(posts.some(function (t) { return /linking the LC3 again/.test(t); }));
assert.ok(sysexes(0x01).length > 0, "LEDs painted again");
assert.strictEqual(ui.lc3_status, "LC3 linked");

// ---- Live makes its control surfaces again (a new MaxForLive surface, nothing registered or
// grabbed on it): within a second, linked again on the new one, without a click
live[51] = { type: "MaxForLive" };
live[1].control_surfaces = [0, 51];
registered = {}; grabbed = {};
midi = []; posts = [];
for (var i = 0; i < 10; i++) runTasks();
assert.ok(linkedNow(), "linked again");
assert.ok(posts.some(function (t) { return /control surfaces changed/.test(t); }));
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "DAW on");
assert.ok(registered["Mapper_Encoder_1"] && grabbed["Mapper_Encoder_1"], "encoders registered and grabbed on the new surface");
assert.strictEqual(shared.surfaceId, 51);
// nothing changed: nothing done (one get a second)
midi = []; posts = [];
for (i = 0; i < 20; i++) runTasks();
assert.strictEqual(midi.length, 0, "at rest: no MIDI");
live[1].control_surfaces = [0, 50]; delete live[51];
registered = {}; grabbed = {};
for (i = 0; i < 10; i++) runTasks();
assert.ok(linkedNow() && grabbed["Mapper_Encoder_1"], "back on surface 50");

// ---- the LC3 switched on after the Set opened (plugged into a Push switched on later): same
// surface, so only asking the LC3 tells. Every 2 s the device sends a Device Inquiry.
probes = [];
for (i = 0; i < 20; i++) runTasks();
assert.ok(probes.length >= 1, "asked");
assert.deepStrictEqual(probes[0].slice(0, 6), [0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7], "MIDI Device Inquiry");
assert.deepStrictEqual(probes[0].slice(6), ["timeout", 0.5]);
var answer = function (a) { vm.runInContext("probeApi", sandbox).cb(a); };
var REPLY = [240, 126, 0, 6, 2, 0, 32, 41, 22, 1, 0, 0, 1, 0, 0, 247];
midi = []; posts = [];
answer(REPLY);                                   // there from the start: nothing to do
assert.strictEqual(midi.length, 0, "answering from the start: no relink");
answer(["timeout"]);
assert.strictEqual(vm.runInContext("lc3Seen", sandbox), "present", "one miss is not enough");
answer(["timeout"]);
assert.strictEqual(vm.runInContext("lc3Seen", sandbox), "absent", "two misses: away");
assert.ok(posts.some(function (t) { return /does not answer/.test(t); }));
sandbox.Date = function () { return new Date(Date.now() + 60000); };
sandbox.Date.now = function () { return Date.now() + 60000; };   // (well after the last relink)
answer(REPLY);                                   // switched on: linked again
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "DAW on again");
assert.ok(posts.some(function (t) { return /answers again/.test(t); }));
assert.ok(linkedNow());
midi = [];
answer(REPLY);
assert.strictEqual(midi.length, 0, "answering on: nothing more");
delete sandbox.Date;
shared.mappers = "30";

// ---- no MaxForLive surface: says so
vm.runInContext("unlink(true)", sandbox); runTasks();
live[1].control_surfaces = [0];
shared.busyUntil = 0;
m.takelc3(); runTasks();
assert.ok(!linkedNow());
assert.strictEqual(ui.lc3_status, "No MaxForLive");
live[1].control_surfaces = [0, 50];
// the surface comes up later (Live still starting): taken within a second, without a click
posts = [];
for (i = 0; i < 10; i++) runTasks();
assert.ok(linkedNow(), "taken when the surface came up");
assert.ok(posts.some(function (t) { return /control surface came up/.test(t); }));
m.takelc3(); runTasks();
assert.ok(linkedNow());

// no Function button any more, and nothing registered on channel 7 but Shift and the feature
// controls (a control there broke the link in Live)
assert.ok(!registered["Mapper_Ch7_CC31"] && !registered["Mapper_Ch7_CC29"], "Function not registered");
assert.strictEqual(Object.keys(registered).filter(function (n) { return /^Mapper_Ch7_/.test(n); }).length, 0);
assert.ok(grabbed["Mapper_Ch16_CC102"] && grabbed["Mapper_Ch16_CC103"], "Track < > also on channel 16");
assert.ok(!registered["Mapper_Ch16_CC13"], "not the encoders");

// ---- edit mode: Shift + Page Down (CC 107, channel 1 or 16)
function flushMidi() { for (var i = 0; i < 20; i++) runTasks(); }
assert.ok(grabbed["Mapper_Button_CC106"] && grabbed["Mapper_Ch16_CC106"] && grabbed["Mapper_Ch16_CC107"],
    "Page Up / Down on channels 1 and 16");
toMapper = []; midi = [];
shiftOn(); flushMidi();
assert.strictEqual(leds(107).pop(), "20 5 0", "Shift held: Page Down dim orange (edit mode is there)");
assert.strictEqual(leds(106).pop(), "30 8 60", "Shift held: Page Up light violet (show in Live)");
notifyControl("Mapper_Ch16_CC107", 127); flushMidi();
notifyControl("Mapper_Shift", 0);
assert.ok(said("lcedit 1"), "edit mode on: mapper.js told");
assert.strictEqual(leds(107).pop(), "127 40 0", "Page Down bright in edit mode");
notifyControl("Mapper_Ch16_CC107", 0);
sent = [];
pressCC(106, 127); runTasks(); pressCC(106, 0);
assert.ok(vm.runInContext("editMode", sandbox), "Page Up in edit mode: nothing");
m.editstate(0, -1, 1, 0, 0, 0); flushMidi();
assert.strictEqual(text(0x35, 0), "EDIT 1/2 MAP", "screen: the step");
assert.strictEqual(text(0x35, 1), "1-4 map 5-8 clr", "the middle line: what the buttons do (16 characters at most)");
assert.strictEqual(text(0x35, 2), vm.runInContext("names[0]", sandbox), "the big line: the knob edited");
assert.ok(sysexes(0x04).some(function (b) { return b[7] === 0x35 && b[8] === 0x02; }), "3 lines");
assert.strictEqual(leds(37).pop(), vm.runInContext("slotColour().join(' ')", sandbox), "slot 1 mapped: knob colour");
assert.strictEqual(Math.max.apply(null, vm.runInContext("slotColour()", sandbox)), 127, "at full brightness");
assert.strictEqual(leds(38).pop(), "2 2 3", "slot 2 empty: a glow, far from a mapped slot");
assert.strictEqual(leds(41).pop(), "127 0 0", "clear 1: red, something to clear");
assert.strictEqual(leds(42).pop(), "0 0 0", "clear 2: nothing to clear");
toMapper = [];
pressButton(1, 127); pressButton(1, 0);
assert.deepStrictEqual(toMapper.pop(), ["editmap", 1], "button 2: map slot 2");
pressButton(4, 127); pressButton(4, 0);
assert.deepStrictEqual(toMapper.pop(), ["editclear", 0], "button 5: clear slot 1");
assert.ok(!said("pbtn 1"), "no preset recalled in edit mode");
m.editstate(0, 1, 1, 0, 0, 0, "SLOT", "2", "?", "|", "Click", "in", "Live"); flushMidi();
assert.strictEqual(text(0x35, 1), "Click in Live");
assert.strictEqual(text(0x35, 2), "SLOT 2 ?");
midi = [];
runTasks(); runTasks(); runTasks();
assert.ok(leds(38).length >= 2, "slot 2 blinks while it waits for a click");
m.editstate(0, -1, 1, 1, 0, 0); m.editstate(0, -1, 1, 1, 0, 0, "SET", "2", "|", "Cutoff", "(Filter)", "|", "!"); flushMidi();
assert.strictEqual(text(0x35, 1), "Cutoff (Filter)");
assert.strictEqual(text(0x35, 2), "SET 2", "what happened: for a moment");
midi = []; m.editstate(0, -1, 1, 1, 0, 0); flushMidi();
assert.strictEqual(text(0x35, 2), null, "the same state again: the moment stays");
runTasks(2000); flushMidi();
assert.strictEqual(text(0x35, 2), vm.runInContext("names[0]", sandbox), "1.5 s later: the state before it");
assert.strictEqual(text(0x35, 1), "1-4 map 5-8 clr");
// a name too long for its line scrolls: a pause on its start, a character a tick, a pause on its end
function scrollTask() { return tasks.filter(function (t) { return t.running && t.interval === 250; })[0]; }
function ticks(n) { var t = scrollTask(); for (var i = 0; i < n; i++) if (t && t.running) t.fn.call(t.obj); }
assert.ok(!scrollTask(), "a short name does not scroll");
midi = [];
m.editstate(0, 1, 1, 1, 0, 0, "PRESS", "2", "=", "OK", "|", "Frequency", "(Instrument", "Rack)"); flushMidi();
var full = "Frequency (Instrument Rack)";        // 27 characters, 16 shown
assert.strictEqual(text(0x35, 1), full.substring(0, 16), "its start first");
assert.strictEqual(text(0x35, 2), "PRESS 2 = OK");
vm.runInContext("encUsedAt = 0", sandbox);       // (no encoder's screen over the main display)
ticks(4); flushMidi();
assert.strictEqual(text(0x35, 1), full.substring(0, 16), "a pause on the start");
midi = []; ticks(1); flushMidi();
assert.strictEqual(text(0x35, 1), full.substring(1, 17), "then one character a tick");
assert.ok(sysexes(0x04).some(function (b) { return b[7] === 0x35 && b[8] === 0x7F; }),
    "the main display told to show it: the LC3 redraws it");
vm.runInContext("encUsedAt = Date.now()", sandbox);
midi = []; ticks(1); flushMidi();
assert.ok(!sysexes(0x04).some(function (b) { return b[7] === 0x35; }), "not while an encoder's screen covers it");
ticks(9); flushMidi();
assert.strictEqual(text(0x35, 1), full.substring(11), "up to its end");
ticks(5); flushMidi();
assert.strictEqual(text(0x35, 1), full.substring(0, 16), "a pause on the end, then the start again");
midi = [];
m.editstate(0, 1, 1, 1, 0, 0, "PRESS", "2", "=", "OK", "|", "Frequency", "(Instrument", "Rack)"); flushMidi();
assert.strictEqual(text(0x35, 1), null, "the same name again: not restarted");
m.editstate(0, -1, 1, 1, 0, 0, "SET", "2", "|", "Cutoff", "|", "!"); flushMidi();
assert.ok(!scrollTask(), "a short name: the scrolling stops");
// ---- Page Down again: EDIT KNOB page (ranges on encoders 1-4 / 9-12, colour on encoder 5)
vm.runInContext("knobcount(8)", sandbox); flushMidi();   // (encoder 5 drives no knob then)
toMapper = []; midi = [];
notifyControl("Mapper_Ch16_CC107", 127); flushMidi();
notifyControl("Mapper_Ch16_CC107", 0);
assert.ok(said("lcedit 2"), "EDIT KNOB page: mapper.js told");
assert.strictEqual(leds(107).pop(), "127 110 0", "Page Down yellow on the EDIT KNOB page");
assert.ok(grabbed["Mapper_Encoder_5"], "encoder 5 grabbed for the colour, even with 8 knobs");
m.editslot(0, 0, 100, "Echo", "\u203a", "Time", "Left", "Delay");
m.editslot(1, 20, 80, "Echo", "\u203a", "Feedback", "Amount", "Left");
m.editslot(2, 0, 100, "-"); m.editslot(3, 0, 100, "-");
m.editstate(0, -1, 1, 1, 0, 0, "x");
m.editcolor(4, "Lime"); flushMidi();
assert.strictEqual(text(13, 0), "Time Left De", "encoder 1: slot 1's parameter, without its device");
assert.strictEqual(text(13, 1), "MIN 0 %", "its min, in % until Live's value comes");
assert.strictEqual(text(22, 0), "Feedback Amo", "encoder 10: slot 2's parameter (its line's width)");
assert.ok(!scrollTask(), "nothing scrolls until an encoder is used");
assert.strictEqual(text(22, 1), "MAX 80 %");
assert.strictEqual(text(0x35, 1), "Min 1-4 Max 9-12", "screen: what the encoders do, before one is used");
assert.strictEqual(text(0x35, 2), vm.runInContext("names[0]", sandbox), "and the knob edited, big");
assert.strictEqual(text(17, 0), "COLOUR");
assert.strictEqual(text(17, 1), "Lime");
assert.strictEqual(text(15, 1), "-", "slot 3 empty: nothing to set");
assert.strictEqual(leds(15).pop(), "0 0 0");
assert.strictEqual(text(0x35, 0), "EDIT 2/2 RANGE", "screen: the step");
assert.strictEqual(leds(42).pop(), "127 110 0", "button 6: slot 2's range can go back to 0-100 %");
assert.strictEqual(leds(41).pop(), "0 0 0", "button 5: slot 1 already 0-100 %");
// the values as Live writes them (editvalue, from mapper.js)
midi = [];
m.editvalue(0, 0, "200", "Hz"); m.editvalue(1, 1, "8.0", "kHz"); flushMidi();
assert.strictEqual(text(13, 1), "MIN 200 Hz", "encoder 1: Live's value");
assert.strictEqual(text(22, 1), "MAX 8.0 kHz");
midi = []; m.editvalue(0, 0, "200", "Hz"); flushMidi();
assert.strictEqual(text(13, 1), null, "the same value: nothing sent");
m.editvalue(1, 1, "80", "%"); m.editvalue(1, 1); flushMidi();
assert.strictEqual(text(22, 1), "MAX 80 %", "no value: the % again");
// turns
toMapper = [];
var sentPos = vm.runInContext("kpSent[9]", sandbox);
moveEncoder(9, sentPos); assert.strictEqual(toMapper.length, 0, "the position's echo is no turn");
moveEncoder(9, 64);
assert.deepStrictEqual(toMapper.pop(), ["editrange", 1, 1, 50], "encoder 10: slot 2's max to 50 %");
flushMidi();
assert.strictEqual(text(22, 1), "MAX 50 %");
assert.strictEqual(text(0x35, 2), "MAX 50 %", "screen: the last change, big");
assert.strictEqual(text(0x35, 1), "S2 Feedback Amou", "and its slot and parameter, whole (scrolled)");
// with Live's value for the max, the % is not shown in between: editvalue follows
m.editvalue(1, 1, "4.0", "kHz"); flushMidi();
assert.strictEqual(text(0x35, 2), "MAX 4.0 kHz", "screen: Live's value");
midi = [];
moveEncoder(9, 70); flushMidi();
assert.deepStrictEqual(toMapper.pop(), ["editrange", 1, 1, 55]);
assert.strictEqual(text(22, 1), null, "no % while Live's value comes");
assert.strictEqual(text(0x35, 2), null);
m.editvalue(1, 1, "5.1", "kHz"); flushMidi();
assert.strictEqual(text(22, 1), "MAX 5.1 kHz");
assert.strictEqual(text(0x35, 2), "MAX 5.1 kHz");
// the encoder in use shows its whole name: it scrolls, twice, then rests on its start
var name10 = "Feedback Amount Left";
midi = []; ticks(5); flushMidi();
assert.strictEqual(text(22, 0), name10.substring(1, 13), "encoder 10's name scrolls");
assert.ok(sysexes(0x04).filter(function (b) { return b[7] === 22 && b[8] === 0x7F; }).length >= 5,
    "its screen kept up meanwhile (it would go away on its own before the name moves)");
function scrollKeys() { return Object.keys(vm.runInContext("scrolls", sandbox)).sort(); }
for (var n = 0; n < 200 && scrollKeys().indexOf("22 0") >= 0; n++) ticks(1);
assert.ok(n < 200, "one pass, then it stops");
assert.deepStrictEqual(scrollKeys(), ["53 1"], "the screen's line goes on (the whole name, endless)");
midi = []; flushMidi();
moveEncoder(0, 127);
assert.deepStrictEqual(toMapper.pop(), ["editrange", 0, 0, 100], "encoder 1: slot 1's min");
assert.ok(scrollTask(), "encoder 1 in use: its name scrolls");
assert.deepStrictEqual(scrollKeys(), ["13 0", "53 1"], "only encoder 1's, and the screen's");
moveEncoder(2, 90);
assert.strictEqual(toMapper.length, 0, "slot 3 empty: nothing sent");
moveEncoder(4, 100);
assert.deepStrictEqual(toMapper.pop(), ["editcolor", 12], "encoder 5: the colour (16 steps)");
moveEncoder(6, 50);
assert.strictEqual(toMapper.length, 0, "an encoder outside the page does nothing");
assert.ok(!toMapper.some(function (o) { return o[0] === "ctl"; }), "no knob driven on the page");
// touch: no other knob
toMapper = [];
notifyControl("Mapper_Touch_1", 127); notifyControl("Mapper_Touch_1", 0);
assert.ok(!toMapper.some(function (o) { return o[0] === "sel"; }), "touch: the knob stays");
// buttons 5-8 reset a range, 1-4 do nothing; Track < > the knob before / after
pressButton(5, 127); pressButton(5, 0);
assert.deepStrictEqual(toMapper.pop(), ["editresetrange", 1]);
pressButton(1, 127); pressButton(1, 0);
assert.ok(!said("editmap 1"), "no mapping on this page");
pressCC(102, 127); pressCC(102, 0);
assert.deepStrictEqual(toMapper.pop(), ["editstep", 1], "Track >: next knob");
assert.strictEqual(vm.runInContext("navDir", sandbox), 0, "no hand-over");
// knob values from mapper.js do not move the page's encoders
midi = [];
m.knobvalue(0, 77); flushMidi();
assert.ok(!midi.some(function (b) { return b[0] === 0xBF && b[1] === 13; }), "encoder 1 stays on the range");
// Page Down a third time: off, encoders back to their knobs
toMapper = []; midi = [];
notifyControl("Mapper_Ch16_CC107", 127); flushMidi();
notifyControl("Mapper_Ch16_CC107", 0);
assert.ok(said("lcedit 0"));
assert.ok(midi.some(function (b) { return b.join() === [0xBF, 13, Math.round(77 * 1.27)].join(); }),
    "encoder 1 back on knob 1's value");
assert.strictEqual(leds(17).pop(), "0 0 0", "encoder 5 (no knob) dark again");
assert.strictEqual(leds(107).pop(), "0 0 0", "edit mode off: Page Down as before (no other bank: off)");
assert.strictEqual(text(0x35, 0), "BANK 1", "the screen at rest again");
// the value as Live shows it (knobtext, from mapper.js) in place of the %
midi = [];
m.knobtext(0, "1.20", "kHz"); flushMidi();
assert.strictEqual(text(13, 1), "1.20 kHz", "encoder 1's value line: the target's value");
midi = [];
m.knobvalue(0, 40); flushMidi();
assert.strictEqual(text(13, 1), null, "a new value: no % in between, its text follows");
m.knobtext(0, "-6.0", "dB"); flushMidi();
assert.strictEqual(text(13, 1), "-6.0 dB");
m.knobtext(0); flushMidi();
assert.strictEqual(text(13, 1), "40 %", "no text: the % again");
pressButton(1, 127); pressButton(1, 0);
assert.ok(said("pbtn 1"), "presets again");
// Shift + Page Down, then Page Down twice (channel 1): EDIT MAP, EDIT KNOB, off
toMapper = [];
pressCC(107, 127); pressCC(107, 0);
assert.ok(!said("lcedit 1"), "Page Down alone: a bank, not edit mode");
shiftOn(); pressCC(107, 127); pressCC(107, 0); notifyControl("Mapper_Shift", 0);
pressCC(107, 127); pressCC(107, 0); pressCC(107, 127); pressCC(107, 0);
assert.ok(said("lcedit 1") && said("lcedit 2") && said("lcedit 0"), "Page Down (CC 107, channel 1) cycles");
assert.ok(!registered["Mapper_Button_CC104"] && !registered["Mapper_Ch16_CC105"], "no guessed numbers registered");
// unlinked in edit mode: mapper.js told
function editOn() { shiftOn(); notifyControl("Mapper_Ch16_CC107", 127); notifyControl("Mapper_Ch16_CC107", 0); notifyControl("Mapper_Shift", 0); }
editOn();
toMapper = [];
vm.runInContext("unlink()", sandbox);
assert.ok(said("lcedit 0"), "edit mode ends with the link");
shared.owner = 0; m.takeover(30); runTasks();
assert.ok(linkedNow());
// knob count changed in edit mode: relinked, still in edit mode
editOn();
m.editstate(0, -1, 1, 0, 0, 0, "x"); flushMidi();
toMapper = [];
var countBefore = vm.runInContext("knobCount", sandbox);
m.knobcount(countBefore === 4 ? 8 : 4); flushMidi();
assert.ok(vm.runInContext("editMode", sandbox), "knob count: edit mode kept");
assert.strictEqual(toMapper.filter(function (o) { return o.join(" ") === "lcedit 1"; }).length, 1);
// Shift in edit mode: red blink, its off phase shows the slots (not the presets)
midi = [];
notifyControl("Mapper_Shift", 127); flushMidi();
assert.strictEqual(leds(37).pop(), "127 0 0", "Shift: red");
runTasks(); flushMidi();
assert.strictEqual(leds(37).pop(), vm.runInContext("slotColour().join(' ')", sandbox), "off phase: slot 1 mapped");
assert.strictEqual(leds(38).pop(), "2 2 3", "off phase: slot 2 empty");
toMapper = [];
pressButton(2, 127); pressButton(2, 0);
assert.deepStrictEqual(toMapper.pop(), ["storepreset", 2], "Shift + button: store, even in edit mode");
notifyControl("Mapper_Shift", 0); flushMidi();
// another LC3 Mapper takes the LC3 while in edit mode: mapper.js stops waiting for a click
toMapper = [];
shared.owner = 60; runTasks();
assert.ok(!linkedNow());
assert.ok(said("lcedit 0"), "yielded: edit mode off");
assert.ok(!vm.runInContext("editMode", sandbox));
shared.owner = 0; m.takeover(30); runTasks();
m.knobcount(countBefore); runTasks();
assert.ok(linkedNow());
shared.mappers = "30 60"; shared.bankRev++;
sent = [];
notifyControl("Mapper_Ch16_CC102", 127); runTasks();
assert.ok(posts.some(function (t) { return /Track >: LC3 handed to the LC3 Mapper 60/.test(t); }));
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]], "Track > on channel 16: next LC3 Mapper");
notifyControl("Mapper_Ch16_CC102", 0);
shared.owner = 0; shared.handTo = 0; m.takeover(30); runTasks();
assert.ok(linkedNow());
// Track LEDs: Shift turns them off (Shift + Track < > do nothing), a press changes no colour
midi = [];
vm.runInContext("showNav()", sandbox); flushMidi();
assert.strictEqual(leds(102).pop(), "3 12 30", "Track >: light blue (60 in the bank)");
assert.strictEqual(leds(103).pop(), "3 12 30");
midi = [];
vm.runInContext("navTask = { schedule: function () {} }", sandbox);   // (no hand-over here)
pressCC(103, 127); pressCC(103, 0); flushMidi();
assert.strictEqual(leds(103).length, 0, "pressed: no colour change");
vm.runInContext("navTask = null", sandbox);
// Shift + Page Up: Live shows this LC3 Mapper (its track, the device); the LC3 stays here
selected = 11;
viewCalls = [];
shiftOn();
pressCC(106, 127); pressCC(106, 0); runTasks(); runTasks();
notifyControl("Mapper_Shift", 0);
assert.strictEqual(selected, 10, "its track selected");
assert.ok(viewCalls.some(function (c) { return c.join(" ") === "select_device id 30"; }), "the device selected");
assert.ok(viewCalls.some(function (c) { return c.join(" ") === "show_view Detail/DeviceChain"; }), "device view shown");
assert.ok(linkedNow(), "still linked");
// the selection in Live moves nothing
selected = 11; runTasks(); runTasks();
assert.ok(linkedNow(), "another track selected: kept");
selected = 10;

// another LC3 Mapper took the LC3 (no hand-over): this one lets go, without a word to the LC3,
// and without releasing the controls: the other LC3 Mapper has grabbed the same names
midi = [];
var grabsBefore = Object.keys(grabbed).length;
shared.owner = 60; runTasks();
assert.strictEqual(midi.length, 0, "the other LC3 Mapper paints the LC3: no LEDs off");
assert.strictEqual(Object.keys(grabbed).length, grabsBefore, "its grabs kept");
assert.strictEqual(vm.runInContext("linked", sandbox), false, "released");
grabbed = {};                     // (the other LC3 Mapper's grabs, in this fake)
shared.owner = 0;

// DAW mode: trusted only right after a hand-over, sent again otherwise (a stale flag)
shared.daw = true; shared.handAt = 0;
midi = [];
m.takeover(30); runTasks();
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "stale DAW flag: DAW on sent");

// at Set open: the first LC3 Mapper of bank 1 takes the LC3 (60, track 3, after this one: track 1)
vm.runInContext("unlink(true)", sandbox); runTasks();
shared.owner = 0; shared.busyUntil = 0; shared.bank = 0; shared.last = {};
assert.ok(!linkedNow());
vm.runInContext("settleTask.cancel(); startTask = null; wanted = false", sandbox);
posts = [];
m.bang(); runTasks(); runTasks(1000); runTasks();
assert.ok(linkedNow(), "first LC3 Mapper of bank 1");
assert.ok(posts.some(function (t) { return /goes to the first LC3 Mapper of bank 1/.test(t); }));
// bank 1 empty: the first LC3 Mapper of the first bank with LC3 Mappers
vm.runInContext("unlink(true)", sandbox); runTasks();
shared.owner = 0; shared.busyUntil = 0; shared.bank = 0; shared.last = {};
shared.banks[60] = 3; vm.runInContext("myBank = 3; publishBank()", sandbox);   // 30 and 60 in bank 3
vm.runInContext("settleTask.cancel(); startTask = null; wanted = false", sandbox);
m.bang(); runTasks(); runTasks(1000); runTasks();
assert.ok(linkedNow(), "bank 1 empty: the first of bank 3");
assert.strictEqual(shared.bank, 3);
vm.runInContext("myBank = 1; publishBank()", sandbox); shared.banks[60] = 1;

// at Set open, the Global still names the LC3 Mapper of the Set closed before (gone without
// telling): it is dropped, and the LC3 is taken (DAW mode sent again)
vm.runInContext("unlink(true)", sandbox); runTasks();
assert.ok(!linkedNow());
shared.owner = 777; shared.daw = true; shared.handAt = Date.now(); shared.bank = 2; shared.last = { 2: 777 };
shared.grabbed = "Mapper_Encoder_1"; shared.busyUntil = 0;
midi = []; posts = [];
vm.runInContext("settleTask.cancel(); startTask = null; wanted = false", sandbox);
m.bang(); runTasks(); runTasks(1000); runTasks();
assert.ok(linkedNow(), "a stale owner (a closed Set's) does not keep the LC3 from this Set");
assert.ok(posts.some(function (t) { return /777 that had the LC3 is gone/.test(t); }));
assert.strictEqual(shared.bank, 1, "its bank dropped: this Set's bank 1");
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "DAW mode sent: its state was unknown");
// nobody takes it after the Set opened (60, the first of bank 1, does not): checked again
// later; once 60 is gone, this one (now the first) takes it
vm.runInContext("unlink(true)", sandbox); runTasks();
live[60].path = "live_set tracks 0 devices 0";     // 60 before this one
shared.mappers = "30 60"; shared.owner = 0; shared.busyUntil = 0; shared.bank = 0; shared.last = {};
vm.runInContext("settleTask.cancel(); startTask = null; wanted = false", sandbox);   // (a device bangs once: a new one)
m.bang(); runTasks(); runTasks(1000);
assert.ok(!linkedNow(), "60 is the first of bank 1: left to it");
runTasks(3000);
assert.ok(!linkedNow(), "2.5 s later, still 60's");
var live60 = live[60]; delete live[60];
shared.orderAt = 0;                 // (seconds pass: the order of the LC3 Mappers is read again)
posts = [];
runTasks(6000); runTasks();
assert.ok(linkedNow(), "60 never took it: this one does");
assert.ok(posts.some(function (t) { return /nobody has the LC3 since the Set opened/.test(t); }));
live[60] = live60; live60.path = "live_set tracks 3 devices 2";

// an error in a Task is reported, and the poll goes on
posts = [];
vm.runInContext("var realCheck = checkMoved; checkMoved = function () { throw new Error('boom'); }", sandbox);
for (var i = 0; i < 12; i++) runTasks();
assert.ok(posts.some(function (t) { return /error in .*boom/.test(t); }), "reported in the Max window");
vm.runInContext("checkMoved = realCheck", sandbox);
shared.handTo = 30; shared.owner = 0;
vm.runInContext("linked = false", sandbox);
runTasks(); runTasks();
assert.ok(posts.some(function (t) { return /taking the LC3/.test(t); }), "the poll still runs");

// ---- from one LC3 Mapper to another: the LC3 is not redrawn (no DAW off / on, no LEDs off)
function dawOff() { return midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x00].join(); }); }
function dawOn() { return midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }); }
function offs() { return sysexes(0x01).filter(function (b) { return b[7] === 0x53 && b[9] === 0 && b[10] === 0 && b[11] === 0; }).length; }
shared.mappers = "30 60"; shared.bankRev++;
runTasks();
assert.ok(linkedNow());
midi = []; grabCalls = 0;
pressCC(102, 127); runTasks(); pressCC(102, 0);     // Track >: to LC3 Mapper 60
assert.ok(!linkedNow(), "released for it");
assert.ok(!dawOff(), "DAW mode stays on");
assert.strictEqual(offs(), 0, "its LEDs left as they are: LC3 Mapper 60 paints over them");
assert.strictEqual(grabCalls, 0, "no release: Live's MIDI map rebuilt sent values back, the LC3 changed mode");
// LC3 Mapper 60 links (owner): this one, handed the LC3 back, paints over without a redraw
shared.owner = 60; runTasks();
shared.owner = 0;
vm.runInContext("knobcount(8)", sandbox);
midi = []; grabCalls = 0;
m.takeover(30); runTasks();
assert.ok(linkedNow());
assert.strictEqual(grabCalls, 0, "taken back: its controls are still grabbed, no grab again");
assert.ok(!dawOn() && !midi.some(function (b) { return b.join() === [0xB6, 0x1E, 0x02].join(); }),
    "from another LC3 Mapper: no DAW on, no surface mode (both redraw the LC3)");
assert.strictEqual(leds(17).pop(), "0 0 0", "an encoder this LC3 Mapper does not use (8 knobs): off");
assert.ok(leds(13).length > 0);
// handed over and nobody takes it: back to standalone after a while
pressCC(102, 127); runTasks();
pressCC(102, 0);
vm.runInContext("handedTo = 0", sandbox);          // (no give-back: test the DAW check alone)
midi = [];
runTasks(2000);
assert.ok(dawOff(), "nobody took it: DAW off");
assert.strictEqual(shared.daw, false);
vm.runInContext("knobcount(16)", sandbox);

// ---- the LC3 Mapper that had the LC3 is deleted: another one takes it
// (here, this one is one of the others: the rescue flag is what the deleted one leaves)
assert.ok(!linkedNow());
shared.mappers = "30 60"; shared.owner = 0; shared.handTo = 0;
shared.bank = 1; shared.last = { 1: 60 };     // 60 was the last to have the LC3 in its bank
shared.rescue = Date.now();
runTasks();
assert.ok(!linkedNow(), "the last LC3 Mapper of the LC3's bank (60) is the one");
assert.ok(shared.rescue > 0, "left for 60");
shared.last = {};                             // (the one deleted): the first of the bank
toMapper = [];
runTasks(); runTasks();
assert.ok(linkedNow(), "the first LC3 Mapper of the bank takes the LC3");
assert.ok(said("lclink 1"), "mapper.js told: it sends the values as Live shows them");
assert.strictEqual(shared.owner, 30);
assert.strictEqual(shared.rescue, 0, "found");
assert.ok(posts.some(function (t) { return /was deleted: taking it/.test(t); }));
// a search nobody answers is dropped
toMapper = [];
vm.runInContext("unlink()", sandbox);
assert.ok(said("lclink 0"), "mapper.js told: it stops");
shared.owner = 0; shared.rescue = Date.now() - 6000;
runTasks();
assert.strictEqual(shared.rescue, 0, "stale: dropped");
assert.ok(!linkedNow());
shared.owner = 0; shared.busyUntil = 0; shared.handTo = 0;
m.takelc3(); runTasks(); runTasks();
assert.ok(linkedNow());
// deleted with the LC3, other LC3 Mappers left: they are told to find who takes it
shared.mappers = "30 60";
midi = []; grabCalls = 0;
m.notifydeleted(); flushMidi();
assert.ok(!linkedNow());
assert.ok(shared.rescue > 0, "the others look for who takes the LC3");
assert.ok(!dawOff(), "as in a hand-over: DAW mode stays for the next LC3 Mapper");
assert.strictEqual(grabCalls, 0, "no release (the next one grabs again: Live may drop these grabs)");
assert.strictEqual(shared.grabbed, "", "the next one grabs its controls again");
assert.ok(shared.handAt > 0, "it trusts DAW mode is on");
assert.strictEqual(shared.mappers, "60");
// the last LC3 Mapper of the Set deleted: the LC3 let go entirely
shared.mappers = "30"; shared.daw = true; shared.owner = 0; shared.rescue = 0;
shared.grabbed = "Mapper_Encoder_1";
grabCalls = 0; midi = [];
m.notifydeleted(); flushMidi();
assert.ok(dawOff(), "left in DAW mode: DAW off");
assert.strictEqual(shared.daw, false);
assert.strictEqual(shared.grabbed, "", "every control released");
assert.strictEqual(shared.mappers, "");
assert.ok(!shared.rescue, "nobody to look for");
assert.ok(posts.some(function (t) { return /last LC3 Mapper of the Set deleted/.test(t); }));

// ---- the log: a poll that runs late (Live busy) is logged once, by one LC3 Mapper
posts = [];
vm.runInContext("lastPollAt = Date.now() - 1500; checkStall(sharedState())", sandbox);
assert.ok(posts.some(function (t) { return /stall: Live busy for 1[34]\d\d ms/.test(t); }), posts.join(""));
var nStall = posts.length;
vm.runInContext("lastPollAt = Date.now() - 1500; checkStall(sharedState())", sandbox);
assert.strictEqual(posts.length, nStall, "the same freeze, seen by another LC3 Mapper: not logged again");
vm.runInContext("lastPollAt = Date.now() - 150; checkStall(sharedState())", sandbox);
assert.strictEqual(posts.length, nStall, "a poll a bit late: nothing");

console.log("launchcontrol.js: all tests passed");
