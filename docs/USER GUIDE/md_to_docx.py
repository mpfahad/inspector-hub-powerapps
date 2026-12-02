"""Convert Inspection-Hub-User-Guide.md → .docx"""
from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

HERE = Path(__file__).resolve().parent
MD_PATH = HERE / "Inspection-Hub-User-Guide.md"
OUT_PATH = HERE / "Inspection-Hub-User-Guide.docx"

INLINE_RE = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`)")
SEP_RE = re.compile(r"^\s*\|?\s*[-:| ]+\s*\|?\s*$")
NUM_RE = re.compile(r"^(\d+)\.\s+(.*)$")
BULLET_RE = re.compile(r"^[-*]\s+")


def set_run_font(run, size=11, bold=False, italic=False, mono=False):
    name = "Consolas" if mono else "Calibri"
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic


def add_formatted_paragraph(doc, line, style=None):
    p = doc.add_paragraph(style=style) if style else doc.add_paragraph()
    for part in INLINE_RE.split(line):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            run = p.add_run(part[2:-2])
            set_run_font(run, bold=True)
        elif part.startswith("`") and part.endswith("`"):
            run = p.add_run(part[1:-1])
            set_run_font(run, size=10, mono=True)
        else:
            run = p.add_run(part)
            set_run_font(run)
    return p


def shade_cell(cell, hex_color: str):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)


def clean_cell(val: str) -> str:
    val = re.sub(r"\*\*([^*]+)\*\*", r"\1", val)
    return re.sub(r"`([^`]+)`", r"\1", val)


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = ""
        run = cell.paragraphs[0].add_run(clean_cell(h))
        set_run_font(run, size=10, bold=True)
        shade_cell(cell, "F59E0B")
        run.font.color.rgb = RGBColor(0x1C, 0x19, 0x17)
    for r_i, row in enumerate(rows):
        for c_i, val in enumerate(row):
            cell = table.rows[r_i + 1].cells[c_i]
            cell.text = ""
            run = cell.paragraphs[0].add_run(clean_cell(val))
            set_run_font(run, size=10)
    doc.add_paragraph()


def main():
    text = MD_PATH.read_text(encoding="utf-8")
    doc = Document()
    for section in doc.sections:
        section.top_margin = Inches(0.85)
        section.bottom_margin = Inches(0.85)
        section.left_margin = Inches(1)
        section.right_margin = Inches(1)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)

    lines = text.splitlines()
    i = 0
    in_code = False
    code_buf: list[str] = []

    while i < len(lines):
        line = lines[i]

        if line.strip().startswith("```"):
            if not in_code:
                in_code = True
                code_buf = []
            else:
                in_code = False
                p = doc.add_paragraph()
                p.paragraph_format.left_indent = Inches(0.15)
                run = p.add_run("\n".join(code_buf))
                set_run_font(run, size=9, mono=True)
                code_buf = []
            i += 1
            continue

        if in_code:
            code_buf.append(line)
            i += 1
            continue

        if line.startswith("# "):
            p = doc.add_heading(line[2:].strip(), level=0)
            for run in p.runs:
                run.font.color.rgb = RGBColor(0x33, 0x41, 0x55)
            i += 1
            continue
        if line.startswith("## "):
            p = doc.add_heading(line[3:].strip(), level=1)
            for run in p.runs:
                run.font.color.rgb = RGBColor(0xB4, 0x53, 0x09)
            i += 1
            continue
        if line.startswith("### "):
            p = doc.add_heading(line[4:].strip(), level=2)
            for run in p.runs:
                run.font.color.rgb = RGBColor(0x33, 0x41, 0x55)
            i += 1
            continue

        if line.strip() == "---":
            i += 1
            continue

        if "|" in line and i + 1 < len(lines) and SEP_RE.match(lines[i + 1]):
            rows_raw: list[list[str]] = []
            while i < len(lines) and "|" in lines[i] and not SEP_RE.match(lines[i]):
                cols = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                rows_raw.append(cols)
                i += 1
            if i < len(lines) and SEP_RE.match(lines[i]):
                i += 1
            while i < len(lines) and "|" in lines[i]:
                cols = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                rows_raw.append(cols)
                i += 1
            if rows_raw:
                add_table(doc, rows_raw[0], rows_raw[1:])
            continue

        if line.startswith("> "):
            p = add_formatted_paragraph(doc, line[2:].strip())
            p.paragraph_format.left_indent = Inches(0.2)
            for run in p.runs:
                run.italic = True
            i += 1
            continue

        m = NUM_RE.match(line)
        if m:
            add_formatted_paragraph(doc, m.group(2), style="List Number")
            i += 1
            continue

        if BULLET_RE.match(line):
            add_formatted_paragraph(doc, BULLET_RE.sub("", line), style="List Bullet")
            i += 1
            continue

        if not line.strip():
            i += 1
            continue

        add_formatted_paragraph(doc, line.strip())
        i += 1

    doc.save(OUT_PATH)
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
