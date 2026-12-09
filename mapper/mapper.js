// Mapper — mapping logic for up to 16 knobs x 4 targets.
// Embedded in Mapper.amxd by build.py ([v8 @embed 1]); keep it ES5-compatible.
//
// Inlet messages (all from the patch):
//   bang                 live.thisdevice: Live API ready (also after preset load / device save)
//   knob k v             knob k (0-15) moved, v in 0..100
//   count i              knob count tab index (0..3 -> 2, 4, 8, 16 knobs)
//   sel k v              "edit" button under knob k clicked
//   map s v              Map button of slot s (0-3) toggled
//   clear s              Clear button of slot s
//   rmin s v / rmax s v  range of slot s, in % (0..100)
//   picked id N          live.map: the Live element the user clicked (through deferlow)
//   pbtn p               preset button p (0-7) clicked: recall, or save if Store is on
//   store v              Store button toggled
//   preset n             "Preset" parameter (1-8) changed (automation, MIDI): recall
//
// Outlets:
//   0: "r value"   r = remote index (k*4+s), value 0..1  -> live.remote~ left inlet (@normalized 1)
//   1: "r id N"    -> live.remote~ right inlet (N = 0 releases the parameter)
//   2: 1 / 0       -> live.map: start / stop listening for a click in Live
//
// Presets: 8 snapshots of the 16 knob values. Recalling one sets the knobs, which
// drives their targets.
//
// State (targets, ranges and presets) is saved in the Live Set through a [pattr] bound to this
// object (getvalueof / setvalueof), as a JSON string. Live ids change between sessions,
// so targets are saved by path (unquotedpath) and resolved again on load.

autowatch = 0;
inlets = 1;
outlets = 3;

var MAX_KNOBS = 16;
var SLOTS = 4;
var COUNTS = [2, 4, 8, 16];

var targets = [];   // targets[k][s] = {id, path, label, lo, hi}; lo/hi in 0..1
var knobVals = [];  // 0..1
var knobCount = 8;
var editKnob = 0;
var listenSlot = -1;
var ready = false;
var pendingState = null;
var thisDeviceId = 0;
var refreshTask = null;

var PRESETS = 8;
var presets = [];       // presets[p] = [16 knob values 0..100] or null
var currentPreset = -1;
var storeMode = false;
var presetColor = null; // theme text color of the preset buttons, read at init
for (var p = 0; p < PRESETS; p++) presets[p] = null;

function emptySlot() {
    return { id: 0, path: "", label: "", lo: 0, hi: 1 };
}

for (var k = 0; k < MAX_KNOBS; k++) {
    targets[k] = [];
    knobVals[k] = 0;
    for (var s = 0; s < SLOTS; s++) targets[k][s] = emptySlot();
}

// ---------------------------------------------------------------- helpers

function remoteIndex(k, s) { return k * SLOTS + s; }

// The patcher, taken from `this` when Max calls bang(): helpers called from other
// functions don't rely on what `this` is (legacy js and v8 differ there).
var thePatcher = null;

function ui(name) {
    return thePatcher ? thePatcher.getnamed(name) : null;
}

function uiSet(name, a) {
    var o = ui(name);
    if (o) o.message("set", a);
}

function idFromArgs(args) {
    // Live API references come as ["id", N], possibly preceded by a property name
    for (var i = 0; i < args.length - 1; i++) {
        if (args[i] === "id") return Number(args[i + 1]);
    }
    return 0;
}

function apiForId(id) {
    if (!id) return null;
    var api = new LiveAPI("id " + id);
    if (!api || Number(api.id) === 0) return null;
    return api;
}

function describeParam(api) {
    var pname = String(api.get("name"));
    var parent = apiForId(idFromArgs(api.get("canonical_parent")));
    if (!parent) return pname;
    var owner;
    if (parent.type === "MixerDevice") {
        var track = apiForId(idFromArgs(parent.get("canonical_parent")));
        owner = track ? String(track.get("name")) : "Mixer";
    } else {
        owner = String(parent.get("name"));
    }
    return owner + " > " + pname;
}

function isOwnParam(api) {
    var parentId = idFromArgs(api.get("canonical_parent"));
    return parentId !== 0 && parentId === thisDeviceId;
}

function findMapping(paramId) {
    for (var k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++)
            if (targets[k][s].id === paramId) return [k, s];
    return null;
}

// ---------------------------------------------------------------- output

function sendValue(k, s) {
    var t = targets[k][s];
    if (!t.id || k >= knobCount) return;
    var v = t.lo + (t.hi - t.lo) * knobVals[k];
    outlet(0, remoteIndex(k, s), Math.max(0, Math.min(1, v)));
}

function sendId(k, s) {
    var id = (k < knobCount) ? targets[k][s].id : 0;
    outlet(1, remoteIndex(k, s), "id", id);
}

