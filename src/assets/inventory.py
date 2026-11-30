"""
src/assets/inventory.py
~~~~~~~~~~~~~~~~~~~~~~~
Asset inventory loader and query interface.

Loads the JSON asset inventory (``data/assets/asset_inventory.json``) and
provides helpers used by the scoring and correlation modules to look up
asset metadata, criticality tier, and network exposure tier.
"""

from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

logger = logging.getLogger(__name__)

# Default scoring config path (resolved relative to project root)
_DEFAULT_SCORING_CONFIG = Path(__file__).resolve().parents[2] / "config" / "scoring.yaml"


class AssetInventory:
    """Loads and queries the organisation asset inventory.

    Parameters
    ----------
    scoring_config_path:
        Path to ``config/scoring.yaml`` for criticality/exposure tier lookups.
        Defaults to the standard project location.
    """

    def __init__(self, scoring_config_path: str | Path = _DEFAULT_SCORING_CONFIG) -> None:
        self._assets: list[dict[str, Any]] = []
        self._index: dict[str, dict[str, Any]] = {}  # asset_id → asset

        # Load scoring config for tier → float lookups
        config_path = Path(scoring_config_path)
        if config_path.exists():
            with config_path.open("r", encoding="utf-8") as fh:
                scoring_cfg = yaml.safe_load(fh)
            self._criticality_map: dict[str, float] = scoring_cfg.get("asset_criticality", {})
            self._exposure_map: dict[str, float] = scoring_cfg.get("exposure", {})
        else:
            logger.warning("Scoring config not found at %s; using defaults", config_path)
            self._criticality_map = {
                "critical": 1.0, "high": 0.75, "medium": 0.50, "low": 0.25, "unknown": 0.10
            }
            self._exposure_map = {
                "internet_facing": 1.0, "dmz": 0.75,
                "internal": 0.50, "restricted": 0.25, "air_gapped": 0.0,
            }

    # ------------------------------------------------------------------
    # Loading
    # ------------------------------------------------------------------

    def load(self, path: str) -> list[dict[str, Any]]:
        """Load the JSON asset inventory from *path*.

        Parameters
        ----------
        path:
            Absolute or relative path to ``asset_inventory.json``.

        Returns
        -------
        list[dict]
            List of asset dicts.

        Raises
        ------
        FileNotFoundError
            If the file does not exist.
        """
        src = Path(path)
        if not src.exists():
            raise FileNotFoundError(f"Asset inventory not found: {src}")

        with src.open("r", encoding="utf-8") as fh:
            payload: dict[str, Any] = json.load(fh)

        self._assets = payload.get("assets", [])
        self._index = {a["asset_id"]: a for a in self._assets if "asset_id" in a}
        logger.info(
            "AssetInventory: loaded %d assets from %s (org: %s)",
            len(self._assets),
            src,
            payload.get("organisation", "unknown"),
        )
        return self._assets

    # ------------------------------------------------------------------
    # Queries
    # ------------------------------------------------------------------

    def get_asset(self, asset_id: str) -> dict[str, Any] | None:
        """Return the asset dict for *asset_id*, or ``None`` if not found.

        Parameters
        ----------
        asset_id: Exact asset ID string.
        """
        return self._index.get(asset_id)

    def get_assets_by_product(self, product_name: str) -> list[dict[str, Any]]:
        """Return all assets whose ``software`` list contains *product_name*.

        The match is case-insensitive substring matching.

        Parameters
        ----------
        product_name:
            Product string to search for, e.g. ``"Apache HTTP Server"``.

        Returns
        -------
        list[dict]
        """
        needle = product_name.lower()
        matches: list[dict[str, Any]] = []
        for asset in self._assets:
            software_list = asset.get("software", [])
            if any(needle in sw.lower() for sw in software_list):
                matches.append(asset)
        return matches

    def get_criticality_score(self, asset_id: str) -> float:
        """Return the numeric criticality score (0–1) for *asset_id*.

        Falls back to the ``"unknown"`` tier (0.10) if the asset is not found
        or has an unrecognised criticality label.

        Parameters
        ----------
        asset_id: Asset identifier.
        """
        asset = self._index.get(asset_id)
        if not asset:
            return self._criticality_map.get("unknown", 0.10)
        tier = asset.get("criticality", "unknown").lower()
        return self._criticality_map.get(tier, self._criticality_map.get("unknown", 0.10))

    def get_exposure_score(self, asset_id: str) -> float:
        """Return the numeric exposure score (0–1) for *asset_id*.

        Falls back to 0.50 (``"internal"`` tier) if the asset is not found
        or has an unrecognised exposure label.

        Parameters
        ----------
        asset_id: Asset identifier.
        """
        asset = self._index.get(asset_id)
        if not asset:
            return self._exposure_map.get("internal", 0.50)
        tier = asset.get("exposure", "internal").lower()
        return self._exposure_map.get(tier, self._exposure_map.get("internal", 0.50))

    def to_dataframe(self) -> pd.DataFrame:
        """Return the full asset inventory as a Pandas DataFrame.

        List-valued columns (``software``, ``tags``) are serialised as
        pipe-separated strings for compatibility with Parquet / SQLite.

        Returns
        -------
        pd.DataFrame
        """
        records: list[dict[str, Any]] = []
        for asset in self._assets:
            row = dict(asset)
            row["software"] = "|".join(asset.get("software", []))
            row["tags"] = "|".join(asset.get("tags", []))
            records.append(row)
        df = pd.DataFrame(records)
        logger.debug("AssetInventory.to_dataframe: shape=%s", df.shape)
        return df


