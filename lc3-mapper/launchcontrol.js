// LC3 Mapper — Novation Launch Control 3 auto-mapping (no Novation script).
// Embedded in LC3 Mapper.amxd by build.py ([v8 @embed 1]); keep it ES5-compatible.
//
// Setup in Live: Settings > Link, Tempo & MIDI > Control Surface "MaxForLive", Input and
// Output: the Launch Control 3's DAW port. This device then talks to the LC3 itself through
// that surface (Live Object Model, ControlSurface): it registers the 16 encoders, puts the
// LC3 in DAW mode, and while this LC3 Mapper has the LC3 (see banks below), the encoders drive
// the knobs and the LC3 screen shows each knob's name and value.
//
// Inlet messages:
//   bang              live.thisdevice: Live API ready
//   knobcount n         knob count (2, 4, 8, 16)            (from mapper.js)
//   knobname k <words>  knob k's name                       (from mapper.js)
//   knobvalue k v       knob k's value, 0..100              (from mapper.js)
//   knobtext k <words>  knob k's value as Live shows it (one target), shown in place of its %;
//                       no words: the % again                (from mapper.js)
//   editvalue s w <words>  EDIT KNOB page: slot s's min (w 0) / max (1) as Live shows it;
//                       no words: the %                      (from mapper.js)
//   knobcolor k r g b   knob k's colour, 0..127 a channel   (from mapper.js)
//   presetstate p s     preset p (0-7): 0 empty, 1 filled, 2 current (from mapper.js)
//   bank n              this LC3 Mapper's bank, 1-4 (from mapper.js: the Bank menu)
//   takelc3             the device's LC3 button: take the LC3 here (from mapper.js)
//   editstate k l m0 m1 m2 m3 <text>   edit mode (from mapper.js): knob k edited, slot l
//                       recording (-1 none), slots mapped (1/0), the
//                       screen's big line
// Outlet 0 -> mapper.js (through deferlow):
//   "ctl k v"   an encoder moved, set knob k to v (0..100)
//   "pbtn p"    one of the 8 bottom buttons pressed: preset p
//   "storepreset p"  Shift held + bottom button p: save the knobs in preset p
//   "sel k"     encoder of knob k touched: edit that knob in the device
//   "lcedit v"  edit mode on / off (Page Down)
//   "lclink v"  this LC3 Mapper has the LC3 (1) or not (0): mapper.js sends knobtext meanwhile
//   "editmap s", "editclear s"  edit mode: bottom button 1-4 maps slot s, 5-8 clears it
// Also: "takeover <device id>" (receive mapper_lc3_handover, sent by another LC3 Mapper with
// messnamed): the LC3 Mapper with that id takes the LC3 (the arrows).
//
// On the LC3, while linked:
//   - each encoder's screen shows its knob's name and its value; touching
//     the encoder brings that screen up and selects the knob in the device;
//   - each encoder's LED has its knob's colour, dim at 0 %, full at 100 %;
//   - holding Shift makes the 8 bottom buttons blink red: a button then saves the preset;
//   - the screen at rest shows the bank (BANK 2), this LC3 Mapper's place in it and its track
//     (2/5 Drums), and this device's name in Live (big; "LC3 Mapper" by default), following
//     renames;
//   - banks: each LC3 Mapper is in one of 4 banks (the device's Bank menu). In a bank they are
//     in order: the master's, the tracks' (left to right), the return tracks'. Track < > hand
//     the LC3 to the previous / next LC3 Mapper of the bank (round); Page Up / Down to the next
//     / previous bank with LC3 Mappers (round, empty ones skipped), to the LC3 Mapper that had
//     it last there (else its first). Light blue where they lead somewhere, else off. The
//     selection in Live does not move the LC3; the device's LC3 button brings it there.
//   - Shift + Page Up: Live shows this LC3 Mapper (its track and the device selected). Page Up
//     turns light violet while Shift is held. Shift + Track < >: nothing.
//   - Shift + Page Down: edit mode (Page Down dim orange while Shift is held). The screen shows
//     EDIT 1/2 MAP; touching an encoder picks the knob; bottom buttons 1-4 record its slots
//     1-4 (the button blinks: click a parameter in Live, its name shows on the screen; the
//     button again maps the last one clicked; lit in the knob's colour when mapped), 5-8 clear
//     them (red when there is something to clear).
//   - Page Down (with Shift or not) in edit mode: EDIT 2/2 RANGE (yellow). Columns 1-4 are
//     slots 1-4: top encoder its min, bottom encoder its max; encoder 5 the knob's colour;
//     buttons 5-8 put a slot's range back to 0-100 %; Track < > the previous / next knob. Page
//     Down a third time leaves edit mode. Page Up does nothing in edit mode.
//   - at Set open, the LC3 goes to the first LC3 Mapper of bank 1 (else of the first bank with
//     LC3 Mappers).
//
// LC3 MIDI (programmer's reference guide v1.1, DAW mode):
//   DAW mode on/off: note 12 on channel 16 (9Fh 0Ch 7Fh / 00h)
//   encoders: CC 13-28 on channel 16, absolute; row 1 = 13-20, row 2 = 21-28. Sending the
//   same CC back sets the encoder's position (no jump when it is turned next).
//   the 8 buttons under the encoders: CC 37-44 on channel 1 (127 pressed, 0 released).
//   Track < / >: CC 103 / 102, Page Up / Down: CC 106 / 107 (not in the guide, found in
//   Live), taken on channels 1 and 16. Mode and Function are the LC3's own (Mode + Function
//   changes its mode): not used. Mode has no CC (its LED is the LC3's own).
//   screen: SysEx F0 00 20 29 02 16, then 04 <target> <config> (configure a display) and
//   06 <target> <field> <text> (set a text field). Encoder displays use target = their CC.
//   LED colour: SysEx ... 01 53 <CC> <R> <G> <B> (0-127 each). Encoders take their knob's colour.
//   feature controls, CC on channel 7: 1Eh = surface mode (02h DAW Control),
//   45h / 48h = row 1 / row 2 relative output (00h: off, absolute), 47h = touch events
//   (7Fh on), 3Fh = Shift (the LC3 sends 7Fh pressed, 00h released).
//   touch events: CC on channel 15, 127 touched / 0 released. The guide does not give their
//   CC numbers: taken as the encoders' (13-28).
//   display arrangement 1 = 2 lines: name (small), value (big): encoders, edit mode;
//   arrangement 2 = 3 lines: title, name, value (big): the screen at rest.

autowatch = 0;
inlets = 1;
outlets = 1;

var MAX_KNOBS = 16;
var ENC_CC = 13;                 // first encoder CC
var ENC_STATUS = 0xBF;           // Control Change, channel 16
var DAW_NOTE = [0x9F, 0x0C];     // + 7Fh on / 00h off
var SYSEX = [0xF0, 0x00, 0x20, 0x29, 0x02, 0x16];
var CFG_ENCODER = 0x61;          // show on change (bit 6) and touch (bit 5), arrangement 1
var CFG_IDLE = 0x01;             // stationary display: name, value (2 lines): edit mode
var CFG_REST = 0x02;             // stationary display: title, name, value (3 lines): at rest
var SHOW = 0x7F;                 // configure value that brings a display up
var CFG_DEFAULT = 0x64;          // same triggers, arrangement 4 (name + numeric value)
var STATIONARY = 0x35;
// Linking waits only for another LC3 Mapper that still holds the LC3 or is still sending its
// release (shared state, see "follow the selection"): a few tries, then it goes ahead.
var RETRY_MS = 15, MAX_TRIES = 20, MAX_BUSY_MS = 400;
var FEATURE = 0xB6;              // Control Change, channel 7
var ROW_RELATIVE = [0x45, 0x48];
var BTN_CC = 37;                 // first of the 8 buttons under the encoders
var BTN_STATUS = 0xB0;           // Control Change, channel 1
var TOUCH_STATUS = 0xBE;         // Control Change, channel 15
var TOUCH_EVENTS = 0x47;         // feature control: touch events on/off
var SHIFT_CC = 0x3F;             // feature control: Shift
// feature control: surface mode, set and reported: DAW Mixer 01h, DAW Control 02h, Custom
// modes 06h-09h, 12h-1Dh. Only DAW Control sends the encoders on CC 13-28 channel 16 and
// takes our LEDs; the LC3 keeps the last mode (seen in Live: text on the screen, nothing
// else responding): selected when DAW mode is turned on. Never register a control on this
// CC: the surface sends a control's last value back (feedback) when controls are grabbed or
// released, and the LC3 then went to the Custom mode last reported (seen in Live at each
// hand-over).
var MODE_CC = 0x1E, DAW_CONTROL = 0x02;
var PRESETS = 8;
// Track < > buttons: not in Novation's guide (its controls map is a picture without these
// numbers): the numbers of Novation's other DAW-mode controllers, which work in Live.
var TRACK_LEFT_CC = 103, TRACK_RIGHT_CC = 102;
var NAV_DIM = [3, 12, 30];       // the 4 arrows: light blue where they lead somewhere, else off
var BANKS = 4;
var PAGE_DIM = [20, 5, 0];       // Page Down while Shift is held: dim orange (edit mode is there)
var PAGE_ON = [127, 40, 0];      // edit mode on (EDIT MAP page)
var PAGE_KNOB = [127, 110, 0];   // EDIT KNOB page: yellow
var FOCUS = [30, 8, 60];         // Page Up while Shift is held (Shift + Page Up: show in Live): light violet
var SLOT_EMPTY = [2, 2, 3];      // edit mode: a slot not mapped (mapped: the knob's colour, full)
// Not the Global's name: a named Global receives the messages sent to its name.
var RECEIVER = "mapper_lc3_handover";
var POLL_MS = 100;               // each LC3 Mapper also looks for a hand-over in the Global
var GIVE_BACK_MS = 1000;         // nobody took the LC3 by then: the LC3 Mapper that gave it takes it back
var START_MS = 600;              // after load, the other LC3 Mappers of the Set have registered
var DAW_CHECK_MS = 1500;         // let go and taken by nobody: back to standalone after this
var HAND_DAW_MS = 3000;          // DAW mode left on by a hand-over is trusted this long
// Track < >: the same CCs taken on channel 1 and on channel 16 (Novation's DAW-mode
// controllers put them there, with the encoders; nothing came on channel 1 in Live).
// Registering every button of a channel to find numbers broke the link in Live (channel 7
// holds the LC3's settings): only these few controls are registered.
var TRACK_CHANNELS = [0, 15];
// Page Up / Down: not in Novation's guide either (its picture gives no number); found in
// Live. Taken on the same channels as Track.
var PAGE_UP_CC = 106, PAGE_DOWN_CC = 107;
// LED colours, RGB 0-127
var GREY = [85, 85, 85];         // knob colour until mapper.js sends one (default grey)
var ORANGE = [127, 84, 16];      // current preset (the device's accent)
var DIM_WHITE = [24, 24, 28];    // preset with values saved
var OFF = [0, 0, 0];
var RED = [127, 0, 0];           // Shift held: a button saves its preset; edit mode: clear
var LED_GAMMA = 2.2;             // knob colours (screen RGB) to LED levels: see knobcolor
var LED_MIN = 0.12;              // encoder LED brightness at 0 % (1 at 100 %)
var LED_MS = 40;                 // value LEDs are sent at most this often
var BLINK_MS = 250;
var TURN_GAP_MS = 1000;          // the log: a turn starts after this long without a move
var MAX_PENDING = 64;            // encoder values not yet sent back by mapper.js, per knob
// Outgoing MIDI goes through a queue, a few messages at a time: sent in one burst, the LC3
// dropped some (LEDs left in its default colours).
var PUMP_MS = 10, PER_TICK = 12;
var FIRST_MS = 60;               // after DAW mode on, the LC3 redraws its surface: first
                                 // paint after this,
