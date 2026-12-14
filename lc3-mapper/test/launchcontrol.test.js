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
var viewCalls = [];            // Live's views: set / call on the Song and Application views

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
    tasks.forEach(function (t) { if (t.due && t.delay <= limit) { t.due = false; t.fn.call(t.obj); } });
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
assert.strictEqual(ui.lc3_status, "LC3: linked");
assert.ok(midi.some(function (b) { return b.join() === [0xB6, 0x48, 0x00].join(); }), "row 2 absolute");
var modeAt = midi.findIndex(function (b) { return b.join() === [0xB6, 0x1E, 0x02].join(); });
assert.ok(modeAt > 0, "surface mode DAW Control selected (the LC3 keeps its last mode)");
assert.ok(modeAt < midi.findIndex(function (b) { return b[0] === 0xF0; }), "before the LEDs and screens");
assert.ok(midi.some(function (b) { return b.join() === [0xB6, 0x47, 0x7F].join(); }), "touch events on");
// the screen at rest: LC3 MAPPER, the track, the device's name (3 lines)
assert.strictEqual(text(0x35, 0), "LC3 MAPPER");
assert.strictEqual(text(0x35, 1), "Bass", "the track");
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
assert.strictEqual(posts.filter(function (t) { return /encoder 1 /.test(t); }).length, 0,
    "no diagnostic line before a real move");
moveEncoder(0, 127);
assert.deepStrictEqual(toMapper[0], ["ctl", 0, 100]);
assert.strictEqual(posts.filter(function (t) { return /encoder 1 \(CC 13\) -> knob 1/.test(t); }).length, 1);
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

// ---- another track selected: released, DAW mode off
assert.strictEqual(vm.runInContext("stickyOn", sandbox), true, "Sticky on by default");
m.sticky(0);
midi = [];
selected = 11;
observers[0].notify();
assert.strictEqual(linkedCount(), 16, "nothing changes inside the notification");
runTasks();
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
assert.strictEqual(ui.lc3_status, "LC3: idle");
var before = toMapper.length;
moveEncoder(0, 10);
assert.strictEqual(toMapper.length, before, "released encoders don't drive the knobs");

assert.strictEqual(shared.owner, 0, "released for the other LC3 Mappers");
assert.ok(shared.busyUntil > Date.now(), "they wait until the release has been sent");

// ---- back on the track: another LC3 Mapper still holds the LC3: wait for it, then link
selected = 10;
live[999] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set tracks 9 devices 0" };   // (it exists: not a stale owner)
shared.owner = 999; shared.busyUntil = 0; shared.busyBy = 999;
observers[0].notify();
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
selected = 11; observers[0].notify(); runTasks();
selected = 10; shared.owner = 999; shared.busyUntil = 0; shared.busyBy = 999;
observers[0].notify();
for (var t = 0; t < 30; t++) runTasks();
assert.strictEqual(linkedCount(), 16, "taken over after a few tries");
// let go without a word to the LC3: nothing to wait for when coming back
selected = 11; observers[0].notify(); runTasks();
assert.ok(!(shared.busyUntil > Date.now() && shared.busyBy !== 30));
selected = 10; observers[0].notify(); runTasks();
assert.strictEqual(linkedCount(), 16, "back at once after its own release");

