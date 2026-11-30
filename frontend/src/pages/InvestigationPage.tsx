import React, { useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCheckCircle,
  FiCrosshair,
  FiFileText,
  FiLoader,
  FiPlus,
  FiSearch,
  FiServer,
  FiSliders,
  FiTerminal,
} from 'react-icons/fi';
import { RiShieldFlashLine, RiTerminalBoxLine } from 'react-icons/ri';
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

  // Scoped per-CVE override states (auto-reset on target change without effect cascading)
  const [assetOverride, setAssetOverride] = useState<{ forCveId: string; assetId: string } | null>(null);
  const [showTuning, setShowTuning] = useState(false);
  const [tuningState, setTuningState] = useState<{
    forCveId: string;
    cvss: number;
    inKev: boolean;
  } | null>(null);

  // History of investigated targets in this session
  const [investigatedHistory, setInvestigatedHistory] = useState<string[]>(() =>
    selectedCveId ? [selectedCveId] : [],
  );

  // Derive top curated benchmark targets directly from loaded corpus (highest KEV/displacement across varied assets)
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

  // Find active vulnerability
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

  // Calculate factor breakdown dynamically from configured YAML weights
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

  // Correlate relevant logs strictly belonging to asset or CVE (never unrelated slice fallbacks)
  const relevantLogs = useMemo(() => {
    if (!activeVuln || !activeAsset) return [];
    const exactCveLogs = logs.filter((l) => l.cve_id === activeVuln.cve_id);
    if (exactCveLogs.length > 0) return exactCveLogs;
    return logs.filter((l) => l.asset_id === activeAsset.asset_id);
  }, [logs, activeAsset, activeVuln]);

  const signalLogs = useMemo(() => relevantLogs.filter((l) => !l.is_noise), [relevantLogs]);
  const noiseLogs = useMemo(() => relevantLogs.filter((l) => Boolean(l.is_noise)), [relevantLogs]);

  // Dynamically correlate ATT&CK Enterprise techniques against CVE, CWEs, asset, and logs
  const matchedTechniques = useMemo(() => {
    if (!activeVuln) return [];
    return correlateAttackTechniques(activeVuln, activeAsset, techniques, relevantLogs, 6);
  }, [activeVuln, activeAsset, techniques, relevantLogs]);

  // Core handler: Input any CVE -> Query external catalogues -> Correlate & ingest
  const handleAnalyzeCve = async (rawTarget?: string, explicitAssetId?: string) => {
    const query = (rawTarget || cveInput).trim().toUpperCase();

    if (!query) {
      setStatusFeedback({
        type: 'error',
        text: 'Please enter a CVE ID (e.g. CVE-2024-3400).',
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
      const matchedHost = assets.find((a) => a.asset_id === targetAid)?.hostname || 'enterprise host';
      setStatusFeedback({
        type: 'success',
        text: `Loaded ${existing.cve_id}. Correlated with target host ${matchedHost} (${targetAid}).`,
      });
      return;
    }

    setIsAnalyzing(true);
    setStatusFeedback({
      type: 'info',
      text: `Querying NVD, CISA KEV, FIRST EPSS, MITRE CVE.org & OSV for ${formattedCve}...`,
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
        text: `Ingested ${formattedCve} (${external.sources_used.join(', ')}) -> ${assignedAsset?.hostname || 'Unmapped'} (${customBreakdown.total_score.toFixed(3)}).`,
      });
    } catch (err: any) {
      setStatusFeedback({
        type: 'error',
        text: `External catalogue lookup failed for ${formattedCve}: ${err.message || 'Check connection'}`,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (!activeVuln || !activeAsset) {
    return (
      <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm flex items-center space-x-3 text-slate-600 dark:text-slate-400">
        <FiLoader className="w-5 h-5 animate-spin text-indigo-500" />
        <span>Loading vulnerability corpus &amp; asset inventory...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Page Header */}
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 flex-wrap gap-y-1 mb-1.5">
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 tracking-wide uppercase">
              Threat Investigation
            </span>
            <span className="text-slate-300 dark:text-slate-700">&bull;</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">Vulnerability &amp; Asset Deep Dive</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Investigate Vulnerability &amp; Target Host
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Inspect the affected infrastructure, verify correlated MITRE ATT&amp;CK techniques, examine real SIEM telemetry logs, and analyze the four-factor risk calculation.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={<RiTerminalBoxLine className="w-4 h-4" />}
          onClick={() => onRunAiInvestigation(activeVuln.cve_id)}
        >
          Open AI Incident Report
        </Button>
      </div>

      {/* Non-Technical Guide */}
      <ExecutiveGuide title="Quick Guide: How This Investigation Works">
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Standard vulnerability scanners only provide a static CVE severity score. VulnInvestigator synthesizes the <strong>complete threat picture</strong> across four operational dimensions:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                1. Flaw Profile
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                NIST NVD specifications, CVSS vector string, and affected software packages.
              </p>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                2. Target Node
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Specific enterprise host, business tier, IP address, and perimeter exposure.
              </p>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                3. ATT&amp;CK Techniques
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Adversary tactics and techniques documented for weaponizing this vulnerability.
              </p>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                4. SIEM Telemetry
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Empirical server log events confirming active probes, exploit attempts, or noise.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>

      {/* Target Command Center & Ingestion Toolbar */}
      <Panel
        title="Select or Search a Vulnerability to Investigate"
        subtitle="Search any CVE ID (e.g. CVE-2024-3400, CVE-2021-44228) or select a corpus benchmark below"
        icon={<FiCrosshair className="w-4 h-4 text-indigo-500" />}
        accent="indigo"
      >
        <div className="space-y-4">
          {/* Command Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAnalyzeCve();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cveInput}
                onChange={(e) => setCveInput(e.target.value.toUpperCase())}
                placeholder="Enter CVE ID (e.g. CVE-2024-3400, CVE-2023-3519, CVE-2021-44228)..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 font-mono placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isAnalyzing}
                isLoading={isAnalyzing}
                icon={<FiSearch className="w-3.5 h-3.5" />}
              >
                Analyze Bug
              </Button>

              <button
                type="button"
                onClick={onOpenCustomCveModal}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 font-medium text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                title="Open Full Custom CVE Ingestion Form"
              >
                <FiPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Custom</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTuning(!showTuning)}
                className={`p-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  showTuning
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                }`}
                title="Fine-Tune Context &amp; Simulation Parameters"
              >
                <FiSliders className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Context & Parameter Fine-Tuning Drawer */}
          {showTuning && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1.5">
                  Target Host Override
                </label>
                <select
                  value={activeAsset.asset_id}
                  onChange={(e) =>
                    setAssetOverride({ forCveId: activeVuln.cve_id, assetId: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
                >
                  {assets.map((a) => (
                    <option key={a.asset_id} value={a.asset_id}>
                      {a.hostname} [{a.asset_id}] &bull; Tier {a.criticality.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    CVSS v3.1 Base Score
                  </label>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {overrideCvss.toFixed(1)}
                  </span>
                </div>
                <input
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
                  className="w-full accent-indigo-600 cursor-pointer mt-1"
                />
              </div>

              <div className="flex flex-col justify-center">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1.5">
                  CISA KEV Exploitation Status
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setTuningState({
                      forCveId: activeVuln.cve_id,
                      cvss: overrideCvss,
                      inKev: !overrideInKev,
                    })
                  }
                  className={`py-1.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    overrideInKev
                      ? 'border-rose-300 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {overrideInKev
                    ? `Weaponized in Wild (+${((scoringConfig?.weights.kev ?? 0.3) * 1.0).toFixed(2)})`
                    : 'No Exploit Recorded (0.0)'}
                </button>
              </div>
            </div>
          )}

          {/* Quick Benchmark Presets Row */}
          <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-medium text-slate-400 mr-1">
              Top Targets:
            </span>
            {dynamicBenchmarks.map((preset) => {
              const isActive = activeVuln.cve_id === preset.cve_id;
              return (
                <button
                  key={preset.cve_id}
                  type="button"
                  onClick={() => handleAnalyzeCve(preset.cve_id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }`}
                >
                  <span>{preset.cve_id}</span>
                  <span className="text-[10px] text-slate-400 ml-1.5">[{preset.matched_asset_id || 'Unmapped'}]</span>
                </button>
              );
            })}
            {investigatedHistory
              .filter((id) => !dynamicBenchmarks.some((b) => b.cve_id === id))
              .map((histId) => (
                <button
                  key={histId}
                  type="button"
                  onClick={() => handleAnalyzeCve(histId)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all cursor-pointer ${
                    activeVuln.cve_id === histId
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {histId}
                </button>
              ))}
          </div>

          {/* Feedback Banner */}
          {statusFeedback && (
            <div
              className={`p-3 rounded-lg border text-xs font-medium flex items-center space-x-2 ${
                statusFeedback.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : statusFeedback.type === 'info'
                  ? 'border-sky-200 dark:border-sky-900/40 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300'
                  : 'border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
              }`}
            >
              {statusFeedback.type === 'success' ? (
                <FiCheckCircle className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : statusFeedback.type === 'info' ? (
                <FiLoader className="w-4 h-4 shrink-0 animate-spin text-sky-600 dark:text-sky-400" />
              ) : (
                <FiAlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              )}
              <span>{statusFeedback.text}</span>
            </div>
          )}

          {/* Active Target Banner */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
              <span className="font-medium text-slate-400">
                Active Target:
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                {activeVuln.cve_id}
              </span>
              <Badge color="indigo" size="xs">
                Score: {breakdown.total_score.toFixed(3)}
              </Badge>
              {activeVuln.in_kev && (
                <Badge color="rose" size="xs" dot>
                  CISA KEV Active
                </Badge>
              )}
            </div>

            <div className="flex items-center space-x-2">
              <FiServer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0">
                Target Host:
              </span>
              <select
                value={activeAsset.asset_id}
                onChange={(e) =>
                  setAssetOverride({ forCveId: activeVuln.cve_id, assetId: e.target.value })
                }
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium focus:outline-none cursor-pointer"
                title="Switch target enterprise host to test contextual risk impact"
              >
                {assets.map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>
                    {a.hostname} [{a.asset_id}] &bull; Tier {a.criticality.toUpperCase()} &bull; Zone: {a.exposure.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </Panel>

      {/* Hero Scoreboard Component */}
      <HeroScoreboard vuln={activeVuln} asset={activeAsset} breakdown={breakdown} />

      {/* Vulnerability Mechanics & Plotted Attack Architecture Map */}
      <VulnerabilityPropagationMap
        vuln={activeVuln}
        asset={activeAsset}
        allAssets={assets}
        techniques={matchedTechniques}
        sourceIp={signalLogs[0]?.source_ip || ''}
      />

      {/* Two-Column Details: Vulnerability Mechanics vs. Target Asset Coordinates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Panel: Vulnerability Profile */}
        <Panel
          title="Vulnerability Technical Profile"
          subtitle="NIST NVD specifications &amp; CVSS vector breakdown"
          icon={<FiFileText className="w-4 h-4 text-slate-500" />}
          accent="slate"
        >
          <div className="space-y-3.5 text-xs">
            <div>
              <span className="font-medium text-slate-500 dark:text-slate-400 block mb-1">
                Description &amp; Mechanism
              </span>
              <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 leading-relaxed text-xs">
                {activeVuln.description || 'No description recorded in database.'}
              </div>
            </div>

            {activeVuln.cvss_vector && (
              <div>
                <span className="font-medium text-slate-500 dark:text-slate-400 block mb-1">
                  CVSS v3.1 Vector String
                </span>
                <div className="p-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 font-mono text-slate-800 dark:text-slate-200 overflow-x-auto text-[11px]">
                  {activeVuln.cvss_vector}
                </div>
              </div>
            )}

            {activeVuln.affected_products && (
              <div>
                <span className="font-medium text-slate-500 dark:text-slate-400 block mb-1">
                  Affected Products / CPE
                </span>
                <div className="p-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 font-mono text-slate-800 dark:text-slate-200 truncate text-[11px]">
                  {activeVuln.affected_products}
                </div>
              </div>
            )}

            {(activeVuln.cwe_ids?.length || activeVuln.epss_score !== undefined || activeVuln.kev_required_action) && (
              <div className="pt-1 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {activeVuln.epss_score !== undefined && (
                    <Badge color="indigo" size="xs">
                      EPSS: {(activeVuln.epss_score * 100).toFixed(2)}%
                      {activeVuln.epss_percentile !== undefined
                        ? ` (P${Math.round(activeVuln.epss_percentile * 100)})`
                        : ''}
                    </Badge>
                  )}
                  {activeVuln.cwe_ids?.map((cwe) => (
                    <Badge key={cwe} color="cyan" size="xs">
                      {cwe}
                    </Badge>
                  ))}
                </div>
                {activeVuln.kev_required_action && (
                  <div className="p-2.5 rounded-lg border border-rose-200/80 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-xs text-rose-800 dark:text-rose-300">
                    <span className="font-semibold block text-[11px] mb-0.5">CISA KEV Required Action:</span>
                    <span>{activeVuln.kev_required_action}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>

        {/* Right Panel: Target Asset Coordinates */}
        <Panel
          title="Target Enterprise Node Coordinates"
          subtitle="Hardware inventory, business tier &amp; perimeter zoning"
          icon={<FiServer className="w-4 h-4 text-slate-500" />}
          accent="slate"
        >
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <span className="font-medium text-slate-400 block text-[10px] uppercase tracking-wider mb-0.5">
                Hostname
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                {activeAsset.hostname}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <span className="font-medium text-slate-400 block text-[10px] uppercase tracking-wider mb-0.5">
                Asset ID / IP
              </span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 text-xs">
                {activeAsset.asset_id} ({activeAsset.ip})
              </span>
            </div>

            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <span className="font-medium text-slate-400 block text-[10px] uppercase tracking-wider mb-0.5">
                Criticality Tier
              </span>
              <span className="font-medium text-xs text-slate-800 dark:text-slate-200 capitalize">
                Tier {activeAsset.criticality}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <span className="font-medium text-slate-400 block text-[10px] uppercase tracking-wider mb-0.5">
                Network Exposure
              </span>
              <span className="font-medium text-xs text-slate-800 dark:text-slate-200 capitalize">
                {activeAsset.exposure.replace('_', ' ')}
              </span>
            </div>
          </div>

          <div className="text-xs space-y-1.5 pt-3.5 border-t border-slate-200/80 dark:border-slate-800 mt-3.5">
            <span className="font-medium text-slate-500 dark:text-slate-400 block">
              Operational Role &amp; Software Stack
            </span>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-xs">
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
                <span className="font-mono text-slate-700 dark:text-slate-300">{activeAsset.software}</span>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* Correlated MITRE ATT&CK Techniques Panel */}
      <Panel
        title="Correlated MITRE ATT&CK Techniques"
        subtitle={`Known adversary tactics & techniques matched from ${techniques.length} Enterprise definitions`}
        icon={<FiCrosshair className="w-4 h-4 text-indigo-500" />}
        accent="indigo"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {matchedTechniques.map((tech) => (
            <div
              key={tech.id}
              className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between">
                {tech.url ? (
                  <a
                    href={tech.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono font-semibold text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {tech.id}
                  </a>
                ) : (
                  <span className="font-mono font-semibold text-xs text-indigo-600 dark:text-indigo-400">
                    {tech.id}
                  </span>
                )}
                <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                  {tech.tactics}
                </span>
              </div>
              <h4 className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                {tech.name}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-3">
                {tech.description}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      {/* Correlated SIEM Security Telemetry Terminal */}
      <Panel
        title="Correlated SIEM Security Logs"
        subtitle={`${signalLogs.length} threat telemetry events &bull; ${noiseLogs.length} benign baseline probes`}
        icon={<FiTerminal className="w-4 h-4 text-slate-500" />}
        accent="slate"
        noPadding
      >
        <div className="overflow-x-auto bg-slate-950 text-slate-200 rounded-b-xl font-mono text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800/80 text-[10px] uppercase text-slate-400">
                <th className="py-2.5 px-3.5">Event ID</th>
                <th className="py-2.5 px-3.5">Timestamp</th>
                <th className="py-2.5 px-3.5">Source IP</th>
                <th className="py-2.5 px-3.5">Technique</th>
                <th className="py-2.5 px-3.5">Log Telemetry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/80">
              {signalLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-slate-500 text-xs font-sans">
                    No correlated threat telemetry events recorded on {activeAsset.hostname} ({activeAsset.asset_id}) for {activeVuln.cve_id}.
                  </td>
                </tr>
              ) : (
                signalLogs.map((log) => (
                  <tr key={log.event_id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-2.5 px-3.5 text-sky-400 font-semibold">
                      {log.event_id}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-400 text-[11px]">
                      {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-3.5 text-amber-300">
                      {log.source_ip}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 text-[10px] font-medium border border-sky-800/50">
                        {log.technique_id}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-300 text-[11px] max-w-md truncate">
                      {log.raw_log}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Action Footer: Generate Evidence Dossier */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <RiTerminalBoxLine className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-sm sm:text-base tracking-tight text-white">
              AI Incident Report &amp; SIEM Hunting Queries
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-xl leading-relaxed">
            Generate an evidence-grounded incident report with verified log citations and copy-paste Splunk / Elasticsearch detection queries.
          </p>
        </div>

        <Button
          variant="primary"
          size="lg"
          icon={<RiShieldFlashLine className="w-4 h-4" />}
          onClick={() => onRunAiInvestigation(activeVuln.cve_id)}
          className="whitespace-nowrap"
        >
          Generate AI Report
        </Button>
      </div>
    </div>
  );
};
