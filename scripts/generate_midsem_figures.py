"""Generate clean academic block diagrams (Figure 1 and Figure 2) for the Mid-Semester Report."""

from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

OUT_DIR = Path(__file__).resolve().parents[1] / "docs" / "figures"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def draw_box(
    ax,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    subtitle: str = "",
    facecolor: str = "#FFFFFF",
    edgecolor: str = "#111827",
    linestyle: str = "-",
    lw: float = 1.15,
    title_size: float = 9.2,
    sub_size: float = 7.6,
) -> None:
    box = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="square,pad=0.02",
        facecolor=facecolor,
        edgecolor=edgecolor,
        linestyle=linestyle,
        linewidth=lw,
    )
    ax.add_patch(box)
    cx = x + w / 2.0
    if subtitle:
        ax.text(
            cx,
            y + h * 0.65,
            title,
            ha="center",
            va="center",
            fontsize=title_size,
            fontweight="bold",
            color="#111827",
            family="sans-serif",
        )
        ax.text(
            cx,
            y + h * 0.27,
            subtitle,
            ha="center",
            va="center",
            fontsize=sub_size,
            color="#374151",
            family="sans-serif",
        )
    else:
        ax.text(
            cx,
            y + h / 2.0,
            title,
            ha="center",
            va="center",
            fontsize=title_size,
            fontweight="bold",
            color="#111827",
            family="sans-serif",
        )


def draw_arrow(ax, x1: float, y1: float, x2: float, y2: float, color: str = "#111827", ls: str = "-") -> None:
    ax.annotate(
        "",
        xy=(x2, y2),
        xytext=(x1, y1),
        arrowprops=dict(
            arrowstyle="-|>",
            color=color,
            lw=1.1,
            linestyle=ls,
            mutation_scale=11,
        ),
    )