var SETTLE_MS = 250;             // and a second one after this, in case the redraw went over it

var THEME = { dim: [0.47, 0.49, 0.54, 1], accent: [1.0, 0.66, 0.26, 1], error: [1.0, 0.43, 0.39, 1] };

var ready = false;
var thePatcher = null;
var knobCount = 16;               // the default (build.py DEFAULT_COUNT); the saved count follows
var names = [];
var values = [];
var texts = [];                   // knobtext: the value as Live shows it, "" = none
var colors = [];
for (var k = 0; k < MAX_KNOBS; k++) {
    names[k] = "Knob " + (k + 1); values[k] = 0; texts[k] = ""; colors[k] = GREY;
}

var myDeviceId = 0;
var myTrackId = 0;
var surface = null;              // LiveAPI on the MaxForLive control surface
var linked = false;
var links = [];                  // per knob: {k, enc, control, pending, sent}
var linkTask = null;

// ---------------------------------------------------------------- the log
// One line per event in the Max window, to follow afterwards what was done and what the device
// did (see LOGS.md): "LC3M <device id>.<L|M> <hh:mm:ss.mmm> <event>". L: this file, M: mapper.js.
// One line per action (a turn, a press), never one per value.
function two(n) { return (n < 10 ? "0" : "") + n; }

function clock() {
    var d = new Date(), ms = d.getMilliseconds();
    return two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()) + "." +
           (ms < 100 ? "0" : "") + two(ms);
}

function log(msg) { post("LC3M " + myDeviceId + ".L " + clock() + " " + msg + "\n"); }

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

// A Task's function that reports its errors in the Max window (a Task stops silently)
function safe(fn) {
    return function () {
        try { fn.apply(this, arguments); }
        catch (e) { log("error in " + (fn.name || "a task") + ": " + e); }
    };
}

// The device's LC3 button (sidebar, bottom) says where the LC3 is, and takes it when clicked:
// "Take LC3" (dim: elsewhere or nowhere), "LC3 linked" (accent: here), "No MaxForLive" (error:
// the control surface is missing)
function status(text, color) {
    var o = thePatcher ? thePatcher.getnamed("lc3_status") : null;
    if (!o) return;
    o.setattr("text", text);
    o.setattr("texton", text);
    o.setattr("textcolor", color);
    o.setattr("activetextcolor", color);
}

function showLinked() { status("LC3 linked", THEME.accent); }

// The LC3 shows ASCII 20h-7Eh only: accented letters lose their accent (Mélodie -> Melodie),
// a few signs become their ASCII look-alike, anything else is dropped
var ASCII_FOR = {
    "\u00e0": "a", "\u00e1": "a", "\u00e2": "a", "\u00e3": "a", "\u00e4": "a", "\u00e5": "a",
    "\u00e6": "ae", "\u00e7": "c", "\u00e8": "e", "\u00e9": "e", "\u00ea": "e", "\u00eb": "e",
    "\u00ec": "i", "\u00ed": "i", "\u00ee": "i", "\u00ef": "i", "\u00f1": "n", "\u00f2": "o",
    "\u00f3": "o", "\u00f4": "o", "\u00f5": "o", "\u00f6": "o", "\u00f8": "o", "\u0153": "oe",
    "\u00f9": "u", "\u00fa": "u", "\u00fb": "u", "\u00fc": "u", "\u00fd": "y", "\u00ff": "y",
    "\u00df": "ss",
    "\u00c0": "A", "\u00c1": "A", "\u00c2": "A", "\u00c3": "A", "\u00c4": "A", "\u00c5": "A",
    "\u00c6": "AE", "\u00c7": "C", "\u00c8": "E", "\u00c9": "E", "\u00ca": "E", "\u00cb": "E",
    "\u00cc": "I", "\u00cd": "I", "\u00ce": "I", "\u00cf": "I", "\u00d1": "N", "\u00d2": "O",
    "\u00d3": "O", "\u00d4": "O", "\u00d5": "O", "\u00d6": "O", "\u00d8": "O", "\u0152": "OE",
    "\u00d9": "U", "\u00da": "U", "\u00db": "U", "\u00dc": "U", "\u00dd": "Y",
    "\u203a": ">", "\u2039": "<", "\u00bb": ">", "\u00ab": "<", "\u2013": "-", "\u2014": "-",
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2026": "...", "\u00b0": "o",
    "\u00b5": "u", "\u00d7": "x", "\u00a0": " "
};

