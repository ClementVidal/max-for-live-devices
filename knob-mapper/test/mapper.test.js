// Runs mapper.js outside Max, against a fake Live set.  node test/mapper.test.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

// ---- fake Live set: id -> object
var live = {
    1: { type: "Song", path: "live_set" },
    10: { type: "Track", name: "Bass", path: "live_set tracks 0" },
    11: { type: "MixerDevice", parent: 10, path: "live_set tracks 0 mixer_device" },
    12: { type: "DeviceParameter", name: "Send A", parent: 11, path: "live_set tracks 0 mixer_device sends 0" },
    20: { type: "RackDevice", name: "Instrument Rack", parent: 10, path: "live_set tracks 0 devices 0" },
    21: { type: "DeviceParameter", name: "Macro 1", parent: 20, path: "live_set tracks 0 devices 0 parameters 1" },
    30: { type: "MaxAudioEffect", name: "Knob Mapper", parent: 10, path: "live_set tracks 0 devices 1" },
    31: { type: "DeviceParameter", name: "Knob 1", parent: 30, path: "live_set tracks 0 devices 1 parameters 1" },
    40: { type: "AudioEffectGroupDevice", name: "Echo", parent: 10, path: "live_set tracks 0 devices 2" },
    41: { type: "DeviceParameter", name: "Feedback", parent: 40, path: "live_set tracks 0 devices 2 parameters 5" }
};
var observers = [];

function LiveAPI(a, b) {
    var cb = typeof a === "function" ? a : null;
    var p = cb ? b : a;
    this._cb = cb;
    var id = 0;
    if (/^id /.test(p)) id = Number(p.slice(3));
    else if (p === "this_device") id = 30;
    else if (p === "live_set view") id = 2;
    else for (var k in live) if (live[k].path === p) id = Number(k);
    if (id && id !== 2 && !live[id]) id = 0;
    this.id = String(id);
    var o = live[id] || {};
    this.type = o.type;
    this.unquotedpath = o.path;
    var self = this;
    Object.defineProperty(this, "property", {
        set: function (v) { observers.push(self); self._prop = v; }
    });
}
LiveAPI.prototype.get = function (prop) {
    var o = live[Number(this.id)];
    if (prop === "name") return [o.name];
    if (prop === "canonical_parent") return ["id", o.parent || 0];
    throw new Error("unexpected get " + prop);
};

function selectParam(id) {
    observers.forEach(function (o) { o._cb(["selected_parameter", "id", id]); });
    tasks.forEach(function (t) { if (t.scheduled) { t.scheduled = false; t.fn.call(t.obj); } });
}

var tasks = [];
function Task(fn, obj) { this.fn = fn; this.obj = obj; tasks.push(this); }
Task.prototype.schedule = function () { this.scheduled = true; };
Task.prototype.repeat = function () {};
Task.prototype.run = function () { this.fn.call(this.obj); };

// ---- fake patcher UI and outlets
var uiState = {};
var out = [];
var notified = 0;
function box(name) {
    return {
        message: function () { uiState[name] = Array.prototype.slice.call(arguments, 1).join(" "); },
        set hidden(v) { uiState[name + ".hidden"] = v; }
    };
}
var sandbox = {
    LiveAPI: LiveAPI, Task: Task, JSON: JSON, Math: Math, Number: Number, String: String,
    outlet: function () { out.push(Array.prototype.slice.call(arguments, 1)); },  // drop outlet number
    notifyclients: function () { notified++; },
    arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
    post: function () {},
    patcher: { getnamed: box }
};
sandbox.this = sandbox;
vm.createContext(sandbox);
var src = fs.readFileSync(path.join(__dirname, "..", "mapper.js"), "utf8");
vm.runInContext(src.replace(/this\.patcher/g, "patcher"), sandbox);
var m = sandbox;

function last(r, kind) {
    var hits = out.filter(function (o) { return o[0] === r && (kind === "id" ? o[1] === "id" : typeof o[1] === "number"); });
    return hits.length ? hits[hits.length - 1] : null;
}