def build_figure_1() -> Path:
    fig, ax = plt.subplots(figsize=(10.5, 5.5), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 6.2)
    ax.axis("off")

    # Completed subsystem boundary (Weeks 1-12)
    completed_outer = FancyBboxPatch(
        (0.25, 1.50),
        11.5,
        4.45,
        boxstyle="square,pad=0.04",
        facecolor="#FFFFFF",
        edgecolor="#111827",
        linewidth=1.3,
    )
    ax.add_patch(completed_outer)
    ax.text(
        0.42,
        5.76,
        "Core Prototype Modules Implemented (Completed through December 2026)",
        fontsize=8.6,
        fontweight="bold",
        color="#111827",
        family="sans-serif",
        va="center",
    )

    # Row 1
    draw_box(
        ax, 0.48, 4.32, 3.3, 1.12,
        "(a) Data Collection Pipeline",
        "NVD REST v2, CISA KEV Feed,\nFIRST EPSS, OSV, ATT&CK STIX",
        facecolor="#F9FAFB",
    )
    draw_box(
        ax, 4.35, 4.32, 3.25, 1.12,
        "(b) Data Normalisation Module",
        "Schema Parsing, Field Cleaning,\nand Unified CVE Dataset Merge",
        facecolor="#F9FAFB",
    )
    draw_box(
        ax, 8.15, 4.32, 3.35, 1.12,
        "(c) SQLite Storage Subsystem",
        "Vulnerabilities, Assets, Log Events,\nand Investigation Records",
        facecolor="#F9FAFB",
    )
    draw_arrow(ax, 3.80, 4.88, 4.33, 4.88)
    draw_arrow(ax, 7.62, 4.88, 8.13, 4.88)

    # Row 2
    draw_box(
        ax, 0.48, 2.86, 3.3, 1.08,
        "(d) Simulated Asset Inventory",
        "12 Enterprise Asset Profiles\nwith Criticality & Exposure Tiers",
        facecolor="#F9FAFB",
    )
    draw_box(
        ax, 4.35, 2.86, 3.25, 1.08,
        "(e) Risk Prioritization Engine",
        "CRITIC Data-Driven Risk Model\nvs. CVSS-Only Baseline Ranker",
        facecolor="#F9FAFB",
    )
    draw_box(
        ax, 8.15, 2.86, 3.35, 1.08,
        "(f) Log Simulator & Correlator",
        "ATT&CK Technique Mapping &\nSignal/Noise Security Log Events",
        facecolor="#F9FAFB",
    )
    draw_arrow(ax, 3.80, 3.40, 4.33, 3.40)
    draw_arrow(ax, 9.82, 4.30, 9.82, 3.96)
    draw_arrow(ax, 9.05, 4.30, 6.45, 3.96)

    # Row 3
    draw_box(
        ax, 1.40, 1.66, 4.2, 0.88,
        "(g) Constrained GenAI Assistant",
        "Evidence Prompt Builder + Gemini / OpenAI / Ollama",
        facecolor="#F9FAFB",
    )
    draw_box(
        ax, 6.40, 1.66, 4.2, 0.88,
        "(h) Source Citation Validator",
        "Regex ID Check, Word Overlap & Unsupported Flag Check",
        facecolor="#F9FAFB",
    )
    draw_arrow(ax, 5.95, 2.84, 4.20, 2.56)
    draw_arrow(ax, 9.25, 2.84, 4.95, 2.56)
    draw_arrow(ax, 5.62, 2.10, 6.38, 2.10)

    # Row 4: Pending
    draw_box(
        ax, 0.48, 0.24, 11.02, 0.92,
        "(i) Evaluation Harness, User Study & Dashboard (Pending - Phase 5: Dec 2026 to Feb 2027)",
        "EPSS Real-World Validation, Baseline Comparisons (Kendall's Tau, nDCG), Failure Tests, UI & User Study",
        facecolor="#F3F4F6", edgecolor="#4B5563", linestyle="--", lw=1.25,
    )
    draw_arrow(ax, 8.5, 1.64, 8.5, 1.18, color="#4B5563", ls="--")
    draw_arrow(ax, 3.5, 1.64, 3.5, 1.18, color="#4B5563", ls="--")

    out_path = OUT_DIR / "midsem_fig1_modules.png"
    plt.tight_layout(pad=0.25)
    fig.savefig(out_path, dpi=300, facecolor="white")
    plt.close(fig)
    return out_path