function ascii(text, max) {
    var s = String(text).replace(/[^\x20-\x7e]/g, function (c) {
        if (ASCII_FOR[c] !== undefined) return ASCII_FOR[c];
        // other accented letters: the letter without its accent, where the engine can split them
        if (c.normalize) {
            var base = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (/^[\x20-\x7e]+$/.test(base)) return base;
        }
        return "";
    });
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

// An encoder's value line: the target's value as Live shows it, else the knob's %
function shownValue(k) { return texts[k] ? ascii(texts[k], 24) : valueText(values[k]); }

// Knob k -> encoder index (0-15). LC3 Mapper shows its knobs on 2 rows like the LC3: keep the
// same spot on the controller (with 8 knobs, the 4 left encoders of each row).
function encoderFor(k, n) {
    var cols = Math.max(1, n / 2);
    return Math.floor(k / cols) * 8 + (k % cols);
}

// ---------------------------------------------------------------- where am I

// This device's track, and the selected track: read once, then kept up to date from the
// notifications (selection) and a cheap check of this device's parent (moves).
var meApi = null;                 // this device (kept: no LiveAPI made for each check)
var myParent = 0;                 // its canonical_parent when myTrackId was found

function findMyTrack() {
    if (!meApi) meApi = new LiveAPI("this_device");
    var api = meApi;
    myDeviceId = Number(api.id);
    myParent = idFrom(api.get("canonical_parent"));
    for (var guard = 0; guard < 20 && api && Number(api.id) !== 0; guard++) {
        if (api.type === "Track") return Number(api.id);
        api = new LiveAPI("id " + idFrom(api.get("canonical_parent")));
    }
    return 0;
}

function selectedTrackId() { return idFrom(new LiveAPI("live_set view").get("selected_track")); }

// Moved to another place in Live (another track, into a rack): its track found again. One get
// when nothing moved. The track is published in the Global (tracks), for the other LC3 Mappers.
function checkMoved() {
    if (!meApi) return;
    var parent = idFrom(meApi.get("canonical_parent"));
    if (parent === myParent && myTrackId) return;
    var was = myTrackId;
    myTrackId = findMyTrack();
    banksChanged();                         // its place in its bank's order
    if (myTrackId === was) return;
    log("moved to another track");
    observeNames(true);
    readNames();
    if (linked && !editMode) showIdle();
}


// ---------------------------------------------------------------- the surface

// The control surfaces' ids, as one string: changes when Live makes its surfaces again
var appApi = null;
var surfacesSeen = "";            // at the last link

function surfacesKey() {
    if (!appApi) appApi = new LiveAPI("live_app");
    return idList(appApi.get("control_surfaces")).join(" ");
}

function findSurface() {
    var seen = [];
    var ids = idList(new LiveAPI("live_app").get("control_surfaces"));
    for (var i = 0; i < ids.length; i++) {
        if (!ids[i]) continue;
        var api = new LiveAPI("id " + ids[i]);
        seen.push(api.type);
        if (/max ?for ?live/i.test(String(api.type))) return api;
    }
    log("no MaxForLive control surface (surfaces: " + (seen.join(", ") || "none") + ")");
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

// ---------------------------------------------------------------- grabs (shared)
// Grabbing or releasing a control makes Live rebuild its MIDI map, and the surface may send
// controls' values back to the LC3 then (feedback). Seen in Live: at every change of LC3 Mapper
// (each released its controls, the next grabbed them) the LC3 went to a Custom mode. The
// controls are now grabbed once, kept from one LC3 Mapper to the next (only the owner acts on
// them), and released only when the LC3 goes back to standalone. The names grabbed are in
// the Global, for all the LC3 Mappers.

function grabbedNames() {
    var s = String(sharedState().grabbed || "");
    return s ? s.split(" ") : [];
}

function grab(name) {
    var names = grabbedNames();
    if (names.indexOf(name) >= 0) return;
    surface.call("grab_control", name);       // by name, as MxDCore accepts it
    names.push(name);
    sharedState().grabbed = names.join(" ");
}

function releaseAll() {
    var api = findSurface(), names = grabbedNames();
    if (api) for (var i = 0; i < names.length; i++) api.call("release_control", names[i]);
    sharedState().grabbed = "";
}

// ---------------------------------------------------------------- link / unlink

function link(force) {
    var g = sharedState();
    if (linked) unlink();                                 // relink (knob count): no redraw
    surface = findSurface();
    surfacesSeen = surfacesKey();
    if (!surface) { status("No MaxForLive", THEME.error); return; }
    // A new MaxForLive surface (Live made it again, e.g. the LC3 unplugged and plugged back):
    // the controls grabbed on the old one are gone with it, grab them again on this one
    if (Number(surface.id) !== g.surfaceId) { g.grabbed = ""; g.surfaceId = Number(surface.id); }
    // left on by the LC3 Mapper handing over just now (otherwise sent again: the flag may be
    // stale, e.g. an LC3 Mapper gone without sending DAW off, and the LC3 would stay standalone).
    // With force, always sent: the LC3 may have restarted in its standalone mode.
    var dawWasOn = !force && !!g.daw && Date.now() - (g.handAt || 0) < HAND_DAW_MS;
    // DAW mode on and the surface mode make the LC3 redraw itself in its own colours: only
    // when it was not in DAW mode. From another LC3 Mapper, the new colours go over the old ones.
    if (!dawWasOn) {
        send(DAW_NOTE.concat([0x7F]));
        send([FEATURE, MODE_CC, DAW_CONTROL]);           // the encoders' mode (see MODE_CC)
    }
    g.daw = true;
    clearOthers = dawWasOn;                              // the last LC3 Mapper's LEDs are still lit
    send([FEATURE, ROW_RELATIVE[0], 0x00]);              // both rows absolute
    send([FEATURE, ROW_RELATIVE[1], 0x00]);
    send([FEATURE, TOUCH_EVENTS, 0x7F]);                 // tell us when an encoder is touched
    g.owner = myDeviceId;
    g.rescue = 0;                                        // (taken: no LC3 Mapper to find)
    g.bank = myBank;                                     // the LC3's bank: this one's
    if (!g.last) g.last = {};
    g.last[myBank] = myDeviceId;                         // and back here from another bank
    if (!dawWasOn) {
        wait(FIRST_MS);                                  // the LC3 redraws its surface
        send([FEATURE, MODE_CC, DAW_CONTROL]);           // again, in case it was not taken then
    }
    var ccs = [];
    for (var k = 0; k < knobCount; k++) {
        var e = encoderFor(k, knobCount);
        var control = encoderControl(e);
        if (!control) { log("could not register encoder " + (e + 1)); continue; }
        grab(controlName(e));
        var l = { k: k, enc: e, control: control, pending: [], sent: -1, turnAt: 0 };
        links.push(l);
        observe(e, control);
        linkTouch(e);
        ccs.push(ENC_CC + e);
    }
    linkButtons();
    linkShift();
    linkAux();
    log("linked: " + links.length + " knobs on encoder CCs " + ccs.join(" ") + " (channel 16), bank " + myBank);
    readNames();
    paint();
    // everything once more, in case the LC3's own redraw went over the first paint
    wait(SETTLE_MS);
    paint();
    linked = true;
    outlet(0, "lclink", 1);
    showLinked();
}

// LEDs first (what is seen), then encoder positions, then the screens
var clearOthers = false;          // after a hand-over: encoders this LC3 Mapper does not use, off

function paint() {
    var i;
    for (i = 0; i < links.length; i++) led(ENC_CC + links[i].enc, ledColour(links[i].k));
    if (clearOthers) {
        for (var e = 0; e < MAX_KNOBS; e++) {
            if (knobOnEncoder(e) >= 0) continue;
            led(ENC_CC + e, OFF);
            configure(ENC_CC + e, CFG_DEFAULT);
        }
    }
    showButtons();
    for (i = 0; i < links.length; i++) setPosition(links[i], Math.round(values[links[i].k] * 1.27));
    for (i = 0; i < links.length; i++) showName(links[i]);
    if (knobPage) paintKnobPage();
    if (editMode) showEdit(); else showIdle();
    showNav();
    showPage();
}

// The LC3 is let go without a word: its LEDs and DAW mode stay as they are, the next LC3 Mapper
// paints over them. Sending DAW off here raced with the next LC3 Mapper's DAW on (each LC3 Mapper
// has its own MIDI queue): seen in Live, the LC3 ended in its standalone (Custom) mode.
// If no LC3 Mapper takes it, dawCheck puts it back to standalone a bit later. With now (the
// device deleted), back to standalone at once.
function unlink(now) {
    if (!linked) return;
    log(now ? "unlinked: the LC3 back to standalone" : "unlinked: the LC3 left in DAW mode for another LC3 Mapper");
    if (editMode) leaveEdit();
    releaseControls(!!now);
    var g = sharedState();
    linked = false;
    outlet(0, "lclink", 0);
    if (g.owner === myDeviceId) g.owner = 0;
    if (now) {
        if (!g.owner) releaseAll();              // (another LC3 Mapper linked: its grabs stay)
        send([FEATURE, TOUCH_EVENTS, 0x00]);
        send(DAW_NOTE.concat([0x00]));           // back to standalone: the LC3 works as usual
        g.daw = false;
        // Another LC3 Mapper may link now: it waits until this release has been sent
        g.busyUntil = Date.now() + queueMs() + RETRY_MS;
        g.busyBy = myDeviceId;       // our own queue keeps its order: we need not wait for it
    } else {
        g.handAt = Date.now();
        if (!dawCheckTask) dawCheckTask = new Task(safe(dawCheck), this);
        dawCheckTask.schedule(DAW_CHECK_MS);
    }
    status("Take LC3", THEME.dim);
}

var dawCheckTask = null;

// Handed over and nobody took it: the LC3 back to standalone (not left dark in DAW mode)
function dawCheck() {
    var g = sharedState();
    if (linked || g.owner || !g.daw) return;
    surface = findSurface();                     // (Live may have made it again)
    if (!surface) return;
    log("no LC3 Mapper took the LC3: back to standalone");
    releaseAll();
    for (var e = 0; e < MAX_KNOBS; e++) { configure(ENC_CC + e, CFG_DEFAULT); led(ENC_CC + e, OFF); }
    for (var p = 0; p < PRESETS; p++) led(BTN_CC + p, OFF);
    led(TRACK_LEFT_CC, OFF);
    led(TRACK_RIGHT_CC, OFF);
    led(PAGE_UP_CC, OFF);
    led(PAGE_DOWN_CC, OFF);
    send([FEATURE, TOUCH_EVENTS, 0x00]);
    send(DAW_NOTE.concat([0x00]));
    g.daw = false;
    g.busyUntil = Date.now() + queueMs() + RETRY_MS;
    g.busyBy = myDeviceId;
}

// Another LC3 Mapper has linked: let go without a word to the LC3 (it paints it now)
function yieldLC3() {
    if (!linked) return;
    log("another LC3 Mapper (" + sharedState().owner + ") has the LC3: released");
    wanted = false;
    if (editMode) leaveEdit();            // mapper.js stops recording
    // the controls are grabbed by name, and the other LC3 Mapper has just grabbed the same names:
    // releasing them would release its grabs. Only forget them.
    stopBlink();
    dropObservers();
    shiftHeld = false;
    dirtyLeds = {};
    links = [];
    grabbedButtons = [];
    shiftGrabbed = false;
    auxGrabbed = [];
    if (linked) outlet(0, "lclink", 0);
    linked = false;
    status("Take LC3", THEME.dim);
}

// The controls' observers: only the LC3 Mapper that has the LC3 keeps them. Kept by the others,
// every encoder move called every LC3 Mapper of the Set that ever had the LC3 (each returned at
// once, but Live still sent them each value). Made again at the next link.
function dropObservers() {
    stopScrolls();
    var maps = [encObservers, touchObservers, btnObservers, auxObservers];
    for (var i = 0; i < maps.length; i++) {
        for (var c in maps[i]) maps[i][c].property = "";
    }
    encObservers = {}; touchObservers = {}; btnObservers = {}; auxObservers = {};
    if (shiftObserver) shiftObserver.property = "";
    shiftObserver = null;
}

// Release what this LC3 Mapper grabbed; with sendMidi, its LEDs off and the screens as they were
function releaseControls(sendMidi) {
    dropObservers();
    stopBlink();
    shiftHeld = false;
    dirtyLeds = {};
    for (var i = 0; i < links.length; i++) {
        var l = links[i];
        if (!sendMidi) continue;
        configure(ENC_CC + l.enc, CFG_DEFAULT);
        led(ENC_CC + l.enc, OFF);
    }
    links = [];
    for (i = 0; i < grabbedButtons.length; i++) {
        if (sendMidi) led(BTN_CC + grabbedButtons[i], OFF);
    }
    grabbedButtons = [];
    shiftGrabbed = false;
    releaseAux();
    if (!sendMidi) return;
    led(TRACK_LEFT_CC, OFF);
    led(TRACK_RIGHT_CC, OFF);
    led(PAGE_UP_CC, OFF);
    led(PAGE_DOWN_CC, OFF);
}

// An encoder's screen: knob name, value
function showName(l) {
    configure(ENC_CC + l.enc, CFG_ENCODER);
    showEncName(l.enc, names[l.k]);
    setText(ENC_CC + l.enc, 1, shownValue(l.k));
}

// ---------------------------------------------------------------- the screen at rest

var trackName = "";
var deviceName = "";              // this LC3 Mapper's name in Live ("LC3 Mapper", or as renamed there)
var nameObservers = [];

function readNames() {
    if (myTrackId) trackName = String(new LiveAPI("id " + myTrackId).get("name"));
    if (myDeviceId) deviceName = String(new LiveAPI("id " + myDeviceId).get("name"));
}

// The track or this device renamed in Live: the screen at rest follows
function observeNames(again) {
    if (nameObservers.length && !again) return;
    for (var n = 0; n < nameObservers.length; n++) nameObservers[n].property = "";
    nameObservers = [];
    var ids = [myTrackId, myDeviceId];
    for (var i = 0; i < ids.length; i++) {
        if (!ids[i]) continue;
        var o = new LiveAPI(namesChanged, "id " + ids[i]);
        o.property = "name";
        nameObservers.push(o);
    }
}

function namesChanged(args) {
    if (!args || args[0] !== "name") return;
    readNames();
    if (linked && !editMode) showIdle();
}

// Knob on encoder e (-1: none)
function knobOnEncoder(e) {
    for (var i = 0; i < links.length; i++) if (links[i].enc === e) return links[i].k;
    return -1;
}

// A short message on the screen at rest, in place of the device's name (big), for FLASH_MS:
// what a button did (PRESET 3, STORED 3)
var FLASH_MS = 1500;
var flashTask = null;
var flashing = false;

function flash(text) {
    if (!linked || editMode) return;
    flashing = true;
    configure(STATIONARY, CFG_REST);
    setText(STATIONARY, 2, ascii(text, 24));
    configure(STATIONARY, SHOW);
    if (!flashTask) flashTask = new Task(safe(endFlash), this);
    flashTask.schedule(FLASH_MS);
}

function endFlash() {
    if (!flashing) return;
    flashing = false;
    if (linked && !editMode) showIdle();
}

function cancelFlash() {
    flashing = false;
    if (flashTask) flashTask.cancel();
}

// 3 lines: the bank, this LC3 Mapper's place in it and its track ("2/5 Drums", scrolled when
// longer than the line), this device's name in Live (big)
function showIdle() {
    var m = bankMembers(myBank), at = m.indexOf(myDeviceId);
    configure(STATIONARY, CFG_REST);
    setText(STATIONARY, 0, "BANK " + myBank);
    scrollText(STATIONARY, 1, (at >= 0 ? (at + 1) + "/" + m.length + " " : "") + trackName, MAIN_WIDTH, 0);
    setText(STATIONARY, 2, ascii(deviceName, 24));
    configure(STATIONARY, SHOW);
}

// ---------------------------------------------------------------- LEDs follow the values

// Knob k's colour, dim at 0 %, full at 100 %
function ledColour(k) {
    var f = LED_MIN + (1 - LED_MIN) * Math.max(0, Math.min(100, values[k])) / 100;
    var c = colors[k], out = [];
    for (var i = 0; i < 3; i++) out.push(Math.round(c[i] * f));
    return out;
}

var dirtyLeds = {};               // knob -> true: LED to send
var ledTask = null;
var ledPending = false;

// Values change fast (an encoder turned, a preset recalled): send their LEDs in batches
function ledLater(k) {
    dirtyLeds[k] = true;
    if (ledPending) return;
    if (!ledTask) ledTask = new Task(sendDirtyLeds, this);
    ledPending = true;
    ledTask.schedule(LED_MS);
}

function sendDirtyLeds() {
    ledPending = false;
    if (!linked || knobPage) { dirtyLeds = {}; return; }
    for (var k in dirtyLeds) {
        var l = linkFor(Number(k));
        if (l) led(ENC_CC + l.enc, ledColour(l.k));
    }
    dirtyLeds = {};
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
        if (knobPage) { knobPageTurn(e, Number(a[1])); return; }
        var l = linkForEncoder(e, control);
        if (!l) return;   // this encoder drives no knob now
        var cc = Number(a[1]);
        if (cc === l.sent) { l.sent = -1; return; }
        l.sent = -1;
        useEncoder(e);
        // the knob is already there (e.g. the echo of a position sent twice at link): turning
        // it to cc / 1.27 would only round its value
        if (cc === Math.round(values[l.k] * 1.27)) return;
        var now = Date.now();                  // the log: one line when a turn starts
        if (now - (l.turnAt || 0) > TURN_GAP_MS)
            log("turn: knob " + (l.k + 1) + " (encoder " + (l.enc + 1) + "), from " + Math.round(values[l.k]) + " %");
        l.turnAt = now;
        // mapper.js sends the knob's value back later (through deferlow): remember every move
        // not yet sent back, so that those values are not taken for another change
        l.pending.push(cc);
        if (l.pending.length > MAX_PENDING) l.pending.shift();
        outlet(0, "ctl", l.k, cc / 1.27);
    };
}

function linkFor(k) {
    for (var i = 0; i < links.length; i++) if (links[i].k === k) return links[i];
    return null;
}

// ---------------------------------------------------------------- touch

var touchObservers = {};          // control id -> LiveAPI

function touchName(e) { return "Mapper_Touch_" + (e + 1); }

function linkTouch(e) {
    var name = touchName(e);
    var control = idFrom(surface.call("get_control", name));
    if (!control) control = idFrom(surface.call("register_midi_control", name, TOUCH_STATUS, ENC_CC + e));
    if (!control) { log("could not register touch " + (e + 1)); return; }
    grab(name);
    if (touchObservers[control]) return;
    var api = new LiveAPI(touched(e), "id " + control);
    api.property = "value";
    touchObservers[control] = api;
}

function touched(e) {
    return function (args) {
        if (args[0] !== "value" || !linked || Number(args[1]) <= 0) return;
        if (knobPage) { configure(ENC_CC + e, SHOW); useEncoder(e); return; }
        var k = knobOnEncoder(e);
        if (k < 0) return;
        configure(ENC_CC + e, SHOW);   // bring up its screen: name, targets, value
        useEncoder(e);
        if (!knobPage) outlet(0, "sel", k);
    };
}

// ---------------------------------------------------------------- Shift: store presets

var SHIFT_NAME = "Mapper_Shift";
var shiftObserver = null;
var shiftGrabbed = false;
var shiftHeld = false;

function linkShift() {
    var control = idFrom(surface.call("get_control", SHIFT_NAME));
    if (!control) control = idFrom(surface.call("register_midi_control", SHIFT_NAME, FEATURE, SHIFT_CC));
    if (!control) { log("could not register Shift"); return; }
    grab(SHIFT_NAME);
    shiftGrabbed = true;
    if (shiftObserver) return;
    shiftObserver = new LiveAPI(shiftChanged, "id " + control);
    shiftObserver.property = "value";
}

function shiftChanged(args) {
    if (args[0] !== "value" || !linked) return;
    var held = Number(args[1]) > 0;
    if (held === shiftHeld) return;
    shiftHeld = held;
    if (held) { blinkOn = false; blink(); }
    else { stopBlink(); showButtons(); }
    showPage();
    if (!knobPage) showNav();
}

var blinkTask = null;
var blinkOn = false;

function blink() {
    if (!shiftHeld || !linked) return;
    blinkOn = !blinkOn;
    for (var p = 0; p < PRESETS; p++) led(BTN_CC + p, blinkOn ? RED : buttonColour(p));
    if (!blinkTask) blinkTask = new Task(blink, this);
    blinkTask.schedule(BLINK_MS);
}

function stopBlink() {
    if (blinkTask) blinkTask.cancel();
    blinkOn = false;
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
        if (!control) { log("could not register button " + (p + 1)); continue; }
        grab(buttonName(p));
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
        if (Number(args[1]) <= 0) return;               // on press, not on release
        log("button " + (p + 1) + ": " + (shiftHeld ? "store preset" : knobPage ? "EDIT KNOB" :
            editMode ? (p < SLOTS ? "map slot " : "clear slot ") + (p % SLOTS + 1) : "preset" +
            (presetStates[p] ? "" : " (empty)")));
        if (shiftHeld) { outlet(0, "storepreset", p); flash("STORED " + (p + 1)); }
        else if (knobPage) { if (p >= SLOTS) outlet(0, "editresetrange", p % SLOTS); }
        else if (editMode) outlet(0, p < SLOTS ? "editmap" : "editclear", p % SLOTS);
        else { outlet(0, "pbtn", p); if (presetStates[p]) flash("PRESET " + (p + 1)); }
    };
}

