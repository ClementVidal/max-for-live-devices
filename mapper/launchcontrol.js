// Mapper — Novation Launch Control 3 auto-mapping (no Novation script).
// Embedded in Mapper.amxd by build.py ([v8 @embed 1]); keep it ES5-compatible.
//
// Setup in Live: Settings > Link, Tempo & MIDI > Control Surface "MaxForLive", Input and
// Output: the Launch Control 3's DAW port. This device then talks to the LC3 itself through
// that surface (Live Object Model, ControlSurface): it registers the 16 encoders, puts the
// LC3 in DAW mode, and while the selected track holds this Mapper, the encoders drive the
// knobs and the LC3 screen shows each knob's name and value.
//
// Inlet messages:
//   bang              live.thisdevice: Live API ready
//   knobcount n         knob count (2, 4, 8, 16)            (from mapper.js)
//   knobname k <words>  knob k's name                       (from mapper.js)
//   knobvalue k v       knob k's value, 0..100              (from mapper.js)
//   knobcolor k r g b   knob k's colour, 0..127 a channel   (from mapper.js)
//   presetstate p s     preset p (0-7): 0 empty, 1 filled, 2 current (from mapper.js)
// Outlet 0 -> mapper.js (through deferlow):
//   "ctl k v"   an encoder moved, set knob k to v (0..100)
//   "pbtn p"    one of the 8 bottom buttons pressed: preset p
//
// LC3 MIDI (programmer's reference guide v1.1, DAW mode):
//   DAW mode on/off: note 12 on channel 16 (9Fh 0Ch 7Fh / 00h)
//   encoders: CC 13-28 on channel 16, absolute; row 1 = 13-20, row 2 = 21-28. Sending the
//   same CC back sets the encoder's position (no jump when it is turned next).
//   the 8 buttons under the encoders: CC 37-44 on channel 1 (127 pressed, 0 released).
//   screen: SysEx F0 00 20 29 02 16, then 04 <target> <config> (configure a display) and
//   06 <target> <field> <text> (set a text field). Encoder displays use target = their CC.
//   LED colour: SysEx ... 01 53 <CC> <R> <G> <B> (0-127 each). Encoders take their knob's colour.
//   feature controls, CC on channel 7: 1Eh = surface mode (02h DAW Control),
//   45h / 48h = row 1 / row 2 relative output (00h: off, absolute).

autowatch = 0;
inlets = 1;
outlets = 1;

var MAX_KNOBS = 16;
var ENC_CC = 13;                 // first encoder CC
var ENC_STATUS = 0xBF;           // Control Change, channel 16
var DAW_NOTE = [0x9F, 0x0C];     // + 7Fh on / 00h off
var SYSEX = [0xF0, 0x00, 0x20, 0x29, 0x02, 0x16];
var CFG_NAME_VALUE = 0x61;       // show on change (bit 6) and touch (bit 5), arrangement 1
var CFG_DEFAULT = 0x64;          // same triggers, arrangement 4 (name + numeric value)
var STATIONARY = 0x35;
var LINK_DELAY = 150;
var FEATURE = 0xB6;              // Control Change, channel 7
var ROW_RELATIVE = [0x45, 0x48];
var BTN_CC = 37;                 // first of the 8 buttons under the encoders
var BTN_STATUS = 0xB0;           // Control Change, channel 1
var PRESETS = 8;
// LED colours, RGB 0-127
var GREY = [85, 85, 85];         // knob colour until mapper.js sends one (default grey)
var ORANGE = [127, 84, 16];      // current preset (the device's accent)
var DIM_WHITE = [24, 24, 28];    // preset with values saved
var OFF = [0, 0, 0];
// Outgoing MIDI goes through a queue, a few messages at a time: sent in one burst, the LC3
// dropped some (LEDs left in its default colours).
var PUMP_MS = 10, PER_TICK = 12;
var SETTLE_MS = 250;             // after DAW mode on, the LC3 redraws its surface: wait

var THEME = { dim: [0.47, 0.49, 0.54, 1], accent: [1.0, 0.66, 0.26, 1], error: [1.0, 0.43, 0.39, 1] };

var ready = false;
var thePatcher = null;
var knobCount = 8;
var names = [];
var values = [];
var colors = [];
for (var k = 0; k < MAX_KNOBS; k++) { names[k] = "Knob " + (k + 1); values[k] = 0; colors[k] = GREY; }

var myDeviceId = 0;
var myTrackId = 0;
var selObserver = null;
var surface = null;              // LiveAPI on the MaxForLive control surface
var linked = false;
var links = [];                  // per knob: {k, enc, control, observer, lastIn, sent}
var linkTask = null;
var unlinkTask = null;

// ---------------------------------------------------------------- helpers

