// Arpeggiation's step view: draws the sequence and edits it with the mouse. Embedded in
// Arpeggiation.amxd by build.py as a [v8ui] (embed 1); keep it ES5-compatible.
//
// It holds a copy of the pattern for drawing. An edit is drawn at once and sent to the device
// script as "edit step field value" (field 0 on, 1 note, 2 velocity, 3 gate), which stores it
// and sends the pattern back.
//
// Messages in (from the device script):
//   pat on note vel gate ...   the 32 steps (4 values each)
//   steps n                    steps in use (1..32)
//   tab i                      0 Notes (7 rows, 1 = lowest note at the bottom), 1 Velocity,
//                              2 Gate (a bar per step, 0..100 %)
//   play i                     the step playing (-1: none)
//
// Layout (box 408 × 122, = build.py STEP_VIEW): a label column 26 wide, then the steps;
// note rows (7 × 11) or bars from y 2, the ON row at y 84 (12 high), the playhead at y 100,
// step numbers from y 105.

autowatch = 0;
inlets = 1;
outlets = 1;

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

var MAX_STEPS = 32, ROWS = 7;
var LBL_W = 26, TOP = 2, ROW_H = 11, ON_Y = 84, ON_H = 12, PH_Y = 100, NUM_Y = 105;
var LANE_H = ROWS * ROW_H - 3;     // bar height at 100 %

var C = {                          // design system tokens
    bg: [0.082, 0.086, 0.098, 1], row: [0.133, 0.137, 0.165, 1], surf: [0.188, 0.196, 0.22, 1],
    text: [0.88, 0.89, 0.91, 1], dim: [0.47, 0.49, 0.54, 1], accent: [1.0, 0.66, 0.26, 1],
    tie: [1.0, 0.66, 0.26, 0.45], shade: [1, 1, 1, 0.025], empty: [1, 1, 1, 0.03],
    head: [0.88, 0.89, 0.91, 0.5]
};

var on = [], note = [], vel = [], gate = [];
for (var i = 0; i < MAX_STEPS; i++) { on.push(1); note.push(i % 3 + 1); vel.push(100); gate.push(100); }
var stepsUsed = 16, tabIndex = 0, playing = -1;

// ---------------------------------------------------------------- messages

function pat() {
    var a = arrayfromargs(arguments);
    for (var s = 0; s < MAX_STEPS && s * 4 + 3 < a.length; s++) {
        on[s] = a[s * 4] ? 1 : 0;
        note[s] = a[s * 4 + 1];
        vel[s] = a[s * 4 + 2];
        gate[s] = a[s * 4 + 3];
    }
    mgraphics.redraw();
}
function steps(n) { stepsUsed = Math.max(1, Math.min(MAX_STEPS, n | 0)); mgraphics.redraw(); }
function tab(i) { tabIndex = i | 0; mgraphics.redraw(); }
function play(i) { playing = i | 0; mgraphics.redraw(); }

// ---------------------------------------------------------------- geometry

function width() { return mgraphics.size[0]; }
function stepW() { return (width() - LBL_W) / stepsUsed; }
function stepX(s) { return LBL_W + s * stepW(); }
function stepAt(x) {
    var s = Math.floor((x - LBL_W) / stepW());
    return s < 0 || s >= stepsUsed ? -1 : s;
}
function rowY(n) { return TOP + (ROWS - n) * ROW_H; }    // note 1 at the bottom
function noteAt(y) { return Math.max(1, Math.min(ROWS, ROWS - Math.floor((y - TOP) / ROW_H))); }
function laneValue(y) { return Math.round(Math.max(0, Math.min(1, (TOP + LANE_H + 1 - y) / LANE_H)) * 100); }

// The step whose note an OFF step s holds: the last ON step before it (round the loop).
function tiedFrom(s) {
    for (var k = 1; k < stepsUsed; k++) {
        var t = (s - k + stepsUsed) % stepsUsed;
        if (on[t]) return t;
    }
    return -1;
}

// ---------------------------------------------------------------- drawing

function rect(x, y, w, h, color, radius) {
    mgraphics.set_source_rgba(color);
    if (radius) mgraphics.rectangle_rounded(x, y, w, h, radius, radius);
    else mgraphics.rectangle(x, y, w, h);
    mgraphics.fill();
}

function text(x, y, w, t, color, size, bold, align) {
    mgraphics.select_font_face(bold ? "Ableton Sans Bold" : "Ableton Sans Medium");
    mgraphics.set_font_size(size);
    mgraphics.set_source_rgba(color);
    var tw = mgraphics.text_measure(t)[0];
    var tx = align === "right" ? x + w - tw : (align === "center" ? x + (w - tw) / 2 : x);
    mgraphics.move_to(tx, y);
    mgraphics.show_text(t);
}

