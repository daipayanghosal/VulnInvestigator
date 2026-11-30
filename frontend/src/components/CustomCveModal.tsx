import React, { useState } from 'react';
import {
  FiCheck,
  FiDownloadCloud,
  FiLink,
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
import { Badge } from './common/Badge';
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
      setLookupStatus('ERROR: Invalid format (Expected e.g. CVE-2024-3400)');
      return;
    }

    setIsFetchingApi(true);
    setLookupStatus(`Querying NVD v2, Live CISA KEV, FIRST EPSS, MITRE CVE.org, OSV & GitHub Advisories for ${clean}...`);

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

      // Dynamically match best target asset from inventory metadata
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

      const kevTag = record.in_kev ? 'CISA KEV ACTIVE' : 'Not in CISA KEV';
      const epssTag =
        typeof record.epss_score === 'number'
          ? ` • EPSS ${(record.epss_score * 100).toFixed(1)}%`
          : '';
      const assetTag = dynamicMatch ? ` • Matched Asset ${dynamicMatch.asset_id}` : '';
      setLookupStatus(
        `SUCCESS [${record.sources_used.join(' + ')}]: CVSS ${
          record.cvss_score !== null ? record.cvss_score.toFixed(1) : 'N/A'
        } • ${kevTag}${epssTag}${assetTag}`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setLookupStatus(`FALLBACK: ${msg} — Enter values manually below.`);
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

  const bandColors: Record<RiskBand, string> = {
    Critical: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40',
    High: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-900/40',
    Medium: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-900/40',
    Low: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl my-8 overflow-hidden animate-in zoom-in-95 duration-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <FiDownloadCloud className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Look Up or Ingest Vulnerability
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Query NVD, CISA KEV, EPSS &amp; FIRST catalogues or define custom flaw
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs">
          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              1. Enter CVE Identifier (NVD, CISA KEV &amp; EPSS Live Query)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={cveId}
                onChange={(e) => setCveId(e.target.value)}
                placeholder="e.g. CVE-2024-3400 or CVE-2021-44228"
                className="flex-1 px-3 py-2 text-xs font-mono font-medium uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <Button
                type="button"
                variant="primary"
                onClick={handleExternalLookup}
                isLoading={isFetchingApi}
                icon={<FiLink className="w-3.5 h-3.5" />}
                className="shrink-0"
              >
                Look Up CVE Details
              </Button>
            </div>
            {lookupStatus && (
              <p className="mt-2 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                &bull; {lookupStatus}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  CVSS v3 Base Score
                </label>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {cvssScore.toFixed(1)} / 10.0
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                step="0.1"
                value={cvssScore}
                onChange={(e) => setCvssScore(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-medium mt-1">
                <span>0.0 (None)</span>
                <span>5.0 (Med)</span>
                <span>10.0 (Crit)</span>
              </div>
            </div>

            <div className="flex flex-col justify-between">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                CISA KEV Exploitation Status
              </label>
              <button
                type="button"
                onClick={() => setInKev(!inKev)}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  inKev
                    ? 'border-rose-300 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>{inKev ? 'Listed in CISA KEV (+Active Weight)' : 'Not in CISA KEV (0.0)'}</span>
                {inKev && <FiCheck className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 flex items-center space-x-1">
                <FiServer className="w-3 h-3" />
                <span>Target Host Asset</span>
              </label>
              <select
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="">Unmapped Asset (Conservative)</option>
                {assets.map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>
                    {a.asset_id} &bull; {a.hostname} (Tier {a.criticality.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 block">
                Affected Software Component
              </label>
              <input
                type="text"
                value={affectedProducts}
                onChange={(e) => setAffectedProducts(e.target.value)}
                placeholder="Vendor, Product or CPE"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 block">
              Vulnerability Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summary of flaw mechanism, affected service, or attack vector..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none leading-relaxed"
            />
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">
                Calculated Operational Risk
              </span>
              <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                {matchedAsset ? `${matchedAsset.criticality} Criticality &bull; ${matchedAsset.exposure.replace('_', ' ')}` : 'Default unmapped posture'}
                {typeof epssScore === 'number' && ` &bull; EPSS ${(epssScore * 100).toFixed(2)}%`}
              </span>
            </div>
            <div className="flex items-center space-x-2.5">
              <span className="text-lg font-mono font-bold text-slate-900 dark:text-slate-100">
                {liveRisk.toFixed(3)}
              </span>
              <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${bandColors[liveBand]}`}>
                {liveBand}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <Badge color="slate" size="xs">
              Live Risk Scoring
            </Badge>
            <div className="flex items-center space-x-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={<FiPlus className="w-3.5 h-3.5" />}
              >
                Add to Dashboard
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
