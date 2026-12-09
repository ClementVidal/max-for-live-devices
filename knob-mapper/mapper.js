// Knob Mapper — mapping logic for up to 16 knobs x 4 targets.
//
// Inlet messages (all from the patch):
//   bang                 live.thisdevice: Live API is ready
//   knob k v             knob k (0-15) moved, v in 0..100
//   count i              knob count tab index (0..3 -> 2, 4, 8, 16 knobs)
//   sel k v              "edit" button under knob k clicked
//   map s v              Map button of slot s (0-3) toggled
//   clear s              Clear button of slot s
//   rmin s v / rmax s v  range of slot s, in % (0..100)
//
// Outlets:
//   0: "r value"   r = remote index (k*4+s), value 0..1  -> live.remote~ left inlet
//   1: "r id N"    -> live.remote~ right inlet (N = 0 releases the parameter)
//
// State (targets and ranges) is saved in the Live Set through a [pattr] bound to
// this object (getvalueof / setvalueof), stored as a JSON string.

autowatch = 0;
inlets = 1;
outlets = 2;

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
var selObserver = null;
var thisDeviceId = 0;
var refreshTask = null;
var assignTask = null;
var pendingParamId = 0;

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

function ui(name) {
    var o = this.patcher.getnamed(name);
    return o ? o : null;
}

function uiSet(name, a, b) {
    var o = ui(name);
    if (!o) return;
    if (b === undefined) o.message("set", a);
    else o.message("set", a, b);
}

function idFromArgs(args) {
    // LiveAPI returns references as ["id", N] (possibly preceded by the property name)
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
    var parentId = idFromArgs(api.get("canonical_parent"));
    var parent = apiForId(parentId);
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
    var t = targets[k][s];
    var id = (k < knobCount) ? t.id : 0;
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

function refreshEditor() {
    uiSet("edit_title", "Knob " + (editKnob + 1));
    for (var s = 0; s < SLOTS; s++) {
        var t = targets[editKnob][s];
        uiSet("slot_name_" + s, t.id ? t.label : (listenSlot === s ? "click a parameter..." : "-"));
        uiSet("slot_min_" + s, t.lo * 100);
        uiSet("slot_max_" + s, t.hi * 100);
        uiSet("slot_map_" + s, listenSlot === s ? 1 : 0);
    }
    for (var k = 0; k < MAX_KNOBS; k++) uiSet("sel_" + k, k === editKnob ? 1 : 0);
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
    ready = true;
    thisDeviceId = Number(new LiveAPI("this_device").id);
    selObserver = new LiveAPI(onSelectedParam, "live_set view");
    selObserver.property = "selected_parameter";
    assignTask = new Task(assignPending, this);
    if (pendingState !== null) {
        applyState(pendingState);
        pendingState = null;
    }
    applyAllIds();
    sendAllValues();
    applyVisibility();
    refreshEditor();
    refreshTask = new Task(refreshPaths, this);
    refreshTask.interval = 2000;
    refreshTask.repeat();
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
    if (editKnob >= knobCount) editKnob = 0;
    if (!ready) return;
    applyAllIds();
    sendAllValues();
    applyVisibility();
    refreshEditor();
}

function sel(k, v) {
    if (k < 0 || k >= knobCount) return;
    editKnob = k;
    listenSlot = -1;
    refreshEditor();
}

function map(s, v) {
    if (s < 0 || s >= SLOTS) return;
    listenSlot = v ? s : -1;
    refreshEditor();
}

function clear(s) {
    if (s < 0 || s >= SLOTS) return;
    var t = targets[editKnob][s];
    if (t.id) outlet(1, remoteIndex(editKnob, s), "id", 0);
    t.id = 0; t.path = ""; t.label = "";
    if (listenSlot === s) listenSlot = -1;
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

function onSelectedParam(args) {
    if (listenSlot < 0) return;
    var id = idFromArgs(args);
    if (!id) return;
    // Changing Live state from inside a notification is not allowed: defer.
    pendingParamId = id;
    assignTask.schedule(0);
}

function assignPending() {
    var id = pendingParamId;
    pendingParamId = 0;
    if (listenSlot < 0 || !id) return;
    var api = apiForId(id);
    if (!api) return;
    var s = listenSlot;
    if (isOwnParam(api)) {
        uiSet("slot_name_" + s, "can't map this device");
        return;
    }
    var other = findMapping(id);
    if (other && !(other[0] === editKnob && other[1] === s)) {
        uiSet("slot_name_" + s, "already on knob " + (other[0] + 1));
        return;
    }
    var t = targets[editKnob][s];
    t.id = id;
    t.path = String(api.unquotedpath);
    t.label = describeParam(api);
    listenSlot = -1;
    sendId(editKnob, s);
    sendValue(editKnob, s);
    refreshEditor();
    notifyclients();
}

// Paths change when tracks or devices move; keep them current so the
// saved state reloads onto the right parameters.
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

// ---------------------------------------------------------------- pattr

function getvalueof() {
    var out = [];
    for (var k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++) {
            var t = targets[k][s];
            if (t.path || t.lo !== 0 || t.hi !== 1)
                out.push([k, s, t.path, t.lo, t.hi]);
        }
    return JSON.stringify(out);
}

function setvalueof() {
    var str = arrayfromargs(arguments).join(" ");
    if (!str) return;
    if (ready) {
        applyState(str);
        applyAllIds();
        sendAllValues();
        refreshEditor();
    } else {
        pendingState = str;
    }
}

function applyState(str) {
    var data;
    try { data = JSON.parse(str); } catch (e) { post("knob-mapper: bad saved state\n"); return; }
    for (var k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++) targets[k][s] = emptySlot();
    for (var i = 0; i < data.length; i++) {
        var e = data[i];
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
