// Runs mapper.js outside Max, against a fake Live set.  node test/mapper.test.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

// ---- fake Live set: id -> object
var live = {
    10: { type: "Track", name: "Bass", path: "live_set tracks 0" },
    11: { type: "MixerDevice", parent: 10, path: "live_set tracks 0 mixer_device" },
    12: { type: "DeviceParameter", name: "Send A", parent: 11, path: "live_set tracks 0 mixer_device sends 0" },
    20: { type: "RackDevice", name: "Instrument Rack", parent: 10, path: "live_set tracks 0 devices 0" },
    21: { type: "DeviceParameter", name: "Macro 1", parent: 20, path: "live_set tracks 0 devices 0 parameters 1" },
    30: { type: "MaxDevice", name: "Mapper", parent: 10, path: "live_set tracks 0 devices 1" },
    31: { type: "DeviceParameter", name: "Knob 1", parent: 30, path: "live_set tracks 0 devices 1 parameters 1" },
    40: { type: "AudioEffectGroupDevice", name: "Echo", parent: 10, path: "live_set tracks 0 devices 2" },
    41: { type: "DeviceParameter", name: "Feedback", parent: 40, path: "live_set tracks 0 devices 2 parameters 5" }
};

function LiveAPI(p) {
    var id = 0;
    if (/^id /.test(p)) id = Number(p.slice(3));
    else if (p === "this_device") id = 30;
    else for (var k in live) if (live[k].path === p) id = Number(k);
    if (!live[id]) id = 0;
    this.id = String(id);
    this.type = id ? live[id].type : undefined;
    this.unquotedpath = id ? live[id].path : "";
}
LiveAPI.prototype.get = function (prop) {
    var o = live[Number(this.id)];
    if (prop === "name") return [o.name];
    if (prop === "canonical_parent") return ["id", o.parent || 0];
    throw new Error("unexpected get " + prop);
};

var tasks = [];
function Task(fn, obj) { this.fn = fn; this.obj = obj; tasks.push(this); }
Task.prototype.repeat = function () {};
Task.prototype.run = function () { this.fn.call(this.obj); };

// ---- fake patcher UI and outlets
var uiState = {};
var out = [];      // outlets 0 and 1 (to live.remote~)
var picker = [];   // outlet 2 (to live.map)
var notified = 0;
function box(name) {
    return {
        message: function (sel, v) {
            uiState[name] = String(v);
            // a dial receiving a float outputs it, like in Max: back into the mapper
            var k = /^knob_(\d+)$/.exec(name);
            if (k && sel === "float") sandbox.knob(Number(k[1]), v);
        },
        getattr: function () { return [0.9, 0.9, 0.9, 1]; },
        setattr: function (a, v) { uiState[name + "." + a] = (v && v.join) ? v.join(" ") : String(v); },
        set hidden(v) { uiState[name + ".hidden"] = v; }
    };
}
var sandbox = {
    LiveAPI: LiveAPI, Task: Task, JSON: JSON, Math: Math, Number: Number, String: String,
    outlet: function (n) {
        var rest = Array.prototype.slice.call(arguments, 1);
        if (n === 2) picker.push(rest[0]); else out.push(rest);
    },
    notifyclients: function () { notified++; },
    arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
    post: function () {},
};
vm.createContext(sandbox);
var src = fs.readFileSync(path.join(__dirname, "..", "mapper.js"), "utf8");
vm.runInContext(src, sandbox);
sandbox.patcher = { getnamed: box };  // what `this.patcher` is when Max calls bang()
var m = sandbox;

function last(r, kind) {
    var hits = out.filter(function (o) { return o[0] === r && (kind === "id" ? o[1] === "id" : typeof o[1] === "number"); });
    return hits.length ? hits[hits.length - 1] : null;
}
// what live.map sends when the user clicks an element in Live
function click(id) { m.picked("id", id); }

// ---- init: 8 knobs by default, all remotes released
m.bang();
assert.strictEqual(out.length, 64, "64 id messages at init");
assert.ok(out.every(function (o) { return o[1] === "id" && o[2] === 0; }));
assert.strictEqual(uiState["knob_8.hidden"], 1);
assert.strictEqual(uiState["knob_7.hidden"], 0);
m.bang(); m.bang();
assert.strictEqual(tasks.length, 1, "repeated bangs (preset load, save) create one refresh task");

// ---- map knob 1 slot 0 to Echo Feedback
m.knob(0, 50);
m.map(0, 1);
assert.deepStrictEqual(picker, [1], "Map starts live.map");
assert.strictEqual(uiState["slot_name_0"], "click a parameter in Live...");
click(41);
assert.deepStrictEqual(last(0, "id"), [0, "id", 41]);
assert.deepStrictEqual(last(0), [0, 0.5]);
assert.strictEqual(uiState["slot_name_0"], "Echo > Feedback");
assert.strictEqual(uiState["slot_map_0"], "0", "Map button turns off after mapping");

// ---- clicking something that is not a parameter: refused, live.map restarted
picker = [];
m.map(1, 1);
click(20);
assert.strictEqual(uiState["slot_name_1"], "not a parameter, click a knob");
assert.deepStrictEqual(picker, [1, 1], "live.map restarted after a refused click");
click(21);
assert.deepStrictEqual(last(1, "id"), [1, "id", 21]);
assert.strictEqual(uiState["slot_name_1"], "Instrument Rack > Macro 1");

// a click when no Map button is on does nothing
var before = out.length;
click(12);
assert.strictEqual(out.length, before);

