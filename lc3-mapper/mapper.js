// LC3 Mapper — mapping logic for up to 16 knobs x 4 targets, 8 presets, and the device layout.
// Embedded in LC3 Mapper.amxd by build.py ([v8 @embed 1]); keep it ES5-compatible.
//
// Inlet messages (all from the patch):
//   bang                 live.thisdevice: Live API ready (also after preset load / device save)
//   knob k v             knob k (0-15) moved, v in 0..100
//   count i              knob count tab index (0..3 -> 2, 4, 8, 16 knobs)
//   sel k v              name button (or colour bar) under knob k clicked: edit that knob
//   rename text <name>   name field (textedit, on Enter): rename the knob being edited
//   map s v              Map button of slot s (0-3) toggled
//   clear s              Clear button of slot s
//   rmin s v / rmax s v  range of slot s, in % (0..100)
//   picked id N          live.map: the Live element the user clicked (through deferlow)
//   pbtn p               preset button p (0-7) pressed (mouse, MIDI mapping, automation,
//                        Launch Control button): recall, or save if Store is on
//   store v              Store button toggled
//   ctl k v              launchcontrol.js: an encoder moved, set knob k to v (0..100)
//   lcedit v             launchcontrol.js: the LC3's edit mode on / off (Page Down)
//   editmap s            launchcontrol.js, edit mode: bottom button s+1 (1-4): Map slot s
//                        (again while it waits for a click: stop)
//   editclear s          launchcontrol.js, edit mode: bottom button s+5 (5-8): clear slot s
//   banks count n        live.banks: how many Push banks the device has (see sendBanks)
//   colorpop             colour button clicked: open / close the colour palette
//   pickcolor i          colour swatch i (0-15) clicked: colour of the knob being edited
//   storepreset p        launchcontrol.js: Shift + bottom button p, save the knobs in preset p
//   (sel k also comes from launchcontrol.js: an encoder touched)
//   gear v               ⚙ button: open / close the Settings (in place of the knobs and the card)
//   bankmenu i           Bank menu (0-3): this LC3 Mapper's Launch Control 3 bank (1-4)
//   takelc3 v            LC3 button pressed (v 1): bring the Launch Control 3 here
//   lclink v             launchcontrol.js: this LC3 Mapper has the LC3 (1) or not (0)
//
// Outlets:
//   0: "r value"     r = remote index (k*4+s), value 0..1  -> live.remote~ left inlet (@normalized 1)
//   1: "r id N"      -> live.remote~ right inlet (N = 0 releases the parameter)
//   2: 1 / 0         -> live.map: start / stop listening for a click in Live
//   3: "setwidth W"  -> live.thisdevice: device width follows the knob count
//   4: knobcount / knobname / knobvalue / knobcolor / presetstate / bank / takelc3 /
//      editstate / knobtext / editvalue -> launchcontrol.js
//   5: getcount / delete i / new i name params... -> live.banks (Push banks)
//
// Presets: 8 snapshots of the 16 knob values. Recalling one sets the knobs, which
// drives their targets. The 8 preset buttons are momentary Live parameters, so each can be
// MIDI-mapped to a pad; the current preset is shown by its color, set here.
//
// State (targets, ranges, presets, knob names) is saved in the Live Set through a [pattr]
// bound to this object (getvalueof / setvalueof), as a JSON string. Live ids change between
// sessions, so targets are saved by path (unquotedpath) and resolved again on load.

autowatch = 0;
inlets = 1;
outlets = 6;

var MAX_KNOBS = 16;
var SLOTS = 4;
var COUNTS = [2, 4, 8, 16];
var PRESETS = 8;
var NAME_MAX = 24;

// ---------------------------------------------------------------- theme and layout
// build.py places every object for the default count (8) with the same numbers;
// test/mapper.test.js checks that the two agree.

var THEME = {
    text: [0.88, 0.89, 0.91, 1],
    dim: [0.47, 0.49, 0.54, 1],
    accent: [1.0, 0.66, 0.26, 1],
    bg: [0.082, 0.086, 0.098, 1],
    surf: [0.188, 0.196, 0.22, 1],
    error: [1.0, 0.43, 0.39, 1],
    armed: [0.85, 0.33, 0.3, 1],
    none: [0, 0, 0, 0]
};

// Knob colours: 16 colours of Live's clip palette (hex). They colour the knob's arc in the
// device and its encoder's LED on the Launch Control 3 (RGB, 0-127 a channel there).
// build.py paints the swatches with the same list (test/mapper.test.js checks it).
var PALETTE = [
    "FF3636", "F66C03", "FFA529", "FFF034", "BFFB00", "1AFF2F", "25FFA8", "5CFFE8",
    "8BC5FF", "10A4EE", "5480E4", "886CE4", "D86CE4", "FF39D4", "FF94A6", "AAAAAA"
];
var DEFAULT_COLOR = 15;  // grey
// short names, for the LC3's screen (EDIT KNOB page)
var COLOR_NAMES = ["Red", "Orange", "Amber", "Yellow", "Lime", "Green", "Mint", "Cyan",
                   "Sky", "Blue", "Indigo", "Violet", "Purple", "Magenta", "Pink", "Grey"];

function paletteRGB(i) {
    var h = PALETTE[i];
    return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255,
            parseInt(h.substr(4, 2), 16) / 255, 1];
}

