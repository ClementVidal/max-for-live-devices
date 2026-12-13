"""Builds the reference manual, lc3-mapper/LC3 Mapper Manual.pdf, from manual/manual.md.

    .venv/bin/python lc3-mapper/manual/build_manual.py

The version comes from build.py (VERSION), the version history from README.md (## Versions):
one source each. Run it at every version, with build.py, and commit the PDF with the sources.

manual.md is a small Markdown: # / ## / ### headings, paragraphs, "- " lists, "1. " lists,
tables (| a | b |, the second row |---|), **bold**, `code`, and two placeholders:
{{LC3_DIAGRAM}} (the Launch Control 3 map) and {{VERSIONS}} (README's version history).
Fonts: the PDF base fonts (Helvetica, Courier), so it builds anywhere without font files;
characters they lack are replaced (see ASCII_FOR).
"""
import datetime
import re
from pathlib import Path

from reportlab.graphics.shapes import Circle, Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (KeepTogether, ListFlowable, ListItem, PageBreak, Paragraph,
                                SimpleDocTemplate, Spacer, Table, TableStyle)

HERE = Path(__file__).resolve().parent
DEVICE = HERE.parent
SOURCE = HERE / "manual.md"
OUT = DEVICE / "LC3 Mapper Manual.pdf"

# design system: one orange accent; print: dark text on white
ACCENT = colors.HexColor("#E8892B")       # the device's #FFA842, darker to read on white
TEXT = colors.HexColor("#1E2024")
DIM = colors.HexColor("#6B7079")
RULE = colors.HexColor("#D8DADF")
HEAD_BG = colors.HexColor("#F3F4F6")

# the base fonts are WinAnsi: what they lack, written another way
ASCII_FOR = {"›": ">", "→": "->", "←": "<-", "⚙": "engrenage",
             "×": "x", "≤": "<=", "≥": ">="}


def version():
    m = re.search(r'^VERSION = "([^"]+)"', (DEVICE / "build.py").read_text(), re.M)
    return m.group(1)


def versions_section():
    readme = (DEVICE / "README.md").read_text()
    m = re.search(r"^## Versions\n(.*?)(?=\nLe numéro de version|\n## )", readme, re.S | re.M)
    return m.group(1).strip()


def clean(text):
    for k, v in ASCII_FOR.items():
        text = text.replace(k, v)
    return text.encode("cp1252", "replace").decode("cp1252")


def inline(text):
    text = clean(text)
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = re.sub(r"`([^`]+)`", r'<font name="Courier">\1</font>', text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", text)
    return text


# ---------------------------------------------------------------- styles
BODY = ParagraphStyle("body", fontName="Helvetica", fontSize=9.5, leading=13.5, textColor=TEXT,
                      spaceAfter=5, alignment=TA_LEFT)
CELL = ParagraphStyle("cell", parent=BODY, fontSize=8.8, leading=11.5, spaceAfter=0)
CELL_HEAD = ParagraphStyle("cellhead", parent=CELL, fontName="Helvetica-Bold")
TITLE = ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=26, leading=30,
                       textColor=TEXT, spaceAfter=4)
H2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=15, leading=19, textColor=ACCENT,
                    spaceBefore=14, spaceAfter=6, keepWithNext=1)
H3 = ParagraphStyle("h3", fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=TEXT,
                    spaceBefore=9, spaceAfter=4, keepWithNext=1)
CAPTION = ParagraphStyle("caption", parent=BODY, fontSize=8, leading=10, textColor=DIM)


# ---------------------------------------------------------------- the LC3 map
def led(rgb):
    """An LC3 LED level (0-127, linear) as a screen colour (gamma 2.2, as launchcontrol.js)."""
    return colors.Color(*[(v / 127.0) ** (1 / 2.2) for v in rgb])


def lc3_diagram():
    w, h = 170 * mm, 62 * mm
    d = Drawing(w, h)
    d.add(Rect(0, 0, w, h, rx=8, ry=8, fillColor=colors.HexColor("#202226"), strokeColor=None))
    grey = led([85, 85, 85])
    x0, pitch = 16 * mm, 14 * mm
    for row, y in ((0, h - 14 * mm), (1, h - 30 * mm)):
        for i in range(8):
            x = x0 + i * pitch
            d.add(Circle(x, y, 4.6 * mm, fillColor=colors.HexColor("#3A3D43"),
                         strokeColor=grey, strokeWidth=1.6))
            d.add(String(x, y - 1.2 * mm, str(row * 8 + i + 1), fontName="Helvetica-Bold",
                         fontSize=8, fillColor=colors.white, textAnchor="middle"))
    by = 7 * mm
    for i in range(8):
        x = x0 + i * pitch
        fill = led([127, 84, 16]) if i == 0 else led([24, 24, 28]) if i < 3 else colors.black
        d.add(Rect(x - 5 * mm, by, 10 * mm, 6 * mm, rx=1.5, ry=1.5, fillColor=fill,
                   strokeColor=colors.HexColor("#555A62"), strokeWidth=0.6))
        d.add(String(x, by + 1.9 * mm, str(i + 1), fontName="Helvetica", fontSize=7,
                     fillColor=colors.white, textAnchor="middle"))
    # function buttons, with their resting LED colour
    fx = x0 + 8 * pitch + 6 * mm
    func = [("Page Up", [6, 26, 8], h - 14 * mm), ("Page Down", [20, 5, 0], h - 24 * mm),
            ("Track <", [3, 12, 30], h - 34 * mm), ("Track >", [3, 12, 30], h - 44 * mm),
            ("Shift", None, by)]
    for name, rgb, y in func:
        d.add(Rect(fx, y - 2.5 * mm if name != "Shift" else y, 9 * mm, 6 * mm, rx=1.5, ry=1.5,
                   fillColor=led(rgb) if rgb else colors.HexColor("#3A3D43"),
                   strokeColor=colors.HexColor("#555A62"), strokeWidth=0.6))
        d.add(String(fx + 11 * mm, (y - 0.6 * mm) if name != "Shift" else y + 1.9 * mm, name,
                     fontName="Helvetica", fontSize=8, fillColor=colors.white))
    d.add(String(x0 - 9 * mm, h - 15 * mm, "1-8", fontName="Helvetica", fontSize=6.5,
                 fillColor=colors.HexColor("#9AA0A8"), textAnchor="middle"))
    d.add(String(x0 - 9 * mm, h - 31 * mm, "9-16", fontName="Helvetica", fontSize=6.5,
                 fillColor=colors.HexColor("#9AA0A8"), textAnchor="middle"))
    return d


