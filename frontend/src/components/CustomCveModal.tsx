import React, { useEffect, useState } from 'react';
import {
  FiAlertTriangle,
  FiArrowUpRight,
  FiCheck,
  FiDownloadCloud,
  FiInfo,
  FiLink,
  FiMinus,
  FiPlus,
  FiServer,
  FiX,
} from 'react-icons/fi';
import {
  Asset,
  ExternalApiEndpoints,
  KevCatalogSummary,
  RiskBand,
  ScoringConfig,
  Severity,
  Vulnerability,
} from '../types';
import { matchVulnerabilityToAsset } from '../utils/assetMatcher';
import { lookupCveFromExternalApis } from '../utils/catalogues';
import { calculateFactorBreakdown, getRiskBand } from '../utils/scoring';
import { Badge, BadgeColor } from './common/Badge';
import { Button } from './common/Button';

interface CustomCveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCve: (vuln: Vulnerability) => void;
  assets: Asset[];
  scoringConfig?: ScoringConfig;
  endpoints?: ExternalApiEndpoints;
  kevCatalog?: KevCatalogSummary | null;
}

const capitalize = (val: string) =>
  val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : '';

export const CustomCveModal: React.FC<CustomCveModalProps> = ({
  isOpen,
  onClose,
  onAddCve,
  assets,
  scoringConfig,
  endpoints,
  kevCatalog,
}) => {
  const [cveId, setCveId] = useState('CVE-2024-');
  const [description, setDescription] = useState('');
  const [cvssScore, setCvssScore] = useState<number>(7.5);
  const [cvssVector, setCvssVector] = useState('');
  const [cvssSeverity, setCvssSeverity] = useState<Severity>('HIGH');
  const [inKev, setInKev] = useState(false);
  const [affectedProducts, setAffectedProducts] = useState('');
  const [cweIds, setCweIds] = useState<string[]>([]);
  const [epssScore, setEpssScore] = useState<number | undefined>(undefined);
  const [epssPercentile, setEpssPercentile] = useState<number | undefined>(undefined);
  const [publishedDate, setPublishedDate] = useState('');
  const [kevRequiredAction, setKevRequiredAction] = useState('');
  const [sourcesUsed, setSourcesUsed] = useState<string[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState(() => assets[0]?.asset_id || '');
  const [defaultDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [isFetchingApi, setIsFetchingApi] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const matchedAsset = assets.find((a) => a.asset_id === selectedAssetId);
  const breakdown = calculateFactorBreakdown(
    { cvss_score: cvssScore, in_kev: inKev },
    matchedAsset,
    scoringConfig,
  );
  const liveRisk = breakdown.total_score;
  const liveBand: RiskBand = getRiskBand(liveRisk, scoringConfig);

  const handleExternalLookup = async () => {
    const clean = cveId.trim().toUpperCase();
    if (!/^CVE-\d{4}-\d{4,}$/.test(clean)) {
      setLookupStatus('Enter a valid CVE format such as CVE-2024-3400');
      return;
    }

    setIsFetchingApi(true);
    setLookupStatus(`Looking up ${clean} in NVD, CISA KEV, FIRST EPSS, CVE.org, OSV, and GitHub...`);

    try {
      const record = await lookupCveFromExternalApis(clean, {
        endpoints,
        cachedKevSummary: kevCatalog,
      });

      setCveId(record.cve_id);
      if (record.description) setDescription(record.description);
      if (record.cvss_score !== null) {
        setCvssScore(record.cvss_score);
      }
      setCvssSeverity(record.cvss_severity);
      if (record.cvss_vector) setCvssVector(record.cvss_vector);
      if (record.affected_products) setAffectedProducts(record.affected_products);
      setCweIds(record.cwe_ids);
      setInKev(record.in_kev);
      setEpssScore(record.epss_score);
      setEpssPercentile(record.epss_percentile);
      setPublishedDate(record.published_date);
      setKevRequiredAction(record.kev_entry?.requiredAction || '');
      setSourcesUsed(record.sources_used);

      const dynamicMatch = matchVulnerabilityToAsset(
        {
          affected_products: record.affected_products,
          description: record.description,
          vendor_project: record.kev_entry?.vendorProject,
          product: record.kev_entry?.product,
        },
        assets,
      );
      if (dynamicMatch) {
        setSelectedAssetId(dynamicMatch.asset_id);
      }

      const kevTag = record.in_kev ? 'In CISA KEV' : 'Not in CISA KEV';
      const epssTag =
        typeof record.epss_score === 'number'
          ? ` / EPSS ${(record.epss_score * 100).toFixed(1)}%`
          : '';
      const assetTag = dynamicMatch ? ` / Matched host ${dynamicMatch.asset_id}` : '';
      setLookupStatus(
        `Loaded from ${record.sources_used.join(', ')}: CVSS ${
          record.cvss_score !== null ? record.cvss_score.toFixed(1) : 'N/A'
        } / ${kevTag}${epssTag}${assetTag}`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setLookupStatus(`Lookup failed (${msg}). Enter fields manually below.`);
    } finally {
      setIsFetchingApi(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = cveId.trim().toUpperCase();
    if (!cleanId) return;

    const severityFromScore: Severity =
      cvssSeverity !== 'UNKNOWN'
        ? cvssSeverity
        : cvssScore >= 9.0
        ? 'CRITICAL'
        : cvssScore >= 7.0
        ? 'HIGH'
        : cvssScore >= 4.0
        ? 'MEDIUM'
        : 'LOW';

    const newVuln: Vulnerability = {
      cve_id: cleanId,
      cvss_score: cvssScore,
      cvss_severity: severityFromScore,
      cvss_vector: cvssVector || undefined,
      in_kev: inKev,
      risk_score: Number(liveRisk.toFixed(4)),
      risk_band: liveBand,
      matched_asset_id: matchedAsset?.asset_id || '',
      rank_cvss: 1,
      rank_contextual: 1,
      rank_displacement: 0,
      description:
        description.trim() ||
        `Analyst-ingested vulnerability ${cleanId} affecting ${affectedProducts || 'configured asset'}.`,
      affected_products: affectedProducts.trim() || 'Unspecified Component',
      cwe_ids: cweIds.length ? cweIds : undefined,
      epss_score: epssScore,
      epss_percentile: epssPercentile,
      kev_required_action: kevRequiredAction || undefined,
      sources_used: sourcesUsed.length ? sourcesUsed : ['Manual Entry'],
      published_date: publishedDate || defaultDate,
    };

    onAddCve(newVuln);
    onClose();
  };

  const bandMeta: Record<RiskBand, { color: BadgeColor; icon: React.ReactNode }> = {
    Critical: { color: 'oxide', icon: <FiAlertTriangle className="w-3 h-3" /> },
    High: { color: 'orange', icon: <FiArrowUpRight className="w-3 h-3" /> },
    Medium: { color: 'cobalt', icon: <FiInfo className="w-3 h-3" /> },
    Low: { color: 'slate', icon: <FiMinus className="w-3 h-3" /> },
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071B10]/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-cve-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl rounded-[10px] border border-dpy-border bg-dpy-surface dpy-modal-shadow my-8 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dpy-border bg-dpy-subtle gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-dpy-primary-text flex items-center justify-center shrink-0">
              <FiDownloadCloud className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="custom-cve-modal-title"
                className="font-display text-sm font-bold text-dpy-text truncate"
              >
                Look up or add CVE
              </h2>
              <p className="text-[11px] text-dpy-muted">
                Fetch from NVD, CISA KEV, and EPSS or enter details manually
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CVE lookup modal"
            className="w-7 h-7 rounded-[4px] border border-transparent text-dpy-muted hover:text-dpy-text hover:bg-dpy-raised hover:border-dpy-border flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <FiX className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs">
          <div className="bg-dpy-subtle border border-dpy-border rounded-[6px] p-3.5">
            <label
              htmlFor="custom-cve-id-input"
              className="block text-[11px] font-medium text-dpy-muted mb-1.5"
            >
              1. CVE identifier lookup
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="custom-cve-id-input"
                type="text"
                value={cveId}
                onChange={(e) => setCveId(e.target.value)}
                placeholder="CVE-2024-3400"
                className="flex-1 px-3 py-2 text-xs font-mono font-medium uppercase rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text placeholder:text-dpy-muted/70"
              />
              <Button
                type="button"
                variant="primary"
                onClick={handleExternalLookup}
                isLoading={isFetchingApi}
                icon={<FiLink className="w-3.5 h-3.5" />}
                className="shrink-0"
              >
                Fetch details
              </Button>
            </div>
            {lookupStatus && (
              <p className="mt-2 text-[11px] font-mono text-dpy-primary-text">
                {lookupStatus}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-dpy-border">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="custom-cve-cvss-range"
                  className="text-[11px] font-medium text-dpy-muted"
                >
                  CVSS v3 base score
                </label>
                <span className="font-mono font-semibold text-dpy-text tabular-nums">
                  {cvssScore.toFixed(1)} / 10.0
                </span>
              </div>
              <input
                id="custom-cve-cvss-range"
                type="range"
                min="0"
                max="10"
                step="0.1"
                value={cvssScore}
                onChange={(e) => setCvssScore(Number(e.target.value))}
                className="w-full cursor-pointer"
                style={{ accentColor: 'var(--dpy-primary)' }}
              />
              <div className="flex justify-between text-[10px] font-mono text-dpy-muted mt-1 tabular-nums">
                <span>0.0 None</span>
                <span>5.0 Med</span>
                <span>10.0 Crit</span>
              </div>
            </div>

            <div className="flex flex-col justify-between">
              <span className="text-[11px] font-medium text-dpy-muted mb-1.5">
                CISA KEV status
              </span>
              <button
                type="button"
                aria-pressed={inKev}
                onClick={() => setInKev(!inKev)}
                className={`flex items-center justify-between px-3 py-2 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer ${
                  inKev
                    ? 'border-dpy-oxide bg-dpy-danger-tint text-dpy-danger-text'
                    : 'border-dpy-border bg-dpy-bg text-dpy-muted hover:text-dpy-text'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {inKev && <FiAlertTriangle className="w-3.5 h-3.5 text-dpy-oxide" aria-hidden="true" />}
                  {inKev ? 'Listed in CISA KEV' : 'Not in CISA KEV'}
                </span>
                {inKev && <FiCheck className="w-4 h-4 text-dpy-oxide" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="custom-cve-asset-select"
                className="text-[11px] font-medium text-dpy-muted mb-1.5 flex items-center gap-1.5"
              >
                <FiServer className="w-3 h-3" aria-hidden="true" />
                <span>Target host</span>
              </label>
              <select
                id="custom-cve-asset-select"
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text cursor-pointer"
              >
                <option value="">Unmapped host (default weights)</option>
                {assets.map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>
                    {a.asset_id} &middot; {a.hostname} (Tier {capitalize(a.criticality)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="custom-cve-package-input"
                className="text-[11px] font-medium text-dpy-muted mb-1.5 block"
              >
                Affected package
              </label>
              <input
                id="custom-cve-package-input"
                type="text"
                value={affectedProducts}
                onChange={(e) => setAffectedProducts(e.target.value)}
                placeholder="Vendor or product name"
                className="w-full px-3 py-2 text-xs rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text placeholder:text-dpy-muted/70"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="custom-cve-desc-input"
              className="text-[11px] font-medium text-dpy-muted mb-1.5 block"
            >
              Description
            </label>
            <textarea
              id="custom-cve-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of the flaw and affected component"
              className="w-full px-3 py-2 text-xs rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text placeholder:text-dpy-muted/70 leading-relaxed"
            />
          </div>

          <div className="p-3.5 rounded-[6px] border border-dpy-border bg-dpy-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] text-dpy-muted block mb-0.5">
                Calculated priority score
              </span>
              <span className="text-xs text-dpy-text font-medium tabular-nums">
                {matchedAsset
                  ? `Tier ${capitalize(matchedAsset.criticality)} / ${capitalize(matchedAsset.exposure.replace('_', ' '))}`
                  : 'Default unmapped weights'}
                {typeof epssScore === 'number' && ` / EPSS ${(epssScore * 100).toFixed(2)}%`}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-lg font-mono font-bold text-dpy-text tabular-nums">
                {liveRisk.toFixed(3)}
              </span>
              <Badge color={bandMeta[liveBand].color} size="sm" icon={bandMeta[liveBand].icon}>
                {liveBand}
              </Badge>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-dpy-border">
            <Badge color="slate" size="xs">
              Live scoring
            </Badge>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={<FiPlus className="w-3.5 h-3.5" />}
              >
                Add CVE
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