function idFrom(v) {
    // Live API references come as ["id", N] (possibly after a property name) or "id N"
    if (v === undefined || v === null) return 0;
    if (typeof v === "number") return v;
    if (typeof v === "string") { var m = /id (\d+)/.exec(v); return m ? Number(m[1]) : 0; }
    for (var i = 0; i < v.length - 1; i++) if (v[i] === "id") return Number(v[i + 1]);
    return 0;
}

function idList(v) {
    var out = [];
    if (!v) return out;
    for (var i = 0; i < v.length - 1; i++) if (v[i] === "id") out.push(Number(v[i + 1]));
    return out;
}

function status(text, color) {
    var o = thePatcher ? thePatcher.getnamed("lc3_status") : null;
    if (!o) return;
    o.message("set", text);
    o.setattr("textcolor", color);
}

function ascii(text, max) {
    // The LC3 shows ASCII 20h-7Eh only
    var s = String(text).replace(/[^\x20-\x7e]/g, "");
    return s.substring(0, max);
}

function textBytes(text) {
    var b = [];
    for (var i = 0; i < text.length; i++) b.push(text.charCodeAt(i));
    return b;
}

var outQueue = [];
var pumpTask = null;

function sendNow(bytes) {
    if (surface) surface.call.apply(surface, ["send_midi"].concat(bytes));
}

function send(bytes) {
    outQueue.push(bytes);
    startPump();
}

function wait(ms) {
    outQueue.push({ ticks: Math.ceil(ms / PUMP_MS) });
    startPump();
}

function startPump() {
    if (!pumpTask) {
        pumpTask = new Task(pump, this);
        pumpTask.interval = PUMP_MS;
    }
    if (!pumpTask.running) pumpTask.repeat();
}

function pump() {
    var n = 0;
    while (outQueue.length && n < PER_TICK) {
        var m = outQueue[0];
        if (m.ticks !== undefined) {
            if (m.ticks-- > 0) return;
            outQueue.shift();
            continue;
        }
        outQueue.shift();
        sendNow(m);
        n++;
    }
    if (!outQueue.length && pumpTask) pumpTask.cancel();
}

// Send what is queued now, without waiting (device deleted).
function flush() {
    while (outQueue.length) {
        var m = outQueue.shift();
        if (m.ticks === undefined) sendNow(m);
    }
    if (pumpTask) pumpTask.cancel();
}

function sysex(body) {
    send(SYSEX.concat(body, [0xF7]));
}

function configure(target, config) { sysex([0x04, target, config]); }

function setText(target, field, text) { sysex([0x06, target, field].concat(textBytes(text))); }

function led(cc, rgb) { sysex([0x01, 0x53, cc].concat(rgb)); }

function valueText(v) { return Math.round(v) + " %"; }

// Knob k -> encoder index (0-15). Mapper shows its knobs on 2 rows like the LC3: keep the
// same spot on the controller (with 8 knobs, the 4 left encoders of each row).
function encoderFor(k, n) {
    var cols = Math.max(1, n / 2);
    return Math.floor(k / cols) * 8 + (k % cols);
}

// ---------------------------------------------------------------- where am I

function findMyTrack() {
    var api = new LiveAPI("this_device");
    myDeviceId = Number(api.id);
    for (var guard = 0; guard < 20 && api && Number(api.id) !== 0; guard++) {
        if (api.type === "Track") return Number(api.id);
        api = new LiveAPI("id " + idFrom(api.get("canonical_parent")));
    }
    return 0;
}

// The first Mapper on the track (top level) takes the controller.
function isFirstMapperOnTrack() {
    var track = new LiveAPI("id " + myTrackId);
    var myName = String(new LiveAPI("id " + myDeviceId).get("name"));
    var devices = idList(track.get("devices"));
    for (var i = 0; i < devices.length; i++) {
        if (String(new LiveAPI("id " + devices[i]).get("name")) === myName) return devices[i] === myDeviceId;
    }
    return true;   // inside a rack: no other Mapper at the top level
}

function selectedTrackId() {
    return idFrom(new LiveAPI("live_set view").get("selected_track"));
}

// ---------------------------------------------------------------- the surface

function findSurface() {
    var seen = [];
    var ids = idList(new LiveAPI("live_app").get("control_surfaces"));
    for (var i = 0; i < ids.length; i++) {
        if (!ids[i]) continue;
        var api = new LiveAPI("id " + ids[i]);
        seen.push(api.type);
        if (/max ?for ?live/i.test(String(api.type))) return api;
    }
    post("Mapper LC3: no MaxForLive control surface (surfaces: " + (seen.join(", ") || "none") + ")\n");
    return null;
}

function controlName(e) { return "Mapper_Encoder_" + (e + 1); }

