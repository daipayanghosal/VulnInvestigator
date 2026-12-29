import React, { useEffect, useRef, useState } from 'react';
import { FiAlertTriangle, FiCheck, FiLoader, FiPlay } from 'react-icons/fi';
import { DisplacementHistogram, KendallTauGauge } from '../components/Charts';
import { Badge, Button, KpiTile, Panel } from '../components/common';
import { ExecutiveGuide } from '../components/ExecutiveGuide';
import { EvaluationData, ScoringConfig, Vulnerability } from '../types';
import { computeLiveEvaluationFromVulns, getActiveScoringConfig } from '../utils/scoring';

interface EvaluationPageProps {
  vulnerabilities?: Vulnerability[];
  evaluationData?: EvaluationData | null;
  scoringConfig?: ScoringConfig;
}

const toPct = (v: number): number => (v <= 1 ? v * 100 : v);

export const EvaluationPage: React.FC<EvaluationPageProps> = ({
  vulnerabilities = [],
  evaluationData = null,
  scoringConfig,
}) => {
  const [liveOverride, setLiveOverride] = useState<EvaluationData | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(100);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const data: EvaluationData | null = liveOverride || evaluationData;

  const handleRunEvaluation = () => {
    if (isRunning) return;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }

    setIsRunning(true);
    setProgress(20);

    const cfg = scoringConfig || getActiveScoringConfig();
    const recomputed = computeLiveEvaluationFromVulns(vulnerabilities, evaluationData, cfg);
    setLiveOverride(recomputed);

    timerRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setIsRunning(false);
          return 100;
        }
        return prev + 25;
      });
    }, 150);
  };

  if (!data) {
    return (
      <div className="p-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-sm font-mono flex items-center gap-3 text-dpy-muted">
        <FiLoader className="w-5 h-5 animate-spin text-dpy-primary-text" />
        <span>Loading evaluation telemetry and ranking benchmarks...</span>
      </div>
    );
  }

  const discordantPct = (((1 - data.ranking_metrics.kendall_tau) / 2) * 100).toFixed(1);
  const cvssGapPct = ((1 - data.ranking_metrics.ndcg_at_10) * 100).toFixed(1);
  const citationPct = toPct(data.grounding_metrics.evidence_citation_rate);
  const supportPct = toPct(data.grounding_metrics.claim_support_rate);
  const hallucinationPct = toPct(data.grounding_metrics.hallucination_rate);
  const confidencePct = toPct(data.grounding_metrics.mean_confidence_score);
  const totalTests = data.failure_modes.length;
  const passedTests = data.failure_modes.filter((fm) => fm.status.toLowerCase() === 'passed').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="pb-5 border-b border-dpy-border flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="dpy-meta-eyebrow text-dpy-primary-text">
              Benchmarks / Validation
            </span>
            <span className="hidden sm:inline text-dpy-border" aria-hidden="true">/</span>
            <Badge color="cobalt" size="xs">
              {data.summary.total_cves.toLocaleString()} CVEs
            </Badge>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-dpy-text">
            Ranking and citation benchmarks
          </h1>
          <p className="text-sm text-dpy-muted max-w-3xl leading-relaxed">
            Quantifies rank reordering against CVSS, top-k queue alignment, evidence citation rates, and automated edge-case handling.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={handleRunEvaluation}
          disabled={isRunning}
          icon={
            isRunning ? (
              <FiLoader className="w-4 h-4 animate-spin" />
            ) : (
              <FiPlay className="w-4 h-4" />
            )
          }
        >
          {isRunning ? 'Evaluating...' : 'Re-run benchmarks'}
        </Button>
      </div>

      {/* Progress Bar when running */}
      {isRunning && (
        <div className="p-4 rounded-[6px] border border-dpy-border bg-dpy-surface space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-dpy-text">
            <span>
              Computing ranking metrics across {data.summary.total_cves.toLocaleString()} CVEs...
            </span>
            <span className="font-mono text-dpy-primary-text tabular-nums">{progress}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Benchmark recomputation progress"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-2 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden"
          >
            <div
              className="h-full bg-dpy-primary transition-[width] duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* 4 Ranking Metrics */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <span className="dpy-meta-eyebrow text-dpy-muted">
            Ranking metrics
          </span>
          <span className="text-dpy-border" aria-hidden="true">/</span>
          <span className="text-xs text-dpy-muted font-mono tabular-nums">
            {data.summary.total_cves.toLocaleString()} CVEs evaluated
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiTile
            title="Kendall's Tau (τ)"
            value={data.ranking_metrics.kendall_tau.toFixed(4)}
            badge={`Reordered ${discordantPct}%`}
            accentColor="cobalt"
            subtitle="Pairwise rank concordance vs CVSS"
          />
          <KpiTile
            title="Spearman's Rho (ρ)"
            value={data.ranking_metrics.spearman_rho.toFixed(4)}
            badge="Rank trend"
            accentColor="cobalt"
            subtitle="Overall severity trend correlation"
          />
          <KpiTile
            title="nDCG@10"
            value={data.ranking_metrics.ndcg_at_10.toFixed(4)}
            badge={`Gap ${cvssGapPct}%`}
            accentColor="oxide"
            subtitle="Top-10 ranking alignment"
          />
          <KpiTile
            title="nDCG@20"
            value={data.ranking_metrics.ndcg_at_20.toFixed(4)}
            badge="Top 20"
            accentColor="signal"
            subtitle="Top-20 queue alignment"
          />
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4">
          <Panel
            title="Rank concordance"
            subtitle={`Reordered pairs: ~${discordantPct}%`}
            className="h-full"
          >
            <KendallTauGauge value={data.ranking_metrics.kendall_tau} />
          </Panel>
        </div>

        <div className="lg:col-span-8">
          <Panel
            title="Rank displacement distribution"
            subtitle="Histogram of rank changes from CVSS to CRITIC priority order"
            className="h-full"
          >
            <DisplacementHistogram bins={data.histogram_bins} totalCves={data.summary.total_cves} />
          </Panel>
        </div>
      </div>

      {/* Grounding Metrics */}
      <Panel
        title="AI citation and support telemetry"
        subtitle="Automated checks matching cited tokens against loaded evidence bundles"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-[4px] border border-dpy-border border-t-2 border-t-dpy-primary bg-dpy-subtle">
            <span className="font-mono text-[11px] text-dpy-muted block mb-1">
              Evidence citation rate
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-dpy-primary-text">
              {citationPct.toFixed(1)}%
            </div>
            <span className="text-[11px] text-dpy-muted mt-1 block">
              Entities matched to input data
            </span>
          </div>

          <div className="p-4 rounded-[4px] border border-dpy-border border-t-2 border-t-dpy-cobalt bg-dpy-subtle">
            <span className="font-mono text-[11px] text-dpy-muted block mb-1">
              Claim support rate
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-dpy-text">
              {supportPct.toFixed(2)}%
            </div>
            <span className="text-[11px] text-dpy-muted mt-1 block">
              Claims backed by records
            </span>
          </div>

          <div className="p-4 rounded-[4px] border border-dpy-border border-t-2 border-t-dpy-oxide bg-dpy-subtle">
            <span className="font-mono text-[11px] text-dpy-muted block mb-1">
              Unverified claim rate
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-dpy-danger-text">
              {hallucinationPct.toFixed(1)}%
            </div>
            <span className="text-[11px] text-dpy-muted mt-1 block">
              {data.grounding_metrics.benchmark_scenarios_tested} scenarios evaluated
            </span>
          </div>

          <div className="p-4 rounded-[4px] border border-dpy-border bg-dpy-subtle">
            <span className="font-mono text-[11px] text-dpy-muted block mb-1">
              Mean confidence
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-dpy-text">
              {confidencePct.toFixed(2)}%
            </div>
            <span className="text-[11px] text-dpy-muted mt-1 block">
              Average across scenarios
            </span>
          </div>
        </div>
      </Panel>

      {/* Edge-Case Stress Tests */}
      <Panel
        title="Edge-case input tests"
        subtitle="Tests missing CVSS values, unmapped hosts, and contradictory log feeds"
        actions={
          <Badge
            color={passedTests === totalTests ? 'signal' : 'oxide'}
            size="sm"
            icon={
              passedTests === totalTests ? (
                <FiCheck className="w-3 h-3" />
              ) : (
                <FiAlertTriangle className="w-3 h-3" />
              )
            }
          >
            {passedTests} / {totalTests} Passed ({totalTests ? Math.round((passedTests / totalTests) * 100) : 0}%)
          </Badge>
        }
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-dpy-border bg-dpy-subtle text-dpy-muted text-[11px] font-mono">
                <th scope="col" className="py-2.5 px-3.5 font-medium">Scenario</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Condition</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Expected behavior</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Actual result</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dpy-border-subtle">
              {data.failure_modes.map((fm, i) => {
                const passed = fm.status.toLowerCase() === 'passed';
                return (
                  <tr key={i} className="hover:bg-dpy-raised transition-colors">
                    <td className="py-3 px-3.5 font-medium text-dpy-text whitespace-nowrap">
                      {fm.mode}
                    </td>
                    <td className="py-3 px-3.5 text-dpy-text">
                      <span className="px-1.5 py-0.5 rounded-[2px] font-mono text-[11px] bg-dpy-bg text-dpy-text border border-dpy-border">
                        {fm.test_input}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-dpy-muted">
                      {fm.expected}
                    </td>
                    <td
                      className={`py-3 px-3.5 font-mono text-[11px] ${
                        passed ? 'text-dpy-primary-text' : 'text-dpy-danger-text'
                      }`}
                    >
                      {fm.actual}
                    </td>
                    <td className="py-3 px-3.5 text-right">
                      <Badge
                        color={passed ? 'signal' : 'oxide'}
                        size="xs"
                        icon={
                          passed ? (
                            <FiCheck className="w-2.5 h-2.5" />
                          ) : (
                            <FiAlertTriangle className="w-2.5 h-2.5" />
                          )
                        }
                      >
                        {fm.status}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <ExecutiveGuide title="How to read these metrics">
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-dpy-muted leading-relaxed">
            These metrics compare CRITIC priority rankings against raw CVSS and summarize citation verification checks:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1 tabular-nums">
                Rank correlation (&tau; = {data.ranking_metrics.kendall_tau.toFixed(3)})
              </span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                Roughly {discordantPct}% of CVE pairs change order based on KEV and host data.
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1 tabular-nums">
                Top-10 accuracy (nDCG@10 = {data.ranking_metrics.ndcg_at_10.toFixed(4)})
              </span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                Measures how closely CVSS base order matches top-10 priority threats (~{cvssGapPct}% gap).
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1 tabular-nums">
                {citationPct.toFixed(0)}% citation rate
              </span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                Share of benchmark reports quoting entity identifiers found in source CVE and log data.
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <span className="font-display font-bold text-dpy-text block mb-1 tabular-nums">
                {passedTests}/{totalTests} stress tests
              </span>
              <p className="text-[11px] leading-relaxed text-dpy-muted">
                Checks missing CVSS values, unmapped hosts, and contradictory logs without exceptions.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>
    </div>
  );
};

export default EvaluationPage;
