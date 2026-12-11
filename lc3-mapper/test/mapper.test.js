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
    30: { type: "MaxDevice", name: "LC3 Mapper", parent: 10, path: "live_set tracks 0 devices 1" },
    31: { type: "DeviceParameter", name: "Knob 1", parent: 30, path: "live_set tracks 0 devices 1 parameters 1" },
    40: { type: "AudioEffectGroupDevice", name: "Echo", parent: 10, path: "live_set tracks 0 devices 2" },
    41: { type: "DeviceParameter", name: "Feedback", parent: 40, path: "live_set tracks 0 devices 2 parameters 5" }
};

// Live's selected parameter and the parameters' values; observers report at once when their
// property is set, like in Max
var selectedParam = 0;
var values = {};
var watchers = [];
function LiveAPI(a, b) {
    var cb = typeof a === "function" ? a : null;
    var p = cb ? b : a;
    var id = 0;
    if (p === "live_set view") id = -1;
    else if (/^id /.test(p)) id = Number(p.slice(3));
    else if (p === "this_device") id = 30;
    else for (var k in live) if (live[k].path === p) id = Number(k);
    if (id !== -1 && !live[id]) id = 0;
    this.id = String(id);
    this.type = id > 0 ? live[id].type : undefined;
    this.unquotedpath = id > 0 ? live[id].path : "";
    var prop = "", self = this;
    Object.defineProperty(this, "property", {
        get: function () { return prop; },
        set: function (v) {
            prop = v;
            if (v && cb) { watchers.push(self); self.report(); }
            else watchers = watchers.filter(function (w) { return w !== self; });
        }
    });
    this.report = function () {
        if (prop === "selected_parameter") cb(["selected_parameter", "id", selectedParam]);
        else if (prop === "value") cb(["value", values[id] || 0]);
    };
}
function selectParam(id) {
    selectedParam = id;
    watchers.filter(function (w) { return w.property === "selected_parameter"; }).forEach(function (w) { w.report(); });
}
function moveParam(id, v) {
    values[id] = v;
    watchers.filter(function (w) { return w.property === "value" && w.id === String(id); }).forEach(function (w) { w.report(); });
}
// this device's banks as Live reports them (from the fake live.banks below)
var deviceParams = [];
var posts = [];
LiveAPI.prototype.call = function (fn, i) {
    assert.strictEqual(this.id, "30", "bank queries go to this device");
    if (fn === "get_bank_count") return deviceBanks.length;
    if (fn === "get_bank_name") return [deviceBanks[i].name];
    if (fn === "get_bank_parameters") return deviceBanks[i].params.map(function (n) { return deviceParams.indexOf(n); });
    throw new Error("unexpected call " + fn);
};
LiveAPI.prototype.get = function (prop) {
    var o = live[Number(this.id)];
    if (prop === "parameters") {
        var out = [];
        deviceParams.forEach(function (n, i) { live[500 + i] = { type: "DeviceParameter", name: n }; out.push("id", 500 + i); });
        return out;
    }
    if (prop === "selected_parameter") return ["id", selectedParam];
    if (prop === "value") return [values[Number(this.id)] || 0];
    if (prop === "name") return [o.name];
    if (prop === "canonical_parent") return ["id", o.parent || 0];
    throw new Error("unexpected get " + prop);
};

var tasks = [];
function Task(fn, obj) { this.fn = fn; this.obj = obj; tasks.push(this); }
Task.prototype.repeat = function () {};
Task.prototype.run = function () { this.fn.call(this.obj); };
Task.prototype.schedule = function () {};   // (checkBanks is run by hand)
Task.prototype.cancel = function () {};

