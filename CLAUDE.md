@AGENTS.md

# Repo conventions

Target: Ableton Live 12.4, Max 9.1.4, macOS.

- **One folder per Max for Live device, at the repo root** (e.g. `lc3-mapper/`). Everything a
  device needs lives in its folder: `build.py` (generates the `.amxd` with MaxPyLang), any `.js`
  logic files, tests, and a `README.md`. Shared tooling stays at the root (`requirements.txt`,
  `.venv/`, `.claude/`).
- The `.amxd` is generated: edit `build.py` / the `.js` files, then rebuild with
  `.venv/bin/python <device>/build.py`. Commit the rebuilt `.amxd` with the sources.
- Each device must be **a single `.amxd` file** the user can drag into Live: JS logic is kept in
  a `.js` source file and embedded at build time as `[v8 @embed 1]` (see `lc3-mapper/build.py`).
  Keep the JS ES5-compatible. Test it outside Max with Node and a fake `LiveAPI`
  (see `lc3-mapper/test/`): `node <device>/test/*.test.js`.
- The Cycling '74 reference (docs.cycling74.com) is reachable from this environment: check
  objects and APIs there rather than from memory.
- **UI follows the design system** in `.claude/skills/m4l-design-system/SKILL.md` (dark theme,
  tokens, layout, component styles). Read it before building or changing a device's UI, and
  extend it whenever a device adds a component, a state or a rule, so all devices look alike.
- **Every version of a device** (its `VERSION` in `build.py`):
  1. add the version's entry to the README's `## Versions` (the release note);
  2. update the reference manual's source, `<device>/manual/manual.md` (in English, no
     mock-ups or pictures of the device), for every change of behaviour, control or UI, and
     add the version to its `## Version history`; then rebuild the PDF with
     `.venv/bin/python <device>/manual/build_manual.py` (it takes the version from `build.py`)
     and commit `<device>/<Device> Manual.pdf`. Reread it for a user who has never seen the
     device: define each term before using it, one name per thing;
  3. once on main, publish a GitHub release tagged `<device>-v<VERSION>` (e.g.
     `lc3-mapper-v1.5`) with the release note as its text and the `.amxd` and the manual PDF
     attached.
- MaxPyLang comes from GitHub, not PyPI (the PyPI release is older than its docs): see
  `requirements.txt`.
