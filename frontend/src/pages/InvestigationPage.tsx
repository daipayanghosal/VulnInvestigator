import React, { useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiCheckCircle,
  FiCrosshair,
  FiFileText,
  FiLoader,
  FiPlus,
  FiSearch,
  FiServer,
  FiShield,
  FiSliders,
  FiTerminal,
} from 'react-icons/fi';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Panel } from '../components/common/Panel';
import { ExecutiveGuide } from '../components/ExecutiveGuide';
import { HeroScoreboard } from '../components/HeroScoreboard';
import { VulnerabilityPropagationMap } from '../components/VulnerabilityPropagationMap';
import {
  Asset,
  ExternalApiEndpoints,
  KevCatalogSummary,
  ScoringConfig,
  SecurityLog,
  Technique,
  Vulnerability,
} from '../types';
import {
  correlateAttackTechniques,
  matchVulnerabilityToAsset,
} from '../utils/assetMatcher';
import { lookupCveFromExternalApis } from '../utils/catalogues';
import { calculateFactorBreakdown, getRiskBand } from '../utils/scoring';

interface InvestigationPageProps {
  vulnerabilities: Vulnerability[];
  assets: Asset[];
  techniques: Technique[];
  logs: SecurityLog[];
  selectedCveId: string;
  onSelectCve: (cveId: string) => void;
  onRunAiInvestigation: (cveId: string) => void;
  onOpenCustomCveModal: () => void;
  onAddCustomCve?: (vuln: Vulnerability) => void;
  scoringConfig?: ScoringConfig;
  endpoints?: ExternalApiEndpoints;
  kevCatalog?: KevCatalogSummary | null;
}

const capitalize = (val: string) =>
  val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : '';

