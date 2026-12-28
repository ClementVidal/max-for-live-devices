// Performance harness: several LC3 Mappers (launchcontrol.js) in one fake Live set, sharing a
// Global, with a virtual clock. Counts the Live API work each event costs: LiveAPI objects
// made, get / call / set, observer callbacks, observers alive, Task runs, MIDI messages.
//   node lc3-mapper/test/perf.js            the table for 1, 4 and 16 LC3 Mappers
// Not a test (nothing asserted): numbers for PERFORMANCE.md. Run it before and after a change.
var fs = require("fs");
var path = require("path");
var vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "launchcontrol.js"), "utf8");

function run(nMappers) {
    // ---- the fake Live set: n tracks with an LC3 Mapper each, then 2 tracks without
    var live = {
        1: { type: "Application", path: "live_app", control_surfaces: [0, 50] },
        2: { type: "SongView", path: "live_set view" },
        3: { type: "AppView", path: "live_app view" },
        50: { type: "MaxForLive" }
    };
    var tracks = [];
    function addTrack(i) {
        var id = 1000 + i;
        live[id] = { type: "Track", name: "Track " + (i + 1), devices: [], parent: 0, path: "live_set tracks " + i };
        tracks.push(id);
        return id;
    }
    for (var t = 0; t < nMappers + 2; t++) addTrack(t);
    var selected = tracks[0];
    var registered = {}, nextControl = 5000;
    var now = 0;
    var c = { api: 0, get: 0, call: 0, set: 0, cb: 0, task: 0, midi: 0, grab: 0 };
    var observers = [];
    var tasks = [];
    var globals = {};
    var instances = [];

    function placeDevice(devId, trackId, index) {
        live[devId] = { type: "MaxDevice", name: "LC3 Mapper", parent: trackId };
        live[trackId].devices.splice(index, 0, devId);
        repath();
    }
    function repath() {
        tracks.forEach(function (tid, ti) {
            live[tid].path = "live_set tracks " + ti;
            live[tid].devices.forEach(function (d, di) { live[d].path = "live_set tracks " + ti + " devices " + di; });
        });
    }

    function makeLiveAPI(thisDevice) {
        function LiveAPI(a, b) {
            c.api++;
            var cb = typeof a === "function" ? a : null;
            var p = cb ? b : a;
            var id = 0;
            if (/^id /.test(p)) id = Number(p.slice(3));
            else if (p === "this_device") id = thisDevice;
            else for (var k in live) if (live[k].path === p) id = Number(k);
            if (!live[id]) id = 0;
            this.id = String(id);
            this.type = id ? live[id].type : undefined;
            this.unquotedpath = id ? (live[id].path || "") : "";
            this.cb = cb;
            this.dev = thisDevice;
            var prop = "", self = this;
            Object.defineProperty(this, "property", {
                get: function () { return prop; },
                set: function (v) {
                    prop = v;
                    var at = observers.indexOf(self);
                    if (v && at < 0) observers.push(self);
                    if (!v && at >= 0) observers.splice(at, 1);
                    if (v) self.notify();      // Max reports the value at once
                }
            });
        }
        LiveAPI.prototype.notify = function () {
            if (!this.cb || !this.property) return;
            c.cb++;
            var o = live[Number(this.id)] || {};
            if (this.property === "selected_track") this.cb(["selected_track", "id", selected]);
            else if (this.property === "value") this.cb(["value", o.value || 0]);
            else if (this.property === "name") this.cb(["name", o.name]);
        };
        LiveAPI.prototype.get = function (prop) {
            c.get++;
            var o = live[Number(this.id)];
            if (!o) return ["id", 0];
            if (prop === "name") return [o.name];
            if (prop === "canonical_parent") return ["id", o.parent || 0];
            if (prop === "selected_track") return ["id", selected];
            if (prop === "devices" || prop === "control_surfaces") {
                var out = [];
                (o[prop] || []).forEach(function (i) { out.push("id", i); });
                return out;
            }
            return [0];
        };
        LiveAPI.prototype.set = function (prop) {
            c.set++;
            var a = Array.prototype.slice.call(arguments, 1);
            if (prop === "selected_track") select(Number(a[a.length - 1]));
        };
        LiveAPI.prototype.call = function (fn) {
            c.call++;
            var a = Array.prototype.slice.call(arguments, 1);
            if (this.id !== "50") return;
            if (fn === "send_midi") { c.midi++; return; }
            if (fn === "get_control") return registered[a[0]] ? ["id", registered[a[0]]] : ["id", 0];
            if (fn === "register_midi_control") {
                var id = nextControl++;
                registered[a[0]] = id;
                live[id] = { type: "MidiControl", value: 0 };
                return ["id", id];
            }
            if (fn === "grab_control" || fn === "release_control") c.grab++;
        };
        return LiveAPI;
    }

    function makeTask(dev) {
        function T(fn, obj) { this.fn = fn; this.obj = obj; this.dev = dev; this.due = -1; this.running = false; this.interval = 0; tasks.push(this); }
        T.prototype = Task.prototype;
        return T;
    }
    function Task() {}
    Task.prototype.schedule = function (ms) { this.due = now + (ms || 0); };
    Task.prototype.repeat = function () { this.running = true; this.due = now; };
    Task.prototype.cancel = function () { this.running = false; this.due = -1; };
    function advance(ms) {
        var end = now + ms;
        for (var guard = 0; guard < 1e6; guard++) {
            var next = null;
            tasks.forEach(function (t) { if (t.due >= 0 && t.due <= end && (!next || t.due < next.due)) next = t; });
            if (!next) break;
            now = next.due;
            next.due = next.running ? now + (next.interval || 10) : -1;
            c.task++;
            next.fn.call(next.obj);
        }
        now = end;
    }

    function select(trackId) {
        selected = trackId;
        observers.slice().forEach(function (o) { if (o.property === "selected_track") o.notify(); });
    }

    function addMapper(trackIndex, index) {
        var devId = 2000 + instances.length;
        placeDevice(devId, tracks[trackIndex], index || 0);
        var sandbox = {
            LiveAPI: makeLiveAPI(devId), Task: makeTask(devId), JSON: JSON, Math: Math, Number: Number, String: String,
            Global: function (name) { return globals[name] || (globals[name] = {}); },
            outlet: function () {},
            arrayfromargs: function (a) { return Array.prototype.slice.call(a); },
            post: function () {},
            messnamed: function (to, sel, v) {
                instances.forEach(function (inst) { if (!inst.deleted && sel === "takeover") inst.sb.takeover(v); });
            }
        };
        vm.createContext(sandbox);
        vm.runInContext(SRC, sandbox);
        sandbox.patcher = { getnamed: function () { return { message: function () {}, setattr: function () {} }; } };
        var inst = { sb: sandbox, dev: devId, deleted: false };
        instances.push(inst);
        sandbox.knobcount(16);
        sandbox.bang();
        return inst;
    }

    function deleteMapper(inst) {
        inst.sb.notifydeleted();
        inst.deleted = true;
        // Max frees the instance: its tasks and observers go with it
        tasks.forEach(function (t) { if (t.dev === inst.dev) t.cancel(); });
        observers = observers.filter(function (o) { return o.dev !== inst.dev; });
        var tr = live[live[inst.dev].parent];
        tr.devices.splice(tr.devices.indexOf(inst.dev), 1);
        delete live[inst.dev];
        repath();
    }

    function moveControl(name, v) {
        var id = registered[name];
        live[id].value = v;
        observers.slice().forEach(function (o) { if (o.property === "value" && o.id === String(id)) o.notify(); });
    }

    function owner() {
        var g = globals.mapper_launchcontrol3 || {};
        for (var i = 0; i < instances.length; i++) if (instances[i].dev === g.owner) return instances[i];
        return null;
    }

    function measure(label, fn, ms) {
        for (var k in c) c[k] = 0;
        fn();
        advance(ms);
        var r = { event: label };
        for (k in c) r[k] = c[k];
        r.observers = observers.length;
        return r;
    }

    var rows = [];
    rows.push(measure("Set loads (" + nMappers + " Mappers)", function () {
        for (var i = 0; i < nMappers; i++) addMapper(i);
    }, 2000));
    rows.push(measure("idle, 10 s", function () {}, 10000));
    // the second half of the LC3 Mappers in bank 2 (the first half stays in bank 1)
    if (nMappers > 1) rows.push(measure("half the Mappers moved to bank 2", function () {
        for (var i = Math.ceil(nMappers / 2); i < nMappers; i++) instances[i].sb.bank(2);
    }, 1000));
    rows.push(measure("select a track (moves nothing)", function () { select(tracks[nMappers]); select(tracks[0]); }, 1000));
    rows.push(measure("encoder turned (100 values)", function () {
        for (var v = 0; v < 100; v++) moveControl("Mapper_Encoder_1", v);
    }, 500));
    rows.push(measure("Track > (hand-over)", function () {
        moveControl("Mapper_Button_CC102", 127); moveControl("Mapper_Button_CC102", 0);
    }, 1500));
    if (nMappers > 1) rows.push(measure("Page Up (to bank 2)", function () {
        moveControl("Mapper_Button_CC106", 127); moveControl("Mapper_Button_CC106", 0);
    }, 1500));
    if (nMappers > 1) rows.push(measure("Take LC3 button (another Mapper)", function () {
        instances[0].sb.takelc3();
    }, 1500));
    rows.push(measure("add a Mapper", function () {
        addMapper(nMappers + 1);
    }, 2000));
    rows.push(measure("move a Mapper to another track", function () {
        var inst = instances[instances.length - 1];
        var from = live[live[inst.dev].parent];
        from.devices.splice(from.devices.indexOf(inst.dev), 1);
        live[inst.dev].parent = tracks[nMappers];
        live[tracks[nMappers]].devices.push(inst.dev);
        repath();
        select(tracks[nMappers]);       // dropped there: Live selects that track (changes nothing)
    }, 1500));
    rows.push(measure("delete the Mapper that has the LC3", function () {
        var o = owner();
        if (o) deleteMapper(o);
    }, 1500));
    var ownerAfter = owner();
    rows.push(measure("idle after, 10 s", function () {}, 10000));
    return { rows: rows, linkedAfterDelete: !!ownerAfter, ownerTrackSelected: ownerAfter ? live[ownerAfter.dev].parent === selected : false };
}

var COLS = ["event", "api", "get", "call", "cb", "task", "midi", "grab", "observers"];
[1, 4, 16].forEach(function (n) {
    var res = run(n);
    console.log("\n=== " + n + " LC3 Mapper" + (n > 1 ? "s" : "") + " ===");
    console.log(COLS.join(" | "));
    res.rows.forEach(function (r) { console.log(COLS.map(function (k) { return r[k]; }).join(" | ")); });
    console.log("after deleting the owner: LC3 linked again: " + res.linkedAfterDelete);
});
