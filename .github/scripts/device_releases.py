"""List the release each device folder is at, for the release workflow.

A device is a folder at the repo root with a build.py. Its version is VERSION in build.py, its
release note the entry of that version in its README's "## Versions", and its files the .amxd
and the "* Manual.pdf" in the folder.

    python3 .github/scripts/device_releases.py OUT_DIR

For each device, writes in OUT_DIR:
- <tag>.md: the release note (the tag is <device>-v<VERSION>);
- <device>-latest.md: the text of the device's "latest" release;
- <Name>-<VERSION>.zip and <Name>.zip (<Name>: the .amxd's name, spaces as "-"), each holding
  the .amxd and the manual under their own names (GitHub turns spaces in an attached file's
  name into dots, and Live names a device after its file: a zip keeps "LC3 Mapper.amxd").
Prints one line per device, fields separated by tabs:
device, tag, title, notes, versioned zip, latest tag, latest title, latest notes, latest zip.
Exits with an error if a device has no VERSION, no release note for it, or no .amxd.
"""
import glob
import os
import re
import sys
import zipfile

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
        name = os.path.splitext(os.path.basename(amxd[0]))[0]
        stem = name.replace(" ", "-")
        title = "%s %s" % (name, version)
        notes_file = os.path.join(out_dir, tag + ".md")
        with open(notes_file, "w", encoding="utf-8") as f:
            f.write(note)
        zip_versioned = os.path.join(out_dir, "%s-%s.zip" % (stem, version))
        zip_latest = os.path.join(out_dir, stem + ".zip")
        for z in (zip_versioned, zip_latest):
            with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
                for path in files:
                    zf.write(path, os.path.basename(path))
        latest_tag = device + "-latest"
        latest_title = "%s (latest: %s)" % (name, version)
        latest_notes = os.path.join(out_dir, latest_tag + ".md")
        with open(latest_notes, "w", encoding="utf-8") as f:
            f.write("Always the latest version of %s: %s. Its file keeps the same download link "
                    "from version to version:\n\n"
                    "https://github.com/%s/releases/download/%s/%s.zip\n\n"
                    "Each version also has its own release (tag `%s`).\n\n---\n\n%s"
                    % (name, version, os.environ.get("GITHUB_REPOSITORY", "<owner>/<repo>"),
                       latest_tag, stem, tag, note))
        print("\t".join([device, tag, title, notes_file, zip_versioned,
                         latest_tag, latest_title, latest_notes, zip_latest]))
    if errors:
        sys.exit("\n".join(errors))


if __name__ == "__main__":
    main()