def diagram_block():
    return KeepTogether([
        lc3_diagram(), Spacer(1, 3),
        Paragraph(inline("Schéma logique du Launch Control 3, pas à l'échelle : 16 encodeurs "
                         "en 2 rangées (les knobs du device, à la même place ; avec 8 knobs, "
                         "les 4 de gauche de chaque rangée), 8 boutons (presets ; ici le preset "
                         "1 courant, 2 et 3 enregistrés) et les boutons de fonction, avec "
                         "leur couleur au repos."), CAPTION),
        Spacer(1, 6)])


# ---------------------------------------------------------------- Markdown
def table(rows):
    data = [[Paragraph(inline(c), CELL_HEAD if r == 0 else CELL) for c in row]
            for r, row in enumerate(rows)]
    n = len(rows[0])
    width = 170 * mm
    first = 0.30 if n == 2 else 0.26
    cols = [width * first] + [width * (1 - first) / (n - 1)] * (n - 1)
    t = Table(data, colWidths=cols, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), HEAD_BG),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, RULE),
        ("LINEABOVE", (0, 0), (-1, 0), 0.8, ACCENT),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
    ]))
    return [t, Spacer(1, 7)]


def bullets(items, numbered):
    """items: (text, [sub-item texts])"""
    flow = []
    for i, (t, subs) in enumerate(items):
        body = [Paragraph(inline(t), BODY)]
        if subs:
            body += bullets([(x, []) for x in subs], False)
        flow.append(ListItem(body, leftIndent=12, value=i + 1 if numbered else None))
    kw = dict(bulletType="1", bulletFormat="%s.", bulletFontName="Helvetica-Bold") if numbered \
        else dict(bulletType="bullet", start="•", bulletColor=ACCENT)
    return [ListFlowable(flow, leftIndent=12, bulletFontSize=8.5, **kw), Spacer(1, 3)]


def parse(md):
    story, lines, i = [], md.split("\n"), 0
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        if line.strip() == "{{LC3_DIAGRAM}}":
            # its heading stays with it (keepWithNext does not hold before a KeepTogether)
            head = [story.pop()] if story and isinstance(story[-1], Paragraph) \
                and story[-1].style in (H2, H3) else []
            story.append(KeepTogether(head + [diagram_block()]))
            i += 1
            continue
        if line.startswith("# "):
            story.append(Paragraph(inline(line[2:]), TITLE))
            story.append(Paragraph(inline(f"Manuel de référence, {datetime.date.today():%Y-%m-%d}"),
                                   CAPTION))
            story.append(Spacer(1, 10))
            i += 1
            continue
        if line.startswith("## "):
            story.append(Paragraph(inline(line[3:]), H2))
            i += 1
            continue
        if line.startswith("### "):
            story.append(Paragraph(inline(line[4:]), H3))
            i += 1
            continue
        if line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r"-+", c) for c in cells):
                    rows.append(cells)
                i += 1
            story += table(rows)
            continue
        m = re.match(r"(- |\d+\. )", line)
        if m:
            numbered = m.group(1) != "- "
            items = []
            while i < len(lines) and re.match(r"(- |\d+\. )", lines[i]):
                item, subs = re.sub(r"^(- |\d+\. )", "", lines[i]), []
                i += 1
                # continuation lines (indented 2), nested items ("  - ", continued indented 4)
                while i < len(lines) and lines[i].startswith("  ") and lines[i].strip():
                    l = lines[i]
                    if l.startswith("  - "):
                        subs.append(l[4:].strip())
                    elif subs and l.startswith("    "):
                        subs[-1] += " " + l.strip()
                    else:
                        item += " " + l.strip()
                    i += 1
                items.append((item, subs))
            story += bullets(items, numbered)
            continue
        para = []
        while i < len(lines) and lines[i].strip() and not re.match(r"(#|\||- |\d+\. |\{\{)", lines[i]):
            para.append(lines[i].strip())
            i += 1
        story.append(Paragraph(inline(" ".join(para)), BODY))
    return story


def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(DIM)
    canvas.drawString(20 * mm, 10 * mm, clean(f"LC3 Mapper {version()} - manuel de référence - MAIIRE"))
    canvas.drawRightString(190 * mm, 10 * mm, str(doc.page))
    canvas.setStrokeColor(ACCENT)
    canvas.setLineWidth(1.2)
    canvas.line(20 * mm, 287 * mm, 190 * mm, 287 * mm)
    canvas.restoreState()


def main():
    md = SOURCE.read_text().replace("{{VERSION}}", version())
    md = md.replace("{{VERSIONS}}", versions_section())
    doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                            topMargin=16 * mm, bottomMargin=18 * mm,
                            title=f"LC3 Mapper {version()} - Manuel de référence",
                            author="MAIIRE", subject="LC3 Mapper, device Max for Live")
    doc.build(parse(md), onFirstPage=footer, onLaterPages=footer)
    print(f"built {OUT}")


if __name__ == "__main__":
    main()