// ---- Track < >: hand the LC3 to the other LC3 Mappers of the Set, Live's selection unchanged
assert.strictEqual(shared.mappers, "30", "each LC3 Mapper registers itself for the others");
assert.strictEqual(registered["Mapper_Button_CC103"].cc, 103, "Track < (assumed CC 103, channel 1)");
assert.strictEqual(registered["Mapper_Button_CC102"].status, 0xB0);
assert.ok(grabbed["Mapper_Button_CC102"]);
live[60] = { type: "MaxDevice", name: "LC3 Mapper", parent: 11, path: "live_set tracks 3 devices 2" };
live[61] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set return_tracks 0 devices 0" };
live[62] = { type: "MaxDevice", name: "LC3 Mapper", parent: 0, path: "live_set tracks 0 devices 4" };
shared.mappers = "30 61 60 62 77";   // 77: deleted since
shared.tracks[60] = 11;              // each LC3 Mapper publishes its track (60: on track 11)
midi = []; sent = [];
function pressCC(cc, v) { notifyControl("Mapper_Button_CC" + cc, v); }
function shiftOn() { notifyControl("Mapper_Shift", 127); }     // (let go with the link)
pressCC(102, 127);
assert.strictEqual(linkedCount(), 16, "nothing changes inside the notification");
runTasks();
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]],
    "Track >: next LC3 Mapper in the Set's order (tracks 0, 1, 3, then returns)");
assert.strictEqual(shared.mappers, "62 30 60 61", "deleted LC3 Mappers dropped, list in order");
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
assert.strictEqual(leds(102).pop(), "3 12 30", "Track buttons light blue");
assert.strictEqual(leds(106).pop(), "6 26 8", "Page Up (CC 106, Lock) dim green, always");
assert.strictEqual(leds(107).pop(), "20 5 0", "Page Down (CC 107, edit mode) dim orange, always");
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
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 62]], "Track <: previous one");
m.takeover(30); runTasks();
pressCC(103, 0); runTasks();
// handed the LC3, it keeps it until the selection changes in Live
m.bang(); runTasks();
assert.strictEqual(linkedCount(), 16, "kept");
shared.mappers = "30";

// ---- a second LC3 Mapper earlier on the same track takes over
live[31] = { type: "MaxDevice", name: "LC3 Mapper", parent: 10 };
live[10].devices = [31, 30];
observers[0].notify();
runTasks();
assert.strictEqual(linkedCount(), 0, "not the first LC3 Mapper on the track: released");
// renamed: still known as an LC3 Mapper (registered), still first
live[31].name = "Toto";
var mappersBefore = shared.mappers;
shared.mappers = "31 30";
observers[0].notify(); runTasks();
assert.strictEqual(linkedCount(), 0, "the first LC3 Mapper, renamed Toto: still first");
shared.mappers = mappersBefore;
live[31].name = "LC3 Mapper";

// ---- no MaxForLive surface: says so
live[10].devices = [30];
live[1].control_surfaces = [0];
observers[0].notify();
runTasks();
assert.strictEqual(ui.lc3_status, "LC3: set MaxForLive");

// ---- Settings: Sticky (shared by the LC3 Mappers of the Set)
function linkedNow() { return linkedCount() > 0; }
function said(msg) { return toMapper.some(function (o) { return o.join(" ") === msg; }); }
live[1].control_surfaces = [0, 50];
selected = 10; observers[0].notify(); runTasks();
assert.ok(linkedNow());
shared.mappers = "30";
toMapper = [];
m.settings(0);                    // loads alone: its Sticky is the LC3's
assert.strictEqual(shared.sticky, 0);
assert.strictEqual(toMapper.length, 0, "nothing to tell mapper.js");
shared.mappers = "30 60";         // LC3 Mapper 60 (track 3) is in the Set too
shared.sticky = 1;                // ... and turns Sticky on there
runTasks();
assert.ok(said("setsticky 1"), "Sticky is the Set's: this one shows it");
m.sticky(0);
assert.strictEqual(shared.sticky, 0, "turned off here: off for the Set");

// no Function button any more, and nothing registered on channel 7 but Shift and the feature
// controls (a control there broke the link in Live)
assert.ok(!registered["Mapper_Ch7_CC31"] && !registered["Mapper_Ch7_CC29"], "Function not registered");
assert.strictEqual(Object.keys(registered).filter(function (n) { return /^Mapper_Ch7_/.test(n); }).length, 0);
assert.ok(grabbed["Mapper_Ch16_CC102"] && grabbed["Mapper_Ch16_CC103"], "Track < > also on channel 16");
assert.ok(!registered["Mapper_Ch16_CC13"], "not the encoders");

