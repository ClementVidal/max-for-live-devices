@AGENTS.md

# Repo conventions

Target: Ableton Live 12.4, Max 9.1.4, macOS.

- **One folder per Max for Live device, at the repo root** (e.g. `knob-mapper/`). Everything a
  device needs lives in its folder: `build.py` (generates the `.amxd` with MaxPyLang), any `.js`
  logic files, tests, and a `README.md`. Shared tooling stays at the root (`requirements.txt`,
  `.venv/`, `.claude/`).
- The `.amxd` is generated: edit `build.py` / the `.js` files, then rebuild with
  `.venv/bin/python <device>/build.py`. Commit the rebuilt `.amxd` with the sources.
- JS logic for `[js]` objects is ES5 (Max's legacy `js`). Test it outside Max with Node and a
  fake `LiveAPI` (see `knob-mapper/test/`): `node <device>/test/*.test.js`.
- MaxPyLang comes from GitHub, not PyPI (the PyPI release is older than its docs): see
  `requirements.txt`.
