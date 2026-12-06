import React from 'react';
import {
  FiArrowDownRight,
  FiArrowUpRight,
  FiCheckCircle,
  FiGlobe,
  FiInfo,
  FiShield,
  FiTarget,
} from 'react-icons/fi';
import { RiFireLine } from 'react-icons/ri';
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

  const bandBadges: Record<RiskBand, { color: BadgeColor; label: string }> = {
    Critical: { color: 'pink', label: 'Critical' },
    High: { color: 'orange', label: 'High' },
    Medium: { color: 'yellow', label: 'Medium' },
    Low: { color: 'lime', label: 'Low' },
  };

  return (
    <div className="space-y-4">
      {/* 4-Column Metric Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Standard CVSS Base */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1 mb-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              CVSS base
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              <FiGlobe className="w-4 h-4" />
            </span>
          </div>
          <div className="my-1 flex items-baseline gap-1.5 font-mono">
            <span className="font-semibold text-3xl sm:text-4xl text-slate-900 dark:text-slate-100 tracking-tight tabular-nums">
              {vuln.cvss_score.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">/ 10.0</span>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
            <Badge variant="zinc" size="xs">
              {vuln.cvss_severity}
            </Badge>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              NVD score
            </span>
          </div>
        </div>

        {/* Metric 2: Contextual Risk Score */}
        <div className="rounded-xl border border-indigo-500/30 dark:border-indigo-500/40 bg-indigo-50/20 dark:bg-indigo-950/20 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1 mb-2">
            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              Priority score
            </span>
            <span className="text-indigo-600 dark:text-indigo-400">
              <FiTarget className="w-4 h-4" />
            </span>
          </div>
          <div className="my-1 flex items-baseline gap-1.5 font-mono">
            <span className="font-semibold text-3xl sm:text-4xl text-slate-900 dark:text-slate-100 tracking-tight tabular-nums">
              {vuln.risk_score.toFixed(3)}
            </span>
            <span className="text-xs text-slate-400">/ 1.000</span>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-indigo-500/20 mt-2">
            <Badge variant={bandBadges[vuln.risk_band].color} size="xs">
              {vuln.risk_band}
            </Badge>
            <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
              Weighted score
            </span>
          </div>
        </div>

        {/* Metric 3: CISA KEV Weaponization */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1 mb-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Exploit status
            </span>
            <span className={vuln.in_kev ? 'text-rose-500' : 'text-emerald-500'}>
              {vuln.in_kev ? <RiFireLine className="w-4 h-4" /> : <FiShield className="w-4 h-4" />}
            </span>
          </div>
          <div className="my-1">
            <span
              className={`font-semibold text-lg sm:text-xl tracking-tight block truncate ${
                vuln.in_kev ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {vuln.in_kev ? 'Active in wild' : 'No known exploit'}
            </span>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
            <Badge variant={vuln.in_kev ? 'pink' : 'lime'} size="xs" dot>
              {vuln.in_kev ? 'In CISA KEV' : 'Not in KEV'}
            </Badge>
          </div>
        </div>

        {/* Metric 4: Priority Queue Displacement */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1 mb-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Priority Shift
            </span>
            <span className={isEscalated ? 'text-rose-500' : isDeescalated ? 'text-sky-500' : 'text-slate-400'}>
              {isEscalated ? (
                <FiArrowUpRight className="w-4 h-4" />
              ) : isDeescalated ? (
                <FiArrowDownRight className="w-4 h-4" />
              ) : (
                <FiCheckCircle className="w-4 h-4" />
              )}
            </span>
          </div>
          <div className="my-1 flex items-baseline gap-1.5 font-mono">
            <span
              className={`font-semibold text-3xl sm:text-4xl tracking-tight tabular-nums ${
                isEscalated
                  ? 'text-rose-600 dark:text-rose-400'
                  : isDeescalated
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {vuln.rank_displacement > 0 ? `+${vuln.rank_displacement}` : vuln.rank_displacement}
            </span>
            <span className="text-xs text-slate-400">spots</span>
          </div>
          <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 mt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>#{vuln.rank_contextual} Risk (vs #{vuln.rank_cvss} CVSS)</span>
          </div>
        </div>
      </div>

      {/* Executive Verdict & Mathematical Transparency Panel */}
      <Panel
        title="Score breakdown"
        subtitle="Contribution of each scoring factor to this vulnerability's priority rank"
        icon={<FiInfo className="w-4 h-4" />}
        badge={
          <Badge
            variant={verdictStatus === 'escalated' ? 'pink' : verdictStatus === 'de-escalated' ? 'cyan' : 'zinc'}
            size="xs"
          >
            {verdictTitle}
          </Badge>
        }
      >
        <div className="space-y-4">
          {/* Plain-English Analogy Callout Box */}
          <div className="p-4 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-1">
            <p>
              <strong>CVSS ({breakdown.cvss_val.toFixed(1)} / 10.0)</strong> measures technical severity alone. The priority score (<strong>{breakdown.total_score.toFixed(3)}</strong>) weights CISA KEV status ({vuln.in_kev ? 'listed' : 'not listed'}), host criticality ({asset.hostname}, {breakdown.crit_tier}), and network exposure ({breakdown.expo_tier.replace('_', ' ')}).
            </p>
          </div>

          {/* Detailed Verdict Text */}
          <div className="p-4 rounded-lg border-l-2 border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
            {verdictText}
          </div>

          {/* 4-Factor Mathematical Progression Bars */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-3 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Factor weights
              </span>
              <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                Total: {breakdown.total_score.toFixed(3)} / 1.000
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Factor 1: CVSS */}
              <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-850/40">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-medium">1. Severity ({(weights.cvss * 100).toFixed(1)}%)</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">+{breakdown.cvss_contrib.toFixed(3)}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, (breakdown.cvss_contrib / Math.max(0.01, weights.cvss)) * 100)}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-2">
                  {breakdown.cvss_val.toFixed(1)} / 10.0
                </div>
              </div>

              {/* Factor 2: KEV */}
              <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-850/40">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-medium">2. Attacks ({(weights.kev * 100).toFixed(1)}%)</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">+{breakdown.kev_contrib.toFixed(3)}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${breakdown.in_kev ? 'bg-rose-500' : 'bg-slate-400'}`}
                    style={{ width: `${Math.min(100, (breakdown.kev_contrib / Math.max(0.01, weights.kev)) * 100)}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-2">
                  {breakdown.in_kev ? 'Active in wild (1.0)' : 'No attacks (0.0)'}
                </div>
              </div>

              {/* Factor 3: Asset Criticality */}
              <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-850/40">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-medium">3. Asset ({(weights.asset_criticality * 100).toFixed(1)}%)</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">+{breakdown.asset_contrib.toFixed(3)}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, (breakdown.asset_contrib / Math.max(0.01, weights.asset_criticality)) * 100)}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-2 capitalize">
                  Tier {breakdown.crit_tier} ({breakdown.crit_score.toFixed(2)})
                </div>
              </div>

              {/* Factor 4: Network Exposure */}
              <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-850/40">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-medium">4. Exposure ({(weights.exposure * 100).toFixed(1)}%)</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">+{breakdown.expo_contrib.toFixed(3)}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-sky-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, (breakdown.expo_contrib / Math.max(0.01, weights.exposure)) * 100)}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-2 capitalize">
                  {breakdown.expo_tier.replace('_', ' ')} ({breakdown.expo_score.toFixed(2)})
                </div>
              </div>
            </div>

            {/* Formula Strip */}
            <div className="mt-4 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 font-mono text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between overflow-x-auto whitespace-nowrap">
              <span>
                Risk Score = ({weights.cvss.toFixed(4)} &times; {breakdown.cvss_val.toFixed(1)}/10) + ({weights.kev.toFixed(4)} &times; {breakdown.in_kev ? '1.0' : '0.0'}) + ({weights.asset_criticality.toFixed(4)} &times; {breakdown.crit_score.toFixed(2)}) + ({weights.exposure.toFixed(4)} &times; {breakdown.expo_score.toFixed(2)}) = <strong className="text-indigo-600 dark:text-indigo-400 font-semibold">{breakdown.total_score.toFixed(3)}</strong>
              </span>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
};

export default HeroScoreboard;
