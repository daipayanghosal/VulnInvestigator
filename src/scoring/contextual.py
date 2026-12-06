"""
src/scoring/contextual.py
~~~~~~~~~~~~~~~~~~~~~~~~~
Contextual risk scorer that augments CVSS with KEV exploitation status,
asset criticality, and network exposure.

Formula
-------
    risk_score = w_cvss  * (cvss_v3_score / 10.0)
               + w_kev   * kev_flag          (1.0 if in KEV, else 0.0)
               + w_asset * asset_criticality  (0.0 – 1.0)
               + w_exp   * exposure_score     (0.0 – 1.0)

Weights are loaded from ``config/scoring.yaml`` and must sum to 1.0.
The final score is clamped to [0.0, 1.0].
"""

from __future__ import annotations

import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import yaml

from src.assets.inventory import (
    extract_vulnerability_keywords,
    match_vulnerability_to_asset,
)

logger = logging.getLogger(__name__)

_DEFAULT_SCORING_YAML = Path(__file__).resolve().parents[2] / "config" / "scoring.yaml"

# Fallback CRITIC data-driven weights used only if config/scoring.yaml is unavailable
_FALLBACK_WEIGHTS = {
    "cvss": 0.2571,
    "kev": 0.3668,
    "asset_criticality": 0.1855,
    "exposure": 0.1906,
}
_FALLBACK_CRITICALITY = {"critical": 1.0, "high": 0.75, "medium": 0.50, "low": 0.25, "unknown": 0.10}
_FALLBACK_EXPOSURE = {
    "internet_facing": 1.0, "dmz": 0.75, "internal": 0.50, "restricted": 0.25, "air_gapped": 0.0
}
_FALLBACK_BANDS = {"critical": 0.80, "high": 0.60, "medium": 0.40, "low": 0.0}


@lru_cache(maxsize=1)
def load_scoring_config() -> dict[str, Any]:
    """Load scoring configuration from config/scoring.yaml with safe fallbacks."""
    if _DEFAULT_SCORING_YAML.exists():
        try:
            with _DEFAULT_SCORING_YAML.open(encoding="utf-8") as fh:
                loaded = yaml.safe_load(fh) or {}
                return loaded
        except Exception as exc:
            logger.warning("Failed to load %s (%s); using fallback defaults.", _DEFAULT_SCORING_YAML, exc)
    return {
        "weights": dict(_FALLBACK_WEIGHTS),
        "asset_criticality": dict(_FALLBACK_CRITICALITY),
        "exposure": dict(_FALLBACK_EXPOSURE),
        "bands": dict(_FALLBACK_BANDS),
    }