function presetColour(st) { return st === 2 ? ORANGE : st === 1 ? DIM_WHITE : OFF; }

// Bottom button p's colour: its preset, or in edit mode its slot (1-4) / clear (5-8)
function buttonColour(p) {
    if (!editMode) return presetColour(presetStates[p]);
    var s = p % SLOTS;
    if (knobPage) {              // 1-4: the slot (mapped or not), 5-8: its range back to 0-100 %
        if (p < SLOTS) return editMapped[s] ? slotColour() : SLOT_EMPTY;
        return editMapped[s] && !rangeIsFull(s) ? PAGE_KNOB : OFF;
    }
    if (p < SLOTS) return editMapped[s] ? slotColour() : SLOT_EMPTY;
    return editMapped[s] ? RED : OFF;
}


// ---------------------------------------------------------------- edit mode (Page Down)
// The mapping itself is mapper.js's (Map / Clear of the knob being edited, live.map): the
// LC3 drives it and shows its state (editstate).

var SLOTS = 4;
var editMode = false;
var editKnob = -1, editListen = -1, editMapped = [0, 0, 0, 0];
var editStatus = "", editDetail = "";     // editstate: the big line, the line above it
var editBase = ["", ""];                  // the state a moment's message ("SET 2") goes back to
var editMomentTask = null;
var editMoment = false;
var editBlinkTask = null;
var editBlinkOn = false;
var editBlinking = false;

// Page Up / Down: the next / previous bank, light blue when another bank has LC3 Mappers,
// else off. While Shift is held: Page Up light violet (show in Live), Page Down dim orange
// (edit mode). In edit mode Page Down shows the page: orange (EDIT MAP), yellow (EDIT KNOB).
function showPage() {
    var other = otherBank(1) !== myBank;
    led(PAGE_UP_CC, shiftHeld ? FOCUS : other ? NAV_DIM : OFF);
    led(PAGE_DOWN_CC, knobPage ? PAGE_KNOB : editMode ? PAGE_ON : shiftHeld ? PAGE_DIM : other ? NAV_DIM : OFF);
}

// Track < >: the previous / next LC3 Mapper of the bank, light blue when there is another one;
// off while Shift is held (Shift + Track < > do nothing)
function showNav() {
    var c = !shiftHeld && bankMembers(myBank).length > 1 ? NAV_DIM : OFF;
    led(TRACK_LEFT_CC, c);
    led(TRACK_RIGHT_CC, c);
}

function setEdit(on) {
    if (!linked || on === editMode) return;
    if (!on) {
        log("edit mode: off");
        var wasKnob = knobPage;
        leaveEdit();
        if (wasKnob) { clearOthers = true; paint(); return; }   // the encoders back to their knobs
        showPage(); showButtons(); showIdle();
        return;
    }
    editMode = true;
    log("edit mode: EDIT MAP");
    showPage();
    outlet(0, "lcedit", 1);          // mapper.js answers with editstate
    showEdit();
    showButtons();
}

// Edit mode off, nothing redrawn (unlink: the next LC3 Mapper paints the LC3)
function leaveEdit() {
    editMode = false;
    knobPage = false;
    endEditMomentNow();
    editStatus = editDetail = "";
    editBase = ["", ""];
    stopScrolls();
    encInUse = -1;
    editListen = -1;
    stopEditBlink();
    outlet(0, "lcedit", 0);
}

// ---------------------------------------------------------------- EDIT KNOB page
// Page Down a second time. Each column 1-4 is a slot (the button under it): top encoder its min,
// bottom encoder its max; encoder 5 (top) the knob's colour. Buttons 5-8 put a slot's range
// back to 0-100 %; Track < > the previous / next knob. mapper.js keeps the values (editslot,
// editcolor, editvalue: a min / max as Live writes it); the encoders show them and send theirs
// (editrange, editcolor).
var knobPage = false;
var KP_COLOR_ENC = 4;
var KP_ENCODERS = [0, 1, 2, 3, 4, 8, 9, 10, 11];
var editSlots = [];               // s -> {lo, hi (0-100), label}
for (var _s = 0; _s < 4; _s++) editSlots.push({ lo: 0, hi: 100, label: "-", loText: "", hiText: "" });
var editColor = 15, editColorName = "Grey";
var kpSent = {};                  // encoder -> the position sent (its echo is not a turn)

function rangeIsFull(s) { return editSlots[s].lo === 0 && editSlots[s].hi === 100; }

function setKnobPage(on) {
    if (!linked || !editMode || on === knobPage) return;
    knobPage = on;
    log("edit mode: " + (on ? "EDIT KNOB" : "EDIT MAP"));
    stopScrolls();
    encInUse = -1;
    outlet(0, "lcedit", on ? 2 : 1);  // mapper.js stops any mapping, sends the slots again
    // the page's encoders, grabbed and observed even when they drive no knob (few knobs);
    // the value an observer reports at once is no turn
    kpQuiet = true;
    for (var i = 0; i < KP_ENCODERS.length; i++) {
        var e = KP_ENCODERS[i], control = encoderControl(e);
        if (!control) continue;
        grab(controlName(e));
        observe(e, control);
    }
    kpQuiet = false;
    if (on) {
        for (var e2 = 0; e2 < MAX_KNOBS; e2++) {    // the others: dark, they do nothing here
            if (KP_ENCODERS.indexOf(e2) >= 0) continue;
            led(ENC_CC + e2, OFF);
            configure(ENC_CC + e2, CFG_DEFAULT);
        }
        paintKnobPage();
    } else {
        clearOthers = true;
        paint();
    }
    showPage();
    showButtons();
    showEdit();
}

function kpSlot(e) { return e >= 8 ? e - 8 : e; }

// An encoder of the page: its slot's parameter (without its device: the line is short), and
// MIN / MAX with the value as Live shows it (editvalue, from mapper.js), else the %
function kpParam(s) {
    var label = editSlots[s].label, at = label.lastIndexOf("\u203a");
    return at < 0 ? label : label.substring(at + 1).replace(/^\s+/, "");
}

function kpName(e) { return kpParam(kpSlot(e)); }

function kpValue(e) {
    var sl = editSlots[kpSlot(e)], hi = e >= 8, text = hi ? sl.hiText : sl.loText;
    return (hi ? "MAX " : "MIN ") + (text || valueText(hi ? sl.hi : sl.lo));
}

