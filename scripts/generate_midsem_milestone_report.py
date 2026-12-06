"""
scripts/generate_midsem_milestone_report.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Generates the Mid-Semester Dissertation Report (December 2026 milestone) aligned
with the submitted October 2026 Dissertation Outline (S1-26_CSIWZG628T) and the
BITS Pilani WILP mid-semester template. Exports PDF via Microsoft Word COM with
automatic two-pass Table of Contents page-number synchronization.

Usage:
    python scripts/generate_midsem_milestone_report.py
"""

from __future__ import annotations

import shutil
from pathlib import Path
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
DOCS_DIR = ROOT / "docs"
FIG_DIR = DOCS_DIR / "figures"
PARENT_DIR = ROOT.parent

BASE_NAME = "Daipayan_Ghosal_2022wa86002_Midterm_Report_Dec2026"
DOCS_DOCX = DOCS_DIR / f"{BASE_NAME}.docx"
DOCS_PDF = DOCS_DIR / f"{BASE_NAME}.pdf"
PARENT_DOCX = PARENT_DIR / f"{BASE_NAME}.docx"
PARENT_PDF = PARENT_DIR / f"{BASE_NAME}.pdf"

CREST_PATH = FIG_DIR / "bits_pilani_crest.png"
FIG1_PATH = FIG_DIR / "midsem_fig1_modules.png"
FIG2_PATH = FIG_DIR / "midsem_fig2_functional_block.png"

FONT_NAME = "Arial"
BLACK = RGBColor(0x00, 0x00, 0x00)
TOC_BLUE = RGBColor(0x4F, 0x81, 0xBD)
PRINT_WIDTH_IN = 6.5

DEFAULT_TOC_PAGES = {
    "sec1": 5,
    "sec2": 8,
    "sec3": 9,
    "sec4": 10,
    "sec5": 10,
    "sec6": 11,
    "fig1": 5,
    "fig2": 8,
    "tbl1": 10,
}

TOC_TARGETS = {
    "sec1": "1. MODULES IN THE PROPOSED SYSTEM",
    "sec2": "2. FUNCTIONAL BLOCK DIAGRAM/DESCRIPTION OF THE SYSTEM",
    "sec3": "3. MAJOR TECHNICAL SPECIFICATIONS OF THE SYSTEM",
    "sec4": "4. DESIGN CONSIDERATIONS:",
    "sec5": "5. FUTURE PLAN:",
    "sec6": "6. ABBREVIATIONS",
    "fig1": "Figure 1: MODULES IN THE PROPOSED SYSTEM",
    "fig2": "Figure 2: FUNCTIONAL BLOCK DIAGRAM",
    "tbl1": "Table 1: TECHNICAL SPECIFICATIONS OF THE PROPOSED SYSTEM",
}


def set_cell_margins(cell, top: int = 60, bottom: int = 60, left: int = 90, right: int = 90) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def set_table_borders(table, color: str = "000000", sz: str = "4") -> None:
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def remove_table_borders(table) -> None:
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def set_cell_top_border(cell, color: str = "000000", sz: str = "8") -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'  <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(borders)