class ContextualRiskScorer:
    """Scores vulnerabilities using a weighted, multi-factor formula.

    Parameters
    ----------
    weights_config:
        Dict with keys ``cvss``, ``kev``, ``asset_criticality``, ``exposure``
        mapping to floats that sum to 1.0.
    asset_config:
        Dict mapping asset criticality tier strings to scores (0–1).
    exposure_config:
        Dict mapping exposure tier strings to scores (0–1).
    bands_config:
        Dict mapping band label to minimum score threshold.
    """

    def __init__(
        self,
        weights_config: dict[str, float] | None = None,
        asset_config: dict[str, float] | None = None,
        exposure_config: dict[str, float] | None = None,
        bands_config: dict[str, float] | None = None,
    ) -> None:
        cfg = load_scoring_config()
        self.weights = weights_config or dict(cfg.get("weights", _FALLBACK_WEIGHTS))
        self.asset_criticality_map = asset_config or dict(cfg.get("asset_criticality", _FALLBACK_CRITICALITY))
        self.exposure_map = exposure_config or dict(cfg.get("exposure", _FALLBACK_EXPOSURE))
        self.bands = bands_config or dict(cfg.get("bands", _FALLBACK_BANDS))

        # Validate weights
        total = sum(self.weights.values())
        if abs(total - 1.0) > 1e-6:
            raise ValueError(
                f"ContextualRiskScorer: weights must sum to 1.0, got {total:.4f}"
            )
        logger.info("ContextualRiskScorer initialised (weights=%s)", self.weights)

    @classmethod
    def from_critic_data(
        cls,
        vuln_df: pd.DataFrame,
        asset_inventory: list[dict[str, Any]],
        asset_config: dict[str, float] | None = None,
        exposure_config: dict[str, float] | None = None,
        bands_config: dict[str, float] | None = None,
    ) -> "ContextualRiskScorer":
        """Construct a scorer whose weights are derived via CRITIC over *vuln_df*."""
        derived = compute_critic_weights(
            vuln_df=vuln_df,
            asset_inventory=asset_inventory,
            asset_config=asset_config,
            exposure_config=exposure_config,
        )
        return cls(
            weights_config=derived,
            asset_config=asset_config,
            exposure_config=exposure_config,
            bands_config=bands_config,
        )

    # ------------------------------------------------------------------
    # Single-row scoring
    # ------------------------------------------------------------------

    def score_vulnerability(
        self, row: pd.Series, asset: dict[str, Any] | None
    ) -> float:
        """Compute the contextual risk score for one CVE / asset pairing.

        Parameters
        ----------
        row:
            A row from the merged vulnerability DataFrame.  Expected fields:
            ``cvss_v3_score`` (float | NaN) and ``in_kev`` (bool | int).
        asset:
            Asset dict (from ``AssetInventory``), or ``None`` if no asset is matched.
            Used to look up ``criticality`` and ``exposure`` tiers.

        Returns
        -------
        float
            Contextual risk score in [0.0, 1.0].
        """
        w = self.weights
        cvss_norm, kev_flag, asset_crit, exposure = _extract_factor_values(
            row=row,
            asset=asset,
            asset_criticality_map=self.asset_criticality_map,
            exposure_map=self.exposure_map,
        )

        score = (
            w.get("cvss", _FALLBACK_WEIGHTS["cvss"]) * cvss_norm
            + w.get("kev", _FALLBACK_WEIGHTS["kev"]) * kev_flag
            + w.get("asset_criticality", _FALLBACK_WEIGHTS["asset_criticality"]) * asset_crit
            + w.get("exposure", _FALLBACK_WEIGHTS["exposure"]) * exposure
        )

        # Clamp to [0, 1]
        return max(0.0, min(1.0, score))

    # ------------------------------------------------------------------
    # DataFrame scoring
    # ------------------------------------------------------------------

    def score_dataframe(
        self,
        vuln_df: pd.DataFrame,
        asset_inventory: list[dict[str, Any]],
    ) -> pd.DataFrame:
        """Apply contextual scoring to every row in *vuln_df*.

        For each CVE, finds the first asset whose ``software`` list contains
        a keyword from ``affected_products`` (case-insensitive substring match).

        Adds columns
        ------------
        ``risk_score``        : float in [0.0, 1.0]
        ``risk_band``         : str — "Critical" | "High" | "Medium" | "Low"
        ``matched_asset_id``  : str | "" — ID of the matched asset

        Parameters
        ----------
        vuln_df:
            Merged vulnerability DataFrame.
        asset_inventory:
            List of asset dicts (from ``AssetInventory.load()``).

        Returns
        -------
        pd.DataFrame
            *vuln_df* copy with the three new columns, sorted descending by
            ``risk_score`` with a ``rank_contextual`` column prepended.
        """
        if vuln_df.empty:
            logger.warning("ContextualRiskScorer.score_dataframe: empty DataFrame")
            return vuln_df.copy()

        # Build product→asset lookup for fast matching
        # Key: lowercase software string fragment; value: asset dict
        scored_rows: list[dict[str, Any]] = []

        for _, row in vuln_df.iterrows():
            matched_asset, matched_id = match_vulnerability_to_asset(row, asset_inventory)

            risk = self.score_vulnerability(row, matched_asset)
            scored_rows.append(
                {
                    **row.to_dict(),
                    "risk_score": risk,
                    "risk_band": self.get_risk_band(risk),
                    "matched_asset_id": matched_id,
                }
            )

        result = pd.DataFrame(scored_rows)
        # Drop any existing/duplicated rank_contextual column cleanly
        clean_ctx_cols = [c for c in result.columns if c != "rank_contextual"]
        result = result.loc[:, clean_ctx_cols]
        result = result.sort_values("risk_score", ascending=False, na_position="last")
        result = result.reset_index(drop=True)
        result["rank_contextual"] = list(range(1, len(result) + 1))
        # Re-order so rank_contextual is the leading column
        ordered_ctx_cols = ["rank_contextual"] + [c for c in result.columns if c != "rank_contextual"]
        result = result[ordered_ctx_cols]

        logger.info(
            "ContextualRiskScorer: scored %d CVEs; top risk_score=%.3f",
            len(result),
            result["risk_score"].iloc[0] if not result.empty else float("nan"),
        )
        return result

    # ------------------------------------------------------------------
    # Band lookup
    # ------------------------------------------------------------------

    def get_risk_band(self, score: float) -> str:
        """Classify a numeric risk score into a labelled band.

        Parameters
        ----------
        score:
            Numeric risk score in [0.0, 1.0].

        Returns
        -------
        str
            One of ``"Critical"``, ``"High"``, ``"Medium"``, ``"Low"``.
        """
        # Bands are defined as minimum thresholds; iterate in descending order
        for label in ("critical", "high", "medium", "low"):
            threshold = self.bands.get(label, 0.0)
            if score >= threshold:
                return label.capitalize()
        return "Low"