// The control for encoder e, registered once on the MaxForLive surface (registering a name
// twice is an error; the surface keeps them until Live's control surfaces are reloaded).
// The status byte carries the channel: BFh = CC on channel 16.
function encoderControl(e) {
    var name = controlName(e);
    var id = idFrom(surface.call("get_control", name));
    if (!id) id = idFrom(surface.call("register_midi_control", name, ENC_STATUS, ENC_CC + e));
    return id;
}

// ---------------------------------------------------------------- link / unlink

function link() {
    unlink();
    surface = findSurface();
    if (!surface) { status("LC3: set MaxForLive", THEME.error); return; }
    send(DAW_NOTE.concat([0x7F]));
    send([FEATURE, ROW_RELATIVE[0], 0x00]);              // both rows absolute
    send([FEATURE, ROW_RELATIVE[1], 0x00]);
    wait(SETTLE_MS);                                     // the LC3 redraws its surface
    var ccs = [];
    for (var k = 0; k < knobCount; k++) {
        var e = encoderFor(k, knobCount);
        var control = encoderControl(e);
        if (!control) { post("Mapper LC3: could not register encoder " + (e + 1) + "\n"); continue; }
        surface.call("grab_control", controlName(e));   // by name, as MxDCore accepts it
        var l = { k: k, enc: e, control: control, lastIn: -1, sent: -1, seen: false };
        links.push(l);
        observe(e, control);
        ccs.push(ENC_CC + e);
    }
    linkButtons();
    post("Mapper LC3: linked " + links.length + " knobs to encoder CCs " + ccs.join(" ") +
         " (channel 16), presets to button CCs 37-44 (channel 1)\n");
    // What shows first: LEDs and positions, then the screens
    var i;
    for (i = 0; i < links.length; i++) {
        led(ENC_CC + links[i].enc, colors[links[i].k]);
        setPosition(links[i], Math.round(values[links[i].k] * 1.27));
    }
    showPresets();
    for (i = 0; i < links.length; i++) showName(links[i]);
    var track = new LiveAPI("id " + myTrackId);
    configure(STATIONARY, 0x02);                  // 3 lines: title, name, value
    setText(STATIONARY, 0, "MAPPER");
    setText(STATIONARY, 1, ascii(track.get("name"), 24));
    setText(STATIONARY, 2, knobCount + " knobs");
    configure(STATIONARY, 0x7F);                  // bring it up
    // the LEDs once more, in case the LC3 redrew its own colours over them
    wait(SETTLE_MS);
    for (i = 0; i < links.length; i++) led(ENC_CC + links[i].enc, colors[links[i].k]);
    showPresets();
    linked = true;
    status("LC3: linked", THEME.accent);
}

function unlink() {
    if (!linked) return;
    for (var i = 0; i < links.length; i++) {
        var l = links[i];
        surface.call("release_control", controlName(l.enc));
        configure(ENC_CC + l.enc, CFG_DEFAULT);
        led(ENC_CC + l.enc, OFF);
    }
    links = [];
    for (var i = 0; i < grabbedButtons.length; i++) {
        surface.call("release_control", buttonName(grabbedButtons[i]));
        led(BTN_CC + grabbedButtons[i], OFF);
    }
    grabbedButtons = [];
    send(DAW_NOTE.concat([0x00]));               // back to standalone: the LC3 works as usual
    linked = false;
    status("LC3: idle", THEME.dim);
}

function showName(l) {
    configure(ENC_CC + l.enc, CFG_NAME_VALUE);
    setText(ENC_CC + l.enc, 0, ascii(names[l.k], 24));
    setText(ENC_CC + l.enc, 1, valueText(values[l.k]));
}

// Set the encoder's position; the LC3 may send it back: that is not a move.
function setPosition(l, cc) {
    send([ENC_STATUS, ENC_CC + l.enc, cc]);
    l.sent = cc;
}

// One observer per encoder control, made once and kept: it asks which knob the encoder
// drives now. (Observers made for an earlier link, e.g. with another knob count, must not
// keep driving the knobs they drove then.)
var encObservers = {};   // control id -> LiveAPI

function observe(e, control) {
    if (encObservers[control]) return;
    var api = new LiveAPI(encoderMoved(e, control), "id " + control);
    api.property = "value";
    encObservers[control] = api;
}

function linkForEncoder(e, control) {
    for (var i = 0; i < links.length; i++)
        if (links[i].enc === e && links[i].control === control) return links[i];
    return null;
}

function encoderMoved(e, control) {
    return function (args) {
        var a = args;   // ["value", v]
        if (a[0] !== "value") return;
        // Values while linking (the value at observe time, the position echo) are not moves
        if (!linked) return;
        var l = linkForEncoder(e, control);
        if (!l) return;   // this encoder drives no knob now
        var cc = Number(a[1]);
        if (cc === l.sent) { l.sent = -1; return; }
        l.sent = -1;
        if (!l.seen) {   // diagnostics: one line per encoder, in the Max window
            l.seen = true;
            post("Mapper LC3: encoder " + (l.enc + 1) + " (CC " + (ENC_CC + l.enc) + ") -> knob " + (l.k + 1) + "\n");
        }
        l.lastIn = cc;
        outlet(0, "ctl", l.k, cc / 1.27);
    };
}