// The main display on this page: the encoder in use, slot and parameter (middle line, whole,
// scrolled), and its value (big); before any, what the encoders do
function kpMain() {
    var e = encInUse;
    if (e === KP_COLOR_ENC) return ["Colour", editColorName];
    if (e < 0 || KP_ENCODERS.indexOf(e) < 0 || !editMapped[kpSlot(e)]) return ["Min 1-4 Max 9-12", editKnobName()];
    var s = kpSlot(e), label = editSlots[s].label, at = label.lastIndexOf("\u203a");
    if (at >= 0) label = kpParam(s) + " (" + label.substring(0, at).replace(/\s+$/, "") + ")";
    return ["S" + (s + 1) + " " + label, kpValue(e)];
}

// The encoder in use (touched or turned) shows its whole name: it scrolls when too long (the
// others show its start). On the EDIT KNOB page, the slot's parameter; else, the knob's name.
var encInUse = -1;
function encName(e) {
    if (knobPage) return KP_ENCODERS.indexOf(e) >= 0 && e !== KP_COLOR_ENC ? kpName(e) : "";
    var k = knobOnEncoder(e);
    return k < 0 ? "" : names[k];
}

function useEncoder(e) {
    encUsedAt = Date.now();
    if (e === encInUse) return;
    if (encInUse >= 0) stopScroll(ENC_CC + encInUse, 0);
    encInUse = e;
    var name = encName(e);
    if (name) scrollText(ENC_CC + e, 0, name, ENC_WIDTH, SCROLL_PASSES);
    if (knobPage) showEdit();                     // the main display follows it
}

// An encoder's name line: scrolled if it is the one in use, else its start
function showEncName(e, text) {
    if (e === encInUse) { scrollText(ENC_CC + e, 0, text, ENC_WIDTH, SCROLL_PASSES); return; }
    stopScroll(ENC_CC + e, 0);
    setText(ENC_CC + e, 0, ascii(text, ENC_WIDTH));
}

function kpPosition(e, cc) {
    send([ENC_STATUS, ENC_CC + e, cc]);
    kpSent[e] = cc;
}

// One encoder of the page: screen (what, value), LED, position
function paintKpEncoder(e) {
    configure(ENC_CC + e, CFG_ENCODER);
    if (e === KP_COLOR_ENC) {
        setText(ENC_CC + e, 0, "COLOUR");
        setText(ENC_CC + e, 1, ascii(editColorName, 24));
        led(ENC_CC + e, slotColour());
        kpPosition(e, editColor * 8 + 4);
        return;
    }
    var s = kpSlot(e), hi = e >= 8, v = hi ? editSlots[s].hi : editSlots[s].lo;
    showEncName(e, kpName(e));
    if (!editMapped[s]) {
        setText(ENC_CC + e, 1, "-");
        led(ENC_CC + e, OFF);
        return;
    }
    setText(ENC_CC + e, 1, ascii(kpValue(e), 24));
    led(ENC_CC + e, rangeColour(v));
    kpPosition(e, Math.round(v * 1.27));
}

// The knob's colour, dim at 0 %, full at 100 % (like a knob's value)
function rangeColour(v) {
    var c = slotColour(), f = LED_MIN + (1 - LED_MIN) * v / 100, out = [];
    for (var i = 0; i < 3; i++) out.push(Math.round(c[i] * f));
    return out;
}

function paintKnobPage() {
    if (!knobPage) return;
    for (var i = 0; i < KP_ENCODERS.length; i++) paintKpEncoder(KP_ENCODERS[i]);
}

// An encoder of the page turned (cc 0-127)
var kpQuiet = false;
var kpTurnAt = [];

function knobPageTurn(e, cc) {
    if (kpQuiet || KP_ENCODERS.indexOf(e) < 0) return;
    if (kpSent[e] === cc) { kpSent[e] = -1; return; }   // the position we sent, echoed
    kpSent[e] = -1;
    var now = Date.now();
    if (now - (kpTurnAt[e] || 0) > TURN_GAP_MS) log("EDIT KNOB turn: encoder " + (e + 1));
    kpTurnAt[e] = now;
    useEncoder(e);
    if (e === KP_COLOR_ENC) {
        var i = Math.min(15, Math.floor(cc / 8));
        if (i !== editColor) outlet(0, "editcolor", i);
        return;
    }
    var s = kpSlot(e), hi = e >= 8;
    if (!editMapped[s]) return;
    var v = Math.round(cc / 1.27), sl = editSlots[s];
    if (hi) sl.hi = v; else sl.lo = v;
    if (!(hi ? sl.hiText : sl.loText)) {         // else: its editvalue follows (no % in between)
        setText(ENC_CC + e, 1, kpValue(e));
        setText(STATIONARY, 2, kpValue(e));
    }
    led(ENC_CC + e, rangeColour(v));
    led(BTN_CC + SLOTS + s, buttonColour(SLOTS + s));
    outlet(0, "editrange", s, hi ? 1 : 0, v);
}

// From mapper.js: slot s's min (which 0) or max (1) as Live shows it ("" : none, the % then)
function editvalue(s, which) {
    var a = arrayfromargs(arguments);
    s = Number(a[0]);
    which = Number(a[1]);
    if (s < 0 || s >= SLOTS) return;
    var text = a.slice(2).join(" "), sl = editSlots[s], key = which ? "hiText" : "loText";
    if (sl[key] === text) return;
    sl[key] = text;
    if (!linked || !knobPage) return;
    var e = which ? s + 8 : s;
    if (editMapped[s]) setText(ENC_CC + e, 1, ascii(kpValue(e), 24));
    if (e === encInUse) setText(STATIONARY, 2, ascii(kpValue(e), 24));
}

// From mapper.js: slot s's range and parameter; the knob's colour
function editslot(s, lo, hi) {
    var a = arrayfromargs(arguments);
    s = Number(a[0]);
    if (s < 0 || s >= SLOTS) return;
    var label = a.slice(3).join(" ");
    var sl = editSlots[s], changed = sl.lo !== Number(lo) || sl.hi !== Number(hi) || sl.label !== label;
    sl.lo = Number(lo); sl.hi = Number(hi); sl.label = label;
    if (!changed || !linked || !knobPage) return;
    paintKpEncoder(s);
    paintKpEncoder(s + 8);
    led(BTN_CC + SLOTS + s, buttonColour(SLOTS + s));
}

function editcolor(i) {
    var a = arrayfromargs(arguments);
    i = Number(a[0]);
    var name = a.slice(1).join(" ");
    if (i === editColor && name === editColorName) return;
    editColor = i;
    editColorName = name;
    if (linked && knobPage) { paintKnobPage(); if (encInUse === KP_COLOR_ENC) showEdit(); }
}

function editstate() {
    var a = arrayfromargs(arguments);
    editKnob = Number(a[0]);
    editListen = Number(a[1]);
    for (var s = 0; s < SLOTS; s++) editMapped[s] = Number(a[2 + s]) ? 1 : 0;
    var parts = (a.slice(2 + SLOTS).join(" ") + " ").split(" | ");
    var status = parts[0].replace(/\s+$/, ""), detail = (parts[1] || "").replace(/\s+$/, "");
    if (detail === "-") detail = "";
    if ((parts[2] || "").replace(/\s+$/, "") === "!") {
        // what just happened: for a moment, then the state before it
        editStatus = status; editDetail = detail;
        editMoment = true;
        if (!editMomentTask) editMomentTask = new Task(safe(endEditMoment), this);
        editMomentTask.schedule(FLASH_MS);
    } else {
        var same = status === editBase[0] && detail === editBase[1];
        editBase = [status, detail];
        if (editMoment && same) { showButtons(); return; }     // the moment stays
        endEditMomentNow();
        editStatus = status; editDetail = detail;
    }
    if (!linked || !editMode) return;
    showEdit();
    showButtons();
}

function endEditMoment() {
    if (!editMoment) return;
    endEditMomentNow();
    editStatus = editBase[0]; editDetail = editBase[1];
    if (linked && editMode) showEdit();
}

function endEditMomentNow() {
    editMoment = false;
    if (editMomentTask) editMomentTask.cancel();
}

// The screen in edit mode, 3 lines, one job each: where you are (the step, "EDIT 1/2 MAP");
// what to do, or the detail of what happened (16 characters, scrolled when longer: a
// parameter's name); in large type the knob edited, or what is going on ("SLOT 2 ?", "SET 2")
var EDIT_TITLES = ["EDIT 1/2 MAP", "EDIT 2/2 RANGE"];
var EDIT_HELP = "1-4 map 5-8 clr";

function editKnobName() { return editKnob >= 0 ? (names[editKnob] || "Knob " + (editKnob + 1)) : ""; }

function showEdit() {
    var lines = knobPage ? kpMain() : editStatus ? [editDetail, editStatus] : [EDIT_HELP, editKnobName()];
    cancelFlash();
    configure(STATIONARY, CFG_REST);
    setText(STATIONARY, 0, EDIT_TITLES[knobPage ? 1 : 0]);
    scrollText(STATIONARY, 1, lines[0], MAIN_WIDTH, 0);
    setText(STATIONARY, 2, ascii(lines[1], 24));
    configure(STATIONARY, SHOW);
}

// ---------------------------------------------------------------- scrolling text
// A text longer than its line scrolls: a pause on its start, one character every SCROLL_MS,
// a pause on its end, then again. The widths are what the lines show (Novation's guide gives
// none: measured on the LC3, to adjust here). The main display's line scrolls as long as it is
// shown; an encoder's (EDIT KNOB page: the one in use) for SCROLL_PASSES passes, then rests on
// its start (its screen goes away on its own).
var MAIN_WIDTH = 16;              // main display, middle line (3-line arrangement)
var ENC_WIDTH = 12;               // encoder display, name line
var SCROLL_MS = 250;
var SCROLL_HOLD = 4;              // ticks of pause at each end
var SCROLL_PASSES = 1;            // an encoder's name: once (its screen is kept up meanwhile)
var OVERLAY_MS = 1500;            // an encoder's screen covers the main display this long
var encUsedAt = 0;                // when an encoder was last touched or turned
var scrolls = {};                 // "target field" -> {target, field, text, width, pos, hold, passes}
var scrollTask = null;
var scrolling = false;

// Shows text on that line; scrolls it if longer than width. passes: 0 = without end
function scrollText(target, field, text, width, passes) {
    var t = ascii(text, 200), key = target + " " + field;
    if (scrolls[key] && scrolls[key].text === t) return;     // already on it: not restarted
    stopScroll(target, field);
    setText(target, field, t.length > width ? t.substring(0, width) : t);
    if (t.length <= width) return;
    scrolls[key] = { target: target, field: field, text: t, width: width, pos: 0,
                     hold: SCROLL_HOLD, passes: passes || 0 };
    if (!scrollTask) scrollTask = new Task(safe(scrollTick), this);
    if (!scrolling) { scrollTask.interval = SCROLL_MS; scrollTask.repeat(); scrolling = true; }
}

function stopScroll(target, field) {
    delete scrolls[target + " " + field];
    for (var k in scrolls) return;
    stopScrollTask();                             // none left: the Task stops
}

function stopScrolls() {
    scrolls = {};
    encInUse = -1;
    stopScrollTask();
}

function stopScrollTask() {
    if (scrollTask && scrolling) scrollTask.cancel();
    scrolling = false;
}