// ---- edit mode: Page Down (CC 107, channel 1 or 16)
function flushMidi() { for (var i = 0; i < 20; i++) runTasks(); }
assert.ok(grabbed["Mapper_Button_CC106"] && grabbed["Mapper_Ch16_CC106"] && grabbed["Mapper_Ch16_CC107"],
    "Page Up / Down on channels 1 and 16");
toMapper = []; midi = [];
notifyControl("Mapper_Ch16_CC107", 127); flushMidi();
assert.ok(said("lcedit 1"), "edit mode on: mapper.js told");
assert.strictEqual(leds(107).pop(), "127 40 0", "Page Down bright in edit mode");
notifyControl("Mapper_Ch16_CC107", 0);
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
assert.strictEqual(leds(107).pop(), "20 5 0", "edit mode off: Page Down dim again");
assert.strictEqual(text(0x35, 0), "LC3 MAPPER", "the screen at rest again");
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
// Page Down three times (channel 1): EDIT MAP, EDIT KNOB, off
toMapper = [];
pressCC(107, 127); pressCC(107, 0); pressCC(107, 127); pressCC(107, 0); pressCC(107, 127); pressCC(107, 0);
assert.ok(said("lcedit 1") && said("lcedit 2") && said("lcedit 0"), "Page Down (CC 107, channel 1) cycles");
assert.ok(!registered["Mapper_Button_CC104"] && !registered["Mapper_Ch16_CC105"], "no guessed numbers registered");
// unlinked in edit mode: mapper.js told
notifyControl("Mapper_Ch16_CC107", 127); notifyControl("Mapper_Ch16_CC107", 0);
toMapper = [];
vm.runInContext("unlink()", sandbox);
assert.ok(said("lcedit 0"), "edit mode ends with the link");
shared.owner = 0; m.takeover(30); runTasks();
assert.ok(linkedNow());
// knob count changed in edit mode: relinked, still in edit mode
notifyControl("Mapper_Ch16_CC107", 127); notifyControl("Mapper_Ch16_CC107", 0);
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
sent = [];
notifyControl("Mapper_Ch16_CC102", 127); runTasks();
assert.ok(posts.some(function (t) { return /Track >: LC3 handed to the LC3 Mapper 60/.test(t); }));
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]], "Track > on channel 16: next LC3 Mapper");
notifyControl("Mapper_Ch16_CC102", 0);
shared.owner = 0; shared.handTo = 0; m.takeover(30); runTasks();
assert.ok(linkedNow());
// Track LEDs: one colour, light blue; Shift changes only Page Up
midi = [];
notifyControl("Mapper_Shift", 127); flushMidi();
assert.strictEqual(leds(102).length + leds(103).length, 0, "Shift: Track < > keep their colour");
assert.strictEqual(leds(106).pop(), "30 8 60", "Shift: Page Up light violet (Shift + Page Up: show in Live)");
notifyControl("Mapper_Shift", 0); flushMidi();
assert.strictEqual(leds(106).pop(), "6 26 8", "Shift released: Page Up green again");
midi = [];
vm.runInContext("showNav()", sandbox); flushMidi();
assert.strictEqual(leds(102).pop(), "3 12 30", "Track >: light blue");
assert.strictEqual(leds(103).pop(), "3 12 30");
// a Track press changes no colour
midi = [];
vm.runInContext("navTask = { schedule: function () {} }", sandbox);   // (no hand-over here)
pressCC(103, 127); pressCC(103, 0); flushMidi();
assert.strictEqual(leds(103).length, 0, "pressed: no colour change");
vm.runInContext("navTask = null", sandbox);
// Shift + Page Up: Live shows this LC3 Mapper (its track, the device); the LC3 stays here
selected = 11; observers[0].notify(); runTasks();
shared.lock = 1; vm.runInContext("lockOn = true", sandbox);           // (kept while on track 11)
shared.owner = 0; m.takeover(30); runTasks();
shared.lock = 0; vm.runInContext("lockOn = false", sandbox);
assert.ok(linkedNow());
viewCalls = [];
notifyControl("Mapper_Shift", 127);
pressCC(106, 127); pressCC(106, 0); runTasks(); runTasks();
notifyControl("Mapper_Shift", 0);
assert.strictEqual(selected, 10, "its track selected");
assert.ok(viewCalls.some(function (c) { return c.join(" ") === "select_device id 30"; }), "the device selected");
assert.ok(viewCalls.some(function (c) { return c.join(" ") === "show_view Detail/DeviceChain"; }), "device view shown");
assert.ok(!shared.lock, "Shift + Page Up does not lock");
assert.ok(linkedNow(), "still linked");
// ... even when it is not its track's first LC3 Mapper (the selection alone would release it)
selected = 11; observers[0].notify(); runTasks();
shared.lock = 1; vm.runInContext("lockOn = true", sandbox);
shared.owner = 0; m.takeover(30); runTasks();
shared.lock = 0; vm.runInContext("lockOn = false", sandbox);
live[10].devices = [31, 30];
notifyControl("Mapper_Shift", 127);
pressCC(106, 127); pressCC(106, 0); runTasks(); runTasks();
notifyControl("Mapper_Shift", 0);
assert.strictEqual(selected, 10);
assert.ok(linkedNow(), "focused: kept, though LC3 Mapper 31 comes first on the track");
observers[0].notify(); runTasks();
assert.ok(!linkedNow(), "the next selection change: the track's first LC3 Mapper again");
live[10].devices = [30];
observers[0].notify(); runTasks();
// Shift + Track < >: nothing special, the same as Track < > (next / previous LC3 Mapper)
sent = [];
shiftOn(); notifyControl("Mapper_Ch16_CC102", 127); runTasks();
notifyControl("Mapper_Ch16_CC102", 0);
notifyControl("Mapper_Shift", 0);
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]], "Shift + Track >: next LC3 Mapper");
assert.ok(!linkedNow());
assert.ok(shared.handAt > 0, "hand-over time: the next LC3 Mapper trusts DAW mode is on");
shared.owner = 60; shared.handTo = 0; runTasks();