def build_figure_2() -> Path:
    fig, ax = plt.subplots(figsize=(10.5, 5.7), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 12.2)
    ax.set_ylim(0, 6.5)
    ax.axis("off")

    ax.text(
        1.55, 6.18, "1. EXTERNAL INTERFACES", ha="center", va="center",
        fontsize=8.3, fontweight="bold", color="#111827", family="sans-serif",
    )
    feeds = [
        ("NIST NVD REST v2.0", "CVE Descriptions & CVSS v3", 4.98),
        ("CISA KEV & FIRST EPSS", "Active Exploits & EPSS Scores", 3.80),
        ("MITRE ATT&CK STIX 2.1", "Enterprise Technique Matrix", 2.62),
        ("MITRE CVE.org & OSV", "On-Demand Record Lookup", 1.44),
    ]
    for title, sub, y in feeds:
        draw_box(ax, 0.35, y, 2.4, 0.90, title, sub, facecolor="#F9FAFB", title_size=8.6, sub_size=7.3)
        draw_arrow(ax, 2.77, y + 0.45, 3.35, 3.92)

    ax.text(
        4.55, 6.18, "2. NORMALISE & STORE", ha="center", va="center",
        fontsize=8.3, fontweight="bold", color="#111827", family="sans-serif",
    )
    draw_box(
        ax, 3.37, 3.42, 2.35, 1.22,
        "Normalisation &\nSQLite Database",
        "Record Parsing, Null Handling,\nSQLite 3 WAL Storage",
        facecolor="#F9FAFB", title_size=8.8, sub_size=7.3,
    )
    draw_box(
        ax, 3.37, 1.54, 2.35, 1.12,
        "Asset & Security Log\nInputs",
        "12 Simulated Asset Profiles\n& Controlled Log Events",
        facecolor="#F9FAFB", title_size=8.8, sub_size=7.3,
    )

    ax.text(
        7.55, 6.18, "3. DETERMINISTIC ANALYSIS", ha="center", va="center",
        fontsize=8.3, fontweight="bold", color="#111827", family="sans-serif",
    )
    draw_box(
        ax, 6.25, 4.30, 2.6, 1.38,
        "Contextual Risk Engine",
        "CRITIC Weights (0.2571 CVSS,\n0.3668 KEV, 0.1855 Crit, 0.1906 Exp)\nOutput: Risk Score & Band",
        facecolor="#F9FAFB", title_size=9.0, sub_size=6.9,
    )
    draw_box(
        ax, 6.25, 2.34, 2.6, 1.32,
        "Threat Correlator",
        "Keyword & Asset IP Matching\nLinks CVEs & SIEM Events\nto ATT&CK Technique IDs",
        facecolor="#F9FAFB", title_size=9.0, sub_size=7.2,
    )
    draw_arrow(ax, 5.74, 4.22, 6.23, 4.95)
    draw_arrow(ax, 5.74, 3.82, 6.23, 3.12)
    draw_arrow(ax, 5.74, 2.22, 6.23, 4.62)
    draw_arrow(ax, 5.74, 2.02, 6.23, 2.86)

    draw_box(
        ax, 6.25, 0.84, 2.6, 0.98,
        "Bounded Evidence Input",
        "Context Cap: 8,000 Characters\nScores + Assets + ATT&CK + Logs",
        facecolor="#F9FAFB", title_size=8.8, sub_size=7.2,
    )
    draw_arrow(ax, 7.55, 2.32, 7.55, 1.84)
    ax.plot([8.87, 9.08, 9.08], [4.90, 4.90, 1.60], color="#111827", lw=1.1, solid_capstyle="round")
    draw_arrow(ax, 9.08, 1.60, 8.87, 1.60, color="#111827")

    ax.text(
        10.75, 6.18, "4. GENAI & VERIFICATION", ha="center", va="center",
        fontsize=8.3, fontweight="bold", color="#111827", family="sans-serif",
    )
    draw_box(
        ax, 9.55, 4.20, 2.4, 1.32,
        "Prompt Builder & LLM",
        "Gemini / OpenAI / Ollama (T=0.2)\nGenerates Hypotheses, Queries,\nRemediation & [UNSUPPORTED]",
        facecolor="#F9FAFB", title_size=8.6, sub_size=7.0,
    )
    draw_box(
        ax, 9.55, 2.34, 2.4, 1.32,
        "Output Citation Check",
        "Verifies CVE / ATT&CK IDs\n& Word Overlap Against Bundle\nConfidence Score (0.0 to 1.0)",
        facecolor="#F9FAFB", title_size=8.8, sub_size=7.0,
    )
    draw_box(
        ax, 9.55, 0.54, 2.4, 1.24,
        "Reporting Dashboard\n[Phase 5 Pending]",
        "EPSS Real-World Validation,\nFailure Tests, User Study & Viva",
        facecolor="#F3F4F6", edgecolor="#4B5563", linestyle="--", lw=1.25,
        title_size=8.6, sub_size=7.1,
    )

    draw_arrow(ax, 8.87, 1.30, 9.53, 4.82)
    draw_arrow(ax, 10.75, 4.18, 10.75, 3.68)
    draw_arrow(ax, 8.87, 1.04, 9.53, 2.82)
    draw_arrow(ax, 10.75, 2.32, 10.75, 1.80, color="#4B5563", ls="--")

    out_path = OUT_DIR / "midsem_fig2_functional_block.png"
    plt.tight_layout(pad=0.25)
    fig.savefig(out_path, dpi=300, facecolor="white")
    plt.close(fig)
    return out_path


if __name__ == "__main__":
    p1 = build_figure_1()
    p2 = build_figure_2()
    print(f"Generated:\n  {p1}\n  {p2}")