function applyAllIds() {
    for (var k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++) sendId(k, s);
}

function sendAllValues() {
    for (var k = 0; k < knobCount; k++)
        for (var s = 0; s < SLOTS; s++) sendValue(k, s);
}

function setListening(s) {
    var was = listenSlot;
    listenSlot = s;
    if (was < 0 && s >= 0) outlet(2, 1);
    if (was >= 0 && s < 0) outlet(2, 0);
}

function refreshEditor() {
    uiSet("edit_title", "Knob " + (editKnob + 1) + " targets");
    for (var s = 0; s < SLOTS; s++) {
        var t = targets[editKnob][s];
        uiSet("slot_name_" + s, t.id ? t.label : (listenSlot === s ? "click a parameter in Live..." : "empty: click Map"));
        uiSet("slot_min_" + s, t.lo * 100);
        uiSet("slot_max_" + s, t.hi * 100);
        uiSet("slot_map_" + s, listenSlot === s ? 1 : 0);
    }
    for (var k = 0; k < MAX_KNOBS; k++) {
        uiSet("sel_" + k, k === editKnob ? 1 : 0);
        // "edit 2": the knob controls 2 parameters
        var n = 0;
        for (var j = 0; j < SLOTS; j++) if (targets[k][j].id) n++;
        var o = ui("sel_" + k), label = n ? "edit " + n : "edit";
        if (o) { o.setattr("text", label); o.setattr("texton", label); }
    }
}

function applyVisibility() {
    for (var k = 0; k < MAX_KNOBS; k++) {
        var hide = k >= knobCount ? 1 : 0;
        var d = ui("knob_" + k), b = ui("sel_" + k);
        if (d) d.hidden = hide;
        if (b) b.hidden = hide;
    }
}

// ---------------------------------------------------------------- inlet

function bang() {
    // Called again after every preset load and device save: stay idempotent.
    thePatcher = this.patcher;
    ready = true;
    thisDeviceId = Number(new LiveAPI("this_device").id);
    if (pendingState !== null) {
        applyState(pendingState);
        pendingState = null;
    }
    applyAllIds();
    sendAllValues();
    applyVisibility();
    refreshEditor();
    refreshPresets();
    if (!refreshTask) {
        refreshTask = new Task(refreshPaths, this);
        refreshTask.interval = 2000;
        refreshTask.repeat();
    }
}

function knob(k, v) {
    if (k < 0 || k >= MAX_KNOBS) return;
    knobVals[k] = Math.max(0, Math.min(1, v / 100));
    if (!ready) return;
    for (var s = 0; s < SLOTS; s++) sendValue(k, s);
}

function count(i) {
    var n = COUNTS[Math.max(0, Math.min(COUNTS.length - 1, Math.floor(i)))];
    if (n === knobCount) return;
    knobCount = n;
    if (editKnob >= knobCount) {
        editKnob = 0;
        setListening(-1);
    }
    if (!ready) return;
    applyAllIds();
    sendAllValues();
    applyVisibility();
    refreshEditor();
}

function sel(k) {
    if (k < 0 || k >= knobCount) return;
    editKnob = k;
    setListening(-1);
    refreshEditor();
}

function map(s, v) {
    if (s < 0 || s >= SLOTS) return;
    setListening(v ? s : -1);
    refreshEditor();
}

function clear(s) {
    if (s < 0 || s >= SLOTS) return;
    var t = targets[editKnob][s];
    if (t.id) outlet(1, remoteIndex(editKnob, s), "id", 0);
    t.id = 0; t.path = ""; t.label = "";
    if (listenSlot === s) setListening(-1);
    refreshEditor();
    notifyclients();
}

function rmin(s, v) { setRange(s, "lo", v); }
function rmax(s, v) { setRange(s, "hi", v); }

function setRange(s, which, v) {
    if (s < 0 || s >= SLOTS) return;
    var t = targets[editKnob][s];
    var nv = Math.max(0, Math.min(1, v / 100));
    if (t[which] === nv) return;
    t[which] = nv;
    if (ready) sendValue(editKnob, s);
    notifyclients();
}

// ---------------------------------------------------------------- mapping

function picked() {
    var id = idFromArgs(arrayfromargs(arguments));
    var s = listenSlot;
    if (s < 0 || !id) return;
    // live.map stops listening by itself after a click; restart it if the click is refused
    var api = apiForId(id);
    if (!api || api.type !== "DeviceParameter") {
        refuse(s, "not a parameter, click a knob");
        return;
    }
    if (isOwnParam(api)) {
        refuse(s, "can't map this device");
        return;
    }
    var other = findMapping(id);
    if (other && !(other[0] === editKnob && other[1] === s)) {
        refuse(s, "already on knob " + (other[0] + 1));
        return;
    }
    var t = targets[editKnob][s];
    if (t.id && t.id !== id) outlet(1, remoteIndex(editKnob, s), "id", 0);
    t.id = id;
    t.path = String(api.unquotedpath);
    t.label = describeParam(api);
    listenSlot = -1;  // live.map has already stopped
    sendId(editKnob, s);
    sendValue(editKnob, s);
    refreshEditor();
    notifyclients();
}

