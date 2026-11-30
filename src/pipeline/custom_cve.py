"""
src/pipeline/custom_cve.py
~~~~~~~~~~~~~~~~~~~~~~~~~~
Enables manual and on-demand ingestion of CVEs not present in the pre-collected dataset.
Supports querying NIST NVD REST API v2, official CISA KEV feeds, FIRST EPSS,
MITRE CVE Services, and OSV external catalogues on demand, alongside contextual risk
scoring calculation and optional persistence in SQLite.
"""

from __future__ import annotations

import json
import logging
import re
import time
from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd
import requests
import yaml

from src.pipeline.kev_client import KEVClient
from src.scoring.contextual import ContextualRiskScorer

logger = logging.getLogger(__name__)

_CVE_REGEX = re.compile(r"^CVE-\d{4}-\d{4,}$", re.IGNORECASE)
_SETTINGS_YAML = Path(__file__).resolve().parents[2] / "config" / "settings.yaml"
_KEV_CACHE: dict[str, Any] = {"cve_set": None, "fetched_at": 0.0}
_KEV_CACHE_TTL_SECONDS = 900.0


@lru_cache(maxsize=1)
def _load_pipeline_urls() -> dict[str, str]:
    defaults = {
        "nvd_base_url": "https://services.nvd.nist.gov/rest/json/cves/2.0",
        "kev_url": "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
        "kev_fallback_url": "https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json",
        "epss_url": "https://api.first.org/data/v1/epss",
        "cve_org_url": "https://cveawg.mitre.org/api/cve",
        "osv_url": "https://api.osv.dev/v1/vulns",
    }
    if _SETTINGS_YAML.exists():
        try:
            with _SETTINGS_YAML.open(encoding="utf-8") as fh:
                cfg = yaml.safe_load(fh) or {}
                pipeline = cfg.get("pipeline", {})
                for key in list(defaults.keys()):
                    if pipeline.get(key):
                        defaults[key] = str(pipeline[key])
        except Exception as exc:
            logger.warning("Failed reading pipeline URLs from %s: %s", _SETTINGS_YAML, exc)
    return defaults


def is_valid_cve_id(cve_id: str) -> bool:
    """Validate CVE identifier format (e.g. 'CVE-2024-3400')."""
    return bool(_CVE_REGEX.match(cve_id.strip()))


def fetch_epss_details(cve_id: str, timeout: int = 10) -> dict[str, Any] | None:
    """Query the FIRST EPSS API for exploit prediction probability and percentile."""
    cleaned_id = cve_id.strip().upper()
    url = _load_pipeline_urls()["epss_url"]
    try:
        resp = requests.get(url, params={"cve": cleaned_id}, timeout=timeout)
        if resp.status_code != 200:
            return None
        rows = resp.json().get("data", [])
        if not rows:
            return None
        top = rows[0]
        return {
            "epss_score": float(top["epss"]) if top.get("epss") is not None else None,
            "epss_percentile": float(top["percentile"]) if top.get("percentile") is not None else None,
            "epss_date": top.get("date", ""),
        }
    except Exception as exc:
        logger.debug("EPSS lookup skipped for %s: %s", cleaned_id, exc)
        return None


def fetch_cve_org_details(cve_id: str, timeout: int = 10) -> dict[str, Any] | None:
    """Query MITRE CVE Services API (cveawg.mitre.org) as external CVE fallback/enrichment."""
    cleaned_id = cve_id.strip().upper()
    base_url = _load_pipeline_urls()["cve_org_url"].rstrip("/")
    try:
        resp = requests.get(f"{base_url}/{cleaned_id}", timeout=timeout)
        if resp.status_code != 200:
            return None
        payload = resp.json()
        meta = payload.get("cveMetadata", {})
        cna = payload.get("containers", {}).get("cna", {})

        descriptions = cna.get("descriptions", [])
        desc = next((d.get("value", "") for d in descriptions if str(d.get("lang", "")).startswith("en")), "")
        if not desc and descriptions:
            desc = descriptions[0].get("value", "")

        cvss_score: float | None = None
        cvss_severity = ""
        cvss_vector = ""
        for metric in cna.get("metrics", []):
            for key in ("cvssV3_1", "cvssV3_0", "cvssV4_0"):
                if key in metric and isinstance(metric[key], dict):
                    block = metric[key]
                    cvss_score = block.get("baseScore")
                    cvss_severity = str(block.get("baseSeverity", "")).upper()
                    cvss_vector = str(block.get("vectorString", ""))
                    break
            if cvss_score is not None:
                break

        affected_parts: list[str] = []
        for aff in cna.get("affected", []):
            vendor = str(aff.get("vendor", "") or "").strip()
            product = str(aff.get("product", "") or "").strip()
            combined = " ".join(p for p in (vendor, product) if p and p.lower() != "n/a")
            if combined and combined not in affected_parts:
                affected_parts.append(combined)

        cwe_ids: list[str] = []
        for pt in cna.get("problemTypes", []):
            for pt_desc in pt.get("descriptions", []):
                cwe = pt_desc.get("cweId") or ""
                if cwe and cwe not in cwe_ids:
                    cwe_ids.append(cwe)

        refs = [r.get("url", "") for r in cna.get("references", []) if r.get("url")]

        return {
            "cve_id": cleaned_id,
            "description": desc,
            "cvss_v3_score": float(cvss_score) if cvss_score is not None else None,
            "cvss_v3_severity": cvss_severity or "UNKNOWN",
            "cvss_v3_vector": cvss_vector,
            "affected_products": ", ".join(affected_parts[:8]),
            "cwe_ids": cwe_ids,
            "references_": "; ".join(refs[:5]),
            "published_date": meta.get("datePublished", ""),
            "last_modified": meta.get("dateUpdated", ""),
            "source": "MITRE CVE.org",
        }
    except Exception as exc:
        logger.debug("MITRE CVE.org lookup failed for %s: %s", cleaned_id, exc)
        return None