// ---- init: 8 knobs by default, all ids released
m.bang();
assert.strictEqual(out.length, 64, "64 id messages at init");
assert.ok(out.every(function (o) { return o[1] === "id" && o[2] === 0; }));
assert.strictEqual(uiState["knob_8.hidden"], 1);
assert.strictEqual(uiState["knob_7.hidden"], 0);

// ---- map knob 1 slot 0 to Echo Feedback, slot 1 to rack Macro 1
m.knob(0, 50);
m.map(0, 1);
assert.strictEqual(uiState["slot_name_0"], "click a parameter...");
selectParam(41);
assert.deepStrictEqual(last(0, "id"), [0, "id", 41]);
assert.deepStrictEqual(last(0), [0, 0.5]);
assert.strictEqual(uiState["slot_name_0"], "Echo > Feedback");
assert.strictEqual(uiState["slot_map_0"], "0", "map button turns off after mapping");

m.map(1, 1);
selectParam(21);
assert.deepStrictEqual(last(1, "id"), [1, "id", 21]);
assert.strictEqual(uiState["slot_name_1"], "Instrument Rack > Macro 1");

// selecting a parameter when not listening does nothing
var before = out.length;
selectParam(12);
assert.strictEqual(out.length, before);

// ---- range: slot 1 inverted 100 -> 20 %
m.rmin(1, 100); m.rmax(1, 20);
m.knob(0, 25);
assert.deepStrictEqual(last(0), [0, 0.25]);
assert.ok(Math.abs(last(1)[1] - 0.8) < 1e-9, "inverted range");

// ---- own parameters and duplicates are refused
m.sel(2, 1);
m.map(0, 1);
selectParam(31);
assert.strictEqual(uiState["slot_name_0"], "can't map this device");
selectParam(41);
assert.strictEqual(uiState["slot_name_0"], "already on knob 1");
selectParam(12);
assert.strictEqual(uiState["slot_name_0"], "Bass > Send A", "mixer params show the track name");
assert.deepStrictEqual(last(8, "id"), [8, "id", 12]);

// ---- knob count: 2 knobs releases knob 3's target, 8 restores it
m.count(0);
assert.deepStrictEqual(last(8, "id"), [8, "id", 0]);
assert.strictEqual(uiState["knob_2.hidden"], 1);
assert.strictEqual(uiState["edit_title"], "Knob 1", "edit selection falls back to knob 1");
m.count(3);
assert.deepStrictEqual(last(8, "id"), [8, "id", 12]);
assert.strictEqual(uiState["knob_15.hidden"], 0);

// ---- clear
m.sel(2, 1);
m.clear(0);
assert.deepStrictEqual(last(8, "id"), [8, "id", 0]);
assert.strictEqual(uiState["slot_name_0"], "-");

// ---- save / reload through pattr
var saved = m.getvalueof();
var data = JSON.parse(saved);
assert.deepStrictEqual(data, [
    [0, 0, "live_set tracks 0 devices 2 parameters 5", 0, 1],
    [0, 1, "live_set tracks 0 devices 0 parameters 1", 1, 0.2]
]);
assert.ok(notified > 0);

// fresh instance: setvalueof arrives before live.thisdevice bangs (ids differ after reload)
live[141] = live[41]; delete live[41];
vm.runInContext("ready = false; pendingState = null; for (var k = 0; k < MAX_KNOBS; k++) for (var s = 0; s < SLOTS; s++) targets[k][s] = emptySlot();", sandbox);
out = [];
m.setvalueof(saved);
assert.strictEqual(out.length, 0, "nothing sent before init");
m.knob(0, 100);
m.bang();
assert.deepStrictEqual(last(0, "id"), [0, "id", 141]);
assert.deepStrictEqual(last(0), [0, 1]);
assert.ok(Math.abs(last(1)[1] - 0.2) < 1e-9);

// ---- target deleted: refreshPaths drops it
delete live[21];
tasks.filter(function (t) { return t.fn === sandbox.refreshPaths; }).pop().run();
assert.strictEqual(JSON.parse(m.getvalueof()).length, 2, "range kept, path dropped");
assert.strictEqual(JSON.parse(m.getvalueof())[1][2], "");

console.log("mapper.js: all tests passed");