var LAYOUT = {
    gridX: 108, gridY: 8,      // knob grid origin
    cellW: 60, cellH: 78,      // one knob: dial + name button
    dial: [8, 0, 44, 46],      // in a cell
    name: [2, 55, 56, 16],     // in a cell
    bar: [23, 45, 14, 3],      // in a cell: the knob's colour, between dial and name (as on Push)
    hit: [16, 46, 28, 8],      // in a cell: invisible click area on the bar (ubutton): edits the knob
    cardGap: 6, cardW: 270, margin: 6,
    // editor card objects, x relative to the card's left edge
    editor: {
        editor_card: [0, 6, 270, 156],
        edit_title: [10, 12, 150, 14],
        color_btn: [236, 10, 24, 16],   // the knob's colour; opens the colour palette
        name_box: [10, 28, 250, 20],    // the name field's box (a panel: textedit has no
        knob_name: [13, 30, 244, 17],   // vertical centring): the text field inside, 2 px down
        hdr_target: [10, 54, 80, 12],
        hdr_min: [184, 54, 30, 12],
        hdr_max: [216, 54, 30, 12]
    },
    // colour palette: 2 rows of 8 (as the LC3's encoders), x relative to the card. It takes
    // the place of the name field and the slots, hidden meanwhile: nothing overlaps.
    swatchX: 10, swatchY: 36, swatch: 26, swatchPitch: 31, swatchCols: 8,
    resetKnob: [10, 104, 110, 18],   // under the palette, shown with it: resets the knob
    slotY: 70, slotH: 22,
    slot: {                    // per slot row, y relative to the row
        slot_map_: [10, 0, 34, 18],
        slot_name_: [48, 1, 132, 16],
        slot_min_: [184, 0, 30, 18],
        slot_max_: [216, 0, 30, 18],
        slot_clear_: [250, 2, 14, 14]
    },
    // the Settings view: a card where the knobs are (x relative to gridX). Knobs, editor card
    // and palette are hidden meanwhile, the device is narrowed to it.
    settings: {
        settings_card: [0, 6, 270, 156],
        set_title: [10, 12, 250, 14],
        reset_all: [10, 30, 110, 18],        // resets every knob and the presets (2 clicks)
        // help card, right of the Settings card: what each LC3 control does (build.py HELP)
        help_card: [276, 6, 330, 156],
        help_title: [286, 12, 310, 14],
        help_version: [286, 148, 310, 12],     // "LC3 Mapper 1.1, by MAIIRE" (build.py VERSION)
        help_key_0: [286, 30, 98, 12], help_text_0: [384, 30, 216, 12],
        help_key_1: [286, 43, 98, 12], help_text_1: [384, 43, 216, 12],
        help_key_2: [286, 56, 98, 12], help_text_2: [384, 56, 216, 12],
        help_key_3: [286, 69, 98, 12], help_text_3: [384, 69, 216, 12],
        help_key_4: [286, 82, 98, 12], help_text_4: [384, 82, 216, 12],
        help_key_5: [286, 95, 98, 12], help_text_5: [384, 95, 216, 12],
        help_key_6: [286, 108, 98, 12], help_text_6: [384, 108, 216, 12],
        help_key_7: [286, 121, 98, 12], help_text_7: [384, 121, 216, 12],
        help_key_8: [286, 134, 98, 12], help_text_8: [384, 134, 216, 12]
    }
};

function gridCols(n) { return Math.max(1, n / 2); }   // always 2 rows
function cardX(n) { return LAYOUT.gridX + gridCols(n) * LAYOUT.cellW + LAYOUT.cardGap; }
function deviceWidth(n) { return cardX(n) + LAYOUT.cardW + LAYOUT.margin; }
// the Settings card and the help card beside it
function settingsWidth() {
    var h = LAYOUT.settings.help_card;
    return LAYOUT.gridX + h[0] + h[2] + LAYOUT.margin;
}

// Presentation rects of every object that moves, for n knobs: {varname: [x, y, w, h]}
function layoutFor(n) {
    var r = {}, cols = gridCols(n), L = LAYOUT;
    for (var k = 0; k < MAX_KNOBS; k++) {
        var col = k % cols, row = Math.floor(k / cols);
        if (k >= n) { col = 0; row = 0; }   // hidden anyway
        var x = L.gridX + col * L.cellW, y = L.gridY + row * L.cellH;
        r["knob_" + k] = [x + L.dial[0], y + L.dial[1], L.dial[2], L.dial[3]];
        r["sel_" + k] = [x + L.name[0], y + L.name[1], L.name[2], L.name[3]];
        r["bar_" + k] = [x + L.bar[0], y + L.bar[1], L.bar[2], L.bar[3]];
        r["hit_" + k] = [x + L.hit[0], y + L.hit[1], L.hit[2], L.hit[3]];
        r["hov_" + k] = r["sel_" + k];                 // the hover area: over the name
    }
    var cx = cardX(n);
    for (var e in L.editor) {
        var a = L.editor[e];
        r[e] = [cx + a[0], a[1], a[2], a[3]];
    }
    for (var i = 0; i < PALETTE.length; i++) {
        r["color_" + i] = [cx + L.swatchX + (i % L.swatchCols) * L.swatchPitch,
                           L.swatchY + Math.floor(i / L.swatchCols) * L.swatchPitch, L.swatch, L.swatch];
    }
    var rk = L.resetKnob;
    r.reset_knob = [cx + rk[0], rk[1], rk[2], rk[3]];
    for (var s = 0; s < SLOTS; s++) {
        for (var p in L.slot) {
            var b = L.slot[p];
            r[p + s] = [cx + b[0], L.slotY + s * L.slotH + b[1], b[2], b[3]];
        }
    }
    for (var o in L.settings) {
        var q = L.settings[o];
        r[o] = [L.gridX + q[0], q[1], q[2], q[3]];
    }
    return r;
}

// ---------------------------------------------------------------- state

var targets = [];   // targets[k][s] = {id, path, label, lo, hi}; lo/hi in 0..1
var knobVals = [];  // 0..1
var names = [];     // custom knob names ("" = "Knob N")
var colors = [];    // knob colour, index in PALETTE
var knobCount = 16;               // the default (build.py DEFAULT_COUNT); the saved count follows
var editKnob = 0;
var listenSlot = -1;
var ready = false;
var pendingState = null;
var thisDeviceId = 0;
var refreshTask = null;

var presets = [];       // presets[p] = [16 knob values 0..100] or null
var currentPreset = -1;
var storeMode = false;
for (var p = 0; p < PRESETS; p++) presets[p] = null;

// The Settings view (gear): the help card and Reset all
var settingsOpen = false;
// The Launch Control 3 bank (1-4): the Bank menu's, a stored Live parameter (saved by Live)
var lc3Bank = 1;

function emptySlot() {
    return { id: 0, path: "", label: "", lo: 0, hi: 1 };
}

for (var k = 0; k < MAX_KNOBS; k++) {
    targets[k] = [];
    knobVals[k] = 0;
    names[k] = "";
    colors[k] = DEFAULT_COLOR;
    for (var s = 0; s < SLOTS; s++) targets[k][s] = emptySlot();
}

// ---------------------------------------------------------------- helpers

function remoteIndex(k, s) { return k * SLOTS + s; }

function knobName(k) { return names[k] || ("Knob " + (k + 1)); }

function mappedCount(k) {
    var n = 0;
    for (var s = 0; s < SLOTS; s++) if (targets[k][s].id) n++;
    return n;
}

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

