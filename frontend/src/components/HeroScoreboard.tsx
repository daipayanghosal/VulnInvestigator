import React from 'react';
import {
  FiAlertTriangle,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCheck,
  FiGlobe,
  FiInfo,
  FiMinus,
  FiShield,
  FiTarget,
} from 'react-icons/fi';
import { Asset, FactorBreakdown, RiskBand, ScoringConfig, Vulnerability } from '../types';
import { generateExecutiveVerdict, getActiveScoringConfig } from '../utils/scoring';
import { Badge, BadgeColor } from './common/Badge';
import { Panel } from './common/Panel';

interface HeroScoreboardProps {
  vuln: Vulnerability;
  asset: Asset;
  breakdown: FactorBreakdown;
  scoringConfig?: ScoringConfig;
}

const capitalize = (val: string) =>
  val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : '';

export const HeroScoreboard: React.FC<HeroScoreboardProps> = ({
  vuln,
  asset,
  breakdown,
  scoringConfig,
}) => {
  const weights = (scoringConfig || getActiveScoringConfig()).weights;
  const verdictText = generateExecutiveVerdict(vuln, asset, breakdown);

  const verdictStatus =
    vuln.in_kev && vuln.rank_displacement > 200
      ? 'escalated'
      : !vuln.in_kev && vuln.rank_displacement < -200
      ? 'de-escalated'
      : 'aligned';

  const verdictTitle =
    verdictStatus === 'escalated'
      ? 'Escalated'
      : verdictStatus === 'de-escalated'
      ? 'Lower priority'
      : vuln.in_kev
      ? 'Immediate action'
      : 'Aligned';

  const isEscalated = vuln.rank_displacement > 0;
  const isDeescalated = vuln.rank_displacement < 0;

  const bandBadges: Record<RiskBand, { color: BadgeColor; label: string; icon: React.ReactNode }> = {
    Critical: { color: 'oxide', label: 'Critical', icon: <FiAlertTriangle className="w-3 h-3" /> },
    High: { color: 'orange', label: 'High', icon: <FiArrowUpRight className="w-3 h-3" /> },
    Medium: { color: 'cobalt', label: 'Medium', icon: <FiInfo className="w-3 h-3" /> },
    Low: { color: 'slate', label: 'Low', icon: <FiMinus className="w-3 h-3" /> },
  };

  const bandMeta = bandBadges[vuln.risk_band];
  const cvssPct = Math.min(100, (breakdown.cvss_contrib / Math.max(0.01, weights.cvss)) * 100);
  const kevPct = Math.min(100, (breakdown.kev_contrib / Math.max(0.01, weights.kev)) * 100);
  const assetPct = Math.min(100, (breakdown.asset_contrib / Math.max(0.01, weights.asset_criticality)) * 100);
  const expoPct = Math.min(100, (breakdown.expo_contrib / Math.max(0.01, weights.exposure)) * 100);

  return (
    <div className="space-y-4">
      {/* 4-Column Metric Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: CVSS Base */}
        <div className="rounded-[6px] border border-dpy-border border-t-2 border-t-dpy-cobalt bg-dpy-surface p-4 sm:p-5 dpy-panel-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-dpy-muted">CVSS base</span>
            <FiGlobe className="w-4 h-4 text-dpy-cobalt shrink-0" aria-hidden="true" />
          </div>
          <div className="my-1 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="font-semibold text-3xl sm:text-4xl text-dpy-text tracking-tight leading-none">
              {vuln.cvss_score.toFixed(1)}
            </span>
            <span className="text-xs text-dpy-muted">/ 10.0</span>
          </div>
          <div className="flex items-center gap-2 pt-3 border-t border-dpy-border-subtle mt-3">
            <Badge variant="slate" size="xs">
              {capitalize(vuln.cvss_severity)}
            </Badge>
            <span className="text-[11px] font-mono text-dpy-muted">NVD baseline</span>
          </div>
        </div>

        {/* Metric 2: Contextual Priority Score */}
        <div className="rounded-[6px] border border-dpy-border border-t-2 border-t-dpy-primary bg-dpy-surface p-4 sm:p-5 dpy-panel-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-dpy-primary-text">Priority score</span>
            <FiTarget className="w-4 h-4 text-dpy-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="my-1 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="font-semibold text-3xl sm:text-4xl text-dpy-text tracking-tight leading-none">
              {vuln.risk_score.toFixed(3)}
            </span>
            <span className="text-xs text-dpy-muted">/ 1.000</span>
          </div>
          <div className="flex items-center gap-2 pt-3 border-t border-dpy-border-subtle mt-3">
            <Badge variant={bandMeta.color} size="xs" icon={bandMeta.icon}>
              {bandMeta.label}
            </Badge>
            <span className="text-[11px] font-mono text-dpy-muted">CRITIC weighted</span>
          </div>
        </div>

        {/* Metric 3: CISA KEV Exploit Status */}
        <div
          className={`rounded-[6px] border border-dpy-border border-t-2 ${
            vuln.in_kev ? 'border-t-dpy-oxide' : 'border-t-dpy-border'
          } bg-dpy-surface p-4 sm:p-5 dpy-panel-shadow flex flex-col justify-between`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-dpy-muted">Exploit status</span>
            {vuln.in_kev ? (
              <FiAlertTriangle className="w-4 h-4 text-dpy-oxide shrink-0" aria-hidden="true" />
            ) : (
              <FiShield className="w-4 h-4 text-dpy-primary-text shrink-0" aria-hidden="true" />
            )}
          </div>
          <div className="my-1">
            <span
              className={`font-display font-bold text-lg sm:text-xl tracking-tight block leading-snug ${
                vuln.in_kev ? 'text-dpy-danger-text' : 'text-dpy-text'
              }`}
            >
              {vuln.in_kev ? 'Active in wild' : 'No known exploit'}
            </span>
          </div>
          <div className="flex items-center gap-2 pt-3 border-t border-dpy-border-subtle mt-3">
            <Badge
              variant={vuln.in_kev ? 'oxide' : 'signal'}
              size="xs"
              icon={
                vuln.in_kev ? (
                  <FiAlertTriangle className="w-3 h-3" />
                ) : (
                  <FiCheck className="w-3 h-3" />
                )
              }
            >
              {vuln.in_kev ? 'In CISA KEV' : 'Not in KEV'}
            </Badge>
          </div>
        </div>

        {/* Metric 4: Priority Shift */}
        <div className="rounded-[6px] border border-dpy-border bg-dpy-surface p-4 sm:p-5 dpy-panel-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-dpy-muted">Priority shift</span>
            {isEscalated ? (
              <FiArrowUpRight className="w-4 h-4 text-dpy-oxide shrink-0" aria-hidden="true" />
            ) : isDeescalated ? (
              <FiArrowDownRight className="w-4 h-4 text-dpy-cobalt shrink-0" aria-hidden="true" />
            ) : (
              <FiMinus className="w-4 h-4 text-dpy-muted shrink-0" aria-hidden="true" />
            )}
          </div>
          <div className="my-1 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span
              className={`font-semibold text-3xl sm:text-4xl tracking-tight leading-none ${
                isEscalated
                  ? 'text-dpy-danger-text'
                  : isDeescalated
                  ? 'text-dpy-info-text'
                  : 'text-dpy-text'
              }`}
            >
              {vuln.rank_displacement > 0 ? `+${vuln.rank_displacement}` : vuln.rank_displacement}
            </span>
            <span className="text-xs text-dpy-muted">spots</span>
          </div>
          <div className="flex items-center gap-1.5 pt-3 border-t border-dpy-border-subtle mt-3 text-[11px] font-mono tabular-nums text-dpy-muted">
            <span>
              #{vuln.rank_contextual} Priority (vs #{vuln.rank_cvss} CVSS)
            </span>
          </div>
        </div>
      </div>

      {/* Factor Breakdown Panel */}
      <Panel
        title="Score breakdown"
        subtitle="Contribution of each CRITIC scoring factor to this vulnerability's priority rank"
        icon={<FiInfo className="w-4 h-4" />}
        badge={
          <Badge
            variant={
              verdictStatus === 'escalated'
                ? 'oxide'
                : verdictStatus === 'de-escalated'
                ? 'cobalt'
                : 'slate'
            }
            size="xs"
            icon={
              verdictStatus === 'escalated' ? (
                <FiArrowUpRight className="w-3 h-3" />
              ) : verdictStatus === 'de-escalated' ? (
                <FiArrowDownRight className="w-3 h-3" />
              ) : (
                <FiMinus className="w-3 h-3" />
              )
            }
          >
            {verdictTitle}
          </Badge>
        }
      >
        <div className="space-y-4">
          <div className="p-4 rounded-[4px] border border-dpy-border bg-dpy-subtle text-xs sm:text-sm text-dpy-text leading-relaxed">
            <strong className="font-semibold">CVSS ({breakdown.cvss_val.toFixed(1)} / 10.0)</strong>{' '}
            measures technical severity alone. The priority score (
            <strong className="font-mono font-semibold tabular-nums">
              {breakdown.total_score.toFixed(3)}
            </strong>
            ) weights CISA KEV status ({vuln.in_kev ? 'listed' : 'not listed'}), host criticality (
            <span className="font-mono">{asset.hostname}</span>, Tier {capitalize(breakdown.crit_tier)}
            ), and network exposure ({capitalize(breakdown.expo_tier.replace('_', ' '))}).
          </div>

          <div className="p-4 rounded-[4px] border border-dpy-border border-l-2 border-l-dpy-primary bg-dpy-surface text-xs sm:text-sm text-dpy-text leading-relaxed font-sans">
            {verdictText}
          </div>

          <div className="pt-1">
            <div className="flex items-center justify-between mb-3 text-xs">
              <span className="font-medium text-dpy-text">CRITIC factor weights</span>
              <span className="font-mono font-medium text-dpy-primary-text tabular-nums">
                Total: {breakdown.total_score.toFixed(3)} / 1.000
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Factor 1: CVSS */}
              <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle">
                <div className="flex items-center justify-between text-xs text-dpy-muted mb-2 gap-1">
                  <span className="font-medium inline-flex items-center gap-1.5 text-dpy-text">
                    <FiInfo className="w-3.5 h-3.5 text-dpy-cobalt shrink-0" aria-hidden="true" />
                    <span>CVSS ({(weights.cvss * 100).toFixed(1)}%)</span>
                  </span>
                  <span className="font-mono text-dpy-text tabular-nums">
                    +{breakdown.cvss_contrib.toFixed(3)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="CVSS severity factor contribution"
                  aria-valuenow={Math.round(cvssPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden"
                >
                  <div
                    className="h-full bg-dpy-cobalt transition-[width] duration-200"
                    style={{ width: `${cvssPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-dpy-muted mt-2 tabular-nums">
                  {breakdown.cvss_val.toFixed(1)} / 10.0
                </div>
              </div>

              {/* Factor 2: KEV */}
              <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle">
                <div className="flex items-center justify-between text-xs text-dpy-muted mb-2 gap-1">
                  <span className="font-medium inline-flex items-center gap-1.5 text-dpy-text">
                    <FiAlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        breakdown.in_kev ? 'text-dpy-oxide' : 'text-dpy-muted'
                      }`}
                      aria-hidden="true"
                    />
                    <span>KEV ({(weights.kev * 100).toFixed(1)}%)</span>
                  </span>
                  <span className="font-mono text-dpy-text tabular-nums">
                    +{breakdown.kev_contrib.toFixed(3)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="CISA KEV exploit factor contribution"
                  aria-valuenow={Math.round(kevPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden"
                >
                  <div
                    className={`h-full transition-[width] duration-200 ${
                      breakdown.in_kev ? 'bg-dpy-oxide' : 'bg-dpy-muted'
                    }`}
                    style={{ width: `${kevPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-dpy-muted mt-2">
                  {breakdown.in_kev ? 'Active in wild (1.0)' : 'Not listed (0.0)'}
                </div>
              </div>

              {/* Factor 3: Asset Criticality */}
              <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle">
                <div className="flex items-center justify-between text-xs text-dpy-muted mb-2 gap-1">
                  <span className="font-medium inline-flex items-center gap-1.5 text-dpy-text">
                    <FiTarget className="w-3.5 h-3.5 text-dpy-primary-text shrink-0" aria-hidden="true" />
                    <span>Asset ({(weights.asset_criticality * 100).toFixed(1)}%)</span>
                  </span>
                  <span className="font-mono text-dpy-text tabular-nums">
                    +{breakdown.asset_contrib.toFixed(3)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Asset criticality factor contribution"
                  aria-valuenow={Math.round(assetPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden"
                >
                  <div
                    className="h-full bg-dpy-primary transition-[width] duration-200"
                    style={{ width: `${assetPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-dpy-muted mt-2 tabular-nums">
                  Tier {capitalize(breakdown.crit_tier)} ({breakdown.crit_score.toFixed(2)})
                </div>
              </div>

              {/* Factor 4: Network Exposure */}
              <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle">
                <div className="flex items-center justify-between text-xs text-dpy-muted mb-2 gap-1">
                  <span className="font-medium inline-flex items-center gap-1.5 text-dpy-text">
                    <FiGlobe className="w-3.5 h-3.5 text-dpy-oxide shrink-0" aria-hidden="true" />
                    <span>Exposure ({(weights.exposure * 100).toFixed(1)}%)</span>
                  </span>
                  <span className="font-mono text-dpy-text tabular-nums">
                    +{breakdown.expo_contrib.toFixed(3)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Network exposure factor contribution"
                  aria-valuenow={Math.round(expoPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden"
                >
                  <div
                    className="h-full bg-dpy-oxide/85 transition-[width] duration-200"
                    style={{ width: `${expoPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-dpy-muted mt-2 tabular-nums">
                  {capitalize(breakdown.expo_tier.replace('_', ' '))} ({breakdown.expo_score.toFixed(2)})
                </div>
              </div>
            </div>

            {/* Graphite Formula Strip */}
            <div className="mt-4 p-3.5 rounded-[4px] border border-dpy-console-border bg-dpy-console text-dpy-console-text font-mono text-[11.5px] tabular-nums overflow-x-auto whitespace-nowrap">
              Risk Score = ({weights.cvss.toFixed(4)} &times; {breakdown.cvss_val.toFixed(1)}/10) + ({weights.kev.toFixed(4)} &times; {breakdown.in_kev ? '1.0' : '0.0'}) + ({weights.asset_criticality.toFixed(4)} &times; {breakdown.crit_score.toFixed(2)}) + ({weights.exposure.toFixed(4)} &times; {breakdown.expo_score.toFixed(2)}) ={' '}
              <strong className="text-[#75E69A] font-semibold">
                {breakdown.total_score.toFixed(3)}
              </strong>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
};

export default HeroScoreboard;