function scrollTick() {
    var any = false;
    for (var key in scrolls) {
        var c = scrolls[key], end = c.text.length - c.width;
        any = true;
        var main = c.target === STATIONARY;
        if (c.hold > 0) {
            c.hold--;
            if (!main) configure(c.target, SHOW);   // an encoder's screen would go away meanwhile
            continue;
        }
        if (c.pos < end) {
            c.pos++;
            if (c.pos === end) c.hold = SCROLL_HOLD;
        } else {                                  // the end shown: back to the start
            c.pos = 0;
            c.hold = SCROLL_HOLD;
            if (c.passes && --c.passes === 0) delete scrolls[key];
        }
        setText(c.target, c.field, c.text.substring(c.pos, c.pos + c.width));
        // the LC3 redraws a screen when told to show it: an encoder's screen (kept up while its
        // name scrolls), the main display unless an encoder's screen covers it
        if (!main) configure(c.target, SHOW);
        else if (Date.now() - encUsedAt > OVERLAY_MS) configure(STATIONARY, SHOW);
    }
    if (!any) stopScrolls();
}

// The 8 bottom buttons: presets, or the slots in edit mode
function showButtons() {
    for (var p = 0; p < PRESETS; p++) led(BTN_CC + p, buttonColour(p));
    if (editMode && editListen >= 0) startEditBlink(); else stopEditBlink();
}

// A mapped slot: the knob's colour at full brightness (its brightest channel at 127), far
// from an empty slot's glow; the default grey becomes white
function slotColour() {
    var c = editKnob >= 0 && colors[editKnob] ? colors[editKnob] : GREY;
    var m = Math.max(c[0], c[1], c[2]);
    if (!m) return [127, 127, 127];
    return [Math.round(c[0] * 127 / m), Math.round(c[1] * 127 / m), Math.round(c[2] * 127 / m)];
}

// The slot recording (waiting for Live) blinks in the knob's colour
function editBlink() {
    if (!editMode || editListen < 0 || !linked) { editBlinking = false; return; }
    editBlinkOn = !editBlinkOn;
    var c = slotColour();
    if (!shiftHeld) led(BTN_CC + editListen, editBlinkOn ? c : OFF);
    editBlinkTask.schedule(BLINK_MS);
}

function startEditBlink() {
    if (!editBlinkTask) editBlinkTask = new Task(editBlink, this);
    if (editBlinking) return;
    editBlinking = true;
    editBlinkOn = false;
    editBlink();
}

function stopEditBlink() {
    if (editBlinkTask) editBlinkTask.cancel();
    editBlinking = false;
    editBlinkOn = false;
}

// ---------------------------------------------------------------- taking the LC3
// The LC3 goes from one LC3 Mapper to another with the arrows (banks), the device's LC3
// button, at Set open, and when the one that has it is deleted. Linking waits for another LC3
// Mapper that still holds the LC3 or is still sending its release: their MIDI would mix (its
// "DAW off" after our "DAW on"). The LC3 Mappers share that state through a Global (same
// Max, all devices).
var linkTries = 0;
var wanted = false;               // this LC3 Mapper is to take the LC3

function tryLink() {
    if (linked || !wanted) return;
    dropStaleOwner();
    var g = sharedState(), delay = 0;
    if (linkTries < MAX_TRIES) {
        if (g.owner && g.owner !== myDeviceId) delay = RETRY_MS;      // not released yet
        else if (g.busyBy !== myDeviceId && g.busyUntil > Date.now()) delay = Math.min(MAX_BUSY_MS, g.busyUntil - Date.now());
    }
    if (delay > 0) {
        linkTries++;
        linkTask.schedule(delay);
        return;
    }
    if (linkTries >= MAX_TRIES)
        log("the LC3 Mapper " + (g.owner || g.busyBy) + " did not release the LC3: taken anyway");
    link();
}

var shared = null;

function sharedState() {
    if (!shared) shared = new Global("mapper_launchcontrol3");
    return shared;
}

// How long the MIDI queued now takes to go out
function queueMs() {
    var msgs = 0, ticks = 0;
    for (var i = 0; i < outQueue.length; i++) {
        if (outQueue[i].ticks !== undefined) ticks += outQueue[i].ticks;
        else msgs++;
    }
    return (ticks + Math.ceil(msgs / PER_TICK)) * PUMP_MS;
}

// ---------------------------------------------------------------- Track buttons: other LC3 Mappers

// Every LC3 Mapper of the Set, by device id, in a Global (all LC3 Mappers see it)
function mapperIds() {
    var g = sharedState(), out = [];
    var ids = String(g.mappers || "").split(" ");
    for (var i = 0; i < ids.length; i++) {
        var id = Number(ids[i]);
        if (id && out.indexOf(id) < 0) out.push(id);
    }
    return out;
}

function setMapperIds(ids) { sharedState().mappers = ids.join(" "); }

function registerMapper() {
    var ids = mapperIds();
    if (ids.indexOf(myDeviceId) < 0) ids.push(myDeviceId);
    setMapperIds(ids);
    publishBank();
}

function unregisterMapper() {
    var ids = mapperIds(), at = ids.indexOf(myDeviceId);
    if (at >= 0) ids.splice(at, 1);
    setMapperIds(ids);
    var g = sharedState();
    if (g.banks) delete g.banks[myDeviceId];
    banksChanged();
}

// ---------------------------------------------------------------- banks
// Each LC3 Mapper is in one of 4 banks (the device's Bank menu, 1 by default; mapper.js
// sends it: "bank n"). In the Global: banks (device id -> bank), bank (the LC3's: the bank of
// the LC3 Mapper that has it), last (bank -> the last LC3 Mapper that had the LC3 there: Page
// Up / Down go back to it; not saved), bankRev (counts changes: the owner redraws its arrows).
var myBank = 1;

function bank(n) {
    n = Math.max(1, Math.min(BANKS, Math.floor(Number(n)) || 1));
    if (n === myBank) return;
    myBank = n;
    if (!ready) return;
    publishBank();
    if (!linked) return;
    var g = sharedState();                   // the LC3 goes along to that bank
    g.bank = myBank;
    if (!g.last) g.last = {};
    g.last[myBank] = myDeviceId;
    log("moved to bank " + myBank + ", the LC3 with it");
    if (!editMode) showIdle();
}

function publishBank() {
    var g = sharedState();
    if (!g.banks) g.banks = {};
    g.banks[myDeviceId] = myBank;
    banksChanged();
}

function banksChanged() {
    var g = sharedState();
    g.bankRev = (g.bankRev || 0) + 1;
}

function bankOf(id) {
    var g = sharedState();
    return (g.banks && g.banks[id]) || 1;
}

// The LC3 Mappers of bank b, in order: the master's, the tracks' (left to right), the return
// tracks'; on a track, left to right
function bankMembers(b) {
    var ids = orderedMappers(), out = [];
    for (var i = 0; i < ids.length; i++) if (bankOf(ids[i]) === b) out.push(ids[i]);
    return out;
}

// The next bank with LC3 Mappers in the direction dir (1 up, -1 down), empty ones skipped;
// this one's when no other has any
function otherBank(dir) {
    for (var i = 1; i < BANKS; i++) {
        var b = ((myBank - 1 + dir * i) % BANKS + BANKS) % BANKS + 1;
        if (bankMembers(b).length) return b;
    }
    return myBank;
}

// Who gets the LC3 in bank b: the last that had it there, else the first
function bankTarget(b) {
    var g = sharedState(), m = bankMembers(b), last = g.last ? g.last[b] : 0;
    return m.indexOf(last) >= 0 ? last : m.length ? m[0] : 0;
}

// Nobody has the LC3: the LC3's bank's (last or first), else the first of the first bank
// with LC3 Mappers
function defaultTarget() {
    var g = sharedState();
    if (g.bank) { var t = bankTarget(g.bank); if (t) return t; }
    for (var b = 1; b <= BANKS; b++) if (bankMembers(b).length) return bankTarget(b);
    return 0;
}

// Sort key of a device path: the master, then tracks, then return tracks; then the numbers
function pathKey(path) {
    var words = String(path).split(" "), key = [];
    var kinds = { master_track: 0, tracks: 1, return_tracks: 2 };
    for (var i = 0; i < words.length; i++) {
        if (kinds[words[i]] !== undefined) key.push(kinds[words[i]]);
        else if (/^\d+$/.test(words[i])) key.push(Number(words[i]));
    }
    return key;
}