function paint() {
    var sw = stepW(), cw = sw - (sw > 14 ? 2 : 1);
    var gridW = width() - LBL_W;
    rect(0, 0, width(), mgraphics.size[1], C.bg);

    // rows (all alike), or the lane's background, and the scale
    if (tabIndex === 0) {
        for (var n = 1; n <= ROWS; n++) {
            rect(LBL_W, rowY(n), gridW, ROW_H - 1, C.row);
            text(0, rowY(n) + 8.5, LBL_W - 3, String(n), C.text, 8, true, "right");
        }
    } else {
        rect(LBL_W, TOP, gridW, ROWS * ROW_H - 1, C.row);
        text(0, TOP + 6, LBL_W - 3, "100", C.dim, 7.5, false, "right");
        text(0, TOP + ROWS * ROW_H / 2 + 3, LBL_W - 3, "50", C.dim, 7.5, false, "right");
        text(0, TOP + ROWS * ROW_H - 3, LBL_W - 3, "0", C.dim, 7.5, false, "right");
    }
    for (var b = 4; b < stepsUsed; b += 8)          // every other beat of 4 steps, shaded
        rect(stepX(b), TOP, Math.min(4, stepsUsed - b) * sw, ROWS * ROW_H - 1, C.shade);

    for (var s = 0; s < stepsUsed; s++) {
        var x = stepX(s);
        if (tabIndex === 0) {
            if (on[s]) rect(x + 1, rowY(note[s]) + 1, cw - 1, ROW_H - 3, C.accent, 2);
            else {
                var t = tiedFrom(s);                // a tie: the held note goes on
                if (t >= 0) rect(x - 1, rowY(note[t]) + 3, cw + 1, ROW_H - 7, C.tie);
            }
        } else {
            var v = tabIndex === 1 ? vel[s] : gate[s];
            if (on[s]) {
                var h = Math.max(2, LANE_H * v / 100);
                rect(x + 1, TOP + 1, cw - 1, LANE_H - h, C.empty);
                rect(x + 1, TOP + 1 + LANE_H - h, cw - 1, h, C.accent, 1);
            } else {
                rect(x + 1, TOP + LANE_H - 1, cw - 1, 2, C.surf);   // no value of its own
            }
        }
        rect(x + 1, ON_Y, cw - 1, ON_H, on[s] ? C.accent : C.surf, 2);
        if (s === playing) {
            rect(x + 1, PH_Y, cw - 1, 3, C.text);
            mgraphics.set_source_rgba(C.head);
            mgraphics.set_line_width(1);
            mgraphics.rectangle(x + 0.5, TOP - 0.5, cw, ROWS * ROW_H);
            mgraphics.stroke();
        }
        if (s % 4 === 0) text(x, NUM_Y + 8, 20, String(s + 1), C.dim, 8, false, "left");
    }
    text(0, ON_Y + 9, LBL_W - 3, "ON", C.dim, 8, true, "right");
}

// ---------------------------------------------------------------- editing

// What a drag does, set by the click: "note" paints notes (and turns steps on), "lane" draws
// bars, "on" sets steps ON or OFF (as the first one clicked became), "" nothing.
var drag = "", dragOn = 1, lastStep = -1;

function setField(s, f, v) {
    if (f === 0) on[s] = v; else if (f === 1) note[s] = v; else if (f === 2) vel[s] = v; else gate[s] = v;
    outlet(0, "edit", s, f, v);
}

function onclick(x, y) {
    var s = stepAt(x);
    drag = "";
    lastStep = s;
    if (s < 0) return;
    if (y >= ON_Y - 2 && y < ON_Y + ON_H + 2) {
        drag = "on";
        dragOn = on[s] ? 0 : 1;
        setField(s, 0, dragOn);
    } else if (y >= TOP && y < TOP + ROWS * ROW_H) {
        if (tabIndex === 0) {
            var n = noteAt(y);
            if (on[s] && note[s] === n) { setField(s, 0, 0); }     // its own note again: OFF (a tie)
            else {
                drag = "note";
                if (note[s] !== n) setField(s, 1, n);
                if (!on[s]) setField(s, 0, 1);
            }
        } else if (on[s]) {
            drag = "lane";
            setField(s, tabIndex === 1 ? 2 : 3, laneValue(y));
        }
    }
    mgraphics.redraw();
}

function ondrag(x, y, button) {
    if (!button) { drag = ""; return; }
    var s = stepAt(x);
    if (s < 0 || !drag) return;
    if (drag === "on") { if (on[s] !== dragOn) setField(s, 0, dragOn); }
    else if (drag === "note") {
        var n = noteAt(y);
        if (note[s] !== n) setField(s, 1, n);
        if (!on[s]) setField(s, 0, 1);
    } else if (drag === "lane" && on[s]) {
        var f = tabIndex === 1 ? 2 : 3, v = laneValue(y);
        if ((f === 2 ? vel[s] : gate[s]) !== v) setField(s, f, v);
    }
    lastStep = s;
    mgraphics.redraw();
}