// ---- Map toggled off stops live.map
picker = [];
m.map(2, 1); m.map(2, 0);
assert.deepStrictEqual(picker, [1, 0]);

// ---- range: slot 1 inverted 100 -> 20 %
m.rmin(1, 100); m.rmax(1, 20);
m.knob(0, 25);
assert.deepStrictEqual(last(0), [0, 0.25]);
assert.ok(Math.abs(last(1)[1] - 0.8) < 1e-9, "inverted range");

// ---- own parameters and duplicates are refused
m.sel(2);
m.map(0, 1);
click(31);
assert.strictEqual(uiState["slot_name_0"], "can't map this device");
click(41);
assert.strictEqual(uiState["slot_name_0"], "already on knob 1");
click(12);
assert.strictEqual(uiState["slot_name_0"], "Bass > Send A", "mixer params show the track name");
assert.deepStrictEqual(last(8, "id"), [8, "id", 12]);

// ---- knob count: 2 knobs releases knob 3's target, 16 restores it
m.count(0);
assert.deepStrictEqual(last(8, "id"), [8, "id", 0]);
assert.strictEqual(uiState["knob_2.hidden"], 1);
assert.strictEqual(uiState["edit_title"], "Knob 1 targets", "edit selection falls back to knob 1");
assert.strictEqual(uiState["sel_0.text"], "edit 2", "edit button shows the number of targets");
assert.strictEqual(uiState["sel_1.text"], "edit");
m.count(3);
assert.deepStrictEqual(last(8, "id"), [8, "id", 12]);
assert.strictEqual(uiState["knob_15.hidden"], 0);

// ---- clear
m.sel(2);
m.clear(0);
assert.deepStrictEqual(last(8, "id"), [8, "id", 0]);
assert.strictEqual(uiState["slot_name_0"], "empty: click Map");

// ---- save / reload through pattr
var saved = m.getvalueof();
assert.deepStrictEqual(JSON.parse(saved).t, [
    [0, 0, "live_set tracks 0 devices 2 parameters 5", 0, 1],
    [0, 1, "live_set tracks 0 devices 0 parameters 1", 1, 0.2]
]);
assert.ok(notified > 0);

// reopening the Set: ids change, setvalueof arrives before live.thisdevice bangs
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

// preset recall while running: old targets released, new ones applied
m.setvalueof(JSON.stringify([[3, 0, "live_set tracks 0 mixer_device sends 0", 0, 1]]));
assert.deepStrictEqual(last(0, "id"), [0, "id", 0], "knob 1 target released");
assert.deepStrictEqual(last(12, "id"), [12, "id", 12], "knob 4 slot 1 mapped");

// ---- target deleted: the refresh task drops it, keeps the range
m.setvalueof(saved);
delete live[21];
tasks[0].run();
var after = JSON.parse(m.getvalueof()).t;
assert.strictEqual(after.length, 2);
assert.strictEqual(after[1][2], "", "path dropped");

// ---- presets
m.setvalueof(JSON.stringify([]));            // old format (targets only, empty): no presets
assert.strictEqual(uiState["preset_0.activetextcolor"], "0.9 0.9 0.9 0.3", "empty preset dimmed");
m.setvalueof(saved);
m.knob(0, 10); m.knob(5, 70);
m.pbtn(2);                                    // empty slot, Store off: nothing
assert.strictEqual(uiState["preset_2"], "0");
m.store(1);
assert.strictEqual(uiState["preset_store"], "1");
m.pbtn(2);                                    // Store on: save into preset 3
assert.strictEqual(uiState["preset_store"], "0", "Store turns off after saving");
assert.strictEqual(uiState["preset_2"], "1", "saved preset is the current one");
assert.strictEqual(uiState["preset_2.activetextcolor"], "0.9 0.9 0.9 1", "filled preset not dimmed");
assert.strictEqual(uiState["preset_param"], "3");

m.knob(0, 90); m.knob(5, 0);
m.store(1); m.pbtn(4);                        // preset 5 = 90 / 0
out = [];
m.pbtn(2);                                    // recall preset 3
assert.strictEqual(uiState["knob_0"], "10");
assert.strictEqual(uiState["knob_5"], "70");
assert.deepStrictEqual(last(0), [0, 0.1], "recall drives the targets");
assert.strictEqual(uiState["preset_param"], "3");

m.preset(5);                                  // Preset parameter (automation / MIDI)
assert.strictEqual(uiState["knob_0"], "90");
m.preset(8);                                  // empty: ignored
assert.strictEqual(uiState["knob_0"], "90");

var withPresets = JSON.parse(m.getvalueof());
assert.deepStrictEqual(withPresets.p[2].slice(0, 6), [10, 0, 0, 0, 0, 70]);
assert.strictEqual(withPresets.p[0], null);

// reload: presets come back; the Preset value restored before init does not recall
vm.runInContext("ready = false; pendingState = null; currentPreset = -1; for (var p = 0; p < PRESETS; p++) presets[p] = null;", sandbox);
m.setvalueof(JSON.stringify(withPresets));
m.knob(0, 33);
m.preset(3);
m.bang();
assert.strictEqual(uiState["preset_2"], "1", "current preset restored");
assert.strictEqual(uiState["preset_4.activetextcolor"], "0.9 0.9 0.9 1");
assert.ok(Math.abs(last(0)[1] - 0.33) < 1e-9, "knob value from the Set kept at load");

console.log("mapper.js: all tests passed");