function compareKeys(a, b) {
    for (var i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
}

// The LC3 Mappers that still exist, in the Set's order (deleted ones are dropped). Working it
// out reads every LC3 Mapper's path in Live (a LiveAPI each), and one event asks for it several
// times (the screen, the 4 arrows, up to 3 banks; at Set open, every LC3 Mapper): kept in the
// Global, shared by all, while the list and the banks are the same, for ORDER_MS at most (a
// track moved in Live changes the order without telling anyone).
var ORDER_MS = 1000;

function orderedMappers() {
    var g = sharedState(), key = String(g.mappers || "") + "|" + (g.bankRev || 0);
    if (g.orderKey === key && Date.now() - (g.orderAt || 0) < ORDER_MS) return mapperIds();
    var out = computeOrder();
    g.orderKey = String(g.mappers || "") + "|" + (g.bankRev || 0);
    g.orderAt = Date.now();
    return out;
}

function computeOrder() {
    var ids = mapperIds(), list = [];
    for (var i = 0; i < ids.length; i++) {
        var api = new LiveAPI("id " + ids[i]);
        if (!api || Number(api.id) === 0) continue;
        list.push({ id: ids[i], key: pathKey(api.unquotedpath) });
    }
    list.sort(function (a, b) { return compareKeys(a.key, b.key); });
    var out = [];
    for (i = 0; i < list.length; i++) out.push(list[i].id);
    setMapperIds(out);
    return out;
}

function forgetMapper(id) {
    var g = sharedState(), ids = mapperIds(), at = ids.indexOf(id);
    if (at >= 0) { ids.splice(at, 1); setMapperIds(ids); }
    if (g.banks) delete g.banks[id];
    banksChanged();
}

// ---------------------------------------------------------------- Track and Page buttons
// A button is known by a code: channel (0-15) * 128 + CC.

var auxObservers = {};            // control id -> LiveAPI
var auxGrabbed = [];              // control names
var auxArming = false;            // observers report the current value when made: not a press
var navTask = null;
var navDir = 0;

function navName(cc) { return "Mapper_Button_CC" + cc; }

function auxName(code) {
    var ch = code >> 7, cc = code & 0x7F;
    return ch === 0 ? navName(cc) : "Mapper_Ch" + (ch + 1) + "_CC" + cc;
}


// The control for a code, registered once on the surface, observed once by this LC3 Mapper
function auxControl(code) {
    var name = auxName(code);
    var control = idFrom(surface.call("get_control", name));
    if (!control) control = idFrom(surface.call("register_midi_control", name, 0xB0 | (code >> 7), code & 0x7F));
    if (!control) return 0;
    if (!auxObservers[control]) {
        auxArming = true;
        var api = new LiveAPI(auxPressed(code), "id " + control);
        api.property = "value";
        auxObservers[control] = api;
        auxArming = false;
    }
    return control;
}

// Track < > and Page: grabbed (their presses go to this LC3 Mapper only)
function linkAux() {
    var codes = [];
    for (var t = 0; t < TRACK_CHANNELS.length; t++) {
        codes.push(TRACK_CHANNELS[t] * 128 + TRACK_LEFT_CC, TRACK_CHANNELS[t] * 128 + TRACK_RIGHT_CC);
        codes.push(TRACK_CHANNELS[t] * 128 + PAGE_UP_CC, TRACK_CHANNELS[t] * 128 + PAGE_DOWN_CC);
    }
    for (var i = 0; i < codes.length; i++) {
        if (!auxControl(codes[i])) continue;
        grab(auxName(codes[i]));
        auxGrabbed.push(auxName(codes[i]));
    }
}

function releaseAux() {
    auxGrabbed = [];
}

function auxPressed(code) {
    return function (args) {
        if (args[0] !== "value" || !linked || auxArming) return;
        var cc = code & 0x7F, onTrackCh = TRACK_CHANNELS.indexOf(code >> 7) >= 0;
        var dir = !onTrackCh ? 0 : cc === TRACK_RIGHT_CC ? 1 : cc === TRACK_LEFT_CC ? -1 : 0;
        var page = !onTrackCh ? 0 : cc === PAGE_UP_CC ? 1 : cc === PAGE_DOWN_CC ? -1 : 0;
        if (Number(args[1]) <= 0) return;                            // released
        log("key " + (page > 0 ? "Page Up" : page < 0 ? "Page Down" : dir > 0 ? "Track >" : dir < 0 ? "Track <" : "CC " + cc) +
            (shiftHeld ? " with Shift" : "") + (knobPage ? " (EDIT KNOB)" : editMode ? " (EDIT MAP)" : ""));
        if (page > 0 && shiftHeld) {      // Shift + Page Up: show this LC3 Mapper in Live
            if (!focusTask) focusTask = new Task(safe(focus), this);
            focusTask.schedule(0);
            return;
        }
        // Shift + Page Down, and Page Down in edit mode: EDIT MAP -> EDIT KNOB -> off
        if (page < 0 && (shiftHeld || editMode)) {
            if (!editMode) setEdit(true);
            else if (!knobPage) setKnobPage(true);
            else setEdit(false);
            return;
        }
        if (page > 0 && editMode) return;                         // (edit mode: no bank change)
        if (dir && shiftHeld) return;                             // Shift + Track < >: nothing
        if (dir && knobPage) { outlet(0, "editstep", dir); return; }   // previous / next knob
        if (!dir && !page) return;
        // Live does not allow changes from a notification: hand over from a Task
        navDir = dir;
        navBank = page;
        if (!navTask) navTask = new Task(safe(navigate), this);
        navTask.schedule(0);
    };
}

var navBank = 0;

// Track < >: the previous / next LC3 Mapper of the bank (round). Page Up / Down: the next /
// previous bank with LC3 Mappers (round, empty banks skipped), to its last LC3 Mapper.
function navigate() {
    if (!linked || !(navDir || navBank)) return;
    var dir = navDir, page = navBank, next = 0;
    navDir = navBank = 0;
    if (dir) {
        var ids = bankMembers(myBank), at = ids.indexOf(myDeviceId);
        if (ids.length < 2 || at < 0) { log("Track: no other LC3 Mapper in bank " + myBank); return; }
        next = ids[(at + dir + ids.length) % ids.length];
        log("Track " + (dir > 0 ? ">" : "<") + ": LC3 handed to the LC3 Mapper " + next);
    } else {
        var b = otherBank(page);
        if (b === myBank) { log("Page: no LC3 Mapper in another bank"); return; }
        next = bankTarget(b);
        log("Page " + (page > 0 ? "Up" : "Down") + ": bank " + b + ", LC3 handed to the LC3 Mapper " + next);
    }
    handOver(next);
}

// Shift + Page Up: Live shows the LC3 Mapper that has the LC3: its track selected, the device
// selected and the device view open
var focusTask = null;

function focus() {
    if (!linked || !myTrackId) return;
    var view = new LiveAPI("live_set view");
    if (selectedTrackId() !== myTrackId) view.set("selected_track", "id", myTrackId);
    view.call("select_device", "id", myDeviceId);
    new LiveAPI("live_app view").call("show_view", "Detail/DeviceChain");
    log("Shift + Page Up: this LC3 Mapper shown in Live");
}

// The arrows move the LC3 to another LC3 Mapper
function handOver(next) {
    wanted = false;
    unlink();                                // the LC3 stays in DAW mode for it
    var g = sharedState();
    g.handTo = next;                         // read by its poll if the message does not arrive
    messnamed(RECEIVER, "takeover", next);
    handedTo = next;
    if (!giveBackTask) giveBackTask = new Task(safe(giveBack), this);
    giveBackTask.schedule(GIVE_BACK_MS);
}

// ---------------------------------------------------------------- the device's LC3 button
// Takes the LC3 here, from whichever LC3 Mapper has it (its bank becomes the LC3's). The one
// that had it sees it is no longer the owner (its poll) and lets go without a word to the LC3.
var takeTask = null;

function takelc3() {
    if (!ready) return;
    if (!takeTask) takeTask = new Task(safe(takeNow), this);
    takeTask.schedule(0);
}

function takeNow() {
    if (linked) {
        // Already here, but the LC3 may not be (unplugged and plugged back, switched off and
        // on: it starts in its standalone mode): all of it again, DAW mode first
        log("LC3 button: linking the LC3 again (DAW mode, controls, screens)");
        relink();
        return;
    }
    var g = sharedState();
    dropStaleOwner();
    if (g.owner && g.owner !== myDeviceId && g.daw) g.handAt = Date.now();   // in DAW mode: no redraw
    g.handTo = 0;
    log("LC3 button: taking the LC3");
    wanted = true;
    linkTries = MAX_TRIES;           // not waiting for the owner to let go: it sees us take it
    link();
}

// The whole link again, DAW mode included: the LC3 redraws itself, then this LC3 Mapper
// paints it. Edit mode is left (unlink), as when the knob count changes.
function relink() {
    wanted = true;
    lastRelinkAt = Date.now();
    link(true);
}

// ---------------------------------------------------------------- at Set open

var startTask = null;

// The Global outlives a Set (it is Max's, for the whole Live session). An LC3 Mapper of a Set
// closed without telling (or a crash) can be left in it as the one that has the LC3, or
// on its way to another: then no LC3 Mapper of the new Set took the LC3. An owner or a hand-over
// target gone from Live is dropped, and what went with it (its bank, grabs, DAW mode).
function dropStaleOwner() {
    var g = sharedState(), gone = function (id) { return id && id !== myDeviceId && Number(new LiveAPI("id " + id).id) === 0; };
    var stale = false;
    if (gone(g.handTo)) { g.handTo = 0; stale = true; }
    if (gone(g.owner)) {
        log("the LC3 Mapper " + g.owner + " that had the LC3 is gone: the LC3 is free");
        g.owner = 0; g.rescue = 0; g.grabbed = ""; g.daw = false; g.busyUntil = 0;
        stale = true;
    }
    if (stale && !g.owner) { g.bank = 0; g.last = {}; }   // a closed Set's banks
    return stale;
}

// At Set open, nobody has the LC3: to the first LC3 Mapper of bank 1 (else of the first bank
// with LC3 Mappers)
function startup() {
    var g = sharedState();
    dropStaleOwner();
    if (linked || g.owner || g.handTo || wanted) return;
    if (defaultTarget() !== myDeviceId) return;
    log("the LC3 goes to the first LC3 Mapper of bank " + myBank);
    wanted = true;
    linkTries = 0;
    if (!linkTask) linkTask = new Task(safe(tryLink), this);
    linkTask.schedule(0);
}

// A while after the Set opened, nobody has the LC3 (an LC3 Mapper still loading, the surface
// not there yet...): the one startup would choose takes it. Checked a few times.
var SETTLE_OPEN_MS = [2500, 5000, 10000];
var settleTask = null;
var settleCount = 0;

function settle() {
    var g = sharedState();
    dropStaleOwner();
    if (settleCount < SETTLE_OPEN_MS.length) settleTask.schedule(SETTLE_OPEN_MS[settleCount++]);
    if (linked || g.owner || g.handTo || wanted) return;
    if (defaultTarget() !== myDeviceId) return;
    log("nobody has the LC3 since the Set opened: taking it");
    wanted = true;
    linkTries = 0;
    if (!linkTask) linkTask = new Task(safe(tryLink), this);
    linkTask.schedule(0);
}

var handedTo = 0;
var giveBackTask = null;

// The LC3 was handed over and nobody took it: take it back rather than leave it dark
function giveBack() {
    var g = sharedState();
    if (linked || !handedTo || g.owner || g.handTo !== handedTo) { handedTo = 0; return; }
    log("the LC3 Mapper " + handedTo + " did not take the LC3: taken back");
    handedTo = 0;
    g.handTo = 0;
    wanted = true;
    linkTries = MAX_TRIES;
    link();
}

var pollTask = null;

var regrabSeen = 0;

// The controls this LC3 Mapper uses while linked
function ownedNames() {
    var out = [], i;
    for (i = 0; i < links.length; i++) out.push(controlName(links[i].enc), touchName(links[i].enc));
    for (i = 0; i < grabbedButtons.length; i++) out.push(buttonName(grabbedButtons[i]));
    if (shiftGrabbed) out.push(SHIFT_NAME);
    return out.concat(auxGrabbed);
}

var pollCount = 0;
var bankRevSeen = -1;

function poll() {
    pollTask.schedule(POLL_MS);              // first: an error below must not stop the poll
    var g = sharedState();
    checkStall(g);
    if (++pollCount % 10 === 0) {            // once a second
        checkMoved();                        // moved without a selection change
        checkSurface(g);
    }
    if ((g.regrab || 0) !== regrabSeen) {
        regrabSeen = g.regrab || 0;
        if (linked) { var own = ownedNames(); for (var i = 0; i < own.length; i++) grab(own[i]); }
    }
    if (g.handTo === myDeviceId && !linked) takeover(myDeviceId);
    else if (linked && g.owner && g.owner !== myDeviceId) yieldLC3();
    else if (g.rescue && !g.owner && !linked) rescue(g);
    if (linked && (g.bankRev || 0) !== bankRevSeen) {   // LC3 Mappers added, moved, rebanked
        bankRevSeen = g.bankRev || 0;
        if (!knobPage) showNav();
        showPage();
        if (!editMode && !flashing) showIdle();
    }
}

// The poll runs every POLL_MS on Max's low-priority thread, as the Live API does: when it runs
// late, Live kept that thread busy (a device added or deleted, a Set loading...). Logged once
// per freeze, by the first LC3 Mapper that sees it, with how long it lasted.
var STALL_MS = 300;
var lastPollAt = 0;

function checkStall(g) {
    var now = Date.now(), late = lastPollAt ? now - lastPollAt - POLL_MS : 0;
    lastPollAt = now;
    if (late < STALL_MS || g.stallLogged > now - late) return;
    g.stallLogged = now;
    log("stall: Live busy for " + late + " ms (" + mapperIds().length + " LC3 Mappers in the Set)");
}

// Once a second. Linked: Live made its control surfaces again (the LC3 unplugged and plugged
// back, its MIDI ports changed): linked again on the new MaxForLive surface (one get). To take
// the LC3 but the surface was missing (Live still starting): tried again.
function checkSurface(g) {
    if (linked) {
        var key = surfacesKey();
        if (key === surfacesSeen) { if (pollCount % (PROBE_EVERY * 10) === 0) probeLC3(); return; }
        surfacesSeen = key;
        if (!findSurface()) { status("No MaxForLive", THEME.error); return; }
        log("Live's control surfaces changed: linking the LC3 again");
        relink();
    } else if (wanted && !g.owner && !(g.busyUntil > Date.now())) {
        if (surfacesKey() === surfacesSeen) return;     // still no MaxForLive surface
        log("a control surface came up: taking the LC3");
        link();
    }
}

// ---------------------------------------------------------------- is the LC3 there?
// The LC3 can be switched on after the Set opened (e.g. plugged into a Push 3 switched on
// later): the link's MIDI went nowhere, and it starts in its standalone mode. Live keeps the
// same MaxForLive surface, so nothing else tells. Every PROBE_EVERY s the LC3 Mapper that has
// the LC3 asks it who it is (MIDI Device Inquiry, through the surface: send_receive_sysex).
// Nobody answering twice in a row: the LC3 is away. Answering again after that: it was just
// switched on or plugged in, linked again (at most once per RELINK_MIN_MS).
var PROBE_EVERY = 2;              // seconds
var IDENTITY_REQUEST = [0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7];
var NOVATION = [0x00, 0x20, 0x29];
var PROBE_TIMEOUT = 0.5;          // s
var RELINK_MIN_MS = 5000;
var probeApi = null;
var lc3Seen = "unknown";          // "present", "absent" (no answer twice), "unknown"
var probeMisses = 0;
var probeLogged = false;
var lastRelinkAt = 0;

function probeLC3() {
    if (!linked || !surface) return;
    if (!probeApi || String(probeApi.id) !== String(surface.id)) probeApi = new LiveAPI(safe(probeReply), "id " + surface.id);
    var back = probeApi.call.apply(probeApi, ["send_receive_sysex"].concat(IDENTITY_REQUEST, ["timeout", PROBE_TIMEOUT]));
    if (back !== undefined && back !== null && String(back) !== "") probeReply(back);
}

// The answer (or "timeout"), from the call or its LiveAPI's callback
function probeReply(args) {
    var a = [].concat(args === undefined || args === null ? [] : args);
    var text = a.join(" ");
    if (!probeLogged) { probeLogged = true; log("LC3 probe: " + (text || "(empty)")); }
    if (/timeout/.test(text)) return lc3Answered(false);
    var nums = [];
    for (var i = 0; i < a.length; i++) if (!isNaN(Number(a[i]))) nums.push(Number(a[i]));
    for (i = 0; i + 2 < nums.length; i++)
        if (nums[i] === NOVATION[0] && nums[i + 1] === NOVATION[1] && nums[i + 2] === NOVATION[2]) return lc3Answered(true);
}

function lc3Answered(yes) {
    if (!yes) {
        if (++probeMisses >= 2 && lc3Seen !== "absent") {
            lc3Seen = "absent";
            log("the LC3 does not answer (switched off or unplugged?)");
        }
        return;
    }
    probeMisses = 0;
    var was = lc3Seen;
    lc3Seen = "present";
    if (was !== "absent" || !linked || Date.now() - lastRelinkAt < RELINK_MIN_MS) return;
    log("the LC3 answers again (switched on or plugged in): linking it again");
    relink();
}

// The LC3 Mapper that had the LC3 was deleted: one of the others takes it. All of them work out
// the same one: the last (else the first) LC3 Mapper of the LC3's bank, else the first of the
// first bank with LC3 Mappers. A search left unanswered is dropped after a few seconds.
var RESCUE_MS = 5000;

function rescue(g) {
    if (Date.now() - g.rescue > RESCUE_MS) {      // nobody took it: not left dark in DAW mode
        g.rescue = 0;
        dawCheck();
        return;
    }
    var target = rescueTarget(g);
    if (!target) { g.rescue = 0; return; }
    if (target !== myDeviceId) return;
    g.rescue = 0;
    log("the LC3 Mapper that had the LC3 was deleted: taking it");
    wanted = true;
    linkTries = 0;
    if (!linkTask) linkTask = new Task(safe(tryLink), this);
    linkTask.schedule(0);
}

function rescueTarget(g) { return defaultTarget(); }

// Another LC3 Mapper hands the LC3 to the one with this id
function takeover(id) {
    if (!ready || Number(id) !== myDeviceId || linked) return;
    var g = sharedState();
    if (g.handTo === myDeviceId) g.handTo = 0;
    log("taking the LC3 (handed over)");
    wanted = true;
    linkTries = 0;
    if (!linkTask) linkTask = new Task(safe(tryLink), this);
    linkTask.schedule(0);
}

// ---------------------------------------------------------------- inlet

function bang() {
    thePatcher = this.patcher;
    ready = true;
    myTrackId = findMyTrack();
    dropStaleOwner();
    if (mapperIds().length === 0) { sharedState().bank = 0; sharedState().last = {}; }   // a new Set
    registerMapper();
    if (!startTask) log("start: " + mapperIds().length + " LC3 Mappers in the Set, LC3 with " + (sharedState().owner || "nobody"));
    if (!startTask) {
        startTask = new Task(safe(startup), this);
        startTask.schedule(START_MS);
        settleTask = new Task(safe(settle), this);
        settleCount = 0;
        settleTask.schedule(SETTLE_OPEN_MS[settleCount++]);
    }
    if (!pollTask) {
        pollTask = new Task(safe(poll), this);
        pollTask.schedule(POLL_MS);
    }
    observeNames();
    if (!linked) status("Take LC3", THEME.dim);
}

function knobcount(n) {
    n = Math.floor(n);
    if (n === knobCount) return;
    knobCount = n;
    if (!linked) return;
    var editing = editMode;
    link();                      // other encoders, same knobs (unlink leaves edit mode)
    if (editing) setEdit(true);
}

function knobname(k) {
    var a = arrayfromargs(arguments);
    k = Number(a.shift());
    var text = a.join(" ");
    if (k < 0 || k >= MAX_KNOBS || text === names[k]) return;
    names[k] = text;
    if (linked && editMode && k === editKnob) showEdit();
    var l = linked && !knobPage ? linkFor(k) : null;
    if (!l) return;
    showEncName(l.enc, text);
}

function knobvalue(k, v) {
    if (k < 0 || k >= MAX_KNOBS) return;
    values[k] = v;
    var l = linked ? linkFor(k) : null;
    if (!l) return;
    var cc = Math.round(v * 1.27);
    // A value the encoder sent (it is there, or already further: a fast turn sends many
    // values before the first comes back) is not sent to it: that made it jump back.
    // Values come back in order: drop that one and the ones before it. Any other value
    // (preset recall, mouse, automation) moves the encoder.
    var at = l.pending.indexOf(cc);
    if (at >= 0) l.pending.splice(0, at + 1);
    if (knobPage) return;                  // the encoders edit ranges: shown when leaving it
    if (at < 0) setPosition(l, cc);
    if (!texts[k]) setText(ENC_CC + l.enc, 1, valueText(v));   // else: its knobtext follows
    ledLater(k);
}

function knobtext(k) {
    var a = arrayfromargs(arguments);
    k = Number(a.shift());
    var text = a.join(" ");
    if (k < 0 || k >= MAX_KNOBS || text === texts[k]) return;
    texts[k] = text;
    var l = linked && !knobPage ? linkFor(k) : null;
    if (l) setText(ENC_CC + l.enc, 1, shownValue(k));
}

// The colours are screen colours (Live's clip palette). An LED's light grows with its level
// and green is the brightest: a red like FF3636 (127 27 27) showed pink on the LC3. Screen
// RGB is gamma-encoded, LED levels are linear: decode it (gamma 2.2), the small channels
// then fall near 0 and the colour reads as on screen.
function ledLevel(v) { return Math.round(127 * Math.pow(Math.max(0, Math.min(127, v)) / 127, LED_GAMMA)); }

function knobcolor(k, r, g, b) {
    if (k < 0 || k >= MAX_KNOBS) return;
    var c = [ledLevel(r), ledLevel(g), ledLevel(b)];
    if (c.join() === colors[k].join()) return;
    colors[k] = c;
    if (linked && editMode && k === editKnob) showButtons();
    if (knobPage) { if (k === editKnob) paintKnobPage(); return; }
    var l = linked ? linkFor(k) : null;
    if (l) led(ENC_CC + l.enc, ledColour(k));
}

function presetstate(p, st) {
    if (p < 0 || p >= PRESETS || presetStates[p] === st) return;
    presetStates[p] = st;
    if (!linked) return;
    if (!blinkOn && !editMode) led(BTN_CC + p, buttonColour(p));
}

// Deleted (the device, or its track). Had it the LC3: another LC3 Mapper takes it (see rescue);
// the last LC3 Mapper of the Set: the LC3 is let go entirely (controls released, standalone).
function notifydeleted() {
    var g = sharedState();
    log("deleted" + (linked ? " (it had the LC3)" : ""));
    var had = linked;
    unregisterMapper();
    var others = mapperIds().length > 0;
    // Others left: let go as in a hand-over (DAW mode, LEDs and grabs stay; the next LC3 Mapper
    // paints over them): no DAW off / on, no release then grab again (each rebuilds Live's
    // MIDI map). The last one: the LC3 back to standalone at once.
    if (had && others) unlink(); else unlink(true);
    if (!others) {
        g.rescue = 0;
        g.handTo = 0;
        g.bank = 0;
        g.last = {};
        if (g.daw && !g.owner) {                 // left in DAW mode (a hand-over under way)
            send([FEATURE, TOUCH_EVENTS, 0x00]);
            send(DAW_NOTE.concat([0x00]));
            g.daw = false;
        }
        releaseAll();
        g.owner = 0;
        log("the last LC3 Mapper of the Set deleted: the LC3 let go");
    } else if (had) g.rescue = Date.now();      // the others find who takes it
    if (others && grabbedNames().length) {
        // Live may drop this device's grabs with it: the owner grabs its controls again
        g.grabbed = "";
        g.regrab = (g.regrab || 0) + 1;
    }
    flush();
    sharedState().busyUntil = 0;   // sent: nothing to wait for
    // nothing of this LC3 Mapper keeps running or listening (Max frees it; not relied on)
    dropObservers();
    for (var n = 0; n < nameObservers.length; n++) nameObservers[n].property = "";
    var ts = [pollTask, startTask, settleTask, linkTask, takeTask, giveBackTask, dawCheckTask, ledTask,
              blinkTask, editBlinkTask, navTask, focusTask, pumpTask, scrollTask, flashTask, editMomentTask];
    for (var t = 0; t < ts.length; t++) if (ts[t]) ts[t].cancel();
    ready = false;
}
