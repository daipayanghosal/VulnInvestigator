import React from 'react';
import {
  FiAlertTriangle,
  FiArrowDownRight,
  FiArrowUpRight,
  FiInfo,
  FiMinus,
} from 'react-icons/fi';
import { RiskBand, Vulnerability } from '../types';
import { Badge, BadgeColor } from './common/Badge';

interface Top10BarChartProps {
  vulnerabilities: Vulnerability[];
  onSelectCve?: (cveId: string) => void;
}

const BAND_META: Record<
  RiskBand,
  { barClass: string; badge: BadgeColor; icon: React.ReactNode; label: string }
> = {
  Critical: {
    barClass: 'bg-dpy-oxide',
    badge: 'oxide',
    icon: <FiAlertTriangle className="w-3 h-3" />,
    label: 'Critical',
  },
  High: {
    barClass: 'bg-dpy-oxide/75',
    badge: 'orange',
    icon: <FiArrowUpRight className="w-3 h-3" />,
    label: 'High',
  },
  Medium: {
    barClass: 'bg-dpy-cobalt',
    badge: 'cobalt',
    icon: <FiInfo className="w-3 h-3" />,
    label: 'Medium',
  },
  Low: {
    barClass: 'bg-dpy-primary',
    badge: 'slate',
    icon: <FiMinus className="w-3 h-3" />,
    label: 'Low',
  },
};

