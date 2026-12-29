import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiCheck,
  FiCopy,
  FiKey,
  FiLoader,
  FiRefreshCw,
  FiServer,
  FiShield,
  FiZap,
} from 'react-icons/fi';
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
    const fullText =
      `# ${report.title}\nGenerated: ${report.generated_at}\nGrounding Score: ${report.grounding_score}%\n\n` +
      report.sections.map((s) => `## ${s.title}\n\n${s.content}\n`).join('\n');
    navigator.clipboard.writeText(fullText);
    setCopiedDossier(true);
    setTimeout(() => setCopiedDossier(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="pb-5 border-b border-dpy-border flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="dpy-meta-eyebrow text-dpy-primary-text">
              AI report / Synthesis
            </span>
            <span className="hidden sm:inline text-dpy-border" aria-hidden="true">/</span>
            <Badge color="signal" size="xs" icon={<FiShield className="w-2.5 h-2.5" />}>
              Citation checked
            </Badge>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-dpy-text">
            Incident report and hunting queries
          </h1>
          <p className="text-sm text-dpy-muted max-w-3xl leading-relaxed">
            Draft a Gemini summary citing local host, CVE, and SIEM records. Claims without matching evidence are flagged explicitly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant={hasApiKey ? 'secondary' : 'primary'}
            size="md"
            onClick={onOpenKeyModal}
            icon={<FiKey className="w-4 h-4" />}
          >
            {hasApiKey ? 'Key configured' : 'Add Gemini key'}
          </Button>

          <Button
            variant={hasApiKey ? 'primary' : 'secondary'}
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
            {isLoading ? 'Running...' : 'Run report'}
          </Button>
        </div>
      </div>

      {/* Active Target Banner & Selector */}
      <div className="p-3.5 sm:p-4 rounded-[6px] border border-dpy-border bg-dpy-surface flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap text-xs">
          <span className="w-2 h-2 rounded-full bg-dpy-primary shrink-0" aria-hidden="true" />
          <span className="font-mono text-[11px] text-dpy-muted">Target host</span>
          <Badge color="cobalt" size="sm">
            {activeVuln.cve_id}
          </Badge>
          <div className="flex items-center gap-1.5 font-medium text-dpy-text">
            <FiServer className="w-3.5 h-3.5 text-dpy-muted" aria-hidden="true" />
            <span className="font-mono font-semibold">{activeAsset.hostname}</span>
            <span className="font-mono text-dpy-muted">[{activeAsset.asset_id}]</span>
            <span className="text-dpy-border" aria-hidden="true">/</span>
            <span className="text-dpy-muted font-mono tabular-nums">{activeAsset.ip}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          <Badge color="signal" size="sm">
            Priority {activeVuln.risk_score.toFixed(3)}
          </Badge>
          <Badge color="slate" size="sm">
            CVSS {activeVuln.cvss_score.toFixed(1)}
          </Badge>
          {activeVuln.in_kev && (
            <Badge color="oxide" size="sm" icon={<FiAlertTriangle className="w-3 h-3" />}>
              CISA KEV
            </Badge>
          )}

          <div className="flex items-center gap-2 pl-2 border-l border-dpy-border">
            <label htmlFor="ai-target-select" className="text-[11px] font-medium text-dpy-muted hidden sm:inline">
              Target:
            </label>
            <select
              id="ai-target-select"
              value={activeVuln.cve_id}
              onChange={(e) => onSelectCve?.(e.target.value)}
              className="px-2.5 py-1.5 rounded-[4px] border border-dpy-border bg-dpy-bg font-mono text-xs text-dpy-text cursor-pointer"
            >
              {vulnerabilities.slice(0, 30).map((v) => (
                <option key={v.cve_id} value={v.cve_id}>
                  {v.cve_id} (Risk {v.risk_score.toFixed(3)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Loading Indicator */}
      {isLoading && (
        <div className="p-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-center space-y-3">
          <div className="inline-flex items-center justify-center p-3 rounded-[6px] border border-dpy-border bg-dpy-subtle text-dpy-primary-text">
            <FiLoader className="w-6 h-6 animate-spin" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-dpy-text">
              Generating report...
            </h2>
            <p className="text-xs text-dpy-muted mt-1">
              Sending evidence bundle to Gemini and validating returned citations.
            </p>
          </div>
        </div>
      )}

      {/* Error */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-[6px] border border-dpy-oxide bg-dpy-danger-tint text-dpy-danger-text text-xs font-medium flex items-center gap-2"
        >
          <FiAlertCircle className="w-4 h-4 shrink-0 text-dpy-oxide" aria-hidden="true" />
          <span>Report error: {errorMsg}</span>
        </div>
      )}

      {/* Report Content */}
      {report && !isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiTile
              title="Citation match rate"
              value={`${report.grounding_score.toFixed(1)}%`}
              badge={<Badge color="signal" size="xs" icon={<FiCheck className="w-2.5 h-2.5" />}>Verified</Badge>}
              accentColor="signal"
              subtitle="Share of extracted entity tokens matched to input records"
            />
            <KpiTile
              title="Verified citations"
              value={report.citations_found}
              badge={<Badge color="cobalt" size="xs">Matched</Badge>}
              accentColor="cobalt"
              subtitle="CVE IDs, MITRE techniques, hostnames, and event IDs found"
            />
            <KpiTile
              title="Unverified claims"
              value={report.unsupported_claims_count}
              badge={
                <Badge
                  color={report.unsupported_claims_count === 0 ? 'signal' : 'oxide'}
                  size="xs"
                  icon={
                    report.unsupported_claims_count === 0 ? (
                      <FiCheck className="w-2.5 h-2.5" />
                    ) : (
                      <FiAlertTriangle className="w-2.5 h-2.5" />
                    )
                  }
                >
                  {report.unsupported_claims_count === 0 ? 'None' : 'Flagged'}
                </Badge>
              }
              accentColor={report.unsupported_claims_count === 0 ? 'signal' : 'oxide'}
              subtitle="Statements marked unsupported or referencing unknown tokens"
            />
          </div>

          <Panel
            title="Verified citations"
            subtitle="CVE IDs, hosts, techniques, and log event IDs matched in loaded data"
          >
            <div className="flex flex-wrap gap-2 font-mono">
              {report.citations.map((c, i) => (
                <Badge
                  key={i}
                  color="signal"
                  size="sm"
                  icon={<FiShield className="w-3 h-3" />}
                >
                  {c}
                </Badge>
              ))}
            </div>
          </Panel>

          <Panel
            title={report.title}
            subtitle={
              report.is_live
                ? 'Generated via Gemini from loaded logs and CVE records'
                : 'Evidence brief built from loaded records'
            }
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyEntireDossier}
                icon={
                  copiedDossier ? (
                    <FiCheck className="w-3.5 h-3.5 text-dpy-primary-text" />
                  ) : (
                    <FiCopy className="w-3.5 h-3.5" />
                  )
                }
              >
                {copiedDossier ? 'Report copied' : 'Copy report'}
              </Button>
            }
            footer={
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-dpy-muted">
                <div className="flex items-center gap-2">
                  <FiZap className="w-3.5 h-3.5 text-dpy-primary-text shrink-0" aria-hidden="true" />
                  <span>Entity citations checked against loaded asset and log records</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums">
                  Generated: {report.generated_at ? new Date(report.generated_at).toLocaleString() : 'N/A'}
                </span>
              </div>
            }
          >
            <div className="space-y-4">
              {report.sections.map((sec, secIdx) => {
                const sectionNumber = String(secIdx + 1).padStart(2, '0');
                const cleanTitle = sec.title.replace(/^\d+\.\s*/, '');

                return (
                  <article
                    key={secIdx}
                    className="rounded-[6px] border border-dpy-border bg-dpy-bg overflow-hidden"
                  >
                    <div className="px-4 py-2.5 border-b border-dpy-border bg-dpy-subtle flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-[2px] border border-dpy-border bg-dpy-surface text-dpy-primary-text tabular-nums shrink-0">
                          {sectionNumber}
                        </span>
                        <h3 className="font-display text-xs sm:text-sm font-bold text-dpy-text truncate">
                          {cleanTitle}
                        </h3>
                      </div>
                      <Badge color="signal" size="xs" icon={<FiCheck className="w-2.5 h-2.5" />}>
                        Checked
                      </Badge>
                    </div>

                    <div className="p-4 sm:p-5">
                      <MarkdownRenderer content={sec.content} />
                    </div>
                  </article>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

      <ExecutiveGuide title="How report verification works">
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-dpy-muted leading-relaxed">
            Reports pass through three checks to keep generated identifiers tied to loaded records:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">1. Scoped input</span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                The model receives only the selected CVE, matched host details, techniques, and log events.
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">2. Citation matching</span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                Every cited CVE ID, ATT&amp;CK technique, IP, and event ID is matched against the evidence bundle.
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1">3. Flagged assumptions</span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                Lines marked [UNSUPPORTED] or referencing unknown identifiers are highlighted for analyst review.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>
    </div>
  );
};

export default AiAssistantPage;
