"""Builds the reference manual, bowed-string/Bowed String Manual.pdf, from manual/manual.md.

    .venv/bin/python bowed-string/manual/build_manual.py

The version comes from build.py (VERSION). The manual is in English and keeps its own version
history (## Version history in manual.md). Run it at every version, with build.py, and commit
the PDF with the sources.

manual.md is a small Markdown: # / ## / ### headings, paragraphs, "- " lists, "1. " lists,
tables (| a | b |, the second row |---|), **bold**, *italic*, `code`,
[links](https://...), and {{VERSION}}.
Fonts: the PDF base fonts (Helvetica, Courier), so it builds anywhere without font files;
characters they lack are replaced (see ASCII_FOR).
"""
import datetime
import re
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (ListFlowable, ListItem, Paragraph,
                                SimpleDocTemplate, Spacer, Table, TableStyle)

HERE = Path(__file__).resolve().parent
DEVICE = HERE.parent
SOURCE = HERE / "manual.md"
OUT = DEVICE / "Bowed String Manual.pdf"

# design system: one orange accent; print: dark text on white
ACCENT = colors.HexColor("#E8892B")       # the device's #FFA842, darker to read on white
TEXT = colors.HexColor("#1E2024")
DIM = colors.HexColor("#6B7079")
RULE = colors.HexColor("#D8DADF")
HEAD_BG = colors.HexColor("#F3F4F6")

# the base fonts are WinAnsi: what they lack, written another way
ASCII_FOR = {"›": ">", "→": "->", "←": "<-", "⚙": "gear",
             "×": "x", "≤": "<=", "≥": ">="}


def version():
    m = re.search(r'^VERSION = "([^"]+)"', (DEVICE / "build.py").read_text(), re.M)
    return m.group(1)


def clean(text):
    for k, v in ASCII_FOR.items():
        text = text.replace(k, v)
    return text.encode("cp1252", "replace").decode("cp1252")


def inline(text):
    text = clean(text)
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = re.sub(r"`([^`]+)`", r'<font name="Courier">\1</font>', text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"\*([^*]+)\*", r"<i>\1</i>", text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<link href="\2" color="#B8651A">\1</link>', text)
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


# ---------------------------------------------------------------- Markdown
def table(rows):
    data = [[Paragraph(inline(c), CELL_HEAD if r == 0 else CELL) for c in row]
            for r, row in enumerate(rows)]
    n = len(rows[0])
    width = 170 * mm
    first = 0.30 if n == 2 else 0.26
    cols = [width * first] + [width * (1 - first) / (n - 1)] * (n - 1)
    if n == 4:      # control, what it does, lowest and highest values
        cols = [width * f for f in (.13, .37, .25, .25)]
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
        if line.startswith("# "):
            story.append(Paragraph(inline(line[2:]), TITLE))
            story.append(Paragraph(inline(f"Reference manual, {datetime.date.today():%Y-%m-%d}"),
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
    canvas.drawString(20 * mm, 10 * mm, clean(f"Bowed String {version()} - Reference manual - MAIIRE"))
    canvas.drawRightString(190 * mm, 10 * mm, str(doc.page))
    canvas.setStrokeColor(ACCENT)
    canvas.setLineWidth(1.2)
    canvas.line(20 * mm, 287 * mm, 190 * mm, 287 * mm)
    canvas.restoreState()


def main():
    md = SOURCE.read_text().replace("{{VERSION}}", version())
    doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                            topMargin=16 * mm, bottomMargin=18 * mm,
                            title=f"Bowed String {version()} - Reference manual",
                            author="MAIIRE", subject="Bowed String, a Max for Live device")
    doc.build(parse(md), onFirstPage=footer, onLaterPages=footer)
    print(f"built {OUT}")


if __name__ == "__main__":
    main()
