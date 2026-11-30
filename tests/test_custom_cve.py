"""
tests/test_custom_cve.py
~~~~~~~~~~~~~~~~~~~~~~~~
Unit tests for custom CVE manual ingestion and scoring helpers.
"""

from __future__ import annotations

import json
from types import SimpleNamespace

import pandas as pd
import pytest
import requests

import src.pipeline.custom_cve as custom_cve
from src.assets.inventory import match_vulnerability_to_asset
from src.pipeline.custom_cve import (
    calculate_custom_risk,
    check_cisa_kev_status,
    fetch_cve_org_details,
    fetch_epss_details,
    fetch_nvd_cve_details,
    fetch_osv_details,
    ingest_custom_cve,
    is_valid_cve_id,
)
from src.pipeline.kev_client import KEVClient
from src.scoring.contextual import ContextualRiskScorer, load_scoring_config


def test_is_valid_cve_id():
    assert is_valid_cve_id("CVE-2024-3400") is True
    assert is_valid_cve_id("cve-2023-123456") is True
    assert is_valid_cve_id("INVALID-123") is False
    assert is_valid_cve_id("") is False


def test_calculate_custom_risk():
    # Asset is critical and internet-facing
    asset = {"criticality": "critical", "exposure": "internet_facing"}
    score, band = calculate_custom_risk(cvss_score=10.0, in_kev=True, asset=asset)
    assert 0.95 <= score <= 1.0
    assert band == "Critical"

    # Asset is internal and low criticality, not in KEV
    asset_low = {"criticality": "low", "exposure": "internal"}
    score_low, band_low = calculate_custom_risk(cvss_score=4.0, in_kev=False, asset=asset_low)
    assert score_low < 0.40
    assert band_low == "Low"


def test_ingest_custom_cve(tmp_path):
    existing_df = pd.DataFrame([
        {
            "cve_id": "CVE-2023-0001",
            "cvss_v3_score": 7.0,
            "risk_score": 0.50,
            "in_kev": False,
        }
    ])

    custom_data = {
        "cve_id": "CVE-2024-9999",
        "cvss_v3_score": 9.8,
        "cvss_v3_severity": "CRITICAL",
        "in_kev": True,
        "risk_score": 0.95,
        "risk_band": "Critical",
        "description": "Zero-day remote code execution",
        "affected_products": "Vendor Product 1.0",
        "matched_asset_id": "SRV-WEB-001",
    }

    test_db = tmp_path / "test.db"
    updated_df, new_row = ingest_custom_cve(existing_df, custom_data, db_path=test_db)

    assert len(updated_df) == 2
    assert "CVE-2024-9999" in updated_df["cve_id"].values
    assert new_row["cve_id"] == "CVE-2024-9999"
    assert new_row["rank_contextual"] == 1  # 0.95 > 0.50
    assert new_row["rank_cvss"] == 1        # 9.8 > 7.0
    assert test_db.exists()


def test_kev_client_fallback_on_primary_error(monkeypatch):
    calls: list[str] = []

    def fake_get(url: str, timeout: int = 30):
        calls.append(url)
        if "cisa.gov" in url:
            raise requests.RequestException("primary endpoint unreachable")
        return SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {
                "catalogVersion": "2026.11.10",
                "vulnerabilities": [{"cveID": "CVE-2024-3400"}],
            },
        )

    client = KEVClient(
        url="https://www.cisa.gov/kev.json",
        fallback_url="https://raw.githubusercontent.com/cisagov/kev-data/main/kev.json",
    )
    monkeypatch.setattr(client._session, "get", fake_get)

    records = client.fetch()
    assert len(records) == 1
    assert "CVE-2024-3400" in client.get_cve_set(records)
    assert len(calls) == 2
    assert "raw.githubusercontent.com" in calls[1]


def test_check_cisa_kev_status_live_and_offline_fallback(monkeypatch, tmp_path):
    custom_cve._KEV_CACHE["cve_set"] = None
    custom_cve._KEV_CACHE["fetched_at"] = 0.0

    # 1. Live KEV fetch succeeds
    monkeypatch.setattr(KEVClient, "fetch", lambda self: [{"cveID": "CVE-2026-99999"}])
    assert check_cisa_kev_status("cve-2026-99999") is True
    assert check_cisa_kev_status("CVE-2026-00000") is False

    # 2. Pinned offline fixture works when live fetch disabled or offline
    kev_file = tmp_path / "kev_raw.json"
    kev_file.write_text(json.dumps([{"cveID": "CVE-2023-4966"}]), encoding="utf-8")
    assert check_cisa_kev_status("CVE-2023-4966", raw_kev_path=kev_file, fetch_live=False) is True
    assert check_cisa_kev_status("CVE-2099-1111", raw_kev_path=kev_file, fetch_live=False) is False

    # Reset cache cleanly
    custom_cve._KEV_CACHE["cve_set"] = None
    custom_cve._KEV_CACHE["fetched_at"] = 0.0


