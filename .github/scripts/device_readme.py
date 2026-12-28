"""Read and check the README.md of each device: its sections are fixed, so code (e.g. a website)
can read them.

    python3 .github/scripts/device_readme.py            # check every device, print the problems
    python3 .github/scripts/device_readme.py --json     # print every device's README as JSON

A device is a folder at the repo root with a build.py. Its README.md has exactly these parts, in
this order, and nothing else:

    # <Name>                       the device's name: the name of its .amxd, without the version
    ## Summary                     one line
    ## Description                 one paragraph of 5 or 6 lines
    ## Details                     4 to 6 "### <Title>" subsections, 2 to 4 lines each
    ## Requirements                a "- " list
    ## Links                       a "- <Label>: <link>" list (Download, Manual, Changelog...)

The JSON gives, per device: folder, name, summary, description (one string, lines joined),
details (a list of {title, text}), requirements (a list), links (a list of {label, url}). Text
is kept as Markdown (`code`, **bold**); a Markdown link [text](url) gives its url.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SECTIONS = ["Summary", "Description", "Details", "Requirements", "Links"]
DESCRIPTION_LINES = (5, 6)
DETAILS_COUNT = (4, 6)
DETAILS_LINES = (2, 4)


def blocks(lines):
    """The non-blank lines, as a list of paragraphs (lists of lines)."""
    out, cur = [], []
    for line in lines + [""]:
        if line.strip():
            cur.append(line.rstrip())
        elif cur:
            out.append(cur)
            cur = []
    return out


def bullets(lines, where, errors):
    items = []
    for line in (l for l in lines if l.strip()):
        if line.startswith("- "):
            items.append(line[2:].strip())
        elif line.startswith("  ") and items:
            items[-1] += " " + line.strip()
        else:
            errors.append("%s: not a \"- \" item: %s" % (where, line.strip()))
    return items


def link(item):
    label, _, rest = item.partition(":")
    rest = rest.strip()
    m = re.fullmatch(r"<([^>]+)>", rest) or re.fullmatch(r"\[[^\]]*\]\(([^)]+)\)", rest)
    return {"label": label.strip(), "url": m.group(1) if m else rest}


def parse(folder):
    """(the README as a dict, the list of problems)."""
    errors = []
    path = os.path.join(folder, "README.md")
    if not os.path.exists(path):
        return None, ["no README.md"]
    lines = open(path, encoding="utf-8").read().splitlines()
    while lines and not lines[0].strip():
        lines.pop(0)
    if not lines or not lines[0].startswith("# "):
        return None, ["the first line must be \"# <Name>\""]
    name = lines[0][2:].strip()
    amxd = [os.path.splitext(os.path.basename(p))[0] for p in glob.glob(os.path.join(folder, "*.amxd"))]
    if amxd and name not in amxd:
        errors.append("title \"%s\" is not the .amxd's name (%s)" % (name, ", ".join(amxd)))

    parts, cur = {}, None
    for line in lines[1:]:
        if line.startswith("# "):
            errors.append("a second \"# \" title: " + line)
        elif line.startswith("## "):
            cur = line[3:].strip()
            if cur in parts:
                errors.append("section \"%s\" twice" % cur)
            parts[cur] = []
        elif cur is None:
            if line.strip():
                errors.append("text between the title and \"## Summary\": " + line.strip())
        else:
            parts[cur].append(line)
    if list(parts) != SECTIONS:
        errors.append("sections are %s, must be exactly %s" % (list(parts), SECTIONS))
    get = lambda s: parts.get(s, [])

    summary = blocks(get("Summary"))
    if len(summary) != 1 or len(summary[0]) != 1:
        errors.append("Summary: must be one line")
    description = blocks(get("Description"))
    n = sum(len(b) for b in description)
    if len(description) != 1 or not DESCRIPTION_LINES[0] <= n <= DESCRIPTION_LINES[1]:
        errors.append("Description: must be one paragraph of %d to %d lines (%d paragraph(s), %d lines)"
                      % (DESCRIPTION_LINES + (len(description), n)))

    details, sub = [], None
    for line in get("Details"):
        if line.startswith("### "):
            sub = {"title": line[4:].strip(), "lines": []}
            details.append(sub)
        elif line.startswith("#"):
            errors.append("Details: only \"### \" subsections: " + line)
        elif sub is None:
            if line.strip():
                errors.append("Details: text before the first \"### \": " + line.strip())
        else:
            sub["lines"].append(line)
    if not DETAILS_COUNT[0] <= len(details) <= DETAILS_COUNT[1]:
        errors.append("Details: %d to %d subsections, not %d" % (DETAILS_COUNT + (len(details),)))
    for d in details:
        b = blocks(d["lines"])
        n = sum(len(x) for x in b)
        if not DETAILS_LINES[0] <= n <= DETAILS_LINES[1]:
            errors.append("Details, %s: %d to %d lines, not %d" % ((d["title"],) + DETAILS_LINES + (n,)))
        d["text"] = "\n\n".join(" ".join(x.strip() for x in p) for p in b)
        del d["lines"]

    requirements = bullets(get("Requirements"), "Requirements", errors)
    links = [link(i) for i in bullets(get("Links"), "Links", errors)]
    if not requirements:
        errors.append("Requirements: empty")
    return {
        "folder": os.path.basename(folder),
        "name": name,
        "summary": summary[0][0].strip() if summary else "",
        "description": " ".join(l.strip() for b in description for l in b),
        "details": details,
        "requirements": requirements,
        "links": links,
    }, errors


def main():
    devices, failed = [], False
    for build_py in sorted(glob.glob(os.path.join(ROOT, "*", "build.py"))):
        folder = os.path.dirname(build_py)
        readme, errors = parse(folder)
        for e in errors:
            print("%s/README.md: %s" % (os.path.basename(folder), e), file=sys.stderr)
        failed = failed or bool(errors)
        if readme:
            devices.append(readme)
    if "--json" in sys.argv[1:]:
        print(json.dumps(devices, ensure_ascii=False, indent=2))
    elif not failed:
        print("%d device README(s) OK" % len(devices))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