def fetch_osv_details(cve_id: str, timeout: int = 10) -> dict[str, Any] | None:
    """Query OSV open-source vulnerability catalogue for affected packages & aliases."""
    cleaned_id = cve_id.strip().upper()
    base_url = _load_pipeline_urls()["osv_url"].rstrip("/")
    try:
        resp = requests.get(f"{base_url}/{cleaned_id}", timeout=timeout)
        if resp.status_code != 200:
            return None
        payload = resp.json()
        packages: list[str] = []
        for aff in payload.get("affected", []):
            pkg = aff.get("package", {})
            eco = pkg.get("ecosystem", "")
            name = pkg.get("name", "")
            entry = f"{eco}:{name}" if eco and name else name
            if entry and entry not in packages:
                packages.append(entry)
        return {
            "aliases": payload.get("aliases", []),
            "osv_packages": packages[:8],
            "osv_summary": payload.get("summary") or payload.get("details", ""),
        }
    except Exception as exc:
        logger.debug("OSV lookup skipped for %s: %s", cleaned_id, exc)
        return None


def fetch_nvd_cve_details(cve_id: str, api_key: str | None = None, timeout: int = 15) -> dict[str, Any] | None:
    """Fetch vulnerability metadata on-demand from NIST NVD API v2 with MITRE CVE.org, FIRST EPSS, and OSV enrichment."""
    cleaned_id = cve_id.strip().upper()
    urls = _load_pipeline_urls()
    headers = {"Accept": "application/json"}
    if api_key:
        headers["apiKey"] = api_key

    params = {"cveId": cleaned_id}
    result: dict[str, Any] | None = None
    sources: list[str] = []

    try:
        response = requests.get(urls["nvd_base_url"], headers=headers, params=params, timeout=timeout)
        if response.status_code == 200:
            payload = response.json()
            vulns = payload.get("vulnerabilities", [])
            if vulns:
                cve_obj = vulns[0].get("cve", {})

                descriptions = cve_obj.get("descriptions", [])
                desc = next((d["value"] for d in descriptions if d.get("lang") == "en"), "")
                if not desc and descriptions:
                    desc = descriptions[0].get("value", "")

                metrics = cve_obj.get("metrics", {})
                cvss_score: float | None = None
                cvss_severity: str = ""
                cvss_vector: str = ""

                for key in ("cvssMetricV31", "cvssMetricV30"):
                    metric_list = metrics.get(key, [])
                    if metric_list:
                        primary = next((m for m in metric_list if m.get("type") == "Primary"), metric_list[0])
                        cvss_data = primary.get("cvssData", {})
                        cvss_score = cvss_data.get("baseScore")
                        cvss_severity = str(cvss_data.get("baseSeverity", "")).upper()
                        cvss_vector = cvss_data.get("vectorString", "")
                        break

                if cvss_score is None and "cvssMetricV2" in metrics:
                    metric_list = metrics.get("cvssMetricV2", [])
                    if metric_list:
                        primary = metric_list[0]
                        cvss_data = primary.get("cvssData", {})
                        cvss_score = cvss_data.get("baseScore")
                        cvss_severity = str(primary.get("baseSeverity", "")).upper()
                        cvss_vector = cvss_data.get("vectorString", "")

                products: list[str] = []
                for config in cve_obj.get("configurations", []):
                    for node in config.get("nodes", []):
                        for match in node.get("cpeMatch", []):
                            crit = match.get("criteria", "")
                            if crit:
                                parts = crit.split(":")
                                if len(parts) >= 5:
                                    vendor, prod = parts[3], parts[4]
                                    entry = f"{vendor} {prod}".replace("_", " ").strip()
                                    if entry and entry not in products:
                                        products.append(entry)

                cwe_ids: list[str] = []
                for weakness in cve_obj.get("weaknesses", []):
                    for w_desc in weakness.get("description", []):
                        val = w_desc.get("value", "")
                        if val.startswith("CWE-") and val not in cwe_ids:
                            cwe_ids.append(val)

                refs = [r.get("url", "") for r in cve_obj.get("references", []) if r.get("url")]

                sources.append("NIST NVD v2")
                result = {
                    "cve_id": cleaned_id,
                    "description": desc,
                    "cvss_v3_score": float(cvss_score) if cvss_score is not None else None,
                    "cvss_v3_severity": cvss_severity or "UNKNOWN",
                    "cvss_v3_vector": cvss_vector,
                    "affected_products": ", ".join(products[:8]) if products else "",
                    "cwe_ids": cwe_ids,
                    "references_": "; ".join(refs[:5]),
                    "published_date": cve_obj.get("published", ""),
                    "last_modified": cve_obj.get("lastModified", ""),
                }
        else:
            logger.warning("NVD API returned status %d for %s; trying MITRE CVE.org", response.status_code, cleaned_id)
    except Exception as exc:
        logger.warning("Failed fetching %s from NVD API (%s); trying MITRE CVE.org", cleaned_id, exc)

    # Fallback / supplement from MITRE CVE Services if NVD missed record or lacks key fields
    if result is None or result.get("cvss_v3_score") is None or not result.get("affected_products"):
        cve_org = fetch_cve_org_details(cleaned_id, timeout=min(timeout, 10))
        if cve_org:
            sources.append("MITRE CVE.org")
            if result is None:
                result = cve_org
            else:
                if not result.get("description"):
                    result["description"] = cve_org.get("description", "")
                if result.get("cvss_v3_score") is None and cve_org.get("cvss_v3_score") is not None:
                    result["cvss_v3_score"] = cve_org["cvss_v3_score"]
                    result["cvss_v3_severity"] = cve_org["cvss_v3_severity"]
                    result["cvss_v3_vector"] = cve_org["cvss_v3_vector"]
                if not result.get("affected_products"):
                    result["affected_products"] = cve_org.get("affected_products", "")
                if not result.get("cwe_ids"):
                    result["cwe_ids"] = cve_org.get("cwe_ids", [])

    if result is None:
        return None

    # Optional EPSS + OSV enrichment
    epss = fetch_epss_details(cleaned_id, timeout=min(timeout, 8))
    if epss:
        result.update(epss)
        sources.append("FIRST EPSS")

    osv = fetch_osv_details(cleaned_id, timeout=min(timeout, 8))
    if osv:
        result["aliases"] = osv.get("aliases", [])
        if osv.get("osv_packages") and not result.get("affected_products"):
            result["affected_products"] = ", ".join(osv["osv_packages"])
        sources.append("OSV")

    result["external_sources"] = sources
    return result