def test_fetch_external_api_enrichments(monkeypatch):
    def fake_requests_get(url: str, headers=None, params=None, timeout: int = 10):
        if "api.first.org" in url:
            return SimpleNamespace(
                status_code=200,
                json=lambda: {
                    "data": [{"cve": "CVE-2024-55555", "epss": "0.9412", "percentile": "0.998", "date": "2026-11-10"}]
                },
            )
        if "cveawg.mitre.org" in url:
            return SimpleNamespace(
                status_code=200,
                json=lambda: {
                    "cveMetadata": {"datePublished": "2026-02-01T00:00:00Z"},
                    "containers": {
                        "cna": {
                            "descriptions": [{"lang": "en", "value": "Command injection in Edge Gateway."}],
                            "metrics": [
                                {
                                    "cvssV3_1": {
                                        "baseScore": 9.8,
                                        "baseSeverity": "CRITICAL",
                                        "vectorString": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
                                    }
                                }
                            ],
                            "affected": [{"vendor": "EdgeCo", "product": "GatewayOS"}],
                            "problemTypes": [{"descriptions": [{"cweId": "CWE-78"}]}],
                            "references": [{"url": "https://example.org/advisory"}],
                        }
                    },
                },
            )
        if "api.osv.dev" in url:
            return SimpleNamespace(
                status_code=200,
                json=lambda: {
                    "aliases": ["GHSA-test-1234"],
                    "affected": [{"package": {"ecosystem": "PyPI", "name": "edge-gw"}}],
                },
            )
        # Simulate NVD rate-limit/404 so MITRE CVE.org fallback activates cleanly
        return SimpleNamespace(status_code=404, json=lambda: {})

    monkeypatch.setattr(custom_cve.requests, "get", fake_requests_get)

    epss = fetch_epss_details("CVE-2024-55555")
    assert epss is not None
    assert epss["epss_score"] == pytest.approx(0.9412)

    mitre = fetch_cve_org_details("CVE-2024-55555")
    assert mitre is not None
    assert mitre["cwe_ids"] == ["CWE-78"]

    osv = fetch_osv_details("CVE-2024-55555")
    assert osv is not None
    assert osv["aliases"] == ["GHSA-test-1234"]

    combined = fetch_nvd_cve_details("CVE-2024-55555")
    assert combined is not None
    assert combined["cvss_v3_score"] == pytest.approx(9.8)
    assert combined["cwe_ids"] == ["CWE-78"]
    assert combined["epss_score"] == pytest.approx(0.9412)
    assert "MITRE CVE.org" in combined["external_sources"]
    assert "FIRST EPSS" in combined["external_sources"]
    assert "OSV" in combined["external_sources"]


def test_match_vulnerability_to_asset_dynamic():
    assets = [
        {
            "asset_id": "SRV-DB-001",
            "hostname": "db-primary-01",
            "criticality": "critical",
            "exposure": "restricted",
            "os": "Ubuntu 22.04 LTS",
            "type": "database_server",
            "software": ["PostgreSQL 15.2", "Redis 7.0"],
            "tags": ["postgres", "database"],
        },
        {
            "asset_id": "SRV-WEB-001",
            "hostname": "web-proxy-01",
            "criticality": "critical",
            "exposure": "internet_facing",
            "os": "Ubuntu 22.04 LTS",
            "type": "web_server",
            "software": ["Nginx 1.24", "Apache Log4j 2.14"],
            "tags": ["web", "proxy"],
        },
    ]

    matched_db, asset_id = match_vulnerability_to_asset(
        {
            "affected_products": "cpe:2.3:a:postgresql:postgresql:15.2:*:*:*:*:*:*:*",
            "description": "Privilege escalation in PostgreSQL extension loader.",
        },
        assets,
    )
    assert matched_db is not None
    assert asset_id == "SRV-DB-001"

    # Unrelated niche product must NOT fall back to an arbitrary asset ID
    unmatched, empty_id = match_vulnerability_to_asset(
        {
            "affected_products": "cpe:2.3:a:acme:quantum_printer_driver:1.0:*:*:*:*:*:*:*",
            "description": "Local crash in Acme Quantum Printer spooler.",
        },
        assets,
    )
    assert unmatched is None
    assert empty_id == ""


def test_contextual_scorer_loads_yaml_config():
    cfg = load_scoring_config()
    scorer = ContextualRiskScorer()
    assert abs(sum(scorer.weights.values()) - 1.0) < 1e-6
    assert scorer.weights == cfg["weights"]
