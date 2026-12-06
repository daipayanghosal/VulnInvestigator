import React from 'react';
import { RiskBand, Vulnerability } from '../types';
import { Badge } from './common/Badge';

interface Top10BarChartProps {
  vulnerabilities: Vulnerability[];
  onSelectCve?: (cveId: string) => void;
}

export const Top10BarChart: React.FC<Top10BarChartProps> = ({
  vulnerabilities,
  onSelectCve,
}) => {
  const top10 = [...vulnerabilities]
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 10);

  const bandColors: Record<RiskBand, string> = {
    Critical: '#F43F5E', // Rose 500
    High: '#F59E0B',     // Amber 500
    Medium: '#EAB308',   // Yellow 500
    Low: '#10B981',      // Emerald 500
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800 mb-4 gap-2">
        <div>
          <h4 className="text-xs sm:text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Top 10 priority vulnerabilities
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Scored by CVSS, CISA KEV status, host criticality, and exposure
          </p>
        </div>
        <div className="flex items-center space-x-1.5 text-xs">
          <Badge color="rose" size="xs">Critical</Badge>
          <Badge color="amber" size="xs">High</Badge>
          <Badge color="yellow" size="xs">Medium</Badge>
          <Badge color="emerald" size="xs">Low</Badge>
        </div>
      </div>

      {/* SVG Bar Chart */}
      <div className="space-y-2.5">
        {top10.map((v, idx) => {
          const widthPercent = Math.max(8, Math.min(100, v.risk_score * 100));
          const color = bandColors[v.risk_band] || '#6366F1';

          return (
            <div
              key={v.cve_id}
              onClick={() => onSelectCve?.(v.cve_id)}
              className="group cursor-pointer p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="flex items-center justify-between text-xs mb-2">
                <div className="flex items-center space-x-2">
                  <span className="font-mono text-[11px] font-semibold text-slate-400">
                    #{idx + 1}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {v.cve_id}
                  </span>
                  {v.in_kev && (
                    <Badge color="rose" size="xs">
                      KEV
                    </Badge>
                  )}
                  <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
                    [{v.matched_asset_id}]
                  </span>
                </div>
                <div className="flex items-center space-x-2 font-mono">
                  <span className="font-semibold text-xs text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {v.risk_score.toFixed(3)}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    CVSS {v.cvss_score.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Progress Bar Track */}
              <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${widthPercent}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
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
    histogram ||
    (bins ? bins.map((b) => ({ bin: b.bin_label || String(b.bin_start || '0'), count: b.count })) : []);
  const computedTotal = totalCves ?? dataList.reduce((sum, d) => sum + d.count, 0);

  const maxCount = Math.max(...dataList.map((h) => h.count), 1);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs">
      <div className="pb-3.5 border-b border-slate-100 dark:border-slate-800 mb-4">
        <h4 className="text-xs sm:text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Rank displacement distribution ({computedTotal.toLocaleString()} CVEs)
        </h4>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Position change between CVSS base rank and priority rank
        </p>
      </div>

      {/* SVG Bar Chart */}
      <div className="h-44 flex items-end justify-between gap-1.5 sm:gap-3 pt-6 px-1">
        {dataList.map((item, idx) => {
          const heightPercent = Math.max(6, (item.count / maxCount) * 100);
          const isNegative = item.bin.startsWith('-');
          const isZero = item.bin === '0';
          const barColor = isZero
            ? '#818CF8' // Indigo 400
            : isNegative
            ? '#10B981' // Emerald 500
            : '#F43F5E'; // Rose 500

          return (
            <div key={idx} className="flex-1 flex flex-col items-center group relative h-full justify-end">
              {/* Tooltip on Hover */}
              <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-mono whitespace-nowrap pointer-events-none z-10 shadow-xs">
                {item.count.toLocaleString()} CVEs ({item.bin})
              </div>

              {/* Bar */}
              <div
                className="w-full rounded-t-sm transition-all duration-300 group-hover:brightness-110"
                style={{
                  height: `${heightPercent}%`,
                  backgroundColor: barColor,
                }}
              />

              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-2 truncate w-full text-center">
                {item.bin}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800">
        <span className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
          <span>Moved down (internal or non-KEV)</span>
        </span>
        <span className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />
          <span>Unchanged</span>
        </span>
        <span className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
          <span>Moved up (KEV or exposed)</span>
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
  const angle = Math.min(180, Math.max(0, currentTau * 180));

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
      <div className="pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
        <h4 className="text-xs sm:text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Kendall&rsquo;s Tau (&tau;) rank correlation
        </h4>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Measures rank agreement against CVSS base order
        </p>
      </div>

      <div className="flex flex-col items-center justify-center my-2">
        {/* Semi-Circle Gauge SVG */}
        <div className="relative w-48 h-24 overflow-hidden">
          <svg viewBox="0 0 200 100" className="w-full h-full">
            {/* Background Arch */}
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="currentColor"
              className="text-slate-100 dark:text-slate-800"
              strokeWidth="16"
            />
            {/* Active Colored Arch */}
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="#6366F1"
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray="251.2"
              strokeDashoffset={251.2 - (251.2 * (angle / 180))}
              className="transition-all duration-1000 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 font-mono">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              {currentTau.toFixed(4)}
            </span>
          </div>
        </div>

        <div className="w-48 flex justify-between text-[10px] font-mono text-slate-400 font-medium mt-1">
          <span>0.0 (Independent)</span>
          <span>0.5 (Moderate)</span>
          <span>1.0 (Identical)</span>
        </div>
      </div>

      {/* // TODO: add real metric for statistical p-value if permutation significance test is exported */}
      <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs space-y-1 mt-2">
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Reordered CVE pairs</span>
          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
            ~{discordantPct}% discordant
          </span>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          &tau; = {currentTau.toFixed(4)} indicates roughly {discordantPct}% of vulnerability pairs swap order when exploit and host factors are applied.
        </p>
      </div>
    </div>
  );
};