def check_cisa_kev_status(
    cve_id: str,
    raw_kev_path: Path | str | None = None,
    fetch_live: bool = True,
) -> bool:
    """Check if a CVE is listed in the CISA Known Exploited Vulnerabilities catalog.

    Prefers live CISA KEV feed via ``KEVClient`` (cached in memory for 15 minutes)
    when ``fetch_live=True`` and ``raw_kev_path`` is not explicitly pinned, with
    automatic fallback to the local ``kev_raw.json`` snapshot when offline.
    """
    cleaned_id = cve_id.strip().upper()
    if not cleaned_id:
        return False

    # Check live CISA KEV feed (unless caller pinned a specific offline fixture path and didn't request live)
    should_query_live = fetch_live and (raw_kev_path is None)
    if should_query_live:
        now = time.monotonic()
        cached_set = _KEV_CACHE.get("cve_set")
        if cached_set is None or (now - float(_KEV_CACHE.get("fetched_at", 0.0))) > _KEV_CACHE_TTL_SECONDS:
            try:
                urls = _load_pipeline_urls()
                client = KEVClient(
                    url=urls["kev_url"],
                    fallback_url=urls.get("kev_fallback_url", ""),
                    timeout=15,
                )
                cached_set = client.get_cve_set(client.fetch())
                _KEV_CACHE["cve_set"] = cached_set
                _KEV_CACHE["fetched_at"] = now
            except Exception as exc:
                logger.warning("Live CISA KEV lookup failed (%s); falling back to local cache.", exc)
                cached_set = None

        if isinstance(cached_set, set):
            return cleaned_id in cached_set

    if raw_kev_path is None:
        raw_kev_path = Path(__file__).resolve().parents[2] / "data" / "raw" / "kev_raw.json"

    p = Path(raw_kev_path)
    if p.exists():
        try:
            with p.open(encoding="utf-8") as fh:
                data = json.load(fh)
                vulns = data.get("vulnerabilities", []) if isinstance(data, dict) else data
                for v in vulns:
                    if str(v.get("cveID", "")).upper() == cleaned_id:
                        return True
        except Exception as exc:
            logger.error("Error reading KEV file: %s", exc)

    return False


