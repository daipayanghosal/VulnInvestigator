import React, { useMemo, useRef, useState } from 'react';
import {
  FiAlertTriangle,
  FiArrowUpRight,
  FiCheck,
  FiDownload,
  FiExternalLink,
  FiInfo,
  FiLayers,
  FiLoader,
  FiPlay,
  FiSearch,
  FiTrash2,
  FiUpload,
  FiXCircle,
} from 'react-icons/fi';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Panel } from '../components/common/Panel';
import { ExecutiveGuide } from '../components/ExecutiveGuide';
import { Asset, KevCatalogSummary, RiskBand, ScoringConfig, Vulnerability } from '../types';
import {
  BatchMatrixRow,
  BatchProgress,
  evaluateBatchMatrix,
  parseCveListInput,
  sampleRepresentativeCves,
} from '../utils/batchMatrix';
import { exportMatrixToExcel } from '../utils/exportMatrixExcel';

interface BatchMatrixPageProps {
  vulnerabilities: Vulnerability[];
  assets: Asset[];
  scoringConfig: ScoringConfig;
  kevCatalog: KevCatalogSummary | null;
  onSelectCve: (cveId: string) => void;
  onRegisterExternalVuln?: (vuln: Vulnerability) => void;
}

const EXPOSURE_LABELS: Record<Asset['exposure'], string> = {
  internet_facing: 'Public',
  dmz: 'DMZ',
  restricted: 'Restricted',
  internal: 'Internal',
  air_gapped: 'Air-Gapped',
};

const BAND_CELL_CLASSES: Record<RiskBand, string> = {
  Critical: 'bg-dpy-danger-tint text-dpy-danger-text border-dpy-oxide font-semibold',
  High: 'bg-dpy-raised text-dpy-text border-dpy-oxide/70 font-medium',
  Medium: 'bg-dpy-info-tint text-dpy-info-text border-dpy-cobalt/80',
  Low: 'bg-dpy-subtle text-dpy-muted border-dpy-border-subtle',
};

const BAND_SYMBOL: Record<RiskBand, string> = {
  Critical: '▲',
  High: '↗',
  Medium: '○',
  Low: '—',
};

type MatrixFilter = 'all' | 'kev' | 'has_critical' | 'external';
type MatrixSort = 'input' | 'cvss_desc' | 'max_desc' | 'avg_desc';