// another LC3 Mapper took the LC3 (no hand-over): this one lets go, without a word to the LC3,
// and without releasing the controls: the other LC3 Mapper has grabbed the same names
shared.owner = 0; m.takeover(30); runTasks();
assert.ok(linkedNow());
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

// Sticky: a track without an LC3 Mapper keeps the LC3 where it is
m.sticky(1);
assert.strictEqual(shared.sticky, 1);
live[12] = { type: "Track", name: "Keys", devices: [], parent: 0 };
selected = 12; observers[0].notify(); runTasks();
assert.ok(linkedNow(), "Sticky: kept");
toMapper = [];
shared.sticky = 0; runTasks(); runTasks();   // turned off on another LC3 Mapper
assert.ok(said("setsticky 0"));
assert.ok(!linkedNow(), "not Sticky: released");
m.sticky(1);
m.takeover(30); runTasks();
selected = 11; observers[0].notify(); runTasks();
assert.ok(!linkedNow(), "Sticky, but this track has an LC3 Mapper: released for it");
m.sticky(0);

// Lock (Page Up, CC 106): the selection no longer moves the LC3
m.takeover(30); runTasks();
assert.ok(linkedNow());
midi = [];
pressCC(106, 127); pressCC(106, 0); flushMidi();
assert.strictEqual(shared.lock, 1, "locked (shared)");
assert.strictEqual(text(0x35, 2), "LOCKED", "the screen says it");
assert.strictEqual(leds(106).pop(), "0 127 16", "Page Up bright green when locked");
assert.strictEqual(ui.lc3_status, "LC3: locked", "the device says it is locked");
selected = 12; observers[0].notify(); runTasks();
assert.ok(linkedNow(), "locked: a track without an LC3 Mapper keeps it (Sticky off)");
selected = 11; observers[0].notify(); runTasks();
assert.ok(linkedNow(), "locked: a track with another LC3 Mapper keeps it too");
shared.owner = 30;
midi = [];
pressCC(106, 127); pressCC(106, 0); runTasks(); flushMidi();
assert.strictEqual(shared.lock, 0, "unlocked");
assert.strictEqual(text(0x35, 2), "UNLOCKED");
assert.strictEqual(leds(106).pop(), "6 26 8", "Page Up dim green again");
assert.notStrictEqual(ui.lc3_status, "LC3: locked", "unlocked: the device no longer says locked");
assert.ok(!linkedNow(), "unlocked: follows the selection again (released for track 11's LC3 Mapper)");
shared.lock = 1; shared.owner = 60;          // locked on another LC3 Mapper
selected = 10; observers[0].notify(); runTasks();
assert.ok(!linkedNow(), "this track selected, but the LC3 is locked on another LC3 Mapper");
shared.lock = 0; runTasks(); runTasks();     // unlocked there
assert.ok(vm.runInContext("lockOn", sandbox) === false);
shared.owner = 0; runTasks(); runTasks();
assert.ok(linkedNow(), "unlocked: this track's LC3 Mapper takes it");
// Track < > / Shift + Track < > move the LC3 elsewhere: the Lock goes along (still on)
pressCC(106, 127); pressCC(106, 0); runTasks();
assert.strictEqual(shared.lock, 1, "locked");
sent = [];
pressCC(102, 127); pressCC(102, 0); runTasks();
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]], "Track >: handed over");
assert.strictEqual(shared.lock, 1, "Track >: still locked, now on LC3 Mapper 60");
// meanwhile this track's own LC3 Mapper does not take it (locked, on its way to 60)
selected = 10; observers[0].notify(); runTasks();
assert.ok(!linkedNow(), "locked, handed to 60: this track's LC3 Mapper keeps off");
shared.owner = 60; shared.handTo = 0; runTasks();
shared.owner = 0; m.takeover(30); runTasks();
assert.ok(linkedNow());
assert.ok(vm.runInContext("lockOn", sandbox) === true, "handed back: still locked");
assert.strictEqual(ui.lc3_status, "LC3: locked");
sent = [];
shiftOn(); pressCC(102, 127); pressCC(102, 0); runTasks();
assert.deepStrictEqual(sent, [["mapper_lc3_handover", "takeover", 60]], "Shift + Track >: next LC3 Mapper");
assert.strictEqual(shared.lock, 1, "Shift + Track >: still locked");
shared.owner = 60; shared.handTo = 0; runTasks();
shared.owner = 0; m.takeover(30); runTasks();
notifyControl("Mapper_Shift", 0);
assert.ok(linkedNow());
pressCC(106, 127); pressCC(106, 0); runTasks();
assert.strictEqual(shared.lock, 0, "Page Up: unlocked");
selected = 11; observers[0].notify(); runTasks();
shared.owner = 0;

