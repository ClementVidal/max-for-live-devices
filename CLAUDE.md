@AGENTS.md

# Repo conventions

Target: Ableton Live 12.4, Max 9.1.4, macOS.

- **One folder per Max for Live device, at the repo root** (e.g. `lc3-mapper/`). Everything a
  device needs lives in its folder: `build.py` (generates the `.amxd` with MaxPyLang), any `.js`
  logic files, tests, a `README.md`, a `CHANGELOG.md` and a `DEVELOPMENT.md`. Shared tooling
  stays at the root (`requirements.txt`, `.venv/`, `.claude/`).
- **Each device's `README.md` has fixed sections**, read by code (e.g. to fill a website):
  `# <Name>` (the `.amxd`'s name, no version), then exactly `## Summary` (one line),
  `## Description` (one paragraph, 5-6 lines), `## Details` (4 to 6 `### ` subsections of 2-4
  lines: how the device works, an overview, not a manual), `## Requirements` (a `- ` list) and
  `## Links` (`- <Label>: <link>`: Download, Manual, Changelog, Development). Nothing else goes
  in it: how it is built goes in `DEVELOPMENT.md`, how to use it in the manual. The format is
  specified and checked by `python3 .github/scripts/device_readme.py` (`--json` prints what
  code gets); CI runs it. Update the README when a version changes what it says.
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
  1. add the version's entry at the top of `<device>/CHANGELOG.md` (the release note; the
     README's `## Links` points to it);
  2. update the reference manual's source, `<device>/manual/manual.md` (in English, no
     mock-ups or pictures of the device), for every change of behaviour, control or UI, and
     add the version to its `## Version history`; then rebuild the PDF with
     `.venv/bin/python <device>/manual/build_manual.py` (it takes the version from `build.py`)
     and commit `<device>/<Device> Manual.pdf`. Reread it for a user who has never seen the
     device: define each term before using it, one name per thing.

  Releases are automatic: when a new `VERSION` reaches main, the workflow
  `.github/workflows/device-releases.yml` creates the GitHub release `<device>-v<VERSION>`
  (e.g. `lc3-mapper-v2.2`), with the version's changelog entry as its text and a zip of the
  committed `.amxd` and manual PDF; it also puts that zip in the release `<device>-latest`
  under a fixed name, so `.../releases/download/<device>-latest/<Name>.zip` (spaces in the
  device's name as `-`) always gives the latest version, e.g. for a website. Do not rename a
  device's `.amxd` lightly: that link would change. Each device has its own tags and pace; never create a
  release by hand, and keep the changelog entry's format (`- **<VERSION>** (date) ...`), which
  the workflow reads.
- **English everywhere** in what the repo holds and publishes: the device UI (labels, Info View
  annotations, help page, LC3 screens), READMEs, changelogs (the release notes),
  manuals, design system, code comments, commit messages.
- MaxPyLang comes from GitHub, not PyPI (the PyPI release is older than its docs): see
  `requirements.txt`.
