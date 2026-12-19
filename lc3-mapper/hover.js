// LC3 Mapper — an invisible area over a knob's name (one v8ui per knob, embedded by build.py):
// tells mapper.js when the mouse is over it (it then scrolls a long name) and when it is
// clicked (the knob is selected, as a click on the name did). Draws nothing.
// Outlet: "hover 1" / "hover 0", "click" (build.py prepends "hov <knob>").
inlets = 1;
outlets = 1;
mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

var over = false;

function paint() {}

function onidle(x, y, but) {
    if (over) return;
    over = true;
    outlet(0, "hover", 1);
}

function onidleout() {
    if (!over) return;
    over = false;
    outlet(0, "hover", 0);
}

function onclick(x, y) { outlet(0, "click"); }