export const BatchMatrixPage: React.FC<BatchMatrixPageProps> = ({
  vulnerabilities,
  assets,
  scoringConfig,
  kevCatalog,
  onSelectCve,
  onRegisterExternalVuln,
}) => {
  const [rawInput, setRawInput] = useState<string>(() =>
    sampleRepresentativeCves(vulnerabilities, 50).join('\n'),
  );
  const [rows, setRows] = useState<BatchMatrixRow[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<MatrixFilter>('all');
  const [sortMode, setSortMode] = useState<MatrixSort>('input');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const parsed = useMemo(() => parseCveListInput(rawInput), [rawInput]);

  const localCveSet = useMemo(() => {
    const set = new Set<string>();
    for (const v of vulnerabilities) {
      set.add(v.cve_id.toUpperCase());
    }
    return set;
  }, [vulnerabilities]);

  const sourceSplit = useMemo(() => {
    let localCount = 0;
    let liveCount = 0;
    for (const id of parsed.cveIds) {
      if (localCveSet.has(id)) localCount += 1;
      else liveCount += 1;
    }
    return { localCount, liveCount };
  }, [parsed.cveIds, localCveSet]);

  const handleLoadSample = (count: number) => {
    setRawInput(sampleRepresentativeCves(vulnerabilities, count).join('\n'));
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawInput(content);
      setErrorMsg(null);
      setSuccessMsg(null);
    } catch {
      setErrorMsg('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleEvaluate = async () => {
    if (parsed.cveIds.length === 0) {
      setErrorMsg('Enter or upload at least one valid CVE ID (for example, CVE-2021-44228).');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsEvaluating(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const result = await evaluateBatchMatrix({
        cveIds: parsed.cveIds,
        localVulns: vulnerabilities,
        assets,
        scoringConfig,
        kevCatalog,
        onProgress: setProgress,
        signal: controller.signal,
      });

      setRows(result);

      if (onRegisterExternalVuln) {
        for (const item of result) {
          if (
            (item.status === 'external' || item.status === 'partial') &&
            !localCveSet.has(item.cve_id) &&
            item.cvss_score !== null
          ) {
            const targetAssetId = item.matched_asset_id ?? assets[0]?.asset_id ?? 'SRV-WEB-001';
            const scored = item.asset_scores[targetAssetId];
            onRegisterExternalVuln({
              cve_id: item.cve_id,
              cvss_score: item.cvss_score,
              cvss_severity:
                item.cvss_score >= 9
                  ? 'CRITICAL'
                  : item.cvss_score >= 7
                  ? 'HIGH'
                  : item.cvss_score >= 4
                  ? 'MEDIUM'
                  : 'LOW',
              in_kev: item.in_kev,
              risk_score: scored?.score ?? item.max_score ?? Number((item.cvss_score / 10).toFixed(3)),
              risk_band: scored?.band ?? 'Medium',
              matched_asset_id: targetAssetId,
              rank_cvss: 0,
              rank_contextual: 0,
              rank_displacement: 0,
              description: item.description,
              affected_products: item.affected_products,
              epss_score: item.epss_score,
              epss_percentile: item.epss_percentile,
              sources_used: item.sources_used,
            });
          }
        }
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Batch evaluation failed.');
      }
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsEvaluating(false);
  };

  const handleExport = async () => {
    if (rows.length === 0) return;
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const fileName = await exportMatrixToExcel(rows, assets, scoringConfig);
      setSuccessMsg(`Downloaded ${fileName} (${rows.length} CVEs x ${assets.length} assets).`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate Excel workbook.');
    } finally {
      setIsExporting(false);
    }
  };

  const visibleRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (filterMode === 'kev' && !row.in_kev) return false;
      if (filterMode === 'has_critical' && row.critical_count === 0) return false;
      if (filterMode === 'external' && row.status !== 'external' && row.status !== 'partial') {
        return false;
      }
      if (query) {
        const hitId = row.cve_id.toLowerCase().includes(query);
        const hitDesc = row.description.toLowerCase().includes(query);
        const hitHost = (row.matched_hostname ?? '').toLowerCase().includes(query);
        if (!hitId && !hitDesc && !hitHost) return false;
      }
      return true;
    });

    if (sortMode === 'input') return filtered;
    return [...filtered].sort((a, b) => {
      if (sortMode === 'cvss_desc') return (b.cvss_score ?? -1) - (a.cvss_score ?? -1);
      if (sortMode === 'max_desc') return (b.max_score ?? -1) - (a.max_score ?? -1);
      if (sortMode === 'avg_desc') return (b.avg_score ?? -1) - (a.avg_score ?? -1);
      return 0;
    });
  }, [rows, filterMode, searchQuery, sortMode]);

  const summary = useMemo(() => {
    if (rows.length === 0) return null;
    const kevCount = rows.filter((r) => r.in_kev).length;
    const liveCount = rows.filter((r) => r.status === 'external' || r.status === 'partial').length;
    const notFoundCount = rows.filter((r) => r.status === 'not_found').length;
    const criticalCells = rows.reduce((sum, r) => sum + r.critical_count, 0);
    const totalCells = rows.filter((r) => r.status !== 'not_found').length * assets.length;
    let peakScore = 0;
    let peakCve = '';
    let peakHost = '';

    for (const row of rows) {
      for (const asset of assets) {
        const cell = row.asset_scores[asset.asset_id];
        if (cell && cell.score > peakScore) {
          peakScore = cell.score;
          peakCve = row.cve_id;
          peakHost = asset.hostname;
        }
      }
    }

    return {
      totalEvaluated: rows.length,
      kevCount,
      liveCount,
      notFoundCount,
      criticalCells,
      totalCells,
      peakScore,
      peakCve,
      peakHost,
    };
  }, [rows, assets]);

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-dpy-border flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <span className="dpy-meta-eyebrow text-dpy-primary-text">Asset Matrix</span>
            <span className="text-dpy-border hidden sm:inline" aria-hidden="true">/</span>
            <span className="font-mono text-[11px] text-dpy-muted tabular-nums">
              Batch CVE &times; {assets.length}-Host Evaluation
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-[32px] font-bold tracking-[-0.03em] text-dpy-text leading-tight">
            Cross-asset CVE risk matrix
          </h1>
          <p className="text-xs sm:text-sm text-dpy-muted mt-1.5 max-w-3xl leading-relaxed">
            Paste or upload a target CVE list to score every vulnerability across all {assets.length} enterprise hosts using CRITIC contextual weights and export a three-sheet Excel (.xlsx) workbook.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={<FiDownload className="w-4 h-4" />}
          isLoading={isExporting}
          disabled={rows.length === 0 || isEvaluating}
          onClick={handleExport}
          className="shrink-0"
        >
          Download Excel (.xlsx)
        </Button>
      </div>

      {/* Collapsible Guide */}
      <ExecutiveGuide title={`How the ${assets.length}-host matrix and Excel export work`}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
          <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
            <h3 className="font-display text-xs font-bold text-dpy-text mb-1">
              1. Local + Live Resolution
            </h3>
            <p className="text-dpy-muted">
              CVEs present in the {vulnerabilities.length.toLocaleString()}-CVE corpus resolve instantly. Missing entries query MITRE CVE.org, NVD API v2, FIRST EPSS, GitHub Advisories, OSV.dev, and CISA KEV.
            </p>
          </div>
          <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
            <h3 className="font-display text-xs font-bold text-dpy-text mb-1">
              2. Full {assets.length}-Host CRITIC Matrix
            </h3>
            <p className="text-dpy-muted tabular-nums">
              Scores every CVE against all {assets.length} hosts (CVSS{' '}
              {(scoringConfig.weights.cvss * 100).toFixed(1)}%, KEV{' '}
              {(scoringConfig.weights.kev * 100).toFixed(1)}%, Criticality{' '}
              {(scoringConfig.weights.asset_criticality * 100).toFixed(1)}%, Exposure{' '}
              {(scoringConfig.weights.exposure * 100).toFixed(1)}%). Matched software hosts carry a Signal Green outline.
            </p>
          </div>
          <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
            <h3 className="font-display text-xs font-bold text-dpy-text mb-1">
              3. Three-Sheet Workbook (.xlsx)
            </h3>
            <p className="text-dpy-muted">
              Exports <code className="font-mono text-[11px] text-dpy-text">Risk Score Matrix</code>{' '}
              (CVE &times; Host scores with band fills), <code className="font-mono text-[11px] text-dpy-text">Detailed Triage</code>, and <code className="font-mono text-[11px] text-dpy-text">Asset Inventory</code>.
            </p>
          </div>
        </div>
      </ExecutiveGuide>

      {/* Input Panel */}
      <Panel
        title="Target CVE list input"
        subtitle="Paste newline, comma, or whitespace-separated CVE IDs, or upload .txt / .csv"
        icon={<FiLayers className="w-4 h-4" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="xs"
              onClick={() => handleLoadSample(50)}
              disabled={isEvaluating || vulnerabilities.length === 0}
            >
              Load 50 sample
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => handleLoadSample(10)}
              disabled={isEvaluating || vulnerabilities.length === 0}
            >
              10 quick test
            </Button>
            <Button
              variant="secondary"
              size="xs"
              icon={<FiUpload className="w-3.5 h-3.5" />}
              onClick={() => fileInputRef.current?.click()}
              disabled={isEvaluating}
            >
              Upload file
            </Button>
            <Button
              variant="ghost"
              size="xs"
              icon={<FiTrash2 className="w-3.5 h-3.5" />}
              onClick={() => {
                setRawInput('');
                setRows([]);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              disabled={isEvaluating || (!rawInput && rows.length === 0)}
            >
              Clear
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.tsv,.log"
              onChange={handleFileUpload}
              className="hidden"
              aria-label="Upload CVE list file"
            />
          </div>
        }
      >
        <div className="space-y-3">
          <label htmlFor="batch-cve-textarea" className="sr-only">
            Target CVE IDs
          </label>
          <textarea
            id="batch-cve-textarea"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            rows={5}
            spellCheck={false}
            placeholder={'CVE-2021-44228\nCVE-2024-3094\nCVE-2023-44487'}
            className="w-full p-3 font-mono text-xs leading-relaxed rounded-[6px] border border-dpy-border bg-dpy-console text-dpy-console-text placeholder:text-dpy-console-muted/60"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant={parsed.cveIds.length > 0 ? 'signal' : 'slate'} size="sm">
                {parsed.cveIds.length} unique CVEs
              </Badge>
              {parsed.cveIds.length > 0 && (
                <>
                  <span className="font-mono text-[11px] text-dpy-primary-text tabular-nums">
                    {sourceSplit.localCount} local corpus
                  </span>
                  {sourceSplit.liveCount > 0 && (
                    <span className="font-mono text-[11px] text-dpy-info-text tabular-nums">
                      &middot; {sourceSplit.liveCount} via live APIs
                    </span>
                  )}
                </>
              )}
              {parsed.duplicateCount > 0 && (
                <span className="font-mono text-[11px] text-dpy-muted tabular-nums">
                  ({parsed.duplicateCount} duplicate{parsed.duplicateCount > 1 ? 's' : ''} removed)
                </span>
              )}
              {parsed.unrecognizedLines.length > 0 && (
                <span className="font-mono text-[11px] text-dpy-danger-text tabular-nums">
                  ({parsed.unrecognizedLines.length} non-CVE line
                  {parsed.unrecognizedLines.length > 1 ? 's' : ''} ignored)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isEvaluating && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<FiXCircle className="w-3.5 h-3.5" />}
                  onClick={handleCancel}
                >
                  Cancel
                </Button>
              )}
              <Button
                variant="primary"
                size="md"
                icon={<FiPlay className="w-3.5 h-3.5" />}
                isLoading={isEvaluating}
                disabled={parsed.cveIds.length === 0 || assets.length === 0}
                onClick={handleEvaluate}
              >
                {isEvaluating
                  ? `Evaluating (${progress?.completed ?? 0}/${progress?.total ?? parsed.cveIds.length})...`
                  : `Evaluate against ${assets.length} hosts`}
              </Button>
            </div>
          </div>

          {isEvaluating && progress && (
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 text-dpy-text font-medium min-w-0 truncate">
                  <FiLoader className="w-3.5 h-3.5 animate-spin text-dpy-primary-text shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {progress.phase === 'resolving_external' && progress.currentCve
                      ? `Fetching advisory metadata for ${progress.currentCve}...`
                      : progress.phase === 'scoring'
                      ? `Scoring ${progress.total} CVEs across ${assets.length} hosts...`
                      : 'Preparing local corpus and CISA KEV catalog...'}
                  </span>
                </span>
                <span className="font-mono text-[11px] font-medium text-dpy-primary-text tabular-nums shrink-0">
                  {progress.completed} / {progress.total} ({progressPct}%)
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Batch evaluation progress"
                className="w-full h-1.5 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden"
              >
                <div
                  className="h-full bg-dpy-primary transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-[4px] border border-dpy-oxide bg-dpy-danger-tint text-dpy-danger-text text-xs flex items-center gap-2"
            >
              <FiAlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-[4px] border border-dpy-primary bg-dpy-primary-tint text-dpy-primary-text text-xs flex items-center gap-2"
            >
              <FiCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>
      </Panel>

      {/* Summary & Matrix */}
      {rows.length > 0 && summary && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-[6px] border border-dpy-border border-t-2 border-t-dpy-cobalt bg-dpy-surface p-4">
              <div className="font-mono text-[11px] text-dpy-muted">CVEs evaluated</div>
              <div className="font-mono text-2xl font-bold text-dpy-text tabular-nums mt-1">
                {summary.totalEvaluated}
              </div>
              <div className="text-xs text-dpy-muted mt-1 tabular-nums">
                {summary.totalEvaluated - summary.liveCount - summary.notFoundCount} local &middot;{' '}
                {summary.liveCount} live API
                {summary.notFoundCount > 0 ? ` · ${summary.notFoundCount} missing` : ''}
              </div>
            </div>

            <div className="rounded-[6px] border border-dpy-border border-t-2 border-t-dpy-oxide bg-dpy-surface p-4">
              <div className="font-mono text-[11px] text-dpy-muted flex items-center gap-1.5">
                <FiAlertTriangle className="w-3.5 h-3.5 text-dpy-oxide" aria-hidden="true" />
                <span>CISA KEV active</span>
              </div>
              <div className="font-mono text-2xl font-bold text-dpy-danger-text tabular-nums mt-1">
                {summary.kevCount}
              </div>
              <div className="text-xs text-dpy-muted mt-1">Confirmed exploited flaws</div>
            </div>

            <div className="rounded-[6px] border border-dpy-border border-t-2 border-t-dpy-oxide/75 bg-dpy-surface p-4">
              <div className="font-mono text-[11px] text-dpy-muted flex items-center gap-1.5">
                <FiArrowUpRight className="w-3.5 h-3.5 text-dpy-oxide" aria-hidden="true" />
                <span>Critical host pairs</span>
              </div>
              <div className="font-mono text-2xl font-bold text-dpy-text tabular-nums mt-1">
                {summary.criticalCells}{' '}
                <span className="text-sm font-normal text-dpy-muted">/ {summary.totalCells}</span>
              </div>
              <div className="text-xs text-dpy-muted mt-1 tabular-nums">
                Scoring &ge; {(scoringConfig.bands.critical ?? 0.8).toFixed(2)} across {assets.length}{' '}
                hosts
              </div>
            </div>

            <div className="rounded-[6px] border border-dpy-border border-t-2 border-t-dpy-primary bg-dpy-surface p-4">
              <div className="font-mono text-[11px] text-dpy-muted flex items-center gap-1.5">
                <FiInfo className="w-3.5 h-3.5 text-dpy-primary-text" aria-hidden="true" />
                <span>Peak fleet score</span>
              </div>
              <div className="font-mono text-2xl font-bold text-dpy-primary-text tabular-nums mt-1">
                {summary.peakScore.toFixed(3)}
              </div>
              <div className="text-xs text-dpy-muted mt-1 truncate font-mono">
                {summary.peakCve} &middot; {summary.peakHost}
              </div>
            </div>
          </div>

          {/* Filter & Legend Strip */}
          <div className="rounded-[6px] border border-dpy-border bg-dpy-surface p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <label htmlFor="matrix-filter-search" className="sr-only">
                  Filter matrix
                </label>
                <FiSearch
                  className="w-4 h-4 absolute left-3 top-2.5 text-dpy-muted pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="matrix-filter-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by CVE ID, hostname, or description..."
                  className="w-full h-9 pl-9 pr-3 text-xs rounded-[6px] border border-dpy-border bg-dpy-subtle text-dpy-text placeholder:text-dpy-muted/75"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="matrix-filter-mode" className="sr-only">
                  Filter rows
                </label>
                <select
                  id="matrix-filter-mode"
                  value={filterMode}
                  onChange={(e) => setFilterMode(e.target.value as MatrixFilter)}
                  className="h-9 px-2.5 text-xs font-medium rounded-[6px] border border-dpy-border bg-dpy-subtle text-dpy-text cursor-pointer"
                >
                  <option value="all">All CVEs ({rows.length})</option>
                  <option value="kev">CISA KEV only ({summary.kevCount})</option>
                  <option value="has_critical">
                    Critical host (&ge; {(scoringConfig.bands.critical ?? 0.8).toFixed(2)})
                  </option>
                  <option value="external">Live API lookups ({summary.liveCount})</option>
                </select>

                <label htmlFor="matrix-sort-mode" className="sr-only">
                  Sort rows
                </label>
                <select
                  id="matrix-sort-mode"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as MatrixSort)}
                  className="h-9 px-2.5 text-xs font-medium rounded-[6px] border border-dpy-border bg-dpy-subtle text-dpy-text cursor-pointer"
                >
                  <option value="input">Sort: Input order</option>
                  <option value="cvss_desc">Sort: CVSS (high to low)</option>
                  <option value="max_desc">Sort: Max host score</option>
                  <option value="avg_desc">Sort: Mean fleet score</option>
                </select>

                <Button
                  variant="primary"
                  size="sm"
                  icon={<FiDownload className="w-3.5 h-3.5" />}
                  isLoading={isExporting}
                  onClick={handleExport}
                >
                  Export .xlsx
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-dpy-border-subtle font-mono text-[11px] text-dpy-muted">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-dpy-oxide font-bold" aria-hidden="true">▲</span>
                  Critical (&ge; {(scoringConfig.bands.critical ?? 0.8).toFixed(2)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-dpy-oxide" aria-hidden="true">↗</span>
                  High ({(scoringConfig.bands.high ?? 0.6).toFixed(2)}&ndash;
                  {((scoringConfig.bands.critical ?? 0.8) - 0.001).toFixed(3)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-dpy-cobalt" aria-hidden="true">○</span>
                  Medium ({(scoringConfig.bands.medium ?? 0.4).toFixed(2)}&ndash;
                  {((scoringConfig.bands.high ?? 0.6) - 0.001).toFixed(3)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true">—</span>
                  Low (&lt; {(scoringConfig.bands.medium ?? 0.4).toFixed(2)})
                </span>
                <span className="inline-flex items-center gap-1.5 text-dpy-text">
                  <span
                    className="w-3 h-2.5 rounded-[2px] ring-2 ring-dpy-primary bg-dpy-primary-tint"
                    aria-hidden="true"
                  />
                  Matched stack
                </span>
              </div>
              <span className="tabular-nums">
                Showing {visibleRows.length} of {rows.length} CVEs &times; {assets.length} hosts
              </span>
            </div>
          </div>

          {/* Sticky Matrix Table with Reticle Corner Registration */}
          <div className="dpy-reticle dpy-reticle-corners rounded-[6px] border border-dpy-border bg-dpy-surface overflow-hidden">
            <div className="overflow-auto max-h-[68vh]">
              <table className="min-w-full border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-dpy-console border-b border-dpy-border">
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-30 min-w-[172px] w-[172px] px-3 py-2.5 text-left font-mono font-medium text-[11px] text-dpy-console-text bg-dpy-console border-r border-dpy-console-border"
                    >
                      CVE ID
                    </th>
                    <th
                      scope="col"
                      className="sticky left-[172px] z-30 min-w-[92px] w-[92px] px-2.5 py-2.5 text-center font-mono font-medium text-[11px] text-dpy-console-text bg-dpy-console border-r-2 border-dpy-border"
                    >
                      CVSS
                    </th>
                    {assets.map((asset) => (
                      <th
                        key={asset.asset_id}
                        scope="col"
                        title={`${asset.hostname} (${asset.asset_id}) · ${asset.criticality.toUpperCase()} · ${asset.exposure} · ${asset.os}`}
                        className="min-w-[126px] px-2.5 py-2 text-center border-r border-dpy-console-border/70 align-bottom"
                      >
                        <div className="font-mono font-semibold text-[11px] text-dpy-console-text truncate">
                          {asset.hostname}
                        </div>
                        <div className="font-mono text-[10px] text-dpy-console-muted mt-0.5 truncate">
                          {asset.asset_id} &middot; {EXPOSURE_LABELS[asset.exposure]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-dpy-border-subtle">
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={assets.length + 2}
                        className="px-4 py-10 text-center text-xs font-mono text-dpy-muted"
                      >
                        No evaluated CVEs match the active filter.
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((row) => (
                      <tr
                        key={row.cve_id}
                        className="hover:bg-dpy-subtle/70 transition-colors"
                      >
                        <td className="sticky left-0 z-10 min-w-[172px] w-[172px] px-3 py-2 bg-dpy-surface border-r border-dpy-border align-middle">
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => onSelectCve(row.cve_id)}
                              title={row.description}
                              className="inline-flex items-center gap-1 font-mono font-semibold text-dpy-primary-text hover:underline text-left cursor-pointer"
                            >
                              <span>{row.cve_id}</span>
                              <FiExternalLink className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
                            </button>
                            <div className="flex flex-wrap items-center gap-1">
                              {row.in_kev && (
                                <Badge variant="oxide" size="xs" icon={<FiAlertTriangle className="w-2.5 h-2.5" />}>
                                  KEV
                                </Badge>
                              )}
                              {(row.status === 'external' || row.status === 'partial') && (
                                <Badge variant="cobalt" size="xs">
                                  LIVE
                                </Badge>
                              )}
                              {row.status === 'not_found' && (
                                <Badge variant="slate" size="xs">
                                  NOT FOUND
                                </Badge>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="sticky left-[172px] z-10 min-w-[92px] w-[92px] px-2.5 py-2 text-center bg-dpy-surface border-r-2 border-dpy-border align-middle">
                          {row.cvss_score === null ? (
                            <span className="text-dpy-muted font-mono">N/A</span>
                          ) : (
                            <div className="flex flex-col items-center">
                              <span
                                className={`font-mono font-bold text-sm tabular-nums ${
                                  row.cvss_score >= 9
                                    ? 'text-dpy-danger-text'
                                    : 'text-dpy-text'
                                }`}
                              >
                                {row.cvss_score.toFixed(1)}
                              </span>
                              <span className="font-mono text-[10px] text-dpy-muted">
                                {row.cvss_severity}
                              </span>
                            </div>
                          )}
                        </td>

                        {assets.map((asset) => {
                          const cell = row.asset_scores[asset.asset_id];
                          if (!cell) {
                            return (
                              <td
                                key={asset.asset_id}
                                className="px-2 py-2 text-center text-dpy-muted font-mono border-r border-dpy-border-subtle"
                              >
                                —
                              </td>
                            );
                          }
                          const b = cell.breakdown;
                          const tip = [
                            `${row.cve_id} on ${asset.hostname} (${asset.asset_id})`,
                            `Risk Score: ${cell.score.toFixed(3)} (${cell.band})${
                              cell.is_matched ? ' [Matched Software Stack]' : ''
                            }`,
                            `CVSS: +${b.cvss_contrib.toFixed(3)}`,
                            `CISA KEV: +${b.kev_contrib.toFixed(3)}`,
                            `Criticality (${b.crit_tier}): +${b.asset_contrib.toFixed(3)}`,
                            `Exposure (${b.expo_tier}): +${b.expo_contrib.toFixed(3)}`,
                          ].join('\n');

                          return (
                            <td
                              key={asset.asset_id}
                              title={tip}
                              className="p-1.5 text-center border-r border-dpy-border-subtle align-middle"
                            >
                              <div
                                className={`mx-auto px-2 py-1 rounded-[4px] border font-mono text-[11px] tabular-nums flex items-center justify-center gap-1 ${
                                  BAND_CELL_CLASSES[cell.band]
                                } ${cell.is_matched ? 'ring-2 ring-dpy-primary' : ''}`}
                              >
                                <span aria-hidden="true" className="text-[10px] leading-none opacity-85">
                                  {BAND_SYMBOL[cell.band]}
                                </span>
                                <span>{cell.score.toFixed(3)}</span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default BatchMatrixPage;