export const InvestigationPage: React.FC<InvestigationPageProps> = ({
  vulnerabilities,
  assets,
  techniques,
  logs,
  selectedCveId,
  onSelectCve,
  onRunAiInvestigation,
  onOpenCustomCveModal,
  onAddCustomCve,
  scoringConfig,
  endpoints,
  kevCatalog,
}) => {
  const [cveInput, setCveInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const [assetOverride, setAssetOverride] = useState<{ forCveId: string; assetId: string } | null>(null);
  const [showTuning, setShowTuning] = useState(false);
  const [tuningState, setTuningState] = useState<{
    forCveId: string;
    cvss: number;
    inKev: boolean;
  } | null>(null);

  const [investigatedHistory, setInvestigatedHistory] = useState<string[]>(() =>
    selectedCveId ? [selectedCveId] : [],
  );

  const dynamicBenchmarks = useMemo(() => {
    const picks: Vulnerability[] = [];
    const seenAssets = new Set<string>();
    const kevSorted = [...vulnerabilities]
      .filter((v) => v.in_kev)
      .sort((a, b) => b.risk_score - a.risk_score || b.rank_displacement - a.rank_displacement);

    for (const v of kevSorted) {
      if (picks.length >= 6) break;
      if (!seenAssets.has(v.matched_asset_id) || picks.length >= 4) {
        picks.push(v);
        seenAssets.add(v.matched_asset_id);
      }
    }
    if (picks.length < 6) {
      for (const v of vulnerabilities) {
        if (picks.length >= 6) break;
        if (!picks.some((p) => p.cve_id === v.cve_id)) picks.push(v);
      }
    }
    return picks;
  }, [vulnerabilities]);

  const activeVuln = useMemo(() => {
    return (
      vulnerabilities.find((v) => v.cve_id === selectedCveId) ||
      vulnerabilities[0] ||
      null
    );
  }, [vulnerabilities, selectedCveId]);

  const activeAsset = useMemo(() => {
    if (!activeVuln) return assets[0];
    const overrideForCurrent =
      assetOverride?.forCveId === activeVuln.cve_id ? assetOverride.assetId : null;
    const targetId = overrideForCurrent || activeVuln.matched_asset_id;
    return (
      assets.find((a) => a.asset_id === targetId) ||
      assets.find((a) => a.asset_id === activeVuln.matched_asset_id) ||
      assets[0]
    );
  }, [assets, activeVuln, assetOverride]);

  const overrideCvss =
    activeVuln && tuningState?.forCveId === activeVuln.cve_id
      ? tuningState.cvss
      : activeVuln?.cvss_score ?? 0;

  const overrideInKev =
    activeVuln && tuningState?.forCveId === activeVuln.cve_id
      ? tuningState.inKev
      : activeVuln?.in_kev ?? false;

  const breakdown = useMemo(() => {
    if (!activeVuln) {
      return calculateFactorBreakdown({ cvss_score: 0, in_kev: false }, activeAsset, scoringConfig);
    }
    return calculateFactorBreakdown(
      {
        cvss_score: showTuning ? overrideCvss : activeVuln.cvss_score,
        in_kev: showTuning ? overrideInKev : activeVuln.in_kev,
      },
      activeAsset,
      scoringConfig,
    );
  }, [activeVuln, activeAsset, showTuning, overrideCvss, overrideInKev, scoringConfig]);

  const relevantLogs = useMemo(() => {
    if (!activeVuln || !activeAsset) return [];
    const exactCveLogs = logs.filter((l) => l.cve_id === activeVuln.cve_id);
    if (exactCveLogs.length > 0) return exactCveLogs;
    return logs.filter((l) => l.asset_id === activeAsset.asset_id);
  }, [logs, activeAsset, activeVuln]);

  const signalLogs = useMemo(() => relevantLogs.filter((l) => !l.is_noise), [relevantLogs]);
  const noiseLogs = useMemo(() => relevantLogs.filter((l) => Boolean(l.is_noise)), [relevantLogs]);

  const matchedTechniques = useMemo(() => {
    if (!activeVuln) return [];
    return correlateAttackTechniques(activeVuln, activeAsset, techniques, relevantLogs, 6);
  }, [activeVuln, activeAsset, techniques, relevantLogs]);

  const handleAnalyzeCve = async (rawTarget?: string, explicitAssetId?: string) => {
    const query = (rawTarget || cveInput).trim().toUpperCase();

    if (!query) {
      setStatusFeedback({
        type: 'error',
        text: 'Enter a CVE ID such as CVE-2024-3400',
      });
      return;
    }

    const formattedCve = query.startsWith('CVE-') ? query : `CVE-${query}`;

    const existing = vulnerabilities.find((v) => v.cve_id === formattedCve);
    if (existing) {
      if (explicitAssetId) {
        setAssetOverride({ forCveId: existing.cve_id, assetId: explicitAssetId });
      }
      onSelectCve(existing.cve_id);
      setInvestigatedHistory((prev) => [
        existing.cve_id,
        ...prev.filter((id) => id !== existing.cve_id).slice(0, 5),
      ]);
      setCveInput('');
      const targetAid = explicitAssetId || existing.matched_asset_id;
      const matchedHost = assets.find((a) => a.asset_id === targetAid)?.hostname || 'unmapped host';
      setStatusFeedback({
        type: 'success',
        text: `Loaded ${existing.cve_id} matched to ${matchedHost} (${targetAid})`,
      });
      return;
    }

    setIsAnalyzing(true);
    setStatusFeedback({
      type: 'info',
      text: `Looking up ${formattedCve} in NVD, CISA KEV, FIRST EPSS, CVE.org, and OSV...`,
    });

    try {
      const external = await lookupCveFromExternalApis(formattedCve, {
        endpoints,
        cachedKevSummary: kevCatalog,
      });
      const resolvedCvss = external.cvss_score ?? (showTuning ? overrideCvss : 0);
      const resolvedInKev = showTuning ? overrideInKev : external.in_kev;

      const assignedAsset =
        (explicitAssetId ? assets.find((a) => a.asset_id === explicitAssetId) : undefined) ||
        matchVulnerabilityToAsset(
          {
            affected_products: external.affected_products,
            description: external.description,
            vendor_project: external.kev_entry?.vendorProject,
            product: external.kev_entry?.product,
          },
          assets,
        ) ||
        assets[0];

      const customBreakdown = calculateFactorBreakdown(
        { cvss_score: resolvedCvss, in_kev: resolvedInKev },
        assignedAsset,
        scoringConfig,
      );
      const riskBand = getRiskBand(customBreakdown.total_score, scoringConfig);

      const newVuln: Vulnerability = {
        cve_id: formattedCve,
        cvss_score: resolvedCvss,
        cvss_severity: external.cvss_severity,
        cvss_vector: external.cvss_vector,
        in_kev: resolvedInKev,
        risk_score: customBreakdown.total_score,
        risk_band: riskBand,
        matched_asset_id: assignedAsset?.asset_id || '',
        rank_cvss: 1,
        rank_contextual: 1,
        rank_displacement: 0,
        description: external.description || `No description recorded in external catalogues for ${formattedCve}.`,
        affected_products: external.affected_products,
        cwe_ids: external.cwe_ids,
        published_date: external.published_date || new Date().toISOString().slice(0, 10),
        epss_score: external.epss_score,
        epss_percentile: external.epss_percentile,
        aliases: external.aliases,
        kev_date_added: external.kev_entry?.dateAdded,
        kev_required_action: external.kev_entry?.requiredAction,
        sources_used: external.sources_used,
      };

      if (onAddCustomCve) {
        onAddCustomCve(newVuln);
      } else {
        onSelectCve(newVuln.cve_id);
      }

      setInvestigatedHistory((prev) => [
        newVuln.cve_id,
        ...prev.filter((id) => id !== newVuln.cve_id).slice(0, 5),
      ]);
      setCveInput('');
      setStatusFeedback({
        type: 'success',
        text: `Added ${formattedCve} (${external.sources_used.join(', ')}) on ${assignedAsset?.hostname || 'Unmapped'} (${customBreakdown.total_score.toFixed(3)})`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Check network connection';
      setStatusFeedback({
        type: 'error',
        text: `Lookup failed for ${formattedCve}: ${msg}`,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (!activeVuln || !activeAsset) {
    return (
      <div className="p-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-sm font-mono flex items-center gap-3 text-dpy-muted">
        <FiLoader className="w-5 h-5 animate-spin text-dpy-primary-text" />
        <span>Loading vulnerability and host records...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="pb-5 border-b border-dpy-border flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="dpy-meta-eyebrow text-dpy-primary-text">
              Investigation / Dossier
            </span>
            <span className="hidden sm:inline text-dpy-border" aria-hidden="true">/</span>
            <span className="font-mono text-[11px] text-dpy-muted">{activeVuln.cve_id}</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-dpy-text">
            Vulnerability investigation
          </h1>
          <p className="text-sm text-dpy-muted max-w-3xl leading-relaxed">
            Inspect the target host, matched MITRE ATT&amp;CK techniques, SIEM logs, and CRITIC priority score weights.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={<FiTerminal className="w-4 h-4" />}
          onClick={() => onRunAiInvestigation(activeVuln.cve_id)}
        >
          Open AI report
        </Button>
      </div>

      {/* Signature Motif Target Header + Selector */}
      <Panel
        title="Select vulnerability"
        subtitle="Enter a CVE ID to look up external feeds or pick one below"
        icon={<FiCrosshair className="w-4 h-4 text-dpy-primary-text" />}
      >
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAnalyzeCve();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <FiSearch
                className="w-4 h-4 text-dpy-muted absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="investigation-cve-input" className="sr-only">
                Enter CVE identifier
              </label>
              <input
                id="investigation-cve-input"
                type="text"
                value={cveInput}
                onChange={(e) => setCveInput(e.target.value.toUpperCase())}
                placeholder="Enter CVE ID (for example, CVE-2024-3400)"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text font-mono placeholder:font-sans placeholder:text-dpy-muted/70 transition-colors"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isAnalyzing}
                isLoading={isAnalyzing}
                icon={<FiSearch className="w-3.5 h-3.5" />}
              >
                Look up CVE
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onOpenCustomCveModal}
                icon={<FiPlus className="w-4 h-4" />}
              >
                <span className="hidden sm:inline">Custom</span>
              </Button>

              <button
                type="button"
                onClick={() => setShowTuning(!showTuning)}
                aria-expanded={showTuning}
                aria-label="Toggle scoring parameter overrides"
                title="Adjust test scoring parameters"
                className={`h-9 w-9 rounded-[6px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  showTuning
                    ? 'border-dpy-primary bg-dpy-primary-tint text-dpy-primary-text'
                    : 'border-dpy-border bg-dpy-surface text-dpy-muted hover:text-dpy-text hover:bg-dpy-raised'
                }`}
              >
                <FiSliders className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {showTuning && (
            <div className="p-4 rounded-[6px] border border-dpy-border bg-dpy-subtle grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label
                  htmlFor="tuning-host-override"
                  className="text-[11px] font-medium text-dpy-muted block mb-1.5"
                >
                  Target host override
                </label>
                <select
                  id="tuning-host-override"
                  value={activeAsset.asset_id}
                  onChange={(e) =>
                    setAssetOverride({ forCveId: activeVuln.cve_id, assetId: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text text-xs font-medium cursor-pointer"
                >
                  {assets.map((a) => (
                    <option key={a.asset_id} value={a.asset_id}>
                      {a.hostname} [{a.asset_id}] &middot; Tier {capitalize(a.criticality)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="tuning-cvss-range"
                    className="text-[11px] font-medium text-dpy-muted"
                  >
                    CVSS v3.1 base score
                  </label>
                  <span className="font-mono font-semibold text-dpy-text tabular-nums">
                    {overrideCvss.toFixed(1)}
                  </span>
                </div>
                <input
                  id="tuning-cvss-range"
                  type="range"
                  min="1.0"
                  max="10.0"
                  step="0.1"
                  value={overrideCvss}
                  onChange={(e) =>
                    setTuningState({
                      forCveId: activeVuln.cve_id,
                      cvss: parseFloat(e.target.value),
                      inKev: overrideInKev,
                    })
                  }
                  className="w-full cursor-pointer mt-1"
                  style={{ accentColor: 'var(--dpy-primary)' }}
                />
              </div>

              <div className="flex flex-col justify-center">
                <span className="text-[11px] font-medium text-dpy-muted block mb-1.5">
                  CISA KEV exploitation status
                </span>
                <button
                  type="button"
                  aria-pressed={overrideInKev}
                  onClick={() =>
                    setTuningState({
                      forCveId: activeVuln.cve_id,
                      cvss: overrideCvss,
                      inKev: !overrideInKev,
                    })
                  }
                  className={`py-1.5 px-3 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer ${
                    overrideInKev
                      ? 'border-dpy-oxide bg-dpy-danger-tint text-dpy-danger-text'
                      : 'border-dpy-border bg-dpy-bg text-dpy-muted hover:text-dpy-text'
                  }`}
                >
                  {overrideInKev
                    ? `In CISA KEV (+${((scoringConfig?.weights.kev ?? 0.3668) * 1.0).toFixed(2)})`
                    : 'Not in KEV (0.0)'}
                </button>
              </div>
            </div>
          )}

          {/* Quick Targets */}
          <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-mono text-dpy-muted mr-1">
              Top targets:
            </span>
            {dynamicBenchmarks.map((preset) => {
              const isActive = activeVuln.cve_id === preset.cve_id;
              return (
                <button
                  key={preset.cve_id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleAnalyzeCve(preset.cve_id)}
                  className={`px-2.5 py-1 rounded-[4px] border text-xs font-mono font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-dpy-primary-tint text-dpy-primary-text border-dpy-primary'
                      : 'bg-dpy-subtle text-dpy-text border-dpy-border hover:bg-dpy-raised'
                  }`}
                >
                  <span>{preset.cve_id}</span>
                  <span className="text-[10px] text-dpy-muted ml-1.5">
                    [{preset.matched_asset_id || 'Unmapped'}]
                  </span>
                </button>
              );
            })}
            {investigatedHistory
              .filter((id) => !dynamicBenchmarks.some((b) => b.cve_id === id))
              .map((histId) => (
                <button
                  key={histId}
                  type="button"
                  aria-pressed={activeVuln.cve_id === histId}
                  onClick={() => handleAnalyzeCve(histId)}
                  className={`px-2.5 py-1 rounded-[4px] border text-xs font-mono font-medium transition-colors cursor-pointer ${
                    activeVuln.cve_id === histId
                      ? 'bg-dpy-primary-tint text-dpy-primary-text border-dpy-primary'
                      : 'bg-dpy-subtle text-dpy-muted border-dpy-border hover:text-dpy-text'
                  }`}
                >
                  {histId}
                </button>
              ))}
          </div>

          {statusFeedback && (
            <div
              role="status"
              className={`p-3 rounded-[4px] border text-xs font-medium flex items-center gap-2 ${
                statusFeedback.type === 'success'
                  ? 'border-dpy-primary/70 bg-dpy-primary-tint text-dpy-primary-text'
                  : statusFeedback.type === 'info'
                  ? 'border-dpy-cobalt bg-dpy-info-tint text-dpy-info-text'
                  : 'border-dpy-oxide bg-dpy-danger-tint text-dpy-danger-text'
              }`}
            >
              {statusFeedback.type === 'success' ? (
                <FiCheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : statusFeedback.type === 'info' ? (
                <FiLoader className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <FiAlertCircle className="w-4 h-4 shrink-0 text-dpy-oxide" aria-hidden="true" />
              )}
              <span>{statusFeedback.text}</span>
            </div>
          )}

          {/* Active Target Banner with Signature DAIPAYAN Registration Marks */}
          <div className="dpy-reticle">
            <div className="dpy-reticle-corners p-4 rounded-[6px] border border-dpy-border bg-dpy-subtle text-dpy-text flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono text-[11px] text-dpy-muted">Active target</span>
                <span className="font-mono font-bold text-dpy-text text-sm sm:text-base tabular-nums">
                  {activeVuln.cve_id}
                </span>
                <Badge color="signal" size="xs">
                  Score {breakdown.total_score.toFixed(3)}
                </Badge>
                {activeVuln.in_kev && (
                  <Badge color="oxide" size="xs" icon={<FiAlertTriangle className="w-2.5 h-2.5" />}>
                    CISA KEV Active
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                <FiServer className="w-3.5 h-3.5 text-dpy-muted shrink-0" aria-hidden="true" />
                <label htmlFor="active-target-host-select" className="font-medium text-dpy-muted shrink-0">
                  Target host:
                </label>
                <select
                  id="active-target-host-select"
                  value={activeAsset.asset_id}
                  onChange={(e) =>
                    setAssetOverride({ forCveId: activeVuln.cve_id, assetId: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-[4px] border border-dpy-border bg-dpy-bg text-dpy-text text-xs font-medium cursor-pointer max-w-full"
                  title="Switch target enterprise host to test contextual risk impact"
                >
                  {assets.map((a) => (
                    <option key={a.asset_id} value={a.asset_id}>
                      {a.hostname} [{a.asset_id}] &middot; Tier {capitalize(a.criticality)} &middot; {capitalize(a.exposure.replace('_', ' '))}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Hero Scoreboard */}
      <HeroScoreboard vuln={activeVuln} asset={activeAsset} breakdown={breakdown} />

      {/* Attack Path & Exposure Map */}
      <VulnerabilityPropagationMap
        vuln={activeVuln}
        asset={activeAsset}
        allAssets={assets}
        techniques={matchedTechniques}
        sourceIp={signalLogs[0]?.source_ip || ''}
      />

      {/* Vulnerability Details & Target Host */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel
          title="Vulnerability details"
          subtitle="NVD description, CVSS vector, and affected software"
          icon={<FiFileText className="w-4 h-4" />}
        >
          <div className="space-y-3.5 text-xs">
            <div>
              <span className="font-medium text-dpy-muted block mb-1">
                Description and mechanism
              </span>
              <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle text-dpy-text leading-relaxed">
                {activeVuln.description || 'No description recorded in database.'}
              </div>
            </div>

            {activeVuln.cvss_vector && (
              <div>
                <span className="font-medium text-dpy-muted block mb-1">
                  CVSS v3.1 vector string
                </span>
                <div className="p-2.5 rounded-[4px] border border-dpy-border bg-dpy-bg font-mono text-dpy-text overflow-x-auto text-[11px]">
                  {activeVuln.cvss_vector}
                </div>
              </div>
            )}

            {activeVuln.affected_products && (
              <div>
                <span className="font-medium text-dpy-muted block mb-1">
                  Affected products / CPE
                </span>
                <div className="p-2.5 rounded-[4px] border border-dpy-border bg-dpy-bg font-mono text-dpy-text truncate text-[11px]">
                  {activeVuln.affected_products}
                </div>
              </div>
            )}

            {(activeVuln.cwe_ids?.length || activeVuln.epss_score !== undefined || activeVuln.kev_required_action) && (
              <div className="pt-1 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {activeVuln.epss_score !== undefined && (
                    <Badge color="cobalt" size="xs">
                      EPSS: {(activeVuln.epss_score * 100).toFixed(2)}%
                      {activeVuln.epss_percentile !== undefined
                        ? ` (P${Math.round(activeVuln.epss_percentile * 100)})`
                        : ''}
                    </Badge>
                  )}
                  {activeVuln.cwe_ids?.map((cwe) => (
                    <Badge key={cwe} color="slate" size="xs">
                      {cwe}
                    </Badge>
                  ))}
                </div>
                {activeVuln.kev_required_action && (
                  <div className="p-3 rounded-[4px] border border-dpy-oxide bg-dpy-danger-tint text-xs text-dpy-text">
                    <span className="font-mono font-semibold text-dpy-danger-text block text-[11px] mb-0.5">
                      CISA KEV required action
                    </span>
                    <span>{activeVuln.kev_required_action}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title="Target host"
          subtitle="Asset inventory record, criticality tier, and network zone"
          icon={<FiServer className="w-4 h-4" />}
        >
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-subtle">
              <span className="font-mono text-dpy-muted block text-[10px] mb-1">
                Hostname
              </span>
              <span className="font-mono font-semibold text-dpy-text text-sm">
                {activeAsset.hostname}
              </span>
            </div>

            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-subtle">
              <span className="font-mono text-dpy-muted block text-[10px] mb-1">
                Asset ID / IP
              </span>
              <span className="font-mono font-medium text-dpy-text text-xs tabular-nums">
                {activeAsset.asset_id} ({activeAsset.ip})
              </span>
            </div>

            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-subtle">
              <span className="font-mono text-dpy-muted block text-[10px] mb-1">
                Criticality tier
              </span>
              <span className="font-medium text-xs text-dpy-text">
                Tier {capitalize(activeAsset.criticality)}
              </span>
            </div>

            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-subtle">
              <span className="font-mono text-dpy-muted block text-[10px] mb-1">
                Network exposure
              </span>
              <span className="font-medium text-xs text-dpy-text">
                {capitalize(activeAsset.exposure.replace('_', ' '))}
              </span>
            </div>
          </div>

          <div className="text-xs space-y-2 pt-4 border-t border-dpy-border mt-4">
            <span className="font-medium text-dpy-muted block">
              Operational role and software stack
            </span>
            <p className="text-dpy-text leading-relaxed text-xs">
              {activeAsset.notes || 'Enterprise production server system.'}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {Array.isArray(activeAsset.software) ? (
                activeAsset.software.map((sw, i) => (
                  <Badge key={i} color="slate" size="xs">
                    {sw}
                  </Badge>
                ))
              ) : (
                <span className="font-mono text-dpy-text">{activeAsset.software}</span>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* Matched ATT&CK Techniques */}
      <Panel
        title="Matched ATT&CK techniques"
        subtitle={`Related tactics and techniques from ${techniques.length} Enterprise ATT&CK entries`}
        icon={<FiCrosshair className="w-4 h-4 text-dpy-cobalt" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {matchedTechniques.map((tech) => (
            <div
              key={tech.id}
              className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle space-y-2 hover:bg-dpy-raised transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                {tech.url ? (
                  <a
                    href={tech.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono font-semibold text-xs text-dpy-primary-text underline underline-offset-2 hover:opacity-80 transition-opacity"
                  >
                    {tech.id}
                  </a>
                ) : (
                  <span className="font-mono font-semibold text-xs text-dpy-primary-text">
                    {tech.id}
                  </span>
                )}
                <span className="font-mono text-[10px] font-medium text-dpy-muted truncate">
                  {tech.tactics}
                </span>
              </div>
              <h3 className="font-display font-bold text-xs text-dpy-text">
                {tech.name}
              </h3>
              <p className="text-[11px] text-dpy-muted leading-relaxed line-clamp-3">
                {tech.description}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      {/* SIEM Security Logs — Graphite Dense Technical Surface */}
      <Panel
        title="SIEM security logs"
        subtitle={`${signalLogs.length} exploit alerts / ${noiseLogs.length} baseline entries`}
        icon={<FiTerminal className="w-4 h-4" />}
        noPadding
      >
        <div className="overflow-x-auto bg-dpy-console text-dpy-console-text font-mono text-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-dpy-console-border bg-dpy-console-bar text-[11px] text-[#B7C4B9]">
                <th scope="col" className="py-2.5 px-3.5 font-medium">Event ID</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Timestamp</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Source IP</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Technique</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Raw log</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252D28] tabular-nums">
              {signalLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-[#B7C4B9] text-xs font-sans">
                    No security logs recorded on {activeAsset.hostname} ({activeAsset.asset_id}) for {activeVuln.cve_id}.
                  </td>
                </tr>
              ) : (
                signalLogs.map((log) => (
                  <tr key={log.event_id} className="hover:bg-[#1E2521] transition-colors">
                    <td className="py-2.5 px-3.5 text-[#75E69A] font-medium whitespace-nowrap">
                      {log.event_id}
                    </td>
                    <td className="py-2.5 px-3.5 text-[#B7C4B9] text-[11px] whitespace-nowrap">
                      {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-3.5 text-[#F29C84] whitespace-nowrap">
                      {log.source_ip}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-[#172344] text-[#F2F0E6] text-[10.5px] font-medium border border-[#3157D5]">
                        {log.technique_id}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-[#F2F0E6] text-[11px] max-w-md truncate">
                      {log.raw_log}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Action Footer */}
      <div className="p-5 rounded-[6px] border border-dpy-console-border bg-dpy-console text-dpy-console-text flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FiTerminal className="w-4 h-4 text-[#75E69A]" aria-hidden="true" />
            <h2 className="font-display font-bold text-sm sm:text-base tracking-[-0.02em] text-[#F2F0E6]">
              Generate incident report
            </h2>
          </div>
          <p className="text-xs text-[#B7C4B9] mt-1 max-w-xl leading-relaxed">
            Create an evidence-grounded summary with verified log citations and Splunk or Elasticsearch queries.
          </p>
        </div>

        <Button
          variant="primary"
          size="lg"
          icon={<FiShield className="w-4 h-4" />}
          onClick={() => onRunAiInvestigation(activeVuln.cve_id)}
          className="whitespace-nowrap"
        >
          Generate report
        </Button>
      </div>

      <ExecutiveGuide title="How this view works">
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-dpy-muted leading-relaxed">
            Each view pairs CVE records with local infrastructure and log data across four panels:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">1. Flaw profile</span>
              <p className="text-[11px] text-dpy-muted leading-relaxed">
                NVD description, CVSS vector string, and affected packages.
              </p>
            </div>
            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">2. Target host</span>
              <p className="text-[11px] text-dpy-muted leading-relaxed">
                Hostname, criticality tier, IP address, and network exposure.
              </p>
            </div>
            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">3. ATT&amp;CK patterns</span>
              <p className="text-[11px] text-dpy-muted leading-relaxed">
                Attack techniques matched against the flaw and host metadata.
              </p>
            </div>
            <div className="p-3 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">4. Security logs</span>
              <p className="text-[11px] text-dpy-muted leading-relaxed">
                Host SIEM events showing matched exploit alerts vs baseline traffic.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>
    </div>
  );
};