function uiAttr(name, attr, value) {
    var o = ui(name);
    if (o) o.setattr(attr, value);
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
    return owner + " › " + pname;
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

// A slot listens with live.map. From the device's Map button, the next click maps it (once).
// From the LC3 (rec), it records: see below.
function setListening(s, rec) {
    var was = listenSlot;
    listenSlot = s;
    recording = s >= 0 && !!rec;
    pending = 0;
    pendingName = "";
    if (was < 0 && s >= 0) outlet(2, 1);
    if (was >= 0 && s < 0) outlet(2, 0);
}

// Recording (LC3 edit mode, a slot button pressed): each parameter clicked in Live becomes the
// slot's candidate, shown on the LC3's screen (live.map listens again after each click); the
// slot's button pressed again maps the last one clicked.
var recording = false;
var pending = 0;          // the candidate's id
var pendingName = "";     // and its name for the LC3: "Feedback (Echo)"

function candidate(id, api) {
    var s = listenSlot;
    if (isOwnParam(api)) { refuse(s, "Can't map the LC3 Mapper itself", "NOT ALLOWED", "LC3 Mapper"); return; }
    var other = findMapping(id);
    if (other && !(other[0] === editKnob && other[1] === s)) {
        refuse(s, "Already on " + knobName(other[0]), "ALREADY USED", "by " + knobName(other[0]));
        return;
    }
    pending = id;
    var label = describeParam(api);
    pendingName = paramFirst(label);
    setSlotText(s, "\u2192 " + label, THEME.accent);
    sendEditState();
    outlet(2, 1);                     // live.map stopped at the click: listen again
}

// The recording slot's button again: the candidate is mapped, the recording ends
function validate() {
    var s = listenSlot, id = pending;
    var api = id ? apiForId(id) : null;
    setListening(-1);
    if (!api || api.type !== "DeviceParameter") {
        refreshEditor();
        sendEditState("NOTHING SET", "Slot " + (s + 1), true);
        return;
    }
    assign(s, id, api);
    sendEditState("SET " + (s + 1), paramFirst(targets[editKnob][s].label), true);
}

// ---------------------------------------------------------------- display

function setSlotText(s, text, color) {
    uiSet("slot_name_" + s, text);
    uiAttr("slot_name_" + s, "textcolor", color);
}

function refreshEditor() {
    sendEditState();
    uiSet("edit_title", "KNOB " + (editKnob + 1));
    uiSet("knob_name", knobName(editKnob));
    refreshSwatches();
    for (var s = 0; s < SLOTS; s++) {
        var t = targets[editKnob][s];
        if (t.id) setSlotText(s, t.label, THEME.text);
        else if (listenSlot === s) setSlotText(s, "Click a parameter in Live…", THEME.accent);
        else setSlotText(s, "—", THEME.dim);
        uiSet("slot_min_" + s, t.lo * 100);
        uiSet("slot_max_" + s, t.hi * 100);
        uiSet("slot_map_" + s, listenSlot === s ? 1 : 0);
        // range and remove only mean something once a target is mapped
        var on = t.id ? 1 : 0;
        uiAttr("slot_min_" + s, "active", on);
        uiAttr("slot_max_" + s, "active", on);
        uiAttr("slot_clear_" + s, "active", on);
    }
    refreshKnobNames();
    markAllTexts();               // only what changed is sent
}

// Colour: a button in the knob's colour opens the palette of 16 colours in the card, in place
// of the name field and the slots (hidden meanwhile: overlapping boxes draw in an order that
// is not the one wanted). The knob's colour has a light border there. The card title takes
// the colour too.
var popOpen = false;

// What the palette covers
function coveredByPalette() {
    var list = ["name_box", "knob_name", "hdr_target", "hdr_min", "hdr_max"];
    for (var s = 0; s < SLOTS; s++)
        for (var p in LAYOUT.slot) list.push(p + s);
    return list;
}

function refreshSwatches() {
    var c = paletteRGB(colors[editKnob]);
    uiAttr("color_btn", "bgcolor", c);
    uiAttr("color_btn", "activebgcolor", c);
    uiAttr("edit_title", "textcolor", c);
    for (var i = 0; i < PALETTE.length; i++)
        uiAttr("color_" + i, "bordercolor", i === colors[editKnob] ? THEME.text : THEME.none);
    applyVisibility();
}

function setHidden(name, hide) {
    var o = ui(name);
    if (o) o.hidden = hide ? 1 : 0;
}

// What is shown: the knobs in use, the editor card (or the palette in it), or the Settings
function applyVisibility() {
    var cell = ["knob_", "sel_", "bar_", "hit_", "hov_"], k, c, i;
    for (k = 0; k < MAX_KNOBS; k++)
        for (c = 0; c < cell.length; c++) setHidden(cell[c] + k, settingsOpen || k >= knobCount);
    for (var e in LAYOUT.editor) setHidden(e, settingsOpen);
    var covered = coveredByPalette();
    for (i = 0; i < covered.length; i++) setHidden(covered[i], settingsOpen || popOpen);
    for (i = 0; i < PALETTE.length; i++) setHidden("color_" + i, settingsOpen || !popOpen);
    setHidden("reset_knob", settingsOpen || !popOpen);
    for (var s in LAYOUT.settings) setHidden(s, !settingsOpen);
}

function closePop() {
    if (!popOpen) return;
    popOpen = false;
    refreshSwatches();
}

function refreshKnobColors() {
    for (var k = 0; k < MAX_KNOBS; k++) {
        var c = paletteRGB(colors[k]);
        uiAttr("knob_" + k, "activedialcolor", c);
        uiAttr("knob_" + k, "dialcolor", c);
        uiAttr("bar_" + k, "bgcolor", c);       // the colour bar under the dial (a panel)
        uiAttr("bar_" + k, "bgfillcolor", c);
        outlet(4, "knobcolor", k, Math.round(c[0] * 127), Math.round(c[1] * 127), Math.round(c[2] * 127));
    }
}

function refreshKnobNames() {
    for (var k = 0; k < MAX_KNOBS; k++) {
        var label = knobName(k);
        uiAttr("sel_" + k, "text", label);
        uiAttr("sel_" + k, "texton", label);
        outlet(4, "knobname", k, label);
        // a knob that controls nothing has a dimmed name
        uiAttr("sel_" + k, "activetextcolor", mappedCount(k) ? THEME.text : THEME.dim);
        uiSet("sel_" + k, k === editKnob ? 1 : 0);
    }
    if (hoverKnob >= 0) showScroll();         // (its label is scrolling: keep it so)
    paramNamesLater();
}

// ---------------------------------------------------------------- the knobs' names in Live
// Each knob is a Live parameter, made as "Knob 1" .. "Knob 16". Live (automation lanes, the
// parameter list, Push) shows it under the knob's name instead: its long and short names are
// set to it once it rests (PARAM_MS). Only the name changes: the parameter stays the same one,
// so its automation, MIDI mappings and Push banks stay with it. A parameter's name must be
// unique in the device: a name already taken (by another knob or one of the device's own
// parameters) gets the knob's number, "Cutoff (3)".
var PARAM_MS = 300;
var PARAM_MAX = 28;
var OWN_PARAMS = ["Knob Count", "Store", "Bank", "Take LC3", "Settings", "Color", "Reset Knob",
                  "Reset All", "Mapping State"];
(function () {
    var i;
    for (i = 1; i <= PRESETS; i++) OWN_PARAMS.push("Preset " + i);
    for (i = 1; i <= MAX_KNOBS; i++) OWN_PARAMS.push("Edit " + i, "Color " + i);
    for (i = 1; i <= SLOTS; i++) OWN_PARAMS.push("Map " + i, "Min " + i, "Max " + i, "Clear " + i);
})();
var paramShown = [];              // per knob: the name Live has now ("" until set)
var paramTask = null;
var paramWarned = false;

// The parameter name of each knob: its name, made unique
function paramNames() {
    var used = {}, out = [], i;
    for (i = 0; i < OWN_PARAMS.length; i++) used[OWN_PARAMS[i].toLowerCase()] = true;
    for (var k = 0; k < MAX_KNOBS; k++) {
        var base = knobName(k).replace(/^\s+|\s+$/g, "").substring(0, PARAM_MAX) || ("Knob " + (k + 1));
        var n = base;
        for (var t = 0; used[n.toLowerCase()] && t < 4; t++) n = base + " (" + (k + 1) + (t ? "." + t : "") + ")";
        used[n.toLowerCase()] = true;
        out.push(n);
    }
    return out;
}

function paramNamesLater() {
    if (!ready) return;
    if (!paramTask) paramTask = new Task(applyParamNames, this);
    paramTask.schedule(PARAM_MS);
}

function applyParamNames() {
    var want = paramNames(), changed = false;
    for (var k = 0; k < MAX_KNOBS; k++) {
        if (want[k] === paramShown[k]) continue;
        var o = ui("knob_" + k);
        if (!o) continue;
        o.message("_parameter_longname", want[k]);
        o.message("_parameter_shortname", want[k]);
        // what the dial says it is now (if Live refused the name, the banks must not use it)
        var now = String([].concat(o.getattr("_parameter_longname")).join(" "));
        if (now !== want[k] && !paramWarned) {
            paramWarned = true;
            post("LC3 Mapper: knob " + (k + 1) + "'s parameter name is '" + now + "', not '" + want[k] + "'\n");
        }
        paramShown[k] = now || ("Knob " + (k + 1));
        changed = true;
    }
    if (changed) sendBanks();                // Push banks name the parameters
}

function paramName(k) { return paramShown[k] || ("Knob " + (k + 1)); }

// ---------------------------------------------------------------- a long name, hovered
// The name under a dial shows about LABEL_FIT characters. Hovering it (an invisible v8ui over
// it, see hover.js: "hov k hover 1/0", "hov k click") scrolls a longer name through it, from
// the start again once it has gone round; leaving it puts the name back.
var LABEL_FIT = 9;
var SCROLL_STEP_MS = 150, SCROLL_PAUSE = 5;   // steps waited at the start
var hoverKnob = -1, scrollAt = 0, scrollWait = 0;
var labelTask = null;

function hov(k, what, v) {
    k = Number(k);
    if (k < 0 || k >= MAX_KNOBS) return;
    if (what === "click") { sel(k); return; }
    if (what !== "hover") return;
    if (Number(v)) {
        if (hoverKnob >= 0 && hoverKnob !== k) endScroll();
        if (knobName(hoverKnob = k).length <= LABEL_FIT) { hoverKnob = -1; return; }
        scrollAt = 0;
        scrollWait = SCROLL_PAUSE;
        if (!labelTask) { labelTask = new Task(scrollStep, this); labelTask.interval = SCROLL_STEP_MS; }
        labelTask.repeat();
    } else if (k === hoverKnob) endScroll();
}

function scrollStep() {
    if (hoverKnob < 0) { if (labelTask) labelTask.cancel(); return; }
    if (scrollWait > 0) { scrollWait--; return; }
    var name = knobName(hoverKnob), loop = name.length + 3;
    scrollAt = (scrollAt + 1) % loop;
    if (scrollAt === 0) scrollWait = SCROLL_PAUSE;
    showScroll();
}

function showScroll() {
    var name = knobName(hoverKnob);
    var text = (name + "   " + name).substring(scrollAt, scrollAt + LABEL_FIT);
    uiAttr("sel_" + hoverKnob, "text", text);
    uiAttr("sel_" + hoverKnob, "texton", text);
}

function endScroll() {
    if (labelTask) labelTask.cancel();
    var k = hoverKnob;
    hoverKnob = -1;
    if (k < 0) return;
    uiAttr("sel_" + k, "text", knobName(k));
    uiAttr("sel_" + k, "texton", knobName(k));
}

function applyLayout() {
    var r = layoutFor(knobCount);
    for (var name in r) {
        var o = ui(name);
        if (o) o.setboxattr("presentation_rect", r[name]);
    }
    applyVisibility();
    // Live does not save the width set this way: sent again at every init.
    outlet(3, "setwidth", settingsOpen ? settingsWidth() : deviceWidth(knobCount));
}

function refreshPresets() {
    uiSet("preset_store", storeMode ? 1 : 0);
    for (var p = 0; p < PRESETS; p++) {
        // the current preset is orange, empty ones are dimmed
        var cur = p === currentPreset;
        uiAttr("preset_" + p, "bgcolor", cur ? THEME.accent : THEME.surf);
        uiAttr("preset_" + p, "activebgcolor", cur ? THEME.accent : THEME.surf);
        uiAttr("preset_" + p, "activetextcolor", cur ? THEME.bg : presets[p] ? THEME.text : THEME.dim);
        outlet(4, "presetstate", p, cur ? 2 : presets[p] ? 1 : 0);
    }
}

function sendBank() {
    outlet(4, "bank", lc3Bank);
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
    applyLayout();
    refreshEditor();
    refreshPresets();
    refreshKnobColors();
    sendLaunchControl();
    sendBank();
    sendBanks();
    if (!refreshTask) {
        refreshTask = new Task(refreshPathsStep, this);
        refreshTask.interval = PATH_TICK_MS;
        refreshTask.repeat();
    }
    if (!tracksWatch.length) {
        // tracks or return tracks added, deleted or moved: the paths change now
        var props = ["tracks", "return_tracks"];
        for (var w = 0; w < props.length; w++) {
            var o = new LiveAPI(tracksChanged, "live_set");
            o.property = props[w];
            tracksWatch.push(o);
        }
    }
}

function knob(k, v) {
    if (k < 0 || k >= MAX_KNOBS) return;
    knobVals[k] = Math.max(0, Math.min(1, v / 100));
    if (!ready) return;
    for (var s = 0; s < SLOTS; s++) sendValue(k, s);
    outlet(4, "knobvalue", k, knobVals[k] * 100);
    markText(k);
}

// ---------------------------------------------------------------- the value as Live shows it
// A knob with one target: the LC3 shows the target's value as Live writes it ("1.20 kHz",
// "-6.0 dB") in place of the knob's %. Only while this LC3 Mapper has the LC3, at most every
// TEXT_MS, from a Task (the Live API is not for the high-priority thread: automation moves the
// dials there), and only when the target or its value changed.
var TEXT_MS = 40;
var lcLinked = false;
var textDirty = [];
var textKey = [];         // what each knob's text was made from
var textTask = null;
var textQueued = false;
var textAt = 0;           // the last flush
var paramInfo = {};       // id -> {api, min, max, q}: read once

function lclink(v) {
    lcLinked = !!Number(v);
    textKey = [];
    rangeKey = [];
    if (lcLinked) markAllTexts();
}

function markAllTexts() { for (var k = 0; k < MAX_KNOBS; k++) markText(k); }

function markText(k) {
    if (!lcLinked || !ready) return;
    textDirty[k] = true;
    queueTexts();
}

// The EDIT KNOB page shows each slot's min and max as Live writes them: "editvalue s which
// <text>" (which 0 min, 1 max; no text: none, the LC3 shows the %), sent with the knob texts
var rangeDirty = false;
var rangeKey = [];        // [s * 2 + which]: what was sent

function markRanges() {
    if (!lcLinked || !ready || !lcKnobPage) return;
    rangeDirty = true;
    queueTexts();
}

function flushRanges() {
    rangeDirty = false;
    if (!lcKnobPage) return;
    for (var s = 0; s < SLOTS; s++) {
        var t = targets[editKnob][s];
        for (var w = 0; w < 2; w++) {
            var n = w ? t.hi : t.lo, key = t.id ? t.id + " " + n : "";
            if (key === rangeKey[s * 2 + w]) continue;
            rangeKey[s * 2 + w] = key;
            var text = t.id ? valueString(t.id, n) : "";
            if (text) outlet(4, "editvalue", s, w, text);
            else outlet(4, "editvalue", s, w);
        }
    }
}

function queueTexts() {
    if (textQueued) return;
    textQueued = true;
    if (!textTask) textTask = new Task(flushTexts, this);
    textTask.schedule(Math.max(0, textAt + TEXT_MS - Date.now()));
}

function flushTexts() {
    textQueued = false;
    if (!lcLinked) { textDirty = []; rangeDirty = false; return; }   // unlinked meanwhile
    textAt = Date.now();
    if (rangeDirty) flushRanges();
    for (var k = 0; k < MAX_KNOBS; k++) {
        if (!textDirty[k]) continue;
        textDirty[k] = false;
        var t = singleTarget(k);
        var n = t ? Math.max(0, Math.min(1, t.lo + (t.hi - t.lo) * knobVals[k])) : 0;
        var key = t ? t.id + " " + n : "";
        if (key === textKey[k]) continue;
        textKey[k] = key;
        var text = t ? valueString(t.id, n) : "";
        if (text) outlet(4, "knobtext", k, text);
        else outlet(4, "knobtext", k);
    }
}

function singleTarget(k) {
    var one = null;
    for (var s = 0; s < SLOTS; s++) {
        if (!targets[k][s].id) continue;
        if (one) return null;
        one = targets[k][s];
    }
    return one;
}

function firstOf(v) { return (v && typeof v === "object" && v.length !== undefined) ? v[0] : v; }

// The parameter's value at n (0..1 of its range, what live.remote~ sets) as Live writes it
function valueString(id, n) {
    try {
        var p = paramInfo[id];
        if (!p) {
            var api = apiForId(id);
            if (!api) return "";
            p = paramInfo[id] = { api: api, min: Number(firstOf(api.get("min"))),
                                  max: Number(firstOf(api.get("max"))),
                                  q: Number(firstOf(api.get("is_quantized"))) === 1 };
        }
        var v = p.min + (p.max - p.min) * n;
        if (p.q) v = Math.round(v);
        var r = p.api.call("str_for_value", v);
        if (r && typeof r === "object" && r.length !== undefined) r = Array.prototype.slice.call(r).join(" ");
        r = String(r === undefined || r === null ? "" : r).replace(/^str_for_value\s*/, "").replace(/^"|"$/g, "");
        return r;
    } catch (e) {
        delete paramInfo[id];
        return "";
    }
}

// An encoder of the Launch Control moved: turn the dial, which outputs into knob().
function ctl(k, v) {
    if (!ready || k < 0 || k >= knobCount) return;
    var d = ui("knob_" + k);
    if (d) d.message("float", Math.max(0, Math.min(100, v)));
}

function sendLaunchControl() {
    outlet(4, "knobcount", knobCount);
    for (var k = 0; k < MAX_KNOBS; k++) {
        outlet(4, "knobname", k, knobName(k));
        outlet(4, "knobvalue", k, knobVals[k] * 100);
    }
}

// ---------------------------------------------------------------- Push banks
// Push shows a device's parameters 8 at a time. Without banks it took them in name order
// (Knob 1, Knob 10 ... Knob 16: knobs 2-9 out of reach). Banks of the knobs in use, 8 a
// bank, then the presets. live.banks saves them with the device: delete what is there
// (getcount answers "banks count n" at once), then make them again: no duplicates when the
// device is loaded again, and they follow the knob count.
function sendBanks() {
    banksMade = -1;
    outlet(5, "getcount");
}

// banksMade: -1 while making them, then how many were made. At load, Live had one more
// empty bank than getcount said (seen in Live: "Bank 4", empty): asked again after making
// them, whatever is past them is deleted.
var banksMade = -1;

function banks(what, n) {
    if (what !== "count") return;
    var i;
    if (banksMade >= 0) {
        for (i = Number(n) - 1; i >= banksMade; i--) outlet(5, "delete", i);
        return;
    }
    for (i = Number(n) - 1; i >= 0; i--) outlet(5, "delete", i);
    var b = 0;
    for (var first = 0; first < knobCount; first += 8) {
        var last = Math.min(knobCount, first + 8);
        var params = [];
        for (var k = first; k < first + 8; k++) params.push(k < last ? paramName(k) : "-");
        var name = knobCount <= 8 ? "Knobs" : "Knobs " + (first + 1) + "-" + last;
        outlet.apply(this, [5, "new", b++, name].concat(params));
    }
    var presetsBank = [];
    for (var p = 0; p < PRESETS; p++) presetsBank.push("Preset " + (p + 1));
    outlet.apply(this, [5, "new", b, "Presets"].concat(presetsBank));
    banksMade = b + 1;
    outlet(5, "getcount");                   // anything past them: deleted
    if (!bankCheckTask) bankCheckTask = new Task(checkBanks, this);
    bankCheckTask.schedule(500);
}

// The banks as Live sees them (what Push shows), written in the Max window only when they
// are not the ones made above (checked in Live: they are)
var bankCheckTask = null;

function checkBanks() {
    try {
        var dev = new LiveAPI("this_device");
        if (!dev || Number(dev.id) === 0) return;
        var ids = [], p = [].concat(dev.get("parameters"));
        for (var i = 0; i < p.length - 1; i++) if (p[i] === "id") ids.push(Number(p[i + 1]));
        var n = Number([].concat(dev.call("get_bank_count"))[0]), parts = [];
        for (var b = 0; b < n; b++) {
            var name = [].concat(dev.call("get_bank_name", b)).join(" ");
            var idx = [].concat(dev.call("get_bank_parameters", b)), names = [];
            for (var j = 0; j < idx.length; j++) {
                var at = Number(idx[j]);
                names.push(at < 0 || !ids[at] ? "-" : String(new LiveAPI("id " + ids[at]).get("name")));
            }
            parts.push(name + " [" + names.join(", ") + "]");
        }
        if (n !== banksMade) post("LC3 Mapper Push: Live sees " + n + " banks: " + parts.join("; ") + "\n");
    } catch (e) {
        post("LC3 Mapper Push: could not read the banks: " + e + "\n");
    }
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
    applyLayout();
    refreshEditor();
    outlet(4, "knobcount", knobCount);
    sendBanks();
}

function gear(v) {
    settingsOpen = !!v;
    if (resetArmed) { if (resetTask) resetTask.cancel(); disarmReset(); }
    popOpen = false;
    setListening(-1);
    applyLayout();
    refreshEditor();
}

// The Bank menu (0-3): the LC3 Mapper's bank 1-4 (launchcontrol.js moves the LC3 along if it
// is here). Live stores the menu's value: it comes again at load.
function bankmenu(i) {
    lc3Bank = Math.max(1, Math.min(4, Math.floor(Number(i)) + 1));
    sendBank();
}

// The LC3 button: bring the Launch Control 3 here
function takelc3(v) {
    if (v !== undefined && !Number(v)) return;     // (released)
    outlet(4, "takelc3");
}

function sel(k) {
    if (k < 0 || k >= knobCount) return;
    editKnob = k;
    setListening(-1);
    popOpen = false;
    refreshEditor();
}

function rename() {
    // textedit sends "text <contents>": drop the word "text"
    var args = arrayfromargs(arguments);
    if (args[0] === "text") args.shift();
    var name = args.join(" ").replace(/^\s+|\s+$/g, "").substring(0, NAME_MAX);
    if (name === knobName(editKnob)) return;
    names[editKnob] = (name === "Knob " + (editKnob + 1)) ? "" : name;
    refreshEditor();
    notifyclients();
}

function colorpop() {
    popOpen = !popOpen;
    refreshSwatches();
}

function pickcolor(i) {
    if (i < 0 || i >= PALETTE.length) return;
    popOpen = false;
    if (i === colors[editKnob]) { refreshSwatches(); return; }
    colors[editKnob] = i;
    refreshEditor();
    refreshKnobColors();
    notifyclients();
}

// ---------------------------------------------------------------- reset

// Knob k as new: targets released (ranges back to full), value 0, default name and colour.
// Presets keep their values.
function resetKnobState(k) {
    for (var s = 0; s < SLOTS; s++) {
        if (targets[k][s].id) outlet(1, remoteIndex(k, s), "id", 0);
        targets[k][s] = emptySlot();
    }
    names[k] = "";
    colors[k] = DEFAULT_COLOR;
    var d = ui("knob_" + k);
    if (d) d.message("float", 0);           // the dial outputs: Live records it, knob() follows
    else knobVals[k] = 0;
}

// Reset knob (under the palette): the knob being edited
function resetknob() {
    if (!ready) return;
    setListening(-1);
    popOpen = false;
    resetKnobState(editKnob);
    refreshEditor();
    refreshKnobColors();
    notifyclients();
}

// Reset all knobs (Settings): two clicks, the first arms it for a few seconds
var RESET_ARM_MS = 3000;
var resetArmed = false;
var resetTask = null;

function showResetAll() {
    var text = resetArmed ? "Click again: reset" : "Reset all knobs";
    uiAttr("reset_all", "text", text);
    uiAttr("reset_all", "texton", text);
    uiAttr("reset_all", "bgcolor", resetArmed ? THEME.armed : THEME.surf);
    uiAttr("reset_all", "activebgcolor", resetArmed ? THEME.armed : THEME.surf);
}

function disarmReset() {
    resetArmed = false;
    showResetAll();
}

function resetall() {
    if (!ready) return;
    if (!resetTask) resetTask = new Task(disarmReset, this);
    if (!resetArmed) {
        resetArmed = true;
        showResetAll();
        resetTask.schedule(RESET_ARM_MS);
        return;
    }
    resetTask.cancel();
    disarmReset();
    setListening(-1);
    popOpen = false;
    for (var k = 0; k < MAX_KNOBS; k++) resetKnobState(k);
    for (var p = 0; p < PRESETS; p++) presets[p] = null;
    currentPreset = -1;
    storeMode = false;
    editKnob = 0;
    refreshEditor();
    refreshKnobColors();
    refreshPresets();
    notifyclients();
    post("LC3 Mapper: all knobs reset\n");
}

// ---------------------------------------------------------------- LC3 edit mode
// Page Down on the Launch Control 3: touch an encoder (sel k), bottom buttons 1-4 record the
// knob's slots (click a parameter in Live, shown on the LC3; the button again maps it), 5-8
// clear them.
// launchcontrol.js shows it on the LC3:
// "editstate k listen m0 m1 m2 m3 [<status> | <detail> [| !]]" (listen: the slot recording,
// -1 none; m: slot mapped 1 / 0; status: a few words for the screen's big line, "SLOT 2 ?";
// detail: the line above, 16 characters if it can, scrolled there when longer (a parameter's
// name); "!": what just happened ("SET 2"), shown for a moment, then the state before it.
// No status: nothing going on, the screen says what the buttons do.
var lcEditing = false;
var lcKnobPage = false;

function sendEditState(status, detail, moment) {
    if (!lcEditing) return;
    var out = ["editstate", editKnob, listenSlot];
    for (var s = 0; s < SLOTS; s++) out.push(targets[editKnob][s].id ? 1 : 0);
    if (!status && listenSlot >= 0) {
        if (recording && pending) {
            status = "PRESS " + (listenSlot + 1) + " = OK";
            detail = pendingName;
        } else {
            status = "SLOT " + (listenSlot + 1) + " ?";
            detail = "Click in Live";
        }
    }
    if (status) out.push(status, "|", detail || "-");
    if (status && moment) out.push("|", "!");
    outlet.apply(this, [4].concat(out));
    // the EDIT KNOB page: each slot's range and parameter, the knob's colour
    for (s = 0; s < SLOTS; s++) {
        var t = targets[editKnob][s];
        outlet(4, "editslot", s, Math.round(t.lo * 100), Math.round(t.hi * 100), t.id ? t.label : "-");
    }
    outlet(4, "editcolor", colors[editKnob], COLOR_NAMES[colors[editKnob]]);
    markRanges();
}

// lcedit 1: EDIT MAP page, 2: EDIT KNOB page (ranges and colour from the LC3's encoders), 0: off
function lcedit(v) {
    lcEditing = !!v;
    lcKnobPage = Number(v) === 2;
    if (!lcEditing || v === 2) { setListening(-1); refreshEditor(); if (!lcEditing) return; }
    if (settingsOpen) {           // the editor card is what edit mode shows in the device
        uiSet("gear", 0);
        gear(0);
    }
    closePop();
    sendEditState();
}

// EDIT KNOB page, from the LC3's encoders: a slot's min (which 0) or max (1) in %, the colour,
// a slot's range back to 0-100 %, the previous / next knob. The LC3 shows the values itself:
// nothing is sent back for a range (its encoder is already there).
function editrange(s, which, v) {
    if (s < 0 || s >= SLOTS || !targets[editKnob][s].id) return;
    v = Math.max(0, Math.min(100, Math.round(v)));
    setRange(s, which ? "hi" : "lo", v);
    uiSet(which ? "slot_max_" + s : "slot_min_" + s, v);
}

function editcolor(i) {
    if (i < 0 || i >= PALETTE.length || i === colors[editKnob]) return;
    pickcolor(i);
}

function editresetrange(s) {
    if (s < 0 || s >= SLOTS) return;
    var t = targets[editKnob][s];
    if (!t.id || (t.lo === 0 && t.hi === 1)) return;
    t.lo = 0; t.hi = 1;
    if (ready) sendValue(editKnob, s);
    refreshEditor();
    notifyclients();
}

function editstep(dir) {
    if (!knobCount) return;
    sel((editKnob + (dir > 0 ? 1 : -1) + knobCount) % knobCount);
}

// A slot button: records that slot (see candidate); pressed again, the last parameter clicked
// is mapped
function editmap(s) {
    if (s < 0 || s >= SLOTS) return;
    popOpen = false;
    if (listenSlot === s && recording) { validate(); return; }
    setListening(s, true);
    refreshEditor();
}

function editclear(s) {
    if (s < 0 || s >= SLOTS) return;
    if (!targets[editKnob][s].id && listenSlot !== s) return;
    var label = targets[editKnob][s].label;
    clear(s);
    sendEditState("CLEARED " + (s + 1), label ? paramFirst(label) : "Slot " + (s + 1), true);
}

function map(s, v) {
    if (s < 0 || s >= SLOTS) return;
    popOpen = false;
    setListening(v ? s : -1);
    refreshEditor();
}

function clear(s) {
    if (s < 0 || s >= SLOTS) return;
    var t = targets[editKnob][s];
    if (!t.id && listenSlot !== s) return;   // inactive button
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
    markText(editKnob);
    markRanges();
    notifyLater();
}

// A range dragged (a number box, an LC3 encoder) changes many times a second: the saved state
// (pattr: getvalueof, the whole mapping as JSON) is told once it rests
var notifyTask = null;
function notifyLater() {
    if (!notifyTask) notifyTask = new Task(function () { notifyclients(); }, this);
    notifyTask.schedule(300);
}

// ---------------------------------------------------------------- mapping

function picked() {
    var id = idFromArgs(arrayfromargs(arguments));
    var s = listenSlot;
    if (s < 0 || !id) return;
    // live.map stops listening by itself after a click; restart it if the click is refused
    var api = apiForId(id);
    if (!api || api.type !== "DeviceParameter") {
        refuse(s, "Not a parameter: click a knob or slider", "NOT A PARAM", "Click a knob");
        return;
    }
    if (recording) { candidate(id, api); return; }
    if (isOwnParam(api)) {
        refuse(s, "Can't map the LC3 Mapper itself", "NOT ALLOWED", "LC3 Mapper");
        return;
    }
    var other = findMapping(id);
    if (other && !(other[0] === editKnob && other[1] === s)) {
        refuse(s, "Already on " + knobName(other[0]), "ALREADY USED", "by " + knobName(other[0]));
        return;
    }
    listenSlot = -1;  // live.map has already stopped
    assign(s, id, api);
    sendEditState("SET " + (s + 1), paramFirst(targets[editKnob][s].label), true);
}

// The edited knob's slot s now drives this parameter
function assign(s, id, api) {
    var t = targets[editKnob][s];
    var first = !mappedCount(editKnob);
    if (t.id && t.id !== id) outlet(1, remoteIndex(editKnob, s), "id", 0);
    t.id = id;
    t.path = String(api.unquotedpath);
    t.label = describeParam(api);
    // a knob with its default name takes its first target's: "Feedback (Echo)"
    if (first && !names[editKnob]) names[editKnob] = autoName(t.label);
    sendId(editKnob, s);
    sendValue(editKnob, s);
    refreshEditor();
    notifyclients();
}

// "Echo › Feedback" -> "Feedback (Echo)": the parameter first, what tells knobs apart
function autoName(label) { return paramFirst(label).substring(0, NAME_MAX); }

function paramFirst(label) {
    var at = label.lastIndexOf(" \u203a ");
    return at < 0 ? label : label.substring(at + 3) + " (" + label.substring(0, at) + ")";
}

function refuse(s, msg, status, detail) {
    setSlotText(s, msg, THEME.error);
    sendEditState(status, detail, true);
    outlet(2, 1);                    // live.map stopped at the click: listen again
}

// Paths change when tracks or devices move; keep them current so the saved state
// reloads onto the right parameters. Runs in a Task (low-priority thread).
// A rolling check: PATH_STEP slots a tick (each mapped one costs a LiveAPI), all 64 in
// PATH_CYCLE_MS; every slot at once when tracks are added, deleted or moved (tracksChanged).
// Was: every mapped slot every 2 s (up to 32 LiveAPI a second for each LC3 Mapper).
var PATH_TICK_MS = 1000, PATH_STEP = 8;     // 64 slots in 8 s
var pathCursor = 0;
var tracksWatch = [];
var tracksSeen = 0;
var fullRefreshTask = null;

function refreshPathsStep() { refreshPaths(PATH_STEP); }

function refreshPaths(count) {
    var changed = false, total = MAX_KNOBS * SLOTS;
    var n = count ? Math.min(count, total) : total;
    for (var i = 0; i < n; i++) {
        var r = count ? pathCursor : i;
        if (count) pathCursor = (pathCursor + 1) % total;
        var k = Math.floor(r / SLOTS), s = r % SLOTS;
        var t = targets[k][s];
        if (!t.id) continue;
        var api = apiForId(t.id);
        if (!api) {                   // target was deleted
            t.id = 0; t.path = ""; t.label = "";
            changed = true;
            continue;
        }
        var p = String(api.unquotedpath);
        if (p !== t.path) { t.path = p; t.label = describeParam(api); changed = true; }
    }
    if (changed) {
        refreshEditor();
        notifyclients();
    }
}

// The first report of each observer (when made) is not a change
function tracksChanged() {
    if (tracksSeen < tracksWatch.length) { tracksSeen++; return; }
    if (!fullRefreshTask) fullRefreshTask = new Task(function () { refreshPaths(0); }, this);
    fullRefreshTask.schedule(250);        // a burst of changes: one check
}

// ---------------------------------------------------------------- presets

function pbtn(p) {
    if (!ready || p < 0 || p >= PRESETS) return;
    if (storeMode) {
        storePreset(p);
        storeMode = false;
    } else if (presets[p]) {
        recallPreset(p);
    }
    refreshPresets();
}

// Shift + a bottom button on the Launch Control: save the knobs in preset p.
function storepreset(p) {
    if (!ready || p < 0 || p >= PRESETS) return;
    storePreset(p);
    storeMode = false;
    refreshPresets();
}

function store(v) {
    storeMode = !!v;
    refreshPresets();
}

function storePreset(p) {
    presets[p] = [];
    for (var k = 0; k < MAX_KNOBS; k++) presets[p][k] = Math.round(knobVals[k] * 10000) / 100;
    currentPreset = p;
    notifyclients();
}

function recallPreset(p) {
    currentPreset = p;
    notifyclients();
    // Sending the value to each dial makes it output, as if turned: Live records the
    // change and the dial's value reaches knob() and the targets.
    for (var k = 0; k < MAX_KNOBS; k++) {
        var d = ui("knob_" + k);
        if (d) d.message("float", presets[p][k]);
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
    return JSON.stringify({ t: out, p: presets, n: names, c: currentPreset, col: colors });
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
        refreshKnobColors();
    } else {
        pendingState = str;
    }
}

function applyAllIdsReleased() {
    for (var r = 0; r < MAX_KNOBS * SLOTS; r++) outlet(1, r, "id", 0);
}

// A saved range value: a number in 0..1, or the default
function unit(v, def) { return typeof v === "number" && v === v ? Math.max(0, Math.min(1, v)) : def; }

function applyState(str) {
    var data;
    try { data = JSON.parse(str); } catch (e) { data = null; }
    if (!data || typeof data !== "object") { post("LC3 Mapper: bad saved state\n"); return; }
    if (data.t === undefined) data = { t: data, p: [] };          // format before presets (a list)
    for (var p = 0; p < PRESETS; p++) presets[p] = (data.p && data.p[p]) ? data.p[p] : null;
    for (var k = 0; k < MAX_KNOBS; k++) names[k] = (data.n && data.n[k]) ? String(data.n[k]) : "";
    currentPreset = (typeof data.c === "number" && data.c < PRESETS) ? data.c : -1;
    for (k = 0; k < MAX_KNOBS; k++) {
        var ci = data.col ? data.col[k] : undefined;
        colors[k] = (typeof ci === "number" && ci >= 0 && ci < PALETTE.length) ? ci : DEFAULT_COLOR;
    }
    data = data.t || [];
    for (k = 0; k < MAX_KNOBS; k++)
        for (var s = 0; s < SLOTS; s++) targets[k][s] = emptySlot();
    for (var i = 0; i < data.length; i++) {
        var e = data[i];
        if (!e || !(e[0] >= 0 && e[0] < MAX_KNOBS) || !(e[1] >= 0 && e[1] < SLOTS)) continue;
        var t = targets[e[0]][e[1]];
        t.lo = unit(e[3], 0); t.hi = unit(e[4], 1);
        if (!e[2]) continue;
        var api = new LiveAPI(e[2]);
        if (!api || Number(api.id) === 0) continue;   // target no longer exists
        t.id = Number(api.id);
        t.path = e[2];
        t.label = describeParam(api);
    }
}