function refuse(s, msg) {
    uiSet("slot_name_" + s, msg);
    outlet(2, 1);
}

// Paths change when tracks or devices move; keep them current so the saved state
// reloads onto the right parameters. Runs in a Task (low-priority thread).
function refreshPaths() {
    var changed = false;
    for (var k = 0; k < MAX_KNOBS; k++) {
        for (var s = 0; s < SLOTS; s++) {
            var t = targets[k][s];
            if (!t.id) continue;
            var api = apiForId(t.id);
            if (!api) {               // target was deleted
                t.id = 0; t.path = ""; t.label = "";
                changed = true;
                continue;
            }
            var p = String(api.unquotedpath);
            if (p !== t.path) { t.path = p; t.label = describeParam(api); changed = true; }
        }
    }
    if (changed) {
        refreshEditor();
        notifyclients();
    }
}

// ---------------------------------------------------------------- presets

function pbtn(p) {
    if (p < 0 || p >= PRESETS) return;
    if (storeMode) {
        storePreset(p);
        storeMode = false;
    } else if (presets[p]) {
        recallPreset(p);
    }
    refreshPresets();
}

function store(v) {
    storeMode = !!v;
    refreshPresets();
}

function preset(n) {
    var p = Math.floor(n) - 1;
    // Live restores parameters before the device is ready: just remember the value then.
    if (!ready) { currentPreset = p; return; }
    if (p === currentPreset || p < 0 || p >= PRESETS || !presets[p]) return;
    recallPreset(p);
    refreshPresets();
}

function storePreset(p) {
    presets[p] = [];
    for (var k = 0; k < MAX_KNOBS; k++) presets[p][k] = Math.round(knobVals[k] * 10000) / 100;
    currentPreset = p;
    uiSet("preset_param", p + 1);
    notifyclients();
}

function recallPreset(p) {
    currentPreset = p;
    uiSet("preset_param", p + 1);
    // Sending the value to each dial makes it output, as if turned: Live records the
    // change and the dial's value reaches knob() and the targets.
    for (var k = 0; k < MAX_KNOBS; k++) {
        var d = ui("knob_" + k);
        if (d) d.message("float", presets[p][k]);
    }
}

function refreshPresets() {
    uiSet("preset_store", storeMode ? 1 : 0);
    for (var p = 0; p < PRESETS; p++) {
        var b = ui("preset_" + p);
        if (!b) continue;
        if (presetColor === null) presetColor = b.getattr("activetextcolor");
        var c = presetColor;
        // empty slots are dimmed
        if (c && c.length === 4) b.setattr("activetextcolor", [c[0], c[1], c[2], presets[p] ? c[3] : c[3] * 0.3]);
        b.message("set", p === currentPreset ? 1 : 0);
    }
}

// ---------------------------------------------------------------- pattr

function getvalueof() {
    var out = [];
    for (var k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++) {
            var t = targets[k][s];
            if (t.path || t.lo !== 0 || t.hi !== 1)
                out.push([k, s, t.path, t.lo, t.hi]);
        }
    return JSON.stringify({ t: out, p: presets });
}

function setvalueof() {
    var str = arrayfromargs(arguments).join(" ");
    if (!str) return;
    if (ready) {
        applyAllIdsReleased();
        applyState(str);
        applyAllIds();
        sendAllValues();
        refreshEditor();
        refreshPresets();
    } else {
        pendingState = str;
    }
}

function applyAllIdsReleased() {
    for (var r = 0; r < MAX_KNOBS * SLOTS; r++) outlet(1, r, "id", 0);
}

function applyState(str) {
    var data;
    try { data = JSON.parse(str); } catch (e) { post("Mapper: bad saved state\n"); return; }
    if (data && data.t === undefined) data = { t: data, p: [] };  // format before presets
    for (var p = 0; p < PRESETS; p++) presets[p] = (data.p && data.p[p]) ? data.p[p] : null;
    data = data.t || [];
    for (var k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++) targets[k][s] = emptySlot();
    for (var i = 0; i < data.length; i++) {
        var e = data[i];
        if (e[0] >= MAX_KNOBS || e[1] >= SLOTS) continue;
        var t = targets[e[0]][e[1]];
        t.lo = e[3]; t.hi = e[4];
        if (!e[2]) continue;
        var api = new LiveAPI(e[2]);
        if (!api || Number(api.id) === 0) continue;   // target no longer exists
        t.id = Number(api.id);
        t.path = e[2];
        t.label = describeParam(api);
    }
}