export const Top10BarChart: React.FC<Top10BarChartProps> = ({
  vulnerabilities,
  onSelectCve,
}) => {
  const top10 = [...vulnerabilities]
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 10);

  return (
    <section className="rounded-[6px] border border-dpy-border bg-dpy-surface p-4 sm:p-5 dpy-panel-shadow h-full flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between pb-3.5 border-b border-dpy-border mb-4 gap-2">
        <div>
          <h2 className="font-display text-sm sm:text-[15px] font-bold tracking-[-0.02em] text-dpy-text">
            Top 10 priority vulnerabilities
          </h2>
          <p className="text-xs text-dpy-muted mt-0.5">
            Ranked by KEV status, exposure, criticality, and CVSS
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge color="oxide" size="xs" icon={<FiAlertTriangle className="w-2.5 h-2.5" />}>
            Crit
          </Badge>
          <Badge color="orange" size="xs" icon={<FiArrowUpRight className="w-2.5 h-2.5" />}>
            High
          </Badge>
          <Badge color="cobalt" size="xs" icon={<FiInfo className="w-2.5 h-2.5" />}>
            Med
          </Badge>
        </div>
      </div>

      <div className="space-y-1.5 flex-1">
        {top10.map((v, idx) => {
          const widthPercent = Math.max(8, Math.min(100, v.risk_score * 100));
          const meta = BAND_META[v.risk_band] || BAND_META.Medium;

          return (
            <button
              key={v.cve_id}
              type="button"
              onClick={() => onSelectCve?.(v.cve_id)}
              aria-label={`Rank ${idx + 1}: ${v.cve_id}, ${meta.label} priority score ${v.risk_score.toFixed(3)}, CVSS ${v.cvss_score.toFixed(1)}${v.in_kev ? ', in CISA KEV' : ''}`}
              className="w-full text-left group cursor-pointer px-2.5 py-2 rounded-[4px] border border-dpy-border-subtle bg-dpy-subtle hover:bg-dpy-raised hover:border-dpy-border transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] font-medium text-dpy-muted tabular-nums shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="font-mono font-semibold text-dpy-text group-hover:text-dpy-primary-text transition-colors truncate">
                    {v.cve_id}
                  </span>
                  <Badge color={meta.badge} size="xs" icon={meta.icon}>
                    {v.in_kev ? 'KEV' : meta.label}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                  <span className="font-semibold text-xs text-dpy-text">
                    {v.risk_score.toFixed(3)}
                  </span>
                  <span className="text-[11px] text-dpy-muted hidden sm:inline">
                    CVSS {v.cvss_score.toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-200 ${meta.barClass}`}
                  style={{ width: `${widthPercent}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface DisplacementHistogramProps {
  histogram?: { bin: string; count: number }[];
  bins?: { bin_label?: string; count: number; bin_start?: number; is_positive?: boolean }[];
  totalCves?: number;
}

export const DisplacementHistogram: React.FC<DisplacementHistogramProps> = ({
  histogram,
  bins,
  totalCves,
}) => {
  const dataList =
    histogram?.map((h) => ({
      bin: h.bin,
      count: h.count,
      isPositive: !h.bin.startsWith('-') && h.bin !== '0',
      isZero: h.bin === '0',
    })) ||
    (bins
      ? bins.map((b) => {
          const label = b.bin_label || String(b.bin_start ?? '0');
          return {
            bin: label,
            count: b.count,
            isPositive: typeof b.is_positive === 'boolean' ? b.is_positive : !label.startsWith('-'),
            isZero: label === '0',
          };
        })
      : []);

  const computedTotal = totalCves ?? dataList.reduce((sum, d) => sum + d.count, 0);
  const maxCount = Math.max(...dataList.map((h) => h.count), 1);

  return (
    <div className="space-y-4">
      <div className="pb-3 border-b border-dpy-border">
        <h3 className="font-display text-sm font-bold text-dpy-text">
          Rank displacement distribution ({computedTotal.toLocaleString()} CVEs)
        </h3>
        <p className="text-xs text-dpy-muted mt-0.5">
          Position change between CVSS base rank and CRITIC priority rank ({dataList.length} bins)
        </p>
      </div>

      <div
        role="list"
        aria-label="Rank displacement histogram bars"
        className="h-52 flex items-end justify-between gap-1.5 sm:gap-2.5 pt-10 px-1"
      >
        {dataList.map((item, idx) => {
          const heightPercent = Math.max(5, (item.count / maxCount) * 100);
          const barClass = item.isZero
            ? 'bg-dpy-cobalt border-t-2 border-t-dpy-paper'
            : item.isPositive
            ? 'bg-dpy-oxide border-t-2 border-t-dpy-text'
            : 'bg-dpy-cobalt/80 border-t-2 border-t-dpy-border';
          const directionLabel = item.isZero
            ? 'Unchanged'
            : item.isPositive
            ? 'Moved up (KEV or exposed)'
            : 'Moved down (internal or non-KEV)';

          return (
            <div
              key={idx}
              role="listitem"
              tabIndex={0}
              aria-label={`Bin ${item.bin}: ${item.count.toLocaleString()} CVEs, ${directionLabel}`}
              className="flex-1 min-w-0 flex flex-col items-center group relative h-full justify-end rounded-[2px] cursor-default"
            >
              {/* Tooltip on Hover or Keyboard Focus */}
              <div className="opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity duration-150 absolute -top-8 px-2 py-1 rounded-[4px] border border-dpy-console-border bg-dpy-console text-dpy-console-text text-[11px] font-mono tabular-nums whitespace-nowrap pointer-events-none z-10">
                {item.count.toLocaleString()} ({item.bin})
              </div>

              <div
                className={`w-full rounded-t-[2px] transition-opacity duration-150 group-hover:opacity-85 ${barClass}`}
                style={{
                  height: `${heightPercent}%`,
                  backgroundImage: item.isPositive
                    ? undefined
                    : 'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(255,255,255,0.12) 4px, rgba(255,255,255,0.12) 6px)',
                }}
              />

              <span className="text-[10px] font-mono text-dpy-muted mt-2 truncate w-full text-center tabular-nums">
                {item.bin}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-dpy-muted pt-3.5 border-t border-dpy-border">
        <span className="inline-flex items-center gap-1.5">
          <FiArrowDownRight className="w-3.5 h-3.5 text-dpy-cobalt" aria-hidden="true" />
          <span
            className="w-2.5 h-2.5 rounded-[2px] bg-dpy-cobalt/80 inline-block border border-dpy-border"
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(255,255,255,0.22) 2px, rgba(255,255,255,0.22) 3px)',
            }}
            aria-hidden="true"
          />
          <span>Moved down (hatched, &minus;)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <FiArrowUpRight className="w-3.5 h-3.5 text-dpy-oxide" aria-hidden="true" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-dpy-oxide inline-block" aria-hidden="true" />
          <span>Moved up (solid, +)</span>
        </span>
      </div>
    </div>
  );
};

interface KendallTauGaugeProps {
  tau?: number;
  value?: number;
}

export const KendallTauGauge: React.FC<KendallTauGaugeProps> = ({ tau, value }) => {
  const currentTau = tau ?? value ?? 0;
  const discordantPct = (((1 - currentTau) / 2) * 100).toFixed(1);
  const clamped = Math.min(1, Math.max(0, currentTau));
  const arcLen = 251.2;

  return (
    <div className="flex flex-col justify-between h-full space-y-4">
      <div className="pb-3 border-b border-dpy-border">
        <h3 className="font-display text-sm font-bold text-dpy-text">
          Kendall&rsquo;s Tau (&tau;) concordance
        </h3>
        <p className="text-xs text-dpy-muted mt-0.5">
          Rank agreement against CVSS baseline ordering
        </p>
      </div>

      <div className="flex flex-col items-center justify-center my-2">
        <div className="relative w-52 h-28 overflow-hidden">
          <svg
            viewBox="0 0 200 104"
            className="w-full h-full"
            role="img"
            aria-label={`Kendall's Tau correlation gauge showing ${currentTau.toFixed(4)} out of 1.0`}
          >
            <title>Kendall&apos;s Tau correlation: {currentTau.toFixed(4)}</title>
            <path
              d="M 20 98 A 80 80 0 0 1 180 98"
              fill="none"
              stroke="var(--dpy-border-subtle)"
              strokeWidth="16"
            />
            <path
              d="M 20 98 A 80 80 0 0 1 180 98"
              fill="none"
              stroke="var(--dpy-cobalt)"
              strokeWidth="16"
              strokeLinecap="butt"
              strokeDasharray={arcLen}
              strokeDashoffset={arcLen - arcLen * clamped}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 font-mono tabular-nums">
            <span className="text-2xl sm:text-3xl font-bold text-dpy-text leading-none">
              {currentTau.toFixed(4)}
            </span>
          </div>
        </div>

        <div className="w-52 flex justify-between text-[10px] font-mono text-dpy-muted mt-2 tabular-nums">
          <span>0.0 Indep.</span>
          <span>0.5 Mod.</span>
          <span>1.0 Identical</span>
        </div>
      </div>

      <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-subtle text-xs space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-dpy-muted font-medium">Reordered CVE pairs</span>
          <span className="font-mono font-semibold text-dpy-text tabular-nums">
            ~{discordantPct}% discordant
          </span>
        </div>
        <p className="text-[11px] text-dpy-muted leading-relaxed">
          &tau; = {currentTau.toFixed(4)} indicates roughly {discordantPct}% of vulnerability pairs swap order when KEV and host factors are applied.
        </p>
      </div>
    </div>
  );
};