// a copy loads with Sticky on: Sticky comes from the Global
toMapper = [];
m.settings(1);
assert.ok(said("setsticky 0"), "the Set's settings win");

// at Set open, a track without an LC3 Mapper selected: the LC3 goes to the first LC3 Mapper of
// the Set (this one: track 1, before track 3)
selected = 12; observers[0].notify(); runTasks();
assert.ok(!linkedNow());
vm.runInContext("startTask = null", sandbox);
m.bang(); runTasks(); runTasks(1000); runTasks();
assert.ok(linkedNow(), "first LC3 Mapper of the Set");
assert.ok(posts.some(function (t) { return /goes to the first LC3 Mapper of the Set/.test(t); }));

// at Set open, the Global still names the LC3 Mapper of the Set closed before (gone without
// telling), locked: it is dropped, and the LC3 is taken (DAW mode sent again)
vm.runInContext("unlink(true)", sandbox); runTasks();
assert.ok(!linkedNow());
shared.owner = 777; shared.lock = 1; shared.daw = true; shared.handAt = Date.now();
shared.grabbed = "Mapper_Encoder_1"; shared.busyUntil = 0;
selected = 12; observers[0].notify(); runTasks();
midi = []; posts = [];
vm.runInContext("settleTask.cancel(); startTask = null", sandbox);
m.bang(); runTasks(); runTasks(1000); runTasks();
assert.ok(linkedNow(), "a stale owner (a closed Set's) does not keep the LC3 from this Set");
assert.ok(posts.some(function (t) { return /777 that had the LC3 is gone/.test(t); }));
assert.strictEqual(shared.lock, 0, "its Lock dropped");
assert.ok(midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }), "DAW mode sent: its state was unknown");
// nobody takes it after the Set opened (the selected track's LC3 Mapper, 60, does not):
// checked again later; once 60 is gone, the first LC3 Mapper of the Set takes it
vm.runInContext("unlink(true)", sandbox); runTasks();
shared.tracks[60] = 11; shared.mappers = "30 60"; shared.owner = 0;
selected = 11; observers[0].notify(); runTasks();
vm.runInContext("settleTask.cancel(); startTask = null", sandbox);   // (a device bangs once: a new one)
m.bang(); runTasks(); runTasks(1000);
assert.ok(!linkedNow(), "the selected track has an LC3 Mapper: left to it");
runTasks(3000);
assert.ok(!linkedNow(), "2.5 s later, still the one a rescue would choose: 60");
var live60 = live[60]; delete live[60];
posts = [];
runTasks(6000); runTasks();
assert.ok(linkedNow(), "60 never took it: the first LC3 Mapper of the Set does");
assert.ok(posts.some(function (t) { return /nobody has the LC3 since the Set opened/.test(t); }));
live[60] = live60; shared.tracks[60] = 11;