function linkFor(k) {
    for (var i = 0; i < links.length; i++) if (links[i].k === k) return links[i];
    return null;
}

// ---------------------------------------------------------------- preset buttons

var presetStates = [0, 0, 0, 0, 0, 0, 0, 0];   // 0 empty, 1 filled, 2 current
var btnObservers = {};                         // control id -> LiveAPI
var grabbedButtons = [];

function buttonName(p) { return "Mapper_Button_" + (p + 1); }

function buttonControl(p) {
    var name = buttonName(p);
    var id = idFrom(surface.call("get_control", name));
    if (!id) id = idFrom(surface.call("register_midi_control", name, BTN_STATUS, BTN_CC + p));
    return id;
}

function linkButtons() {
    for (var p = 0; p < PRESETS; p++) {
        var control = buttonControl(p);
        if (!control) { post("Mapper LC3: could not register button " + (p + 1) + "\n"); continue; }
        surface.call("grab_control", buttonName(p));
        grabbedButtons.push(p);
        if (!btnObservers[control]) {
            var api = new LiveAPI(buttonPressed(p), "id " + control);
            api.property = "value";
            btnObservers[control] = api;
        }
    }
}

function buttonPressed(p) {
    return function (args) {
        if (args[0] !== "value" || !linked) return;
        post("Mapper LC3: button " + (p + 1) + " (CC " + (BTN_CC + p) + ") value " + args[1] + "\n");
        if (Number(args[1]) > 0) outlet(0, "pbtn", p);   // on press, not on release
    };
}

function presetColour(st) { return st === 2 ? ORANGE : st === 1 ? DIM_WHITE : OFF; }

function showPresets() {
    for (var p = 0; p < PRESETS; p++) led(BTN_CC + p, presetColour(presetStates[p]));
}

// ---------------------------------------------------------------- follow the selection

// Called from Live notifications (selection changed): Live does not allow changes from
// there, so the work runs from a Task. Unlink right away, link a bit later than any other
// Mapper's unlink.
function evaluate() {
    if (!ready) return;
    if (!unlinkTask) unlinkTask = new Task(function () {
        if (!isMine()) unlink();
    }, this);
    if (!linkTask) linkTask = new Task(function () {
        if (isMine() && !linked) link();
    }, this);
    unlinkTask.schedule(0);
    linkTask.schedule(LINK_DELAY);
}

function isMine() {
    return myTrackId && selectedTrackId() === myTrackId && isFirstMapperOnTrack();
}

function selectionChanged() {
    if (ready) evaluate();
}

// ---------------------------------------------------------------- inlet

function bang() {
    thePatcher = this.patcher;
    ready = true;
    myTrackId = findMyTrack();
    if (!selObserver) {
        selObserver = new LiveAPI(selectionChanged, "live_set view");
        selObserver.property = "selected_track";
    }
    if (!linked) status("LC3: idle", THEME.dim);
    evaluate();
}

function knobcount(n) {
    n = Math.floor(n);
    if (n === knobCount) return;
    knobCount = n;
    if (linked) link();          // other encoders, same knobs
}

function knobname(k) {
    var a = arrayfromargs(arguments);
    k = Number(a.shift());
    var text = a.join(" ");
    if (k < 0 || k >= MAX_KNOBS || text === names[k]) return;
    names[k] = text;
    var l = linked ? linkFor(k) : null;
    if (l) setText(ENC_CC + l.enc, 0, ascii(text, 24));
}

function knobvalue(k, v) {
    if (k < 0 || k >= MAX_KNOBS) return;
    values[k] = v;
    var l = linked ? linkFor(k) : null;
    if (!l) return;
    var cc = Math.round(v * 1.27);
    // echo of the encoder's own move: it is already there
    if (cc !== l.lastIn) setPosition(l, cc);
    l.lastIn = -1;
    setText(ENC_CC + l.enc, 1, valueText(v));
}

function knobcolor(k, r, g, b) {
    if (k < 0 || k >= MAX_KNOBS) return;
    var c = [r, g, b];
    if (c.join() === colors[k].join()) return;
    colors[k] = c;
    var l = linked ? linkFor(k) : null;
    if (l) led(ENC_CC + l.enc, c);
}

function presetstate(p, st) {
    if (p < 0 || p >= PRESETS || presetStates[p] === st) return;
    presetStates[p] = st;
    if (linked) led(BTN_CC + p, presetColour(st));
}

function notifydeleted() {
    unlink();
    flush();
}