def calculate_custom_risk(
    cvss_score: float,
    in_kev: bool,
    asset: dict[str, Any] | None = None,
) -> tuple[float, str]:
    """Calculate contextual risk score and band using standard formula."""
    scorer = ContextualRiskScorer()
    dummy_series = pd.Series({"cvss_v3_score": cvss_score, "in_kev": in_kev})
    risk = scorer.score_vulnerability(dummy_series, asset)
    band = scorer.get_risk_band(risk)
    return round(risk, 4), band


def ingest_custom_cve(
    vuln_df: pd.DataFrame,
    cve_data: dict[str, Any],
    db_path: Path | str | None = None,
) -> tuple[pd.DataFrame, pd.Series]:
    """Add or update a custom CVE in the DataFrame and optionally SQLite database.

    Recalculates ``rank_cvss``, ``rank_contextual``, and ``rank_displacement``
    across the entire dataset.

    Parameters
    ----------
    vuln_df:
        The current vulnerability DataFrame.
    cve_data:
        Dict containing at minimum ``cve_id``, ``cvss_v3_score``, ``in_kev``,
        ``description``, ``affected_products``, and optionally ``matched_asset_id``,
        ``risk_score``, ``risk_band``.
    db_path:
        Optional path to SQLite database for persistence.

    Returns
    -------
    tuple[pd.DataFrame, pd.Series]:
        Updated DataFrame and the newly inserted/updated Series.
    """
    df = vuln_df.copy() if vuln_df is not None and not vuln_df.empty else pd.DataFrame()

    cve_id = str(cve_data["cve_id"]).strip().upper()
    raw_cvss = cve_data.get("cvss_v3_score")
    cvss_score = float(raw_cvss) if raw_cvss is not None else None
    in_kev = bool(cve_data.get("in_kev", False))
    severity = str(cve_data.get("cvss_v3_severity") or "UNKNOWN").upper()
    desc = str(cve_data.get("description", ""))
    products = str(cve_data.get("affected_products", ""))
    matched_asset_id = str(cve_data.get("matched_asset_id", ""))
    risk_score = float(cve_data.get("risk_score", 0.0) or 0.0)
    risk_band = str(cve_data.get("risk_band", "Medium"))

    record = {
        "cve_id": cve_id,
        "cvss_v3_score": cvss_score,
        "cvss_score": cvss_score,
        "cvss_v3_severity": severity,
        "cvss_severity": severity,
        "cvss_v3_vector": cve_data.get("cvss_v3_vector", ""),
        "cvss_vector": cve_data.get("cvss_v3_vector", ""),
        "in_kev": in_kev,
        "published_date": cve_data.get("published_date", ""),
        "last_modified": cve_data.get("last_modified", ""),
        "description": desc,
        "affected_products": products,
        "references_": cve_data.get("references_", ""),
        "vendor_project": cve_data.get("vendor_project", ""),
        "product": cve_data.get("product", ""),
        "vulnerability_name": cve_data.get("vulnerability_name", cve_id),
        "date_added_kev": cve_data.get("date_added_kev", ""),
        "risk_score": risk_score,
        "risk_band": risk_band,
        "matched_asset_id": matched_asset_id,
    }

    if not df.empty and cve_id in df["cve_id"].values:
        # Update existing
        idx = df[df["cve_id"] == cve_id].index[0]
        for k, v in record.items():
            df.at[idx, k] = v
    else:
        # Append new
        new_row_df = pd.DataFrame([record])
        df = pd.concat([df, new_row_df], ignore_index=True)

    # Recalculate rankings
    clean_cvss = df["cvss_v3_score"].fillna(0.0)
    clean_risk = df["risk_score"].fillna(0.0)

    df["rank_cvss"] = clean_cvss.rank(ascending=False, method="min").astype(int)
    df["rank_contextual"] = clean_risk.rank(ascending=False, method="min").astype(int)
    df["rank_displacement"] = df["rank_cvss"] - df["rank_contextual"]
    df["in_kev"] = df["in_kev"].astype(bool)

    # Persist to SQLite if path provided
    if db_path is not None:
        try:
            from src.pipeline.database import Database
            db = Database(str(db_path))
            db.upsert_vulnerabilities(pd.DataFrame([record]))
            logger.info("Persisted custom CVE %s to SQLite database", cve_id)
        except Exception as exc:
            logger.error("Failed persisting custom CVE %s to SQLite: %s", cve_id, exc)

    updated_row = df[df["cve_id"] == cve_id].iloc[0]
    return df, updated_row