// ---- fake patcher UI and outlets
var uiState = {};
var out = [];      // outlets 0 and 1 (to live.remote~)
var picker = [];   // outlet 2 (to live.map)
var widths = [];   // outlet 3 (setwidth, to live.thisdevice)
var lc3 = [];       // outlet 4 (to launchcontrol.js)
var rects = {};    // presentation_rect set by applyLayout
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
        setboxattr: function (a, v) { if (a === "presentation_rect") rects[name] = Array.prototype.slice.call(v); },
        set hidden(v) { uiState[name + ".hidden"] = v; }
    };
}
// A fake live.banks: the device's banks (saved with it), answers getcount at once
var deviceBanks = [];
function pushBanks(m) {
    if (m[0] === "getcount") sandbox.banks("count", deviceBanks.length);
    else if (m[0] === "delete") deviceBanks.splice(m[1], 1);
    else if (m[0] === "new") deviceBanks.splice(m[1], 0, { name: m[2], params: m.slice(3) });
}
var sandbox = {
    LiveAPI: LiveAPI, Task: Task, JSON: JSON, Math: Math, Number: Number, String: String,
    outlet: function (n) {
        var rest = Array.prototype.slice.call(arguments, 1);
        if (n === 2) picker.push(rest[0]);
        else if (n === 4) lc3.push(rest);
        else if (n === 3) { assert.strictEqual(rest[0], "setwidth"); widths.push(rest[1]); }
        else if (n === 5) pushBanks(rest);
        else out.push(rest);
    },
    notifyclients: function () { notified++; },
    arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
    post: function (t) { posts.push(t); },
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
// the recording maps from a Task (Live allows no change from a notification)
function runRec() { var t = vm.runInContext("recTask", sandbox); if (t) t.run(); }
function targets(k, s) { return vm.runInContext("targets", sandbox)[k][s]; }

// ---- init: 16 knobs by default, all remotes released
m.bang();
assert.strictEqual(out.length, 64, "64 id messages at init");
assert.ok(out.every(function (o) { return o[1] === "id" && o[2] === 0; }));
assert.strictEqual(uiState["knob_15.hidden"], 0, "16 knobs by default");
assert.strictEqual(widths[widths.length - 1], 108 + 8 * 60 + 6 + 270 + 6, "width for 16 knobs (8 columns)");
assert.ok(lc3.some(function (o) { return o[0] === "knobcount" && o[1] === 16; }), "16 sent to the LC3 script");
// the rest of these tests start from 8 knobs
lc3 = [];
m.count(2);
assert.strictEqual(uiState["knob_8.hidden"], 1);
assert.strictEqual(uiState["bar_8.hidden"], 1, "colour bars hidden with their knob");
assert.strictEqual(uiState["bar_7.hidden"], 0);
assert.strictEqual(uiState["hit_8.hidden"], 1, "click areas too");
assert.strictEqual(uiState["knob_7.hidden"], 0);
assert.strictEqual(widths[widths.length - 1], 108 + 4 * 60 + 6 + 270 + 6, "width for 8 knobs (4 columns)");
assert.strictEqual(uiState["edit_title"], "KNOB 1");
assert.strictEqual(uiState["slot_name_0"], "\u2014");
assert.strictEqual(uiState["slot_clear_0.active"], "0", "remove inactive on an empty slot");
assert.ok(lc3.some(function (o) { return o[0] === "knobcount" && o[1] === 8; }), "knob count sent to the LC3 script");
assert.ok(lc3.some(function (o) { return o[0] === "knobname" && o[1] === 15 && o[2] === "Knob 16"; }));
m.ctl(2, 40);                                 // an LC3 encoder turns knob 3's dial
assert.strictEqual(uiState["knob_2"], "40");
assert.deepStrictEqual(lc3[lc3.length - 1], ["knobvalue", 2, 40], "the value goes back to the LC3");
m.ctl(12, 40);                                // knob 13 hidden with 8 knobs: ignored
assert.strictEqual(uiState["knob_12"], undefined);
m.ctl(2, 0);
m.bang(); m.bang();
assert.strictEqual(tasks.length, 2, "repeated bangs (preset load, save) create one refresh task (and one bank check)");

// ---- map knob 1 slot 0 to Echo Feedback
m.knob(0, 50);
m.map(0, 1);
assert.deepStrictEqual(picker, [1], "Map starts live.map");
assert.strictEqual(uiState["slot_name_0"], "Click a parameter in Live\u2026");
click(41);
assert.deepStrictEqual(last(0, "id"), [0, "id", 41]);
assert.deepStrictEqual(last(0), [0, 0.5]);
assert.strictEqual(uiState["slot_name_0"], "Echo \u203a Feedback");
assert.strictEqual(uiState["slot_map_0"], "0", "Map button turns off after mapping");

// ---- clicking something that is not a parameter: refused, live.map restarted
picker = [];
m.map(1, 1);
click(20);
assert.strictEqual(uiState["slot_name_1"], "Not a parameter: click a knob or slider");
assert.deepStrictEqual(picker, [1, 1], "live.map restarted after a refused click");
click(21);
assert.deepStrictEqual(last(1, "id"), [1, "id", 21]);
assert.strictEqual(uiState["slot_name_1"], "Instrument Rack \u203a Macro 1");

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
assert.strictEqual(uiState["slot_name_0"], "Can't map the LC3 Mapper itself");
click(41);
assert.strictEqual(uiState["slot_name_0"], "Already on Knob 1");
click(12);
assert.strictEqual(uiState["slot_name_0"], "Bass \u203a Send A", "mixer params show the track name");
assert.deepStrictEqual(last(8, "id"), [8, "id", 12]);

// ---- LC3 edit mode (Page Up): bottom buttons 1-4 map, 5-8 clear the edited knob's slots
function editStates() { return lc3.filter(function (o) { return o[0] === "editstate"; }); }
lc3 = [];
m.sel(2);
assert.strictEqual(editStates().length, 0, "nothing sent outside edit mode");
m.lcedit(1);
assert.deepStrictEqual(editStates().pop(), ["editstate", 2, -1, 1, 0, 0, 0, "1-4 map, 5-8 clear"]);
picker = [];
selectParam(41);                              // already selected in Live before the press
m.editmap(1);
runRec();
assert.deepStrictEqual(picker, [], "recording: live.map stays off (Live's selection is watched)");
assert.deepStrictEqual(editStates().pop(), ["editstate", 2, 1, 1, 0, 0, 0, "Slot 2: touch in Live"]);
assert.strictEqual(uiState.slot_map_1, "1", "the device's Map button follows");
assert.strictEqual(uiState.slot_name_1, "Select or move a parameter…");
assert.strictEqual(targets(2, 1).id, 0, "what was selected before the press is not taken");
selectParam(31); runRec();
assert.deepStrictEqual(editStates().pop(), ["editstate", 2, 1, 1, 0, 0, 0, "Can't map the LC3 Mapper itself"]);
live[42] = { type: "DeviceParameter", name: "Time", parent: 40, path: "live_set tracks 0 devices 2 parameters 6" };
live[43] = { type: "DeviceParameter", name: "Dry/Wet", parent: 40, path: "live_set tracks 0 devices 2 parameters 7" };
selectParam(42); runRec();
var es = editStates().pop();
assert.deepStrictEqual(es.slice(0, 7), ["editstate", 2, 1, 1, 1, 0, 0], "selected: mapped, still recording");
assert.strictEqual(es[7], "Slot 2: Echo › Time", "mapped: the parameter's name");
assert.deepStrictEqual(last(9, "id"), [9, "id", 42]);
moveParam(42, 0.3); runRec();                 // the knob moving it, or the user: the same one
assert.deepStrictEqual(last(9, "id"), [9, "id", 42]);
// another one selected: replaces it (the last one wins)
selectParam(43); runRec();
assert.deepStrictEqual(last(9, "id"), [9, "id", 43], "another selection replaces it");
assert.strictEqual(editStates().pop()[7], "Slot 2: Echo › Dry/Wet");
// back to Time without a new selection in Live? Select it, then only move it while selected
selectParam(42); runRec();
assert.deepStrictEqual(last(9, "id"), [9, "id", 42]);
selectParam(43); runRec();
assert.deepStrictEqual(last(9, "id"), [9, "id", 43]);
// a parameter selected before: moving it maps it (no new selection)
m.editmap(1);                                 // ends this recording...
m.editmap(1);                                 // ...and starts another one, Dry/Wet still selected
runRec();
assert.deepStrictEqual(last(9, "id"), [9, "id", 43], "nothing changes at the press");
selectedParam = 42;                           // (selected while not recording: not seen)
m.editmap(1); m.editmap(1); runRec();
moveParam(42, 0.6); runRec();
assert.deepStrictEqual(last(9, "id"), [9, "id", 42], "the selected parameter moved: mapped");
// pressed again: validated, the recording ends
m.editmap(1);
assert.deepStrictEqual(editStates().pop(), ["editstate", 2, -1, 1, 1, 0, 0, "Slot 2 set: Echo › Time"]);
assert.strictEqual(watchers.length, 0, "no more watching Live");
selectParam(43); moveParam(42, 0.1); runRec();
assert.deepStrictEqual(last(9, "id"), [9, "id", 42], "ended: Live's selection no longer maps");
assert.strictEqual(uiState.slot_map_1, "0");
// a recording with nothing touched
m.editmap(2); m.editmap(2);
assert.strictEqual(editStates().pop()[7], "Slot 3: nothing mapped");
// another slot's button while recording: that slot records instead
m.editmap(2); m.editmap(3);
assert.strictEqual(editStates().pop()[2], 3);
m.editmap(3);
m.editclear(1);
assert.deepStrictEqual(editStates().pop(), ["editstate", 2, -1, 1, 0, 0, 0, "Slot 2 cleared"]);
assert.deepStrictEqual(last(9, "id"), [9, "id", 0], "slot 2 released");
lc3 = [];
m.editclear(3);
assert.strictEqual(editStates().length, 0, "nothing to clear: nothing done");
m.sel(3);
assert.strictEqual(editStates().pop()[1], 3, "an encoder touched: that knob");
m.editmap(0);
assert.ok(watchers.length > 0);
m.lcedit(0);
assert.strictEqual(watchers.length, 0, "edit mode off: stops recording");
m.gear(1);
m.lcedit(1);
assert.strictEqual(vm.runInContext("settingsOpen", sandbox), false, "edit mode on: the Settings close");
assert.strictEqual(uiState.gear, "0", "the gear follows");
m.lcedit(0);
lc3 = [];
m.sel(2);
assert.strictEqual(editStates().length, 0);

// ---- knob count: 2 knobs releases knob 3's target, 16 restores it
m.count(0);
assert.deepStrictEqual(last(8, "id"), [8, "id", 0]);
assert.strictEqual(uiState["knob_2.hidden"], 1);
assert.strictEqual(uiState["edit_title"], "KNOB 1", "edit selection falls back to knob 1");
assert.strictEqual(uiState["sel_0.text"], "Knob 1");
assert.strictEqual(uiState["sel_0.activetextcolor"], "0.88 0.89 0.91 1", "a mapped knob's name is bright");
assert.strictEqual(uiState["sel_1.activetextcolor"], "0.47 0.49 0.54 1", "an unmapped knob's name is dimmed");
assert.strictEqual(widths[widths.length - 1], 108 + 1 * 60 + 6 + 270 + 6, "device shrinks to 2 knobs");
assert.deepStrictEqual(rects["editor_card"], [108 + 60 + 6, 6, 270, 156], "editor follows the grid");
assert.deepStrictEqual(rects["knob_1"], [108 + 8, 8 + 78, 44, 46], "2 knobs: one column, two rows");
m.count(3);
assert.deepStrictEqual(last(8, "id"), [8, "id", 12]);
assert.strictEqual(uiState["knob_15.hidden"], 0);
assert.strictEqual(widths[widths.length - 1], 108 + 8 * 60 + 6 + 270 + 6, "16 knobs: 8 columns");

// ---- clear
m.sel(2);
m.clear(0);
assert.deepStrictEqual(last(8, "id"), [8, "id", 0]);
assert.strictEqual(uiState["slot_name_0"], "\u2014");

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
vm.runInContext("refreshTask", sandbox).run();
var after = JSON.parse(m.getvalueof()).t;
assert.strictEqual(after.length, 2);
assert.strictEqual(after[1][2], "", "path dropped");

// ---- presets: momentary buttons (mouse, MIDI mapping); the current one is orange
var ORANGE = "1 0.66 0.26 1", SURF = "0.188 0.196 0.22 1";
var TEXT = "0.88 0.89 0.91 1", DIM = "0.47 0.49 0.54 1", DARK = "0.082 0.086 0.098 1";
m.setvalueof(JSON.stringify([]));            // old format (targets only, empty): no presets
assert.strictEqual(uiState["preset_0.activetextcolor"], DIM, "empty preset dimmed");
assert.strictEqual(uiState["preset_0.bgcolor"], SURF);
m.setvalueof(saved);
m.knob(0, 10); m.knob(5, 70);
m.pbtn(2, "bang");                            // empty slot, Store off: nothing
assert.strictEqual(uiState["preset_2.bgcolor"], SURF);
m.store(1);
assert.strictEqual(uiState["preset_store"], "1");
m.pbtn(2, "bang");                            // Store on: save into preset 3
assert.strictEqual(uiState["preset_store"], "0", "Store turns off after saving");
assert.strictEqual(uiState["preset_2.bgcolor"], ORANGE, "saved preset is the current one");
assert.strictEqual(uiState["preset_2.activebgcolor"], ORANGE);
assert.strictEqual(uiState["preset_2.activetextcolor"], DARK, "dark text on orange");
assert.deepStrictEqual(lc3.filter(function (o) { return o[0] === "presetstate" && o[1] === 2; }).pop(),
    ["presetstate", 2, 2], "the LC3 script hears which preset is current");

m.knob(0, 90); m.knob(5, 0);
m.store(1); m.pbtn(4, "bang");                // preset 5 = 90 / 0
assert.strictEqual(uiState["preset_2.bgcolor"], SURF, "only one current preset");
assert.strictEqual(uiState["preset_2.activetextcolor"], TEXT, "filled preset not dimmed");
out = [];
m.pbtn(2, "bang");                            // recall preset 3
assert.strictEqual(uiState["knob_0"], "10");
assert.strictEqual(uiState["knob_5"], "70");
assert.deepStrictEqual(last(0), [0, 0.1], "recall drives the targets");
assert.strictEqual(uiState["preset_2.bgcolor"], ORANGE);
m.pbtn(4, "bang");                            // a mapped pad pressed: same path
assert.strictEqual(uiState["knob_0"], "90");
m.pbtn(7, "bang");                            // empty: ignored
assert.strictEqual(uiState["knob_0"], "90");
assert.strictEqual(uiState["preset_4.bgcolor"], ORANGE);

// Shift + a bottom button on the LC3: save straight into that preset
m.knob(0, 55);
m.storepreset(6);
assert.strictEqual(uiState["preset_6.bgcolor"], ORANGE, "stored preset is the current one");
assert.strictEqual(uiState["preset_4.bgcolor"], SURF);
assert.strictEqual(JSON.parse(m.getvalueof()).p[6][0], 55);
m.pbtn(4, "bang");                            // back to preset 5 for what follows

var withPresets = JSON.parse(m.getvalueof());
assert.deepStrictEqual(withPresets.p[2].slice(0, 6), [10, 0, 0, 0, 0, 70]);
assert.strictEqual(withPresets.p[0], null);
assert.strictEqual(withPresets.c, 4, "current preset saved");

// reload: presets and the current one come back; a button press before init does nothing
vm.runInContext("ready = false; pendingState = null; currentPreset = -1; for (var p = 0; p < PRESETS; p++) presets[p] = null;", sandbox);
m.setvalueof(JSON.stringify(withPresets));
m.knob(0, 33);
m.pbtn(2, "bang");
m.bang();
assert.strictEqual(uiState["preset_4.bgcolor"], ORANGE, "current preset restored");
assert.strictEqual(uiState["preset_2.activetextcolor"], TEXT);
assert.ok(Math.abs(last(0)[1] - 0.33) < 1e-9, "knob value from the Set kept at load");

// ---- rename: textedit sends "text <name>"
m.sel(1);
var n0 = notified;
m.rename("text", "Filter", "Sweep");
assert.strictEqual(uiState["sel_1.text"], "Filter Sweep");
assert.strictEqual(uiState["knob_name"], "Filter Sweep");
assert.ok(notified > n0, "a rename is saved with the Set");
assert.deepStrictEqual(JSON.parse(m.getvalueof()).n[1], "Filter Sweep");
m.rename("text", "An", "extremely", "long", "knob", "name", "indeed");
assert.strictEqual(uiState["sel_1.text"].length, 24, "names are cut to 24 characters");
m.rename("text");
assert.strictEqual(uiState["sel_1.text"], "Knob 2", "an empty name resets it");
m.rename("text", "Drive");
vm.runInContext("ready = false; pendingState = null; names[1] = '';", sandbox);
m.setvalueof(JSON.stringify({ t: [], p: [], n: ["", "Drive"] }));
m.bang();
assert.strictEqual(uiState["sel_1.text"], "Drive", "names come back with the Set");

// ---- knob colours: the colour button opens the palette in the card; a swatch sets the colour
m.sel(3);
assert.strictEqual(uiState["color_0.hidden"], 1, "palette closed");
assert.strictEqual(uiState["slot_min_3.hidden"], 0);
m.colorpop();
assert.strictEqual(uiState["color_0.hidden"], 0, "colour button opens it");
assert.strictEqual(uiState["color_15.hidden"], 0);
["knob_name", "hdr_target", "hdr_min", "hdr_max", "slot_map_0", "slot_name_2", "slot_min_3", "slot_max_1", "slot_clear_0"]
    .forEach(function (n) { assert.strictEqual(uiState[n + ".hidden"], 1, n + " hidden under the palette"); });
assert.strictEqual(uiState["color_15.bordercolor"], "0.88 0.89 0.91 1", "current colour (grey) outlined");
m.pickcolor(9);
assert.strictEqual(uiState["color_0.hidden"], 1, "picking closes it");
assert.strictEqual(uiState["slot_min_3.hidden"], 0, "the slots come back");
assert.strictEqual(uiState["knob_name.hidden"], 0);
assert.strictEqual(uiState["color_9.bordercolor"], "0.88 0.89 0.91 1", "picked swatch outlined");
assert.strictEqual(uiState["color_2.bordercolor"], "0 0 0 0");
assert.strictEqual(uiState["color_btn.bgcolor"], uiState["knob_3.activedialcolor"], "button shows the colour");
assert.strictEqual(uiState["edit_title.textcolor"], uiState["knob_3.activedialcolor"], "title in the knob's colour");
m.colorpop(); m.colorpop();
assert.strictEqual(uiState["color_0.hidden"], 1, "the button closes it too");
m.colorpop(); m.sel(2);
assert.strictEqual(uiState["color_0.hidden"], 1, "editing another knob closes it");
m.colorpop(); m.map(0, 1); m.map(0, 0);
assert.strictEqual(uiState["color_0.hidden"], 1, "Map closes it");
m.sel(3);
var cx8 = vm.runInContext("cardX(knobCount)", sandbox);
assert.deepStrictEqual(rects["color_5"], [cx8 + 10 + 5 * 31, 36, 26, 26], "2 rows of 8");
assert.deepStrictEqual(rects["color_13"], [cx8 + 10 + 5 * 31, 36 + 31, 26, 26]);
// nothing the palette leaves visible overlaps it
var cardTop = vm.runInContext("layoutFor(knobCount)", sandbox);
["edit_title", "color_btn"].forEach(function (n) {
    var r = cardTop[n];
    assert.ok(r[1] + r[3] <= 36, n + " above the palette");
});
assert.strictEqual(uiState["knob_3.activedialcolor"], [0x10 / 255, 0xA4 / 255, 0xEE / 255, 1].join(" "));
assert.strictEqual(uiState["bar_3.bgfillcolor"], uiState["knob_3.activedialcolor"], "colour bar under the dial");
assert.strictEqual(uiState["bar_3.bgcolor"], uiState["knob_3.activedialcolor"]);
assert.deepStrictEqual(lc3.filter(function (o) { return o[0] === "knobcolor" && o[1] === 3; }).pop(),
    ["knobcolor", 3, 8, 82, 119], "colour sent to the LC3 in 0-127");
assert.deepStrictEqual(JSON.parse(m.getvalueof()).col.slice(0, 4), [15, 15, 15, 9], "saved with the Set");
m.sel(0);
assert.strictEqual(uiState["color_15.bordercolor"], "0.88 0.89 0.91 1", "knob 1 keeps the default: grey");
var savedColors = m.getvalueof();
vm.runInContext("ready = false; pendingState = null; colors[3] = 0;", sandbox);
m.setvalueof(savedColors);
m.bang();
assert.strictEqual(uiState["knob_3.activedialcolor"], [0x10 / 255, 0xA4 / 255, 0xEE / 255, 1].join(" "), "colours come back");

// ---- Settings: the gear swaps the knobs and the card for the Settings, narrower
assert.strictEqual(uiState["settings_card.hidden"], 1, "Settings hidden at first");
assert.strictEqual(uiState["set_pin0.hidden"], 1);
assert.deepStrictEqual(lc3.filter(function (o) { return o[0] === "settings"; }).pop(), ["settings", 0, 0, 1],
    "the saved settings go to launchcontrol.js");
m.colorpop();
m.gear(1);
assert.strictEqual(widths[widths.length - 1], 108 + 270 + 6 + 330 + 6, "the Settings card and the help card");
["knob_0", "sel_0", "bar_0", "hit_0", "editor_card", "edit_title", "color_btn", "slot_min_0", "knob_name", "color_0"]
    .forEach(function (n) { assert.strictEqual(uiState[n + ".hidden"], 1, n + " hidden in the Settings"); });
["settings_card", "set_title", "set_pin0", "set_pin1", "set_pin_hint", "set_sticky", "set_sticky_hint",
 "help_card", "help_title", "help_key_0", "help_text_0", "help_text_8", "help_version"]
    .forEach(function (n) { assert.strictEqual(uiState[n + ".hidden"], 0, n + " shown"); });
lc3 = []; notified = 0;
m.pin(0, 1);
assert.deepStrictEqual(lc3.pop(), ["pin", 0, 1]);
m.pin(1, 1);
assert.deepStrictEqual(lc3.pop(), ["pin", 1, 1]);
m.stickymode(1);
assert.deepStrictEqual(lc3.pop(), ["sticky", 1]);
assert.strictEqual(notified, 3, "all saved with the Set");
m.setpin(0, 0);                   // another LC3 Mapper became Pin A
assert.strictEqual(uiState.set_pin0, "0");
assert.strictEqual(uiState.set_pin1, "1");
var withSettings = JSON.parse(m.getvalueof());
assert.deepStrictEqual([withSettings.pin, withSettings.st], [[0, 1], 1], "saved with the Set");
m.gear(0);
assert.strictEqual(widths[widths.length - 1], 108 + 8 * 60 + 6 + 270 + 6, "back to the knobs (16 here)");
assert.strictEqual(uiState["knob_0.hidden"], 0);
assert.strictEqual(uiState["knob_15.hidden"], 0);
m.count(2); m.gear(1); m.gear(0);
assert.strictEqual(uiState["knob_8.hidden"], 1, "the knobs out of the count stay hidden");
m.count(3);
assert.strictEqual(uiState["slot_min_0.hidden"], 0);
assert.strictEqual(uiState["color_0.hidden"], 1, "the palette closed");
assert.strictEqual(uiState["settings_card.hidden"], 1);
vm.runInContext("ready = false; pendingState = null; sticky = false;", sandbox);
m.setvalueof(JSON.stringify(withSettings));
lc3 = [];
m.bang();
assert.deepStrictEqual(lc3.filter(function (o) { return o[0] === "settings"; }).pop(), ["settings", 0, 1, 1],
    "settings come back");
vm.runInContext("ready = false; pendingState = null;", sandbox);
m.setvalueof(JSON.stringify({ t: [], m: 1, st: 0 }));   // saved before the pins: Main is Pin A
lc3 = [];
m.bang();
assert.deepStrictEqual(lc3.filter(function (o) { return o[0] === "settings"; }).pop(), ["settings", 1, 0, 0],
    "an old Main LC3 Mapper becomes Pin A");

// ---- a bad saved state is ignored, bad entries are skipped
var before = m.getvalueof();
m.setvalueof("null");
assert.strictEqual(m.getvalueof(), before, "null: nothing changed");
m.setvalueof("not json");
assert.strictEqual(m.getvalueof(), before);
m.setvalueof(JSON.stringify({ t: [null, [99, 0, "", 0, 1], [0, 7, "", 0, 1], [1, 0, "", 0.2, 5], [1, 1, "", "x", 1]], p: [] }));
var junk = JSON.parse(m.getvalueof());
assert.deepStrictEqual(junk.t, [[1, 0, "", 0.2, 1]], "out-of-range entries skipped, range clamped / defaulted");
m.setvalueof(before);

// ---- Reset knob (under the palette) and Reset all knobs (Settings, two clicks)
m.setvalueof(JSON.stringify({ t: [[1, 0, "live_set tracks 0 mixer_device sends 0", 0.2, 0.8],
    [2, 1, "live_set tracks 0 devices 2 parameters 5", 0, 1]], p: [null, [10, 20]], n: ["", "Bass", "Drive"],
    c: 1, col: [0, 3, 4], pin: [0, 0], st: 1 }));
m.sel(1);
m.knob(1, 60);
m.colorpop();
assert.strictEqual(uiState["reset_knob.hidden"], 0, "Reset knob shown with the palette");
out = [];
m.resetknob();
assert.ok(out.some(function (o) { return o.join(" ") === "4 id 0"; }), "its target released");
var st = JSON.parse(m.getvalueof());
assert.deepStrictEqual(st.t, [[2, 1, "live_set tracks 0 devices 2 parameters 5", 0, 1]], "only this knob's targets go");
assert.strictEqual(st.n[1], "", "default name");
assert.strictEqual(st.col[1], 15, "default colour");
assert.strictEqual(st.n[2], "Drive", "the other knobs unchanged");
assert.strictEqual(st.col[2], 4);
assert.strictEqual(uiState["knob_1"], "0", "value 0");
assert.deepStrictEqual(st.p[1], [10, 20], "presets unchanged");
assert.strictEqual(uiState["reset_knob.hidden"], 1, "the palette closes");
// Reset all: the first click arms, the second resets
m.gear(1);
m.resetall();
st = JSON.parse(m.getvalueof());
assert.strictEqual(st.t.length, 1, "first click: nothing reset yet");
assert.ok(vm.runInContext("resetArmed", sandbox), "armed");
m.resetall();
st = JSON.parse(m.getvalueof());
assert.deepStrictEqual(st.t, [], "every target released");
assert.ok(st.p.every(function (x) { return x === null; }), "presets emptied");
assert.ok(st.n.every(function (x) { return x === ""; }) && st.col.every(function (x) { return x === 15; }));
assert.strictEqual(st.c, -1);
assert.ok(!vm.runInContext("resetArmed", sandbox), "disarmed after");
m.resetall();                     // armed again, then the Settings closed: disarmed
m.gear(0);
assert.ok(!vm.runInContext("resetArmed", sandbox), "closing the Settings disarms it");
m.setvalueof(before);

// ---- Push banks: the knobs in use 8 a bank, then the presets; never duplicated
m.count(3);   // 16 knobs
assert.deepStrictEqual(deviceBanks.map(function (b) { return b.name; }), ["Knobs 1-8", "Knobs 9-16", "Presets"]);
assert.deepStrictEqual(deviceBanks[0].params, ["Knob 1", "Knob 2", "Knob 3", "Knob 4", "Knob 5", "Knob 6", "Knob 7", "Knob 8"],
    "in order (Push took them by name: Knob 1, Knob 10 ...)");
assert.strictEqual(deviceBanks[1].params[7], "Knob 16");
assert.strictEqual(deviceBanks[2].params[0], "Preset 1");
m.bang(); m.bang();
assert.strictEqual(deviceBanks.length, 3, "loaded again: not duplicated");
// a stray empty bank Live has beyond what getcount says (seen at load): deleted
var realGetcount = pushBanks;
deviceBanks.push({ name: "Bank 4", params: [] });
var stray = false;
pushBanks = function (msg) {     // the first getcount misses the stray bank
    if (msg[0] === "getcount" && !stray) { stray = true; sandbox.banks("count", deviceBanks.length - 1); return; }
    realGetcount(msg);
};
m.bang();
pushBanks = realGetcount;
assert.deepStrictEqual(deviceBanks.map(function (b) { return b.name; }), ["Knobs 1-8", "Knobs 9-16", "Presets"], "stray bank deleted");
// what Live sees, in the Max window (Push 3 showed only the first 8 knobs)
deviceParams = ["Knob 1", "Knob 2", "Knob 3", "Knob 4", "Knob 5", "Knob 6", "Knob 7", "Knob 8", "Knob 9",
    "Knob 10", "Knob 11", "Knob 12", "Knob 13", "Knob 14", "Knob 15", "Knob 16", "Preset 1", "Preset 2",
    "Preset 3", "Preset 4", "Preset 5", "Preset 6", "Preset 7", "Preset 8"];
posts = [];
vm.runInContext("checkBanks()", sandbox);
assert.strictEqual(posts.length, 0, "the banks made: nothing said");
deviceBanks.push({ name: "Bank 4", params: [] });
vm.runInContext("checkBanks()", sandbox);
deviceBanks.pop();
assert.ok(/Live sees 4 banks: Knobs 1-8 \[Knob 1, .*Knob 8\]; Knobs 9-16 \[Knob 9, .*Knob 16\]; Presets \[Preset 1/.test(posts.join("")),
    posts.join(""));
m.count(1);   // 4 knobs
assert.deepStrictEqual(deviceBanks.map(function (b) { return b.name; }), ["Knobs", "Presets"]);
assert.deepStrictEqual(deviceBanks[0].params, ["Knob 1", "Knob 2", "Knob 3", "Knob 4", "-", "-", "-", "-"]);
m.count(2);

// ---- the layout in mapper.js matches the built device (16 knobs, as saved)
var amxd = fs.readFileSync(path.join(__dirname, "..", "LC3 Mapper.amxd"));
var at = amxd.indexOf("ptch");
var json = amxd.slice(at + 8).toString("utf8");
json = json.slice(0, json.lastIndexOf("}") + 1);
var built = {};
JSON.parse(json).patcher.boxes.forEach(function (b) {
    if (b.box.varname && b.box.presentation_rect) built[b.box.varname] = b.box.presentation_rect;
});
assert.ok(Object.keys(built).length > 40, "presentation rects read from LC3 Mapper.amxd");
// swatch colours in the device = mapper.js PALETTE
var palette = vm.runInContext("PALETTE", sandbox);
JSON.parse(json).patcher.boxes.forEach(function (b) {
    var m2 = /^color_(\d+)$/.exec(b.box.varname || "");
    if (!m2) return;
    var h = palette[Number(m2[1])];
    var want = [0, 2, 4].map(function (i) { return Math.round(parseInt(h.substr(i, 2), 16) / 255 * 1e4) / 1e4; });
    assert.deepStrictEqual(b.box.bgcolor.slice(0, 3), want, "swatch " + m2[1] + " colour");
});
var expected = vm.runInContext("layoutFor(16)", sandbox);
Object.keys(expected).forEach(function (name) {
    if (/^(knob|sel|bar|hit)_(\d+)$/.test(name) && Number(name.split("_")[1]) >= 8) return;  // hidden
    assert.deepStrictEqual(built[name], Array.prototype.slice.call(expected[name]), "layout of " + name);
});

console.log("mapper.js: all tests passed");
