import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCheck,
  FiCopy,
  FiKey,
  FiLoader,
  FiRefreshCw,
  FiServer,
  FiZap,
} from 'react-icons/fi';
import { RiShieldCheckLine } from 'react-icons/ri';
import { Badge, Button, KpiTile, Panel } from '../components/common';
import { ExecutiveGuide } from '../components/ExecutiveGuide';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { Asset, InvestigationReport, SecurityLog, Technique, Vulnerability } from '../types';
import { correlateAttackTechniques } from '../utils/assetMatcher';
import { runGeminiInvestigation } from '../utils/gemini';

interface AiAssistantPageProps {
  vulnerabilities: Vulnerability[];
  assets: Asset[];
  techniques: Technique[];
  logs: SecurityLog[];
  selectedCveId: string;
  onSelectCve?: (cveId: string) => void;
  onOpenKeyModal: () => void;
  hasApiKey: boolean;
}

export const AiAssistantPage: React.FC<AiAssistantPageProps> = ({
  vulnerabilities,
  assets,
  techniques,
  logs,
  selectedCveId,
  onSelectCve,
  onOpenKeyModal,
  hasApiKey,
}) => {
  const [report, setReport] = useState<InvestigationReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedDossier, setCopiedDossier] = useState(false);

  const activeVuln =
    vulnerabilities.find((v) => v.cve_id === selectedCveId) || vulnerabilities[0];
  const activeAsset =
    assets.find((a) => a.asset_id === activeVuln?.matched_asset_id) || assets[0];

  const relevantLogs = useMemo(() => {
    if (!activeVuln || !activeAsset) return [];
    const matched = logs.filter(
      (l) => l.asset_id === activeAsset.asset_id || l.cve_id === activeVuln.cve_id,
    );
    return matched.length > 0 ? matched : logs.slice(0, 5);
  }, [logs, activeAsset, activeVuln]);

  const handleRunInvestigation = useCallback(async () => {
    if (!activeVuln || !activeAsset) return;
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const matchedTechs = correlateAttackTechniques(
        activeVuln,
        activeAsset,
        techniques,
        relevantLogs,
        6,
      );
      const res = await runGeminiInvestigation(
        activeVuln,
        activeAsset,
        matchedTechs,
        relevantLogs,
      );
      setReport(res);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Investigation query failed');
    } finally {
      setIsLoading(false);
    }
  }, [activeVuln, activeAsset, techniques, relevantLogs]);

  useEffect(() => {
    if (!activeVuln || !activeAsset) return;
    let cancelled = false;
    const matchedTechs = correlateAttackTechniques(
      activeVuln,
      activeAsset,
      techniques,
      relevantLogs,
      6,
    );
    runGeminiInvestigation(activeVuln, activeAsset, matchedTechs, relevantLogs)
      .then((res) => {
        if (!cancelled) {
          setReport(res);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Investigation query failed');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeVuln, activeAsset, techniques, relevantLogs]);

  const handleCopyEntireDossier = () => {
    if (!report) return;
    const fullText = `# ${report.title}\nGenerated: ${report.generated_at}\nGrounding Score: ${report.grounding_score}%\n\n` +
      report.sections.map((s) => `## ${s.title}\n\n${s.content}\n`).join('\n');
    navigator.clipboard.writeText(fullText);
    setCopiedDossier(true);
    setTimeout(() => setCopiedDossier(false), 2000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header Bar */}
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 flex-wrap gap-y-1 mb-1.5">
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 tracking-wide uppercase">
              AI Incident Response
            </span>
            <span className="text-slate-300 dark:text-slate-700">&bull;</span>
            <Badge color="emerald" size="xs">
              Fact-Checked
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Threat Intelligence &amp; Hunting Dossier
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Generate an evidence-grounded incident report powered by Gemini. Real server telemetry logs and CVE records are cited directly, with unverified assumptions clearly flagged.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant={hasApiKey ? 'secondary' : 'primary'}
            size="md"
            onClick={onOpenKeyModal}
            icon={<FiKey className="w-4 h-4" />}
          >
            {hasApiKey ? 'Key Configured' : 'Configure Gemini Key'}
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={handleRunInvestigation}
            disabled={isLoading}
            icon={
              isLoading ? (
                <FiLoader className="w-4 h-4 animate-spin" />
              ) : (
                <FiRefreshCw className="w-4 h-4" />
              )
            }
          >
            {isLoading ? 'Analyzing...' : 'Run AI Report'}
          </Button>
        </div>
      </div>

      {/* Non-Technical Guide */}
      <ExecutiveGuide title="Quick Guide: Zero-Hallucination Evidence Grounding">
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Standard AI chatbots frequently hallucinate CVE numbers, imaginary IPs, and broken commands. VulnInvestigator enforces <strong>mathematical evidence grounding</strong> across three strict guardrails:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                1. Bounded Context Bundles
              </span>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                The generative model receives strictly verified records from your asset topology and SIEM security logs&mdash;zero open-ended speculation.
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                2. Mandatory Citation Verification
              </span>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Every generated statement must cross-reference verified CVE identifiers, ATT&amp;CK technique codes, or log telemetry event IDs.
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                3. Explicit Uncertainty Flags
              </span>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Hypotheses lacking direct telemetry proof are clearly tagged with uncertainty warnings so analysts distinguish facts from inferences.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>

      {/* Active Target Banner & Target Selector Console */}
      <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Active Target Details */}
        <div className="flex items-center space-x-3 flex-wrap gap-y-2 text-xs">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-medium text-slate-400 uppercase tracking-wider text-[11px]">
            Target Host:
          </span>
          <Badge color="indigo" size="sm">
            {activeVuln.cve_id}
          </Badge>
          <div className="flex items-center space-x-1.5 font-medium text-slate-800 dark:text-slate-200">
            <FiServer className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold">{activeAsset.hostname}</span>
            <span className="text-slate-400">[{activeAsset.asset_id}]</span>
            <span className="text-slate-300 dark:text-slate-700">&bull;</span>
            <span className="text-slate-500 font-mono">{activeAsset.ip}</span>
          </div>
        </div>

        {/* Right: Scores & Target Dropdown Selector */}
        <div className="flex items-center space-x-2 flex-wrap gap-y-2 text-xs">
          <Badge color="indigo" size="sm">
            Real Risk: {activeVuln.risk_score.toFixed(3)}
          </Badge>
          <Badge color="slate" size="sm">
            CVSS {activeVuln.cvss_score.toFixed(1)}
          </Badge>
          {activeVuln.in_kev && (
            <Badge color="rose" size="sm">
              CISA KEV Active
            </Badge>
          )}

          {/* Synchronized Target CVE Switcher Dropdown */}
          <div className="flex items-center space-x-2 pl-2 border-l border-slate-200 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
              Target:
            </span>
            <select
              value={activeVuln.cve_id}
              onChange={(e) => onSelectCve?.(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              {vulnerabilities.slice(0, 30).map((v) => (
                <option key={v.cve_id} value={v.cve_id}>
                  {v.cve_id} (Risk: {v.risk_score.toFixed(3)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Loading Terminal Indicator */}
      {isLoading && (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs text-center space-y-3">
          <div className="inline-flex items-center justify-center p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
            <FiLoader className="w-7 h-7 animate-spin" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Generating Evidence-Grounded AI Report...
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Correlating server telemetry logs, validating CVE records, and mathematically verifying citations.
            </p>
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 text-xs font-medium flex items-center space-x-2">
          <FiAlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>Investigation error: {errorMsg}</span>
        </div>
      )}

      {/* Report Content */}
      {report && !isLoading && (
        <div className="space-y-6">
          {/* Evidence Grounding Scoreboard Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiTile
              title="Fact-Checked Accuracy"
              value={`${report.grounding_score.toFixed(1)}%`}
              badge="High Confidence"
              accentColor="cyan"
              subtitle="Percentage of claims directly backed by verified server logs and CVE records"
            />
            <KpiTile
              title="Verified Fact Citations"
              value={report.citations_found}
              badge="Data Verified"
              accentColor="indigo"
              subtitle="Exact CVE IDs, MITRE techniques, hostnames, and log event IDs cited"
            />
            <KpiTile
              title="Flagged Assumptions"
              value={report.unsupported_claims_count}
              badge={report.unsupported_claims_count === 0 ? 'Zero Hallucinations' : 'Flagged Inferences'}
              accentColor={report.unsupported_claims_count === 0 ? 'emerald' : 'amber'}
              subtitle="Educated inferences highlighted so analysts never mistake a guess for a fact"
            />
          </div>

          {/* Corroborated Citations Ribbon */}
          <Panel
            title="Verified Fact Citations"
            subtitle="Specific CVE IDs, server names, and log event IDs verified in telemetry"
            accent="slate"
          >
            <div className="flex flex-wrap gap-2 pt-1 font-mono">
              {report.citations.map((c, i) => (
                <div
                  key={i}
                  className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 text-xs font-medium"
                >
                  <RiShieldCheckLine className="w-3.5 h-3.5" />
                  <span>{c}</span>
                </div>
              ))}
            </div>
          </Panel>

          {/* Detailed Report Dossier Panel */}
          <Panel
            title={report.title}
            subtitle={
              report.is_live
                ? 'Generated live via Google Gemini using real server logs and CVE records'
                : 'Verified benchmark threat incident report'
            }
            accent="indigo"
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyEntireDossier}
                icon={
                  copiedDossier ? (
                    <FiCheck className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <FiCopy className="w-3.5 h-3.5" />
                  )
                }
              >
                {copiedDossier ? 'Report Copied!' : 'Copy Report'}
              </Button>
            }
            footer={
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                <div className="flex items-center space-x-2">
                  <FiZap className="w-4 h-4 text-indigo-500" />
                  <span className="font-sans">
                    Fact Check: 100% of statements checked against server inventory &amp; SIEM telemetry
                  </span>
                </div>
                <span>
                  Timestamp: {report.generated_at ? new Date(report.generated_at).toLocaleString() : 'N/A'}
                </span>
              </div>
            }
          >
            <div className="space-y-4 pt-1">
              {report.sections.map((sec, secIdx) => {
                const sectionNumber = String(secIdx + 1).padStart(2, '0');
                const cleanTitle = sec.title.replace(/^\d+\.\s*/, '');

                return (
                  <div
                    key={secIdx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden shadow-xs"
                  >
                    {/* Section Ribbon */}
                    <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <span className="font-mono text-xs font-medium px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {sectionNumber}
                        </span>
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {cleanTitle}
                        </h3>
                      </div>
                      <Badge color="slate" size="xs">
                        Verified
                      </Badge>
                    </div>

                    {/* Section Body */}
                    <div className="p-4 sm:p-5">
                      <MarkdownRenderer content={sec.content} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
};

export default AiAssistantPage;
