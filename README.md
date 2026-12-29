# VulnInvestigator

**Evidence-Grounded Generative AI for Vulnerability-to-Threat Investigation and Risk Prioritization**

[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/daipayanghosal/vulninvestigator?utm_source=readme&utm_medium=badge)

[![Architecture diagram of daipayanghosal/vulninvestigator](https://gitdiagram.com/daipayanghosal/vulninvestigator/diagram.png)](https://gitdiagram.com/daipayanghosal/vulninvestigator?utm_source=readme&utm_medium=picture)

[![Live Demo](https://img.shields.io/badge/Live%20Platform-GitHub%20Pages-00A83B?style=flat&labelColor=071B10)](https://daipayanghosal.github.io/VulnInvestigator/)
[![License: MIT](https://img.shields.io/badge/License-MIT-3157D5?style=flat&labelColor=071B10)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19.3-00A83B?style=flat&labelColor=071B10)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3157D5?style=flat&labelColor=071B10)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.x-3157D5?style=flat&labelColor=071B10)](https://vitejs.dev/)

VulnInvestigator is a cybersecurity triage and investigation platform that augments static CVSS vulnerability ranking with contextual asset criticality, CISA Known Exploited Vulnerabilities (KEV) data, network exposure, and MITRE ATT&CK technique correlation. It integrates Google Gemini client-side to produce evidence-grounded threat investigation reports with automated citation verification.

---

## Live Application

The production application is deployed on GitHub Pages:  
**[https://daipayanghosal.github.io/VulnInvestigator/](https://daipayanghosal.github.io/VulnInvestigator/)**

*(Legacy Streamlit visits to `vulninvestigator.streamlit.app` redirect automatically to this platform.)*

---

## Key Features

1. **DAIPAYAN v1.0 Design Language (`dark-editorial` + `technical-dense`)**:
   - Defaults to **Night Forest** (`#071B10`) with Pine (`#123522`) surfaces, Graphite (`#202522`) code/SIEM consoles, Signal Green (`#00A83B`) primary signals, Oxide (`#D95736`) critical indicators, and Cobalt (`#3157D5`) baseline/informational accents.
   - Tri-state theme switcher supporting **Dark (Night Forest)**, **Light (Field Paper `#F2F0E6`)**, and **System** preference with zero-flash initialization.
   - Typography: **Manrope** (display headings), **IBM Plex Sans** (body and interface), and **IBM Plex Mono** (CVEs, scores, weights, timestamps, and logs with `tabular-nums`).
   - Consistent vector icon set via Feather icons (`react-icons/fi`) paired with text labels and icons so severity is never conveyed by color alone.

2. **CRITIC Multi-Factor Contextual Risk Prioritization**:
   - Replaces isolated CVSS base severity with objective CRITIC-derived weights (`frontend/public/data/scoring_config.json`):
     $$\text{Risk} = 0.2571 \times \text{CVSS}_{\text{norm}} + 0.3668 \times \text{KEV} + 0.1855 \times \text{Asset} + 0.1906 \times \text{Exposure}$$
   - Evaluated across **8,328 CVEs** (**1,768** listed in CISA KEV; **6,762** with CVSS base scores) yielding **Kendall's $\tau = 0.623$**, **Spearman's $\rho = 0.8023$**, **nDCG@10 $= 0.6448$**, and **nDCG@20 $= 0.6418$**, with rank displacements spanning **−7,729** to **+6,132** (mean absolute displacement **1,037.1**).

3. **Evidence-Grounded Threat Synthesis**:
   - Client-side Google Gemini integration using a user-supplied API key stored locally in `localStorage`.
   - Heuristic citation validator cross-referencing generated CVE IDs, hostnames, MITRE ATT&CK technique IDs, IPs, and SIEM event IDs against the scoped evidence bundle.
   - Includes precomputed offline briefs for zero-key inspection and flags `[UNSUPPORTED]` claims explicitly.

4. **Cross-Asset 12-Host Risk Matrix & Excel Export**:
   - Paste or upload target CVE lists (`.txt`, `.csv`, `.tsv`) to score every vulnerability across all **12 enterprise hosts** simultaneously using CRITIC contextual weights, resolving missing CVEs live via MITRE CVE.org, NVD API v2, FIRST EPSS, GitHub Advisories, OSV.dev, and CISA KEV.
   - Highlights matched software stacks with Signal Green outlines and non-color severity symbols (`▲`, `↗`, `○`, `—`), and exports a three-sheet landscape `.xlsx` workbook (`Risk Score Matrix`, `Detailed Triage`, `Asset Inventory`).

5. **Interactive Validation Suite**:
   - Kendall's $\tau$ concordance gauge, **12-bin** rank displacement histogram with keyboard-focus tooltips, and **5** automated edge-case failure-mode checks (**5/5 passed**).
   - Verified grounding benchmark across **5 scenarios** (`frontend/public/data/evaluation.json`): **100%** evidence citation rate, **82.68%** claim support rate, **20.0%** unverified/hallucination rate, and **82.68%** mean confidence.

---

## Verified Benchmark Snapshot

| Metric | Value | Source |
|---|---|---|
| Total CVEs evaluated | `8,328` | `evaluation.json` |
| Listed in CISA KEV | `1,768` | `evaluation.json` |
| CVEs with base CVSS score | `6,762` | `evaluation.json` |
| CRITIC weights (CVSS / KEV / Asset / Exposure) | `0.2571 / 0.3668 / 0.1855 / 0.1906` | `scoring_config.json` |
| Kendall's $\tau$ | `0.623` | `evaluation.json` |
| Spearman's $\rho$ | `0.8023` | `evaluation.json` |
| nDCG@10 / nDCG@20 | `0.6448 / 0.6418` | `evaluation.json` |
| Displacement range (mean abs) | `-7,729` to `+6,132` (`1,037.1`) | `evaluation.json` |
| Histogram resolution | `12` bins | `evaluation.json` |
| Failure-mode edge-case checks | `5 / 5` passed | `evaluation.json` |
| Evidence citation rate | `100.0%` | `evaluation.json` |
| Claim support rate / mean confidence | `82.68%` | `evaluation.json` |
| Unverified (hallucination) rate | `20.0%` (5 scenarios) | `evaluation.json` |

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Sources["Threat Intelligence Ingestion"]
        NVD["NVD CVE API v2"]
        KEV["CISA KEV Catalogue"]
        ATT["MITRE ATT&CK STIX"]
    end

    subgraph Core["Data & Scoring Engine (Python)"]
        DN["Data Normalizer"]
        DB[("SQLite Database")]
        CRS["CRITIC Contextual Risk Scorer"]
        TC["Threat Correlator"]
        EV["Evaluation Runner"]
    end

    subgraph Frontend["Static Web Application (React 19 + TypeScript)"]
        UI["DAIPAYAN v1.0 Shell"]
        Overview["Overview Dashboard"]
        Rankings["Dual-Ranking Comparator"]
        Matrix["Cross-Asset Risk Matrix (.xlsx)"]
        Investigation["Investigation & Attack Map"]
        AIAssistant["Evidence AI Assistant (Gemini)"]
        Evaluation["Quantitative Benchmarks"]
    end

    NVD --> DN
    KEV --> DN
    ATT --> TC
    DN --> DB
    DB --> CRS
    CRS --> EV
    DB -.-> Frontend
```

---

## Getting Started

### Static Frontend Development

The frontend is built with React 19, TypeScript, and Tailwind CSS v4:

```bash
# Install dependencies
npm --prefix frontend install

# Start local development server
npm run dev

# Lint
npm --prefix frontend run lint

# Build production bundle
npm run build

# Preview production build locally
npm run preview
```

### Deploying to GitHub Pages

```bash
npm run deploy
# or: python scripts/deploy_ghpages.py
```

---

## Python Ingestion & Evaluation Pipeline

```bash
# 1. Setup Python environment
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 2. Run the evaluation pipeline across all CVE records
python scripts/run_evaluation.py

# 3. Export data artifacts to the frontend
python scripts/export_frontend_data.py

# 4. Run test suite
python -m pytest tests/ -v
```

---

## Changelog

See [`CHANGELOG.md`](CHANGELOG.md) for full historical tracking.

### Version 2.3.0
- Adopted the **DAIPAYAN v1.0** design system (`Night Forest` dark default with `Field Paper` light mode, `Signal Green`, `Oxide`, `Cobalt`, `Manrope` / `IBM Plex Sans` / `IBM Plex Mono`, Feather icons, crosshair registration framing on the active target header and `960×360` SVG map).
- Fixed plain-text fallback rendering in `MarkdownRenderer.tsx` when no Prism grammar matches, avoiding raw `dangerouslySetInnerHTML`.
- Removed infinite pulsing/pinging animations, added `prefers-reduced-motion` support, keyboard focus handling on charts/modals/SVG nodes, and non-color severity indicators throughout.
- Added `frontend/public/favicon.svg` and aligned `.streamlit/config.toml` and `src/dashboard/redirect.py` to DAIPAYAN tokens.

### Version 2.2.0 (November 2026)
- Distributed asset resolution across 12 enterprise asset classes over all 8,328 cataloged CVEs (`SRV-VPN-001`, `SRV-DB-001`, `SRV-DC-001`, `WS-HR-001`, `WS-FIN-001`, `WS-DEV-012`, `SRV-MAIL-001`, `SRV-CLOUD-MGT-001`, `SRV-ICS-001`, `SRV-FILE-001`, `SRV-MON-001`, `SRV-WEB-001`).
- Added interactive target host override dropdown and dynamic vulnerability propagation profiles tied to telemetry source IPs.
- Introduced tri-state Light / Dark / System theme switching.

### Version 2.1.0 (November 2026)
- Added on-demand custom CVE lookup across NVD, CISA KEV, FIRST EPSS, CVE.org, OSV, and GitHub Advisories.
- Integrated `react-markdown` and `prismjs` syntax highlighting for SPL and Elasticsearch DSL hunting queries.
- Added dual-audience executive and technical notes and parameter tuning controls.

### Version 2.0.0 (November 2026)
- Migrated from Streamlit runtime to a static React 19 + TypeScript SPA built with Vite.

### Version 1.0.0 (November 2026)
- Initial multi-factor contextual scoring engine, quantitative ranking evaluation framework, and citation-verified Gemini investigation pipeline.

---

## Author

Developed by **Daipayan Ghosal** &middot; Visual identity: **DAIPAYAN v1.0**  
GitHub: [@daipayanghosal](https://github.com/daipayanghosal)  
Repository: [https://github.com/daipayanghosal/VulnInvestigator](https://github.com/daipayanghosal/VulnInvestigator)