def set_row_cant_split(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:cantSplit"))


def set_row_header(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:tblHeader"))


def add_page_number_field(run) -> None:
    fldChar1 = OxmlElement("w:fldChar")
    fldChar1.set(qn("w:fldCharType"), "begin")
    instrText = OxmlElement("w:instrText")
    instrText.set(qn("xml:space"), "preserve")
    instrText.text = "PAGE"
    fldChar2 = OxmlElement("w:fldChar")
    fldChar2.set(qn("w:fldCharType"), "separate")
    fldChar3 = OxmlElement("w:fldChar")
    fldChar3.set(qn("w:fldCharType"), "end")
    r = run._r
    r.append(fldChar1)
    r.append(instrText)
    r.append(fldChar2)
    r.append(fldChar3)


def style_run(run, size: float = 11.0, bold: bool = False, color: RGBColor = BLACK, name: str = FONT_NAME) -> None:
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run.font.color.rgb = color


def add_body_para(
    doc: Document,
    text: str = "",
    space_after: float = 7.0,
    line_spacing: float = 1.38,
    size: float = 11.0,
    bold: bool = False,
    align: WD_ALIGN_PARAGRAPH = WD_ALIGN_PARAGRAPH.LEFT,
):
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = line_spacing
    if text:
        r = p.add_run(text)
        style_run(r, size=size, bold=bold)
    return p


def add_section_heading(doc: Document, title: str, space_before: float = 10.0, space_after: float = 6.0):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(title)
    style_run(r, size=11.5, bold=True)
    return p


def add_subsection_heading(doc: Document, title: str, space_before: float = 6.0, space_after: float = 4.0):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(title)
    style_run(r, size=10.5, bold=True)
    return p


def add_letter_list_item(doc: Document, tag: str, label: str) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.left_indent = Inches(0.55)
    p.paragraph_format.first_line_indent = Inches(-0.55)
    p.paragraph_format.tab_stops.add_tab_stop(Inches(0.55))
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3.5)
    p.paragraph_format.line_spacing = 1.28
    r = p.add_run(f"{tag}\t{label}")
    style_run(r, size=10.8, bold=False)


def add_lettered_detail(doc: Document, tag: str, heading: str, paragraphs: list[str]) -> None:
    for idx, body_text in enumerate(paragraphs):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.left_indent = Inches(0.36)
        p.paragraph_format.space_before = Pt(4 if idx == 0 else 0)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.40
        if idx == 0:
            p.paragraph_format.first_line_indent = Inches(-0.30)
            p.paragraph_format.tab_stops.add_tab_stop(Inches(0.36))
            r_tag = p.add_run(f"{tag}\t")
            style_run(r_tag, size=10.8, bold=False)
            r_head = p.add_run(f"{heading}: ")
            style_run(r_head, size=10.8, bold=True)
        r_body = p.add_run(body_text)
        style_run(r_body, size=10.8, bold=False)


def add_interface_subitem(doc: Document, tag: str, heading: str, text: str) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.left_indent = Inches(0.58)
    p.paragraph_format.first_line_indent = Inches(-0.30)
    p.paragraph_format.tab_stops.add_tab_stop(Inches(0.58))
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.32
    r_tag = p.add_run(f"{tag}\t")
    style_run(r_tag, size=10.5, bold=False)
    r_head = p.add_run(f"{heading}: ")
    style_run(r_head, size=10.5, bold=True)
    r_body = p.add_run(text)
    style_run(r_body, size=10.5, bold=False)


def add_plain_bullet(doc: Document, text: str) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.left_indent = Inches(0.42)
    p.paragraph_format.first_line_indent = Inches(-0.20)
    p.paragraph_format.tab_stops.add_tab_stop(Inches(0.42))
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.28
    r_bul = p.add_run("\u2022\t")
    style_run(r_bul, size=10.5, bold=False)
    r_body = p.add_run(text)
    style_run(r_body, size=10.5, bold=False)


def add_toc_line(doc: Document, label: str, page_num: int, space_after: float = 5.0, left_indent: float = 0.0) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.left_indent = Inches(left_indent)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.25
    p.paragraph_format.tab_stops.add_tab_stop(
        Inches(PRINT_WIDTH_IN),
        WD_TAB_ALIGNMENT.RIGHT,
        WD_TAB_LEADER.DOTS,
    )
    r = p.add_run(f"{label}\t{page_num}")
    style_run(r, size=10.5, bold=False)


def build_front_page(doc: Document, extra_gap_after_name: bool = False) -> None:
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(12)
    p_title.paragraph_format.space_after = Pt(14)
    p_title.paragraph_format.line_spacing = 1.25
    r_t = p_title.add_run(
        "EVIDENCE-GROUNDED GENERATIVE AI FOR\n"
        "VULNERABILITY-TO-THREAT INVESTIGATION AND\n"
        "RISK PRIORITIZATION"
    )
    style_run(r_t, size=14.0, bold=True)

    add_body_para(doc, "S1-26_CSIWZG628T: Dissertation", space_after=12, line_spacing=1.15, size=11.0, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_body_para(doc, "by", space_after=24, line_spacing=1.15, size=11.0, align=WD_ALIGN_PARAGRAPH.CENTER)

    add_body_para(
        doc,
        "Daipayan Ghosal",
        space_after=(12 if extra_gap_after_name else 2),
        line_spacing=1.15,
        size=11.5,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )
    add_body_para(
        doc,
        "(2022wa86002)",
        space_after=28,
        line_spacing=1.15,
        size=11.0,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )

    add_body_para(doc, "Dissertation work carried out at", space_after=16, line_spacing=1.15, size=11.0, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_body_para(doc, "Wipro Limited, Pune", space_after=22, line_spacing=1.15, size=11.5, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    p_deg = doc.add_paragraph()
    p_deg.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_deg.paragraph_format.space_before = Pt(0)
    p_deg.paragraph_format.space_after = Pt(24)
    p_deg.paragraph_format.line_spacing = 1.25
    style_run(p_deg.add_run("Submitted in partial fulfilment of "), size=11.0, bold=False)
    style_run(p_deg.add_run("MTech Computing Systems and\nInfrastructure - WIPRO (WIMS)"), size=11.0, bold=True)
    style_run(p_deg.add_run(" degree programme"), size=11.0, bold=False)

    add_body_para(doc, "Under the Supervision of", space_after=12, line_spacing=1.15, size=11.0, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_body_para(doc, "Ms. Nidhi Kashyap", space_after=8, line_spacing=1.15, size=11.5, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_body_para(doc, "Wipro, Pune", space_after=20, line_spacing=1.15, size=11.5, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    p_logo = doc.add_paragraph()
    p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_logo.paragraph_format.space_before = Pt(4)
    p_logo.paragraph_format.space_after = Pt(16)
    p_logo.add_run().add_picture(str(CREST_PATH), width=Inches(1.30))

    add_body_para(doc, "BIRLA INSTITUTE OF TECHNOLOGY & SCIENCE", space_after=8, line_spacing=1.15, size=11.5, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_body_para(doc, "PILANI (RAJASTHAN)", space_after=8, line_spacing=1.15, size=11.5, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_body_para(doc, "December, 2026", space_after=0, line_spacing=1.15, size=11.5, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)

    doc.add_page_break()


def build_abstract_page(doc: Document) -> None:
    add_section_heading(doc, "ABSTRACT", space_before=2, space_after=8)

    paras = [
        (
            "Security teams receive large numbers of software vulnerability alerts daily, yet standard "
            "remediation queues still rely primarily on static Common Vulnerability Scoring System (CVSS) "
            "base scores. A flaw rated high on an internal server carries the same static score as one that "
            "is actively exploited on an external service. Using Generative Artificial Intelligence (GenAI) "
            "can help analysts draft investigation queries and summaries faster, but unconstrained models "
            "often introduce fabricated identifiers or unverified steps."
        ),
        (
            "Continuing from the Dissertation Outline submitted in October 2026 (S1-26_CSIWZG628T), the core "
            "Python prototype (named VulnInvestigator in the repository) has been built across Phases 1 to 4 "
            "through early December 2026. The completed modules collect and normalise vulnerability data from "
            "the National Vulnerability Database (NVD) and the CISA Known Exploited Vulnerabilities (KEV) "
            "catalog, alongside FIRST EPSS, MITRE CVE Services, OSV, and MITRE ATT&CK feeds, and store the "
            "records in a local SQLite database."
        ),
        (
            "A deterministic risk scoring module combines CVSS severity, CISA KEV status, asset criticality, "
            "and network exposure across a simulated 12-asset topology using data-driven CRITIC weights "
            "(0.2571 CVSS, 0.3668 KEV, 0.1855 Criticality, 0.1906 Exposure) derived from dataset spread "
            "and factor independence, rather than fixed manual guesses. A threat correlation module matches "
            "vulnerability descriptions and asset identifiers against simulated security log events mapped to "
            "MITRE ATT&CK techniques. The GenAI module formats these records into an 8,000-character evidence "
            "prompt to generate investigation hypotheses, defensive hunt queries, and remediation steps, while "
            "flagging missing details as [UNSUPPORTED] and checking output citations against the evidence."
        ),
        (
            "By the December 2026 mid-semester milestone, the local SQLite database holds 8,328 CVE entries "
            "(6,762 with CVSS v3 scores and 1,768 in CISA KEV), 855 MITRE ATT&CK techniques, 12 asset profiles, "
            "and 122 simulated log events (90 attack signal and 32 noise). Pending Phase 5 activities before "
            "the February 2027 submission include finalising the reporting dashboard, validating the CRITIC "
            "weights against real-world FIRST EPSS exploitation data and CVSS baselines, testing missing and "
            "contradictory inputs, completing the prototype user study, and preparing for the final viva."
        ),
    ]
    for txt in paras:
        add_body_para(doc, txt, space_after=8, line_spacing=1.30, size=10.5)

    add_body_para(doc, "", space_after=8, line_spacing=1.0, size=8.0)

    sig_table = doc.add_table(rows=1, cols=2)
    sig_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    remove_table_borders(sig_table)
    sig_table.autofit = False
    set_row_cant_split(sig_table.rows[0])

    widths = [Inches(3.15), Inches(3.35)]
    labels = [
        ("Signature of the Student", "Daipayan Ghosal"),
        ("Signature of the Supervisor", "Ms. Nidhi Kashyap"),
    ]
    for col_idx, ((sig_role, person_name), w) in enumerate(zip(labels, widths)):
        cell = sig_table.cell(0, col_idx)
        cell.width = w
        set_cell_margins(cell, top=50, bottom=10, left=(0 if col_idx == 0 else 280), right=40)
        set_cell_top_border(cell, color="000000", sz="8")

        p1 = cell.paragraphs[0]
        p1.paragraph_format.space_before = Pt(2)
        p1.paragraph_format.space_after = Pt(8)
        style_run(p1.add_run(sig_role), size=10.5, bold=True)

        p2 = cell.add_paragraph()
        p2.paragraph_format.space_after = Pt(6)
        style_run(p2.add_run("Name:  "), size=10.5, bold=True)
        style_run(p2.add_run(person_name), size=10.5, bold=False)

        for idx_f, field_label in enumerate(("Date:", "Place:")):
            pf = cell.add_paragraph()
            pf.paragraph_format.space_after = Pt(6 if idx_f == 0 else 0)
            style_run(pf.add_run(f"{field_label}  ______________________"), size=10.5, bold=True)

    doc.add_page_break()


def build_contents_page(doc: Document, toc_pages: dict[str, int]) -> None:
    p_head = doc.add_paragraph()
    p_head.paragraph_format.space_before = Pt(4)
    p_head.paragraph_format.space_after = Pt(10)
    r = p_head.add_run("Contents")
    style_run(r, size=14.0, bold=False, color=TOC_BLUE)

    add_toc_line(doc, "1. MODULES IN THE PROPOSED SYSTEM", toc_pages["sec1"], left_indent=0.25)
    add_toc_line(doc, "2. FUNCTIONAL BLOCK DIAGRAM/DESCRIPTION OF THE SYSTEM", toc_pages["sec2"], left_indent=0.25)
    add_toc_line(doc, "3. MAJOR TECHNICAL SPECIFICATIONS OF THE SYSTEM", toc_pages["sec3"], left_indent=0.25)
    add_toc_line(doc, "4. DESIGN CONSIDERATIONS", toc_pages["sec4"], left_indent=0.25)
    add_toc_line(doc, "5. FUTURE PLAN", toc_pages["sec5"], left_indent=0.25)
    add_toc_line(doc, "6. ABBREVIATIONS", toc_pages["sec6"], space_after=22.0, left_indent=0.25)

    add_toc_line(doc, "Figure 1: MODULES IN THE PROPOSED SYSTEM", toc_pages["fig1"])
    add_toc_line(doc, "Figure 2: FUNCTIONAL BLOCK DIAGRAM", toc_pages["fig2"], space_after=22.0)

    add_toc_line(doc, "Table 1: TECHNICAL SPECIFICATIONS OF THE PROPOSED SYSTEM", toc_pages["tbl1"])

    doc.add_page_break()


def build_section_1(doc: Document) -> None:
    add_section_heading(doc, "1. MODULES IN THE PROPOSED SYSTEM", space_before=0, space_after=8)
    add_body_para(
        doc,
        "The proof-of-concept Python prototype (VulnInvestigator) consists of data collection clients, a "
        "normalisation module, SQLite storage, a simulated asset inventory, contextual and CVSS baseline "
        "scoring engines, a log simulator and threat correlator, a constrained GenAI prompt module, and an "
        "output citation validator. The reporting dashboard and evaluation harness remain to be finalised in "
        "Phase 5. All modules are represented in Figure 1 below.",
        space_after=8,
        line_spacing=1.38,
    )

    p_fig = doc.add_paragraph()
    p_fig.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_fig.paragraph_format.space_before = Pt(2)
    p_fig.paragraph_format.space_after = Pt(4)
    p_fig.paragraph_format.keep_with_next = True
    p_fig.add_run().add_picture(str(FIG1_PATH), width=Inches(6.35))

    add_body_para(
        doc,
        "Figure 1: MODULES IN THE PROPOSED SYSTEM",
        space_after=10,
        line_spacing=1.15,
        size=9.8,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )

    p_sys = doc.add_paragraph()
    p_sys.paragraph_format.space_before = Pt(4)
    p_sys.paragraph_format.space_after = Pt(8)
    p_sys.paragraph_format.line_spacing = 1.35
    style_run(p_sys.add_run("SYSTEM / SUB SYSTEM DESCRIPTION: "), size=11.0, bold=True)
    style_run(p_sys.add_run("The prototype system consists of the following major modules namely"), size=11.0, bold=False)

    module_names = [
        ("(a)", "Data Collection Pipeline (NVD, CISA KEV, EPSS, OSV, ATT&CK)"),
        ("(b)", "Data Normalisation Module"),
        ("(c)", "SQLite Storage Subsystem"),
        ("(d)", "Simulated Asset Inventory"),
        ("(e)", "Risk Prioritization Engine (Contextual and CVSS Baseline)"),
        ("(f)", "Log Simulator and Threat Correlator"),
        ("(g)", "Constrained GenAI Assistant"),
        ("(h)", "Source Citation Validator"),
        ("(i)", "Evaluation Harness, User Study and Dashboard (Pending - Phase 5)"),
    ]
    for tag, label in module_names:
        add_letter_list_item(doc, tag, label)

    add_body_para(
        doc,
        "The description of each of the major modules is explained below:",
        space_after=6,
        line_spacing=1.35,
    )

    module_details = [
        (
            "a)",
            "Data Collection Pipeline",
            [
                "The collection scripts download vulnerability advisories from the NVD REST API v2.0 (2,000 "
                "items per request, using a 6.0 s public delay or 0.6 s delay with an API key) and the CISA "
                "KEV JSON catalog (with fallback to the official cisagov GitHub mirror and a 900 s cache).",
                "Following the initial Outline plan, the pipeline was extended to also parse the MITRE "
                "ATT&CK Enterprise STIX 2.1 bundle (855 techniques) and look up single CVEs on demand from "
                "FIRST EPSS, MITRE CVE Services, and OSV.",
            ],
        ),
        (
            "b)",
            "Data Normalisation Module",
            [
                "Raw JSON records from NVD and CISA KEV are parsed into uniform tabular fields: CVE ID, "
                "description, CVSS v3 score, severity, vector string, published and modified timestamps, "
                "affected products, reference links, and KEV status.",
                "Missing or empty CVSS fields are handled safely during merging so batch ingestion can "
                "build a single corpus of 8,328 CVEs (6,762 with CVSS v3 scores and 1,768 listed in CISA KEV).",
            ],
        ),
        (
            "c)",
            "SQLite Storage Subsystem",
            [
                "All processed records are stored in a local SQLite 3 database with Write-Ahead Logging "
                "(WAL) enabled. Idempotent upserts write records across four relational tables covering "
                "vulnerabilities, assets, simulated log events, and saved investigation results.",
            ],
        ),
        (
            "d)",
            "Simulated Asset Inventory",
            [
                "In line with the Dissertation Outline scope, a controlled inventory of 12 simulated enterprise "
                "assets is maintained in JSON and YAML configuration files. Each host carries a business "
                "criticality weight (critical 1.0, high 0.75, medium 0.50, low 0.25, unknown 0.10) and a "
                "network exposure weight (internet facing 1.0, DMZ 0.75, internal 0.50, restricted 0.25, air gapped 0.0).",
            ],
        ),
        (
            "e)",
            "Risk Prioritization Engine",
            [
                "A baseline module ranks vulnerabilities strictly by descending CVSS v3 score. To avoid "
                "arbitrary manual percentages, the contextual scorer computes data-driven weights via the "
                "CRITIC method (measuring standard deviation and independence across the 8,328-CVE and "
                "12-asset dataset), producing 0.2571*(CVSS/10.0) + 0.3668*KEV + 0.1855*Criticality + "
                "0.1906*Exposure clamped to [0.0, 1.0] (Critical >= 0.80, High >= 0.60, Medium >= 0.40, "
                "Low < 0.40).",
            ],
        ),
        (
            "f)",
            "Log Simulator and Threat Correlator",
            [
                "A log simulator generates 122 controlled SIEM-style events tagged as true attack signals "
                "(90 events across primary ATT&CK techniques T1190, T1078, T1059, T1486, T1021) or benign "
                "background noise (32 events).",
                "The threat correlator matches vulnerability descriptions, affected asset IP addresses, and "
                "simulated log entries across 10 primary MITRE ATT&CK techniques (such as T1190, T1055, "
                "T1083, T1110, T1566, and T1071) to prepare threat context for investigation.",
            ],
        ),
        (
            "g)",
            "Constrained GenAI Assistant",
            [
                "To prevent out-of-context generation, a prompt builder packages only the computed risk score, "
                "asset metadata, correlated ATT&CK IDs, and log excerpts inside an 8,000-character evidence "
                "limit. The system instructions direct the LLM to generate investigation hypotheses, "
                "defensive hunt queries, and remediation steps strictly from supplied data and write "
                "[UNSUPPORTED] whenever required context is missing.",
                "A common model wrapper connects to Google Gemini (temperature 0.2, max 2,048 tokens) with "
                "3 automatic retries, and also supports OpenAI and local Ollama endpoints.",
            ],
        ),
        (
            "h)",
            "Source Citation Validator",
            [
                "Each LLM reply is checked before being displayed. Using pattern matching for CVE IDs, "
                "ATT&CK technique IDs, and numerical risk values, combined with sentence-level term overlap "
                "and hedging checks against the evidence bundle, the validator assigns a confidence score in "
                "[0.0, 1.0] and lists any unverified claims.",
            ],
        ),
        (
            "i)",
            "Evaluation Harness, User Study and Dashboard (Pending - Phase 5)",
            [
                "Helper functions for ranking metrics (Kendall's Tau, Spearman's Rho, nDCG, Rank "
                "Displacement) and failure testing (missing CVSS, missing asset data, contradictory logs, "
                "and misleading inputs) have been prepared. Finalising the reporting dashboard UI, testing "
                "the CRITIC risk weights against real-world FIRST EPSS exploitation data, running full "
                "baseline experiments, conducting the prototype user study, and preparing for the viva are "
                "scheduled between December 2026 and February 2027.",
            ],
        ),
    ]
    for tag, head, paras in module_details:
        add_lettered_detail(doc, tag, head, paras)

    doc.add_page_break()


def build_section_2(doc: Document) -> None:
    add_section_heading(
        doc,
        "2. FUNCTIONAL BLOCK DIAGRAM/DESCRIPTION OF THE SYSTEM",
        space_before=0,
        space_after=6,
    )
    add_body_para(
        doc,
        "Public vulnerability advisories and ATT&CK definitions enter through REST and STIX interfaces, are "
        "cleaned into uniform fields, and are saved in SQLite. Simulated asset metadata and log events "
        "combine with vulnerability records in two deterministic blocks: the contextual risk engine and the "
        "threat correlator. Their outputs form a bounded 8,000-character evidence input for the LLM, whose "
        "hypotheses, hunt queries, and remediation steps pass through the citation validator before display. "
        "The functional block diagram of the system is shown below in Figure 2.",
        space_after=6,
        line_spacing=1.34,
        size=10.6,
    )

    p_fig2 = doc.add_paragraph()
    p_fig2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_fig2.paragraph_format.space_before = Pt(2)
    p_fig2.paragraph_format.space_after = Pt(4)
    p_fig2.paragraph_format.keep_with_next = True
    p_fig2.add_run().add_picture(str(FIG2_PATH), width=Inches(6.20))

    add_body_para(
        doc,
        "Figure 2: FUNCTIONAL BLOCK DIAGRAM",
        space_after=6,
        line_spacing=1.15,
        size=9.8,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )

    add_body_para(
        doc,
        "Data moves across external collection interfaces, local SQLite storage, scoring logic, and "
        "evidence verification checks as detailed below.",
        space_after=4,
        line_spacing=1.28,
        size=10.5,
    )

    add_subsection_heading(doc, "1. INTERFACES", space_before=4, space_after=4)
    add_interface_subitem(
        doc,
        "a)",
        "NVD and Advisory REST Interfaces",
        "Connects to the NVD CVE 2.0 endpoint with session headers and pagination up to 2,000 items per "
        "call, plus single-CVE queries to MITRE CVE Services (cveawg.mitre.org/api/cve) and OSV "
        "(api.osv.dev/v1/vulns).",
    )
    add_interface_subitem(
        doc,
        "b)",
        "CISA KEV and FIRST EPSS Feeds",
        "Downloads active exploitation lists from CISA with automatic GitHub mirror fallback and a 900 s "
        "in-memory cache, and retrieves exploit probability values from FIRST EPSS.",
    )
    add_interface_subitem(
        doc,
        "c)",
        "MITRE ATT&CK STIX Interface",
        "Downloads the Enterprise ATT&CK STIX 2.1 JSON bundle with a 120 s timeout and extracts 855 "
        "technique records for correlation.",
    )
    add_interface_subitem(
        doc,
        "d)",
        "LLM Provider Interface",
        "Sends system instructions and evidence prompts to Google Gemini (with fallback support for OpenAI "
        "and local Ollama endpoints) using 3 retries and exponential backoff on temporary network errors.",
    )

    add_subsection_heading(doc, "2. CONTEXTUAL SCORING ENGINE", space_before=5, space_after=3)
    add_body_para(
        doc,
        "Calculates vulnerability priority deterministically using CRITIC data-driven YAML weights "
        "(0.2571 CVSS, 0.3668 KEV, 0.1855 Asset Criticality, 0.1906 Exposure). KEV receives the "
        "largest weight because it separates confirmed active attacks (21.23%) sharply across the corpus; "
        "Phase 5 validates these weights against real-world FIRST EPSS probabilities.",
        space_after=5,
        line_spacing=1.30,
        size=10.5,
    )

    add_subsection_heading(doc, "3. EVIDENCE PROMPT AND CITATION VALIDATOR", space_before=5, space_after=3)
    add_body_para(
        doc,
        "Limits evidence input to 8,000 characters, requires [UNSUPPORTED] tags where source records are "
        "absent, and compares every generated sentence against evidence tokens to isolate unsupported claims.",
        space_after=5,
        line_spacing=1.30,
        size=10.5,
    )

    add_subsection_heading(doc, "4. SQLITE STORAGE SUBSYSTEM", space_before=5, space_after=3)
    add_body_para(
        doc,
        "Stores normalised CVE advisories, 12 asset records, 122 simulated log events, and investigation "
        "results in a single WAL-mode SQLite 3 database for repeatable offline and online runs.",
        space_after=6,
        line_spacing=1.30,
        size=10.5,
    )


def build_section_3(doc: Document) -> None:
    add_section_heading(doc, "3. MAJOR TECHNICAL SPECIFICATIONS OF THE SYSTEM", space_before=6, space_after=6)

    specs = [
        ("1.", "Prototype Name & Environment", "VulnInvestigator (v0.1.0); Python 3.12 (Pandas, NumPy, PyYAML, Requests)"),
        ("2.", "Dashboard UI Stack (Phase 5)", "Lightweight Python/Streamlit prototype & React/TypeScript reporting UI (In Progress)"),
        ("3.", "Database Engine", "SQLite 3 (WAL mode, INSERT OR REPLACE updates, 4 relational tables)"),
        ("4.", "Primary CVE Feed", "NIST NVD REST API v2.0 (2,000 results/page; 6.0 s public / 0.6 s API-key delay)"),
        ("5.", "Exploitation Feeds", "CISA KEV JSON + GitHub mirror (900 s cache) & FIRST EPSS API v1"),
        ("6.", "Single-CVE Lookup APIs", "MITRE CVE Services (cveawg.mitre.org/api/cve) & OSV (api.osv.dev/v1/vulns)"),
        ("7.", "Threat Matrix Coverage", "MITRE ATT&CK Enterprise STIX 2.1 bundle (855 extracted techniques)"),
        ("8.", "Collected Dataset Size", "8,328 Normalised CVEs (6,762 with CVSS v3 scores; 1,768 flagged in CISA KEV)"),
        ("9.", "Simulated Asset Model", "12 Enterprise Assets (5 criticality tiers: 0.10–1.0; 5 exposure tiers: 0.0–1.0)"),
        ("10.", "Simulated Log Dataset", "122 Controlled SIEM Events (90 Threat Signal events, 32 Benign Noise events)"),
        ("11.", "Contextual Risk Formula", "CRITIC weights: 0.2571*(CVSS/10.0) + 0.3668*KEV + 0.1855*Crit + 0.1906*Exp"),
        ("12.", "Priority Classification Bands", "Critical (>= 0.80), High (>= 0.60), Medium (>= 0.40), Low (< 0.40)"),
        ("13.", "Threat Correlation Rules", "Keyword + Asset IP matching across 10 primary ATT&CK techniques (T1190–T1071)"),
        ("14.", "LLM Provider Backends", "Google Gemini API (primary), with OpenAI and local Ollama fallback support"),
        ("15.", "LLM Decoding Settings", "Temperature 0.2, Max 2,048 output tokens, 3 retries with 2.0 s backoff"),
        ("16.", "Prompt Grounding Rules", "8,000-char context limit; required [UNSUPPORTED] flag for missing fields"),
        ("17.", "Output Verification Checks", "Regex ID matching (CVE, Txxxx.xxx, scores) + sentence word overlap"),
        ("18.", "Planned Evaluation (Phase 5)", "Real-world EPSS weight tests, Kendall's Tau, nDCG@10/20, failure tests & user study"),
    ]

    tbl = doc.add_table(rows=1 + len(specs), cols=3)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl, color="000000", sz="4")

    col_widths = [Inches(0.55), Inches(2.15), Inches(3.80)]

    hdr_row = tbl.rows[0]
    set_row_header(hdr_row)
    set_row_cant_split(hdr_row)
    c0 = hdr_row.cells[0]
    c0.width = col_widths[0]
    set_cell_margins(c0, top=50, bottom=50, left=70, right=70)
    p0 = c0.paragraphs[0]
    p0.paragraph_format.space_before = Pt(0)
    p0.paragraph_format.space_after = Pt(0)
    p0.paragraph_format.keep_with_next = True
    style_run(p0.add_run("SL no"), size=9.8, bold=True)

    c1_merged = hdr_row.cells[1].merge(hdr_row.cells[2])
    c1_merged.width = col_widths[1] + col_widths[2]
    set_cell_margins(c1_merged, top=50, bottom=50, left=80, right=80)
    p1 = c1_merged.paragraphs[0]
    p1.paragraph_format.space_before = Pt(0)
    p1.paragraph_format.space_after = Pt(0)
    p1.paragraph_format.keep_with_next = True
    style_run(p1.add_run("Technical parameter"), size=9.8, bold=True)

    for idx, (sl, param, val) in enumerate(specs, start=1):
        row = tbl.rows[idx]
        set_row_cant_split(row)
        vals = (sl, param, val)
        aligns = (WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.LEFT)
        for text_val, w, al, cell in zip(vals, col_widths, aligns, row.cells):
            cell.width = w
            set_cell_margins(cell, top=34, bottom=34, left=70, right=70)
            p = cell.paragraphs[0]
            p.alignment = al
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.12
            style_run(p.add_run(text_val), size=9.4, bold=False)

    add_body_para(
        doc,
        "Table 1: TECHNICAL SPECIFICATIONS OF THE PROPOSED SYSTEM",
        space_after=8,
        line_spacing=1.15,
        size=9.8,
        bold=False,
        align=WD_ALIGN_PARAGRAPH.CENTER,
    )


def build_section_4(doc: Document) -> None:
    add_section_heading(doc, "4. DESIGN CONSIDERATIONS:", space_before=4, space_after=6)

    bullets = [
        (
            "Prototype supports Windows and Linux execution on Python 3.12 with standard desktop browser "
            "access for the reporting dashboard."
        ),
        (
            "Consistent with the Dissertation Outline scope and CTIBench findings (Alam et al., 2024), risk "
            "scoring runs deterministically outside the LLM using data-driven CRITIC weights rather than "
            "guessed constants, and will be tested against real-world FIRST EPSS data in Phase 5."
        ),
        (
            "Scope is limited to vulnerability prioritization, investigation hypotheses, defensive hunt queries, "
            "and remediation guidance; it does not function as a commercial SIEM, penetration testing suite, or "
            "automated patching system."
        ),
        (
            "All LLM outputs require verification against cited evidence, and missing CVSS scores, unmapped "
            "assets, or contradictory logs must trigger [UNSUPPORTED] flags for failure-mode analysis."
        ),
    ]
    for body in bullets:
        add_plain_bullet(doc, body)


def build_section_5(doc: Document) -> None:
    add_section_heading(doc, "5. FUTURE PLAN:", space_before=6, space_after=6)

    phases = [
        (
            "1",
            "Data Collection & Preparation\n(Weeks 1–5)",
            "01.09.2026 –\n04.10.2026",
            "Literature review, project scope, environment setup, and NVD/CISA KEV/ATT&CK collection pipeline",
            "COMPLETED",
        ),
        (
            "2",
            "Vulnerability Risk Assessment\n(Weeks 6–7)",
            "05.10.2026 –\n22.10.2026",
            "Simulated 12-asset inventory, CVSS-only baseline engine, and data-driven CRITIC scoring model",
            "COMPLETED",
        ),
        (
            "3",
            "Threat Investigation & Correlation\n(Weeks 8–9)",
            "23.10.2026 –\n09.11.2026",
            "Controlled signal/noise SIEM logs mapped to MITRE ATT&CK and threat correlation engine",
            "COMPLETED",
        ),
        (
            "4",
            "GenAI Integration & Mid-Sem\n(Weeks 10–12)",
            "10.11.2026 –\n06.12.2026",
            "Prompt constraints for hunt queries/remediation, LLM client, citation validator, initial dashboard & Mid-Sem Report",
            "COMPLETED",
        ),
        (
            "5",
            "Dashboard, Experiments & User Study\n(Weeks 13–15)",
            "07.12.2026 –\n18.01.2027",
            "Finalise dashboard UI, validate CRITIC weights against real-world EPSS data, run failure tests & user study",
            "PENDING",
        ),
        (
            "6",
            "Review, Viva & Final Submission\n(Week 16+)",
            "19.01.2027 –\n16.02.2027",
            "Submit draft to Supervisor (Nidhi Kashyap) & Examiner (Satish Banigole), prepare viva demo & submit final report",
            "PENDING",
        ),
    ]

    tbl = doc.add_table(rows=1 + len(phases), cols=5)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl, color="000000", sz="4")

    widths = [Inches(0.42), Inches(1.42), Inches(1.02), Inches(2.74), Inches(0.90)]
    headers = ["Sl No", "Phases", "Start Date – End Date", "Work to be done", "Status"]

    hdr = tbl.rows[0]
    set_row_header(hdr)
    set_row_cant_split(hdr)
    for j, (h_txt, w) in enumerate(zip(headers, widths)):
        cell = hdr.cells[j]
        cell.width = w
        set_cell_margins(cell, top=48, bottom=48, left=55, right=55)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER if j == 0 else WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.12
        p.paragraph_format.keep_with_next = True
        style_run(p.add_run(h_txt), size=9.4, bold=True)

    for idx, row_vals in enumerate(phases, start=1):
        row = tbl.rows[idx]
        set_row_cant_split(row)
        for j, (val, w) in enumerate(zip(row_vals, widths)):
            cell = row.cells[j]
            cell.width = w
            set_cell_margins(cell, top=36, bottom=36, left=55, right=55)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if j == 0 else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.13
            style_run(p.add_run(val), size=9.0, bold=False)


def build_section_6(doc: Document) -> None:
    p_head = add_section_heading(doc, "6. ABBREVIATIONS", space_before=0, space_after=8)
    p_head.paragraph_format.page_break_before = True

    abbrevs = [
        ("API", "Application Programming Interface"),
        ("ATT&CK", "Adversarial Tactics, Techniques, and Common Knowledge"),
        ("CISA", "Cybersecurity and Infrastructure Security Agency"),
        ("CRITIC", "Criteria Importance Through Intercriteria Correlation"),
        ("CVE", "Common Vulnerabilities and Exposures"),
        ("CVSS", "Common Vulnerability Scoring System"),
        ("EPSS", "Exploit Prediction Scoring System"),
        ("GenAI", "Generative Artificial Intelligence"),
        ("KEV", "Known Exploited Vulnerabilities"),
        ("LLM", "Large Language Model"),
        ("nDCG", "Normalized Discounted Cumulative Gain"),
        ("NVD", "National Vulnerability Database"),
        ("OSV", "Open Source Vulnerabilities"),
        ("REST", "Representational State Transfer"),
        ("SIEM", "Security Information and Event Management"),
        ("SQL", "Structured Query Language"),
        ("STIX", "Structured Threat Information Expression"),
        ("UI", "User Interface"),
        ("WAL", "Write-Ahead Logging"),
        ("YAML", "YAML Ain't Markup Language"),
    ]

    tbl = doc.add_table(rows=len(abbrevs), cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.LEFT
    tbl.autofit = False
    set_table_borders(tbl, color="000000", sz="4")

    widths = [Inches(1.25), Inches(4.95)]
    for idx, (abbr, expansion) in enumerate(abbrevs):
        row = tbl.rows[idx]
        set_row_cant_split(row)
        for txt, w, cell in zip((abbr, expansion), widths, row.cells):
            cell.width = w
            set_cell_margins(cell, top=42, bottom=42, left=80, right=80)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.15
            style_run(p.add_run(txt), size=9.8, bold=False)


def render_docx(toc_pages: dict[str, int]) -> None:
    doc = Document()

    sec = doc.sections[0]
    sec.page_width = Inches(8.5)
    sec.page_height = Inches(11.0)
    sec.top_margin = Inches(0.90)
    sec.bottom_margin = Inches(0.90)
    sec.left_margin = Inches(1.0)
    sec.right_margin = Inches(1.0)
    sec.different_first_page_header_footer = False

    footer = sec.footer
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r_pg = fp.add_run()
    style_run(r_pg, size=10.0, bold=False)
    add_page_number_field(r_pg)

    normal_style = doc.styles["Normal"]
    normal_style.font.name = FONT_NAME
    normal_style.font.size = Pt(11.0)
    normal_style.font.color.rgb = BLACK

    build_front_page(doc, extra_gap_after_name=False)
    build_front_page(doc, extra_gap_after_name=True)
    build_abstract_page(doc)
    build_contents_page(doc, toc_pages)
    build_section_1(doc)
    build_section_2(doc)
    build_section_3(doc)
    build_section_4(doc)
    build_section_5(doc)
    build_section_6(doc)

    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    doc.save(DOCS_DOCX)


def detect_toc_pages_via_word() -> tuple[dict[str, int], int]:
    """Open DOCX in Word, repaginate, read exact target page numbers, and export PDF."""
    import win32com.client

    word = win32com.client.DispatchEx("Word.Application")
    word.Visible = False
    word.DisplayAlerts = 0
    try:
        wdoc = word.Documents.Open(str(DOCS_DOCX.resolve()))
        wdoc.Repaginate()
        found: dict[str, int] = {}
        for p in wdoc.Paragraphs:
            txt = p.Range.Text.strip()
            page_no = int(p.Range.Information(3))
            if page_no < 5:
                continue
            for key, prefix in TOC_TARGETS.items():
                if key not in found and txt.startswith(prefix):
                    found[key] = page_no
        total_pages = int(wdoc.ComputeStatistics(2))
        wdoc.Fields.Update()
        wdoc.SaveAs(str(DOCS_PDF.resolve()), FileFormat=17)
        wdoc.Close(False)
    finally:
        word.Quit()

    merged = dict(DEFAULT_TOC_PAGES)
    merged.update(found)
    return merged, total_pages


def main() -> None:
    render_docx(DEFAULT_TOC_PAGES)
    synced_pages, total_pages = detect_toc_pages_via_word()
    print(f"Pass 1 page detection ({total_pages} pages): {synced_pages}")

    if synced_pages != DEFAULT_TOC_PAGES:
        render_docx(synced_pages)
        final_pages, total_pages = detect_toc_pages_via_word()
        print(f"Pass 2 synced PDF ({total_pages} pages): {final_pages}")

    for src, dst in ((DOCS_DOCX, PARENT_DOCX), (DOCS_PDF, PARENT_PDF)):
        try:
            shutil.copy2(src, dst)
            print(f"Copied: {dst}")
        except PermissionError:
            print(f"Warning: {dst} is locked by another open program (kept updated copy at {src}).")
    print(f"Workspace deliverables ready:\n  {DOCS_DOCX}\n  {DOCS_PDF}")


if __name__ == "__main__":
    main()
