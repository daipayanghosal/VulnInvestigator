import React from 'react';
import {
  FiAlertTriangle,
  FiArrowRight,
  FiCheckCircle,
  FiDatabase,
  FiLayers,
  FiSearch,
} from 'react-icons/fi';
import { RiFireLine } from 'react-icons/ri';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { KpiTile } from '../components/common/KpiTile';
import { Panel } from '../components/common/Panel';
import { Top10BarChart } from '../components/Charts';
import { OverviewExecutiveGuide } from '../components/ExecutiveGuide';
import { Vulnerability } from '../types';

interface OverviewPageProps {
  vulnerabilities: Vulnerability[];
  onSelectCve: (cveId: string) => void;
  onNavigateToRankings: () => void;
  onNavigateToInvestigation: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  vulnerabilities,
  onSelectCve,
  onNavigateToRankings,
  onNavigateToInvestigation,
}) => {
  const totalCves = vulnerabilities.length;
  const inKevCount = vulnerabilities.filter((v) => v.in_kev).length;
  const criticalCount = vulnerabilities.filter((v) => v.risk_band === 'Critical').length;
  const hasCvssCount = vulnerabilities.filter((v) => v.cvss_score > 0).length;
  const cvssCoveragePct = totalCves > 0 ? ((hasCvssCount / totalCves) * 100).toFixed(1) : '0.0';

  const top5 = [...vulnerabilities]
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              Threat Intelligence
            </span>
            <span className="text-xs text-slate-400 dark:text-slate-500">Live operational status</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Threat Landscape Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Multi-factor vulnerability prioritization synthesizing live CISA KEV weaponization, corporate network exposure, and asset criticality.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={onNavigateToInvestigation}
          >
            Investigate a Bug
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<FiSearch className="w-3.5 h-3.5" />}
            onClick={onNavigateToRankings}
          >
            View All Rankings
          </Button>
        </div>
      </div>

      {/* Non-Technical Executive Guide */}
      <OverviewExecutiveGuide />

      {/* 4 Primary KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile
          label="Cataloged Vulnerabilities"
          value={totalCves.toLocaleString()}
          sublabel="NIST NVD corpus ingested"
          icon={<FiDatabase className="w-4 h-4" />}
          badge={<Badge variant="cyan" size="xs">NVD</Badge>}
        />

        <KpiTile
          label="Actively Exploited"
          value={inKevCount.toLocaleString()}
          sublabel="Confirmed in CISA KEV catalog"
          icon={<RiFireLine className="w-4 h-4 text-rose-500" />}
          badge={<Badge variant="pink" size="xs">Active</Badge>}
        />

        <KpiTile
          label="Critical Triage Required"
          value={criticalCount.toLocaleString()}
          sublabel="Score ≥ 0.80 immediate action"
          icon={<FiAlertTriangle className="w-4 h-4 text-amber-500" />}
          badge={<Badge variant="orange" size="xs">Tier 1</Badge>}
        />

        <KpiTile
          label="Evaluated with CVSS"
          value={hasCvssCount.toLocaleString()}
          sublabel={`${cvssCoveragePct}% baseline coverage`}
          icon={<FiCheckCircle className="w-4 h-4 text-emerald-500" />}
          badge={<Badge variant="lime" size="xs">Scored</Badge>}
        />
      </div>

      {/* Main Split Workbench: Top Priority Queue Table & Top 10 Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Top 5 Highest Priority Table (7 Cols) */}
        <div className="lg:col-span-7">
          <Panel
            title="Highest Priority Vulnerabilities"
            subtitle="Prioritized by real-world danger: active attacks, public exposure, and server value"
            icon={<FiLayers className="w-4 h-4" />}
            actions={
              <Button
                variant="ghost"
                size="xs"
                onClick={onNavigateToRankings}
                iconRight={<FiArrowRight className="w-3 h-3" />}
              >
                View all {totalCves.toLocaleString()}
              </Button>
            }
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/20">
                    <th className="py-3 px-4 font-medium">Rank</th>
                    <th className="py-3 px-4 font-medium">Vulnerability</th>
                    <th className="py-3 px-4 font-medium">Raw CVSS</th>
                    <th className="py-3 px-4 font-medium">In KEV?</th>
                    <th className="py-3 px-4 font-medium">Real Risk</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono tabular-nums">
                  {top5.map((v, i) => (
                    <tr
                      key={v.cve_id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-slate-400">
                        #{i + 1}
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {v.cve_id}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px] sm:max-w-xs font-sans mt-0.5">
                          {v.description}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{v.cvss_score.toFixed(1)}</span>
                        <span className="text-[10px] text-slate-400 ml-1">({v.cvss_severity})</span>
                      </td>
                      <td className="py-3 px-4">
                        {v.in_kev ? (
                          <Badge variant="pink" size="xs" dot>
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="zinc" size="xs">
                            No
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {v.risk_score.toFixed(3)}
                        </div>
                        <span className="text-[10px] text-slate-400 font-sans">
                          {v.risk_band}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-sans">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => onSelectCve(v.cve_id)}
                        >
                          Investigate
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Right: Top 10 Contextual Bar Chart (5 Cols) */}
        <div className="lg:col-span-5">
          <Top10BarChart vulnerabilities={vulnerabilities} onSelectCve={onSelectCve} />
        </div>
      </div>
    </div>
  );
};

export default OverviewPage;
