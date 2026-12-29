import React from 'react';
import {
  FiAlertTriangle,
  FiArrowRight,
  FiCheckCircle,
  FiDatabase,
  FiLayers,
  FiMinus,
  FiSearch,
} from 'react-icons/fi';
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

const capitalize = (val: string) =>
  val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : '';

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
      {/* Editorial Hero Header */}
      <div className="pb-5 border-b border-dpy-border flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="dpy-meta-eyebrow text-dpy-primary-text">
              Overview / Portfolio
            </span>
            <span className="hidden sm:inline text-dpy-border" aria-hidden="true">/</span>
            <span className="font-mono text-[11px] text-dpy-muted tabular-nums">
              CRITIC weights: 0.2571 &middot; 0.3668 &middot; 0.1855 &middot; 0.1906
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] text-dpy-text leading-[1.06]">
            Vulnerability overview
          </h1>
          <p className="text-sm text-dpy-muted leading-relaxed max-w-xl">
            Rank software vulnerabilities using CISA KEV exploit activity, network exposure, asset criticality, and NVD CVSS severity.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <Button
            variant="secondary"
            size="md"
            onClick={onNavigateToInvestigation}
          >
            Investigate CVE
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={<FiSearch className="w-3.5 h-3.5" />}
            onClick={onNavigateToRankings}
          >
            View all rankings
          </Button>
        </div>
      </div>

      {/* 4 Primary KPI Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile
          label="Total vulnerabilities"
          value={totalCves.toLocaleString()}
          sublabel="Cataloged from NVD and KEV feeds"
          accent="cobalt"
          badge={<Badge variant="cobalt" size="xs" icon={<FiDatabase className="w-2.5 h-2.5" />}>NVD</Badge>}
        />

        <KpiTile
          label="Active exploits"
          value={inKevCount.toLocaleString()}
          sublabel="Confirmed in CISA KEV catalog"
          accent="oxide"
          badge={
            <Badge variant="oxide" size="xs" icon={<FiAlertTriangle className="w-2.5 h-2.5" />}>
              KEV
            </Badge>
          }
        />

        <KpiTile
          label="Critical priority"
          value={criticalCount.toLocaleString()}
          sublabel="Priority score >= 0.800"
          accent="oxide"
          badge={<Badge variant="orange" size="xs">Tier 1</Badge>}
        />

        <KpiTile
          label="Scored with CVSS"
          value={hasCvssCount.toLocaleString()}
          sublabel={`${cvssCoveragePct}% base score coverage`}
          accent="signal"
          badge={
            <Badge variant="signal" size="xs" icon={<FiCheckCircle className="w-2.5 h-2.5" />}>
              Scored
            </Badge>
          }
        />
      </div>

      {/* Main Split Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Top 5 Priority Queue Table + Risk Band Summary */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <Panel
            title="Top priority vulnerabilities"
            subtitle="Ordered by exploit activity, exposure, asset criticality, and CVSS"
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
                  <tr className="border-b border-dpy-border text-[11px] font-mono font-medium text-dpy-muted bg-dpy-subtle">
                    <th scope="col" className="py-2.5 px-4 font-medium">Rank</th>
                    <th scope="col" className="py-2.5 px-4 font-medium">Vulnerability</th>
                    <th scope="col" className="py-2.5 px-4 font-medium">CVSS</th>
                    <th scope="col" className="py-2.5 px-4 font-medium">KEV</th>
                    <th scope="col" className="py-2.5 px-4 font-medium">Priority</th>
                    <th scope="col" className="py-2.5 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dpy-border-subtle font-mono tabular-nums">
                  {top5.map((v, i) => (
                    <tr
                      key={v.cve_id}
                      className="hover:bg-dpy-raised transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-dpy-muted">
                        #{i + 1}
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <div className="font-mono font-semibold text-dpy-text">
                          {v.cve_id}
                        </div>
                        <div className="text-[11px] text-dpy-muted line-clamp-1 max-w-[240px] sm:max-w-xs mt-0.5">
                          {v.description}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-dpy-text">{v.cvss_score.toFixed(1)}</span>
                        <span className="text-[10px] text-dpy-muted ml-1 font-sans">
                          {capitalize(v.cvss_severity)}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {v.in_kev ? (
                          <Badge
                            variant="oxide"
                            size="xs"
                            icon={<FiAlertTriangle className="w-2.5 h-2.5" />}
                          >
                            Active
                          </Badge>
                        ) : (
                          <Badge
                            variant="slate"
                            size="xs"
                            icon={<FiMinus className="w-2.5 h-2.5" />}
                          >
                            No
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-dpy-text">
                          {v.risk_score.toFixed(3)}
                        </div>
                        <span className="text-[10px] text-dpy-muted font-sans">
                          {v.risk_band}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-sans whitespace-nowrap">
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

          {/* Compact Portfolio Band Breakdown to balance split workbench */}
          <Panel
            title="Portfolio risk band breakdown"
            subtitle="Distribution of cataloged CVEs across CRITIC priority tiers"
            className="flex-1 flex flex-col justify-between"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              {(['Critical', 'High', 'Medium', 'Low'] as const).map((band) => {
                const count = vulnerabilities.filter((v) => v.risk_band === band).length;
                const pct = totalCves > 0 ? (count / totalCves) * 100 : 0;
                const barCls =
                  band === 'Critical'
                    ? 'bg-dpy-oxide'
                    : band === 'High'
                    ? 'bg-dpy-oxide/70'
                    : band === 'Medium'
                    ? 'bg-dpy-cobalt'
                    : 'bg-dpy-primary';
                return (
                  <div
                    key={band}
                    className="p-3 rounded-[4px] border border-dpy-border bg-dpy-subtle space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-sans font-medium text-dpy-text">{band}</span>
                      <span className="text-dpy-muted">{pct.toFixed(1)}%</span>
                    </div>
                    <div className="text-lg font-semibold text-dpy-text leading-none">
                      {count.toLocaleString()}
                    </div>
                    <div className="w-full h-1.5 rounded-[2px] bg-dpy-bg border border-dpy-border-subtle overflow-hidden">
                      <div className={`h-full ${barCls}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        {/* Top 10 Bar Chart */}
        <div className="lg:col-span-5">
          <Top10BarChart vulnerabilities={vulnerabilities} onSelectCve={onSelectCve} />
        </div>
      </div>

      {/* Collapsible Methodology Guide */}
      <OverviewExecutiveGuide />
    </div>
  );
};

export default OverviewPage;