_GENERIC_STOPWORDS = frozenset({
    "the", "and", "for", "with", "from", "that", "this", "into", "over",
    "server", "client", "software", "system", "systems", "desktop", "workstation",
    "laptop", "service", "services", "application", "applications", "app",
    "edition", "version", "release", "update", "pack", "build", "enterprise",
    "standard", "professional", "pro", "home", "core", "base", "main",
    "internal", "public", "facing", "primary", "secondary", "unknown",
    "cpe", "lts", "sp1", "sp2", "x86", "x64", "amd64", "arm64",
})


def extract_vulnerability_keywords(
    affected_products: str = "",
    description: str = "",
    vendor_project: str = "",
    product: str = "",
) -> list[str]:
    """Extract normalized vendor/product keywords from CPE URIs and advisory text."""
    keywords: list[str] = []
    seen: set[str] = set()

    def _add_token(raw: str) -> None:
        cleaned = re.sub(r"[^a-z0-9.+_-]+", " ", raw.lower()).strip()
        if not cleaned or cleaned == "*":
            return
        if cleaned not in _GENERIC_STOPWORDS and len(cleaned) >= 2 and cleaned not in seen:
            seen.add(cleaned)
            keywords.append(cleaned)
        for part in re.split(r"[\s/_-]+", cleaned):
            part = part.strip(".")
            if (
                len(part) >= 3
                and not part.isdigit()
                and part not in _GENERIC_STOPWORDS
                and part not in seen
            ):
                seen.add(part)
                keywords.append(part)

    for source_text in (vendor_project, product):
        if source_text:
            _add_token(str(source_text))

    if affected_products:
        for entry in re.split(r"[;\n]+", str(affected_products)):
            entry = entry.strip()
            if not entry:
                continue
            if entry.startswith("cpe:"):
                segments = entry.split(":")
                for idx in (3, 4):
                    if idx < len(segments) and segments[idx] and segments[idx] != "*":
                        _add_token(segments[idx].replace("_", " ").replace("-", " "))
            else:
                for chunk in entry.split(","):
                    _add_token(chunk)

    if description:
        # Only take informative words from description when not already saturated
        words = re.findall(r"[A-Za-z][A-Za-z0-9.-]{2,}", str(description))
        for w in words[:40]:
            wl = w.lower().strip(".")
            if wl not in _GENERIC_STOPWORDS and not wl.isdigit() and wl not in seen:
                seen.add(wl)
                keywords.append(wl)

    return keywords


def match_vulnerability_to_asset(
    vuln: dict[str, Any] | pd.Series,
    assets: list[dict[str, Any]],
) -> tuple[dict[str, Any] | None, str]:
    """Dynamically match a vulnerability record to the best asset in inventory.

    Scores each asset using token overlap against its ``software``, ``tags``,
    ``type``, ``os``, and ``notes`` metadata (no hardcoded asset or CVE rules).
    Returns ``(None, "")`` when no meaningful overlap exists.
    """
    if not assets:
        return None, ""

    get_val = vuln.get if isinstance(vuln, dict) else lambda k, d="": vuln.get(k, d)
    affected = str(get_val("affected_products", "") or "")
    description = str(get_val("description", "") or "")
    vendor = str(get_val("vendor_project", "") or "")
    product = str(get_val("product", "") or "")

    # Strong signals from structured fields (CPE / vendor / product) vs weaker description tokens
    structured_kw = set(extract_vulnerability_keywords(affected, "", vendor, product))
    desc_kw = set(extract_vulnerability_keywords("", description, "", "")) - structured_kw
    if not structured_kw and not desc_kw:
        return None, ""

    crit_rank = {"critical": 4, "high": 3, "medium": 2, "low": 1, "unknown": 0}
    exp_rank = {"internet_facing": 4, "dmz": 3, "internal": 2, "restricted": 1, "air_gapped": 0}

    best_asset: dict[str, Any] | None = None
    best_tuple = (0, 0, 0)  # (match_score, criticality_rank, exposure_rank)

    for asset in assets:
        sw_items = [str(s).lower() for s in asset.get("software", [])]
        # Strip version segments from software strings to build clean phrase/token sets
        sw_text = " ".join(re.sub(r"\b\d+(?:\.\d+)+\b", " ", s) for s in sw_items)
        sw_tokens = {
            tok for tok in re.split(r"[^a-z0-9]+", sw_text)
            if len(tok) >= 3 and tok not in _GENERIC_STOPWORDS
        }
        tag_tokens = {
            tok.lower() for t in (asset.get("tags") or [])
            for tok in re.split(r"[^a-z0-9]+", str(t))
            if len(tok) >= 2 and tok.lower() not in _GENERIC_STOPWORDS
        }
        os_notes_text = f"{asset.get('os', '')} {asset.get('type', '')} {asset.get('notes', '')}".lower()
        meta_tokens = {
            tok for tok in re.split(r"[^a-z0-9]+", os_notes_text)
            if len(tok) >= 3 and tok not in _GENERIC_STOPWORDS
        }

        score = 0
        for kw in structured_kw:
            if " " in kw and kw in sw_text:
                score += 10
            elif kw in sw_tokens or (len(kw) >= 4 and any(kw in sw for sw in sw_items)):
                score += 6
            elif kw in tag_tokens:
                score += 4
            elif kw in meta_tokens:
                score += 2

        for kw in desc_kw:
            if kw in sw_tokens:
                score += 3
            elif kw in tag_tokens:
                score += 1

        if score <= 0:
            continue

        rank_tuple = (
            score,
            crit_rank.get(str(asset.get("criticality", "unknown")).lower(), 0),
            exp_rank.get(str(asset.get("exposure", "internal")).lower(), 0),
        )
        if rank_tuple > best_tuple:
            best_tuple = rank_tuple
            best_asset = asset

    if best_asset is None:
        return None, ""
    return best_asset, str(best_asset.get("asset_id", ""))
