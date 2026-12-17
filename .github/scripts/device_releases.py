"""List the release each device folder is at, for the release workflow.

A device is a folder at the repo root with a build.py. Its version is VERSION in build.py, its
release note the entry of that version in its README's "## Versions", and its files the .amxd
and the "* Manual.pdf" in the folder.

    python3 .github/scripts/device_releases.py OUT_DIR

writes OUT_DIR/<tag>.md (the release note) for each device and prints one line per device:
<tag><TAB><title><TAB><notes file><TAB><file>[<TAB><file>...]. The tag is <device>-v<VERSION>.
Exits with an error if a device has no VERSION, no release note for it, or no .amxd.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def version_of(build_py):
    m = re.search(r'^VERSION\s*=\s*["\']([^"\']+)["\']', open(build_py, encoding="utf-8").read(), re.M)
    return m.group(1) if m else None


def release_note(readme, version):
    """The entry "- **<version>** ..." of "## Versions", with its indented lines, unindented."""
    text = open(readme, encoding="utf-8").read()
    m = re.search(r"^## Versions\s*$(.*?)(?=^## |\Z)", text, re.M | re.S)
    if not m:
        return None
    lines, out = m.group(1).splitlines(), None
    for line in lines:
        if out is None:
            if line.startswith("- **" + version + "**"):
                out = [line[2:]]                     # the first line, without its "- "
        elif line.startswith("  ") or not line.strip():
            out.append(line[2:] if line.startswith("  ") else line)
        else:
            break                                    # the next version
    return "\n".join(out).strip() + "\n" if out else None


def main():
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    errors = []
    for build_py in sorted(glob.glob(os.path.join(ROOT, "*", "build.py"))):
        folder = os.path.dirname(build_py)
        device = os.path.basename(folder)
        version = version_of(build_py)
        if not version:
            errors.append(device + ": no VERSION in build.py")
            continue
        tag = "%s-v%s" % (device, version)
        note = release_note(os.path.join(folder, "README.md"), version)
        amxd = sorted(glob.glob(os.path.join(folder, "*.amxd")))
        if not note:
            errors.append("%s: no entry for %s in README.md's ## Versions" % (device, version))
            continue
        if not amxd:
            errors.append(device + ": no .amxd")
            continue
        files = amxd + sorted(glob.glob(os.path.join(folder, "* Manual.pdf")))
        title = "%s %s" % (os.path.splitext(os.path.basename(amxd[0]))[0], version)
        notes_file = os.path.join(out_dir, tag + ".md")
        with open(notes_file, "w", encoding="utf-8") as f:
            f.write(note)
        print("\t".join([tag, title, notes_file] + files))
    if errors:
        sys.exit("\n".join(errors))


if __name__ == "__main__":
    main()