def compute_critic_weights(
    vuln_df: pd.DataFrame,
    asset_inventory: list[dict[str, Any]],
    asset_config: dict[str, float] | None = None,
    exposure_config: dict[str, float] | None = None,
) -> dict[str, float]:
    """Derive objective factor weights via CRITIC (Diakoulaki et al., 1995).

    Computes ``w_j = C_j / sum(C_k)`` where ``C_j = std_j * sum_k(1 - r_jk)``
    over normalised ``[cvss, kev, asset_criticality, exposure]`` vectors.
    Falls back to equal ``0.25`` weights if input has fewer than 2 rows or zero
    aggregate information content.
    """
    keys = ("cvss", "kev", "asset_criticality", "exposure")
    if vuln_df.empty or len(vuln_df) < 2:
        return {k: 0.25 for k in keys}

    cfg = load_scoring_config()
    crit_map = asset_config or dict(cfg.get("asset_criticality", _FALLBACK_CRITICALITY))
    exp_map = exposure_config or dict(cfg.get("exposure", _FALLBACK_EXPOSURE))

    assets_by_id = {str(a.get("asset_id")): a for a in asset_inventory if a.get("asset_id")}
    rows_matrix: list[tuple[float, float, float, float]] = []
    for _, row in vuln_df.iterrows():
        matched_id = row.get("matched_asset_id")
        if matched_id and str(matched_id) in assets_by_id:
            asset = assets_by_id[str(matched_id)]
        else:
            asset, _ = match_vulnerability_to_asset(row, asset_inventory)
        rows_matrix.append(_extract_factor_values(row, asset, crit_map, exp_map))

    X = np.asarray(rows_matrix, dtype=float)
    stds = np.std(X, axis=0, ddof=0)

    # Constant columns produce NaN correlation rows/cols; zero std already sets info_j = 0
    corr = np.corrcoef(X, rowvar=False)
    corr = np.nan_to_num(corr, nan=0.0)
    np.fill_diagonal(corr, 1.0)

    info = stds * np.sum(1.0 - corr, axis=1)
    total_info = float(np.sum(info))
    if total_info <= 1e-12:
        return {k: 0.25 for k in keys}

    raw_weights = info / total_info
    rounded = [round(float(val), 4) for val in raw_weights]
    diff = round(1.0 - sum(rounded), 4)
    if diff != 0.0:
        max_idx = int(np.argmax(raw_weights))
        rounded[max_idx] = round(rounded[max_idx] + diff, 4)
    return dict(zip(keys, rounded))


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _extract_factor_values(
    row: pd.Series,
    asset: dict[str, Any] | None,
    asset_criticality_map: dict[str, float],
    exposure_map: dict[str, float],
) -> tuple[float, float, float, float]:
    """Return normalised ``(cvss_norm, kev_flag, asset_crit, exposure)`` in ``[0, 1]``."""
    raw_cvss = row.get("cvss_v3_score", row.get("cvss_score", None))
    cvss_norm = 0.0 if (pd.isna(raw_cvss) or raw_cvss is None) else float(raw_cvss) / 10.0
    kev_flag = 1.0 if bool(row.get("in_kev", False)) else 0.0

    if asset:
        crit_tier = str(asset.get("criticality", "unknown")).lower()
        asset_crit = asset_criticality_map.get(
            crit_tier, asset_criticality_map.get("unknown", 0.10)
        )
        exp_tier = str(asset.get("exposure", "internal")).lower()
        exposure = exposure_map.get(exp_tier, exposure_map.get("internal", 0.50))
    else:
        asset_crit = asset_criticality_map.get("unknown", 0.10)
        exposure = exposure_map.get("internal", 0.50)

    return cvss_norm, kev_flag, asset_crit, exposure


def _extract_keywords_from_products(affected_products: str) -> list[str]:
    """Delegate product keyword extraction to canonical inventory matcher."""
    return extract_vulnerability_keywords(affected_products=affected_products)