// an error in a Task is reported, and the poll goes on
posts = [];
vm.runInContext("var realSync = syncSettings; syncSettings = function () { throw new Error('boom'); }", sandbox);
runTasks(); runTasks();
assert.ok(posts.some(function (t) { return /error in .*boom/.test(t); }), "reported in the Max window");
vm.runInContext("syncSettings = realSync", sandbox);
shared.handTo = 30; shared.owner = 0;
vm.runInContext("linked = false", sandbox);
runTasks(); runTasks();
assert.ok(posts.some(function (t) { return /taking the LC3/.test(t); }), "the poll still runs");

// ---- from one LC3 Mapper to another: the LC3 is not redrawn (no DAW off / on, no LEDs off)
function dawOff() { return midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x00].join(); }); }
function dawOn() { return midi.some(function (b) { return b.join() === [0x9F, 0x0C, 0x7F].join(); }); }
function offs() { return sysexes(0x01).filter(function (b) { return b[7] === 0x53 && b[9] === 0 && b[10] === 0 && b[11] === 0; }).length; }
shared.mappers = "30 60"; shared.owner = 0;
selected = 10; observers[0].notify(); runTasks();
assert.ok(linkedNow());
midi = []; grabCalls = 0;
selected = 11; observers[0].notify(); runTasks();    // LC3 Mapper 60's track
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
shared.mappers = "30 60"; shared.owner = 0;
selected = 11; observers[0].notify();                                 // LC3 Mapper 60's track: it takes it, not this one
shared.rescue = Date.now();
runTasks();
assert.ok(!linkedNow(), "the selected track's LC3 Mapper (60) is the one");
assert.ok(shared.rescue > 0, "left for 60");
selected = 12; observers[0].notify();                                 // no LC3 Mapper there: the first of the Set
toMapper = [];
runTasks(); runTasks();
assert.ok(linkedNow(), "the first LC3 Mapper of the Set takes the LC3");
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
selected = 10; observers[0].notify(); runTasks(); runTasks();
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

console.log("launchcontrol.js: all tests passed");
