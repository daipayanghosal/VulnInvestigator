import React, { useMemo, useState } from 'react';
import {
  FiArrowDownRight,
  FiArrowUpRight,
  FiBarChart2,
  FiCheckCircle,
  FiPlus,
  FiSearch,
  FiSliders,
} from 'react-icons/fi';
import { Badge, BadgeColor } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Panel } from '../components/common/Panel';
import { ExecutiveGuide } from '../components/ExecutiveGuide';
import { RiskBand, Vulnerability } from '../types';

interface RankingsPageProps {
  vulnerabilities: Vulnerability[];
  onSelectCve: (cveId: string) => void;
  onOpenCustomCveModal: () => void;
}

export const RankingsPage: React.FC<RankingsPageProps> = ({
  vulnerabilities,
  onSelectCve,
  onOpenCustomCveModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBand, setSelectedBand] = useState<string>('All');
  const [kevFilter, setKevFilter] = useState<'all' | 'in_kev' | 'not_in_kev'>('all');

  const filteredVulns = useMemo(() => {
    return vulnerabilities.filter((v) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCve = v.cve_id.toLowerCase().includes(q);
        const matchDesc = v.description.toLowerCase().includes(q);
        const matchAsset = (v.matched_asset_id || '').toLowerCase().includes(q);
        if (!matchCve && !matchDesc && !matchAsset) return false;
      }
      if (selectedBand !== 'All' && v.risk_band !== selectedBand) return false;
      if (kevFilter === 'in_kev' && !v.in_kev) return false;
      if (kevFilter === 'not_in_kev' && v.in_kev) return false;
      return true;
    });
  }, [vulnerabilities, searchQuery, selectedBand, kevFilter]);

  // Top 20 for CVSS Baseline
  const cvssTop20 = useMemo(() => {
    return [...filteredVulns]
      .sort((a, b) => b.cvss_score - a.cvss_score)
      .slice(0, 20);
  }, [filteredVulns]);

  // Top 20 for Contextual Risk
  const contextualTop20 = useMemo(() => {
    return [...filteredVulns]
      .sort((a, b) => b.risk_score - a.risk_score)
      .slice(0, 20);
  }, [filteredVulns]);

  // Top 20 by absolute displacement
  const topDisplacements = useMemo(() => {
    return [...filteredVulns]
      .sort((a, b) => Math.abs(b.rank_displacement) - Math.abs(a.rank_displacement))
      .slice(0, 20);
  }, [filteredVulns]);

  const bandBadges: Record<RiskBand, { color: BadgeColor; label: string }> = {
    Critical: { color: 'rose', label: 'Critical' },
    High: { color: 'amber', label: 'High' },
    Medium: { color: 'yellow', label: 'Medium' },
    Low: { color: 'emerald', label: 'Low' },
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Page Title & Ingest Button */}
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 flex-wrap gap-y-1 mb-1.5">
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 tracking-wide uppercase">
              Priority Matrix
            </span>
            <span className="text-slate-300 dark:text-slate-700">&bull;</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">CVSS vs Real-World Risk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Vulnerability Priority Rankings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Compare static lab severity (CVSS) against dynamic real-world exposure. See which flaws escalate due to active in-the-wild exploitation and which drop safely behind internal isolation.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={<FiPlus className="w-4 h-4" />}
          onClick={onOpenCustomCveModal}
        >
          Add / Look Up CVE
        </Button>
      </div>

      {/* Non-Technical Guide */}
      <ExecutiveGuide title="Quick Guide: Interpreting the Priority Shift">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm leading-relaxed">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                Baseline (Raw CVSS):
              </span>
              <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                Vendor severity evaluated in lab isolation. Over half of all public CVEs are tagged High or Critical regardless of whether any exploit exists, causing widespread alert fatigue.
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block mb-1">
                Re-Ranked (Real Risk):
              </span>
              <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                Operational triage incorporating CISA KEV exploitation records, internet-facing exposure, and asset business criticality to ensure remediation targets active threats first.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
            <div className="p-3 rounded-lg border border-rose-200/80 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20">
              <div className="font-semibold flex items-center space-x-1.5 mb-1 text-rose-700 dark:text-rose-400">
                <FiArrowUpRight className="w-4 h-4" />
                <span>Escalated (+ Shifts): Active Threats</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Flaws with moderate CVSS (e.g. 5.5) actively weaponized in the wild against public edge gateways shoot directly to urgent remediation priority.
              </p>
            </div>

            <div className="p-3 rounded-lg border border-emerald-200/80 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20">
              <div className="font-semibold flex items-center space-x-1.5 mb-1 text-emerald-700 dark:text-emerald-400">
                <FiArrowDownRight className="w-4 h-4" />
                <span>Deprioritized (&minus; Shifts): Isolated Assets</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Severe CVSS 9.8 bugs residing on offline internal hosts with zero weaponization records drop down, preventing wasted engineering hours.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>

      {/* Filter & Search Ribbon */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-3 sm:p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <FiSearch className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search CVE ID (e.g. CVE-2024-3094), asset ID, or keyword..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
          />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {/* Risk Band Select */}
          <div className="flex items-center space-x-1.5">
            <span className="font-medium text-slate-500 dark:text-slate-400">Band:</span>
            <select
              value={selectedBand}
              onChange={(e) => setSelectedBand(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
            >
              <option value="All">All Bands</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          {/* KEV Filter Segmented Buttons */}
          <div className="flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 gap-0.5">
            <button
              type="button"
              onClick={() => setKevFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                kevFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setKevFilter('in_kev')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                kevFilter === 'in_kev'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              In KEV Only
            </button>
            <button
              type="button"
              onClick={() => setKevFilter('not_in_kev')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                kevFilter === 'not_in_kev'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Not in KEV
            </button>
          </div>
        </div>
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400 px-1">
        Showing <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredVulns.length.toLocaleString()}</strong> of {vulnerabilities.length.toLocaleString()} vulnerabilities matching active criteria.
      </div>

      {/* Side-by-Side Dual Table View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Table: CVSS Baseline Ranking */}
        <Panel
          title="Raw CVSS Baseline (Lab Theory)"
          subtitle="Vendor severity calculated in sterile laboratory isolation"
          icon={<FiBarChart2 className="w-4 h-4 text-slate-500" />}
          accent="slate"
          badge={<Badge color="slate" size="xs">Top 20 CVSS</Badge>}
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-3.5">Rank</th>
                  <th className="py-2.5 px-3.5">CVE Identifier</th>
                  <th className="py-2.5 px-3.5">CVSS Base</th>
                  <th className="py-2.5 px-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                {cvssTop20.map((v, i) => (
                  <tr
                    key={v.cve_id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-2.5 px-3.5 font-medium text-slate-400">
                      <span className="tabular-nums">#{i + 1}</span>
                    </td>
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900 dark:text-slate-100">
                      {v.cve_id}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {v.cvss_score.toFixed(1)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1.5 font-sans">
                        ({v.cvss_severity})
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onSelectCve(v.cve_id)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        {/* Right Table: Contextual Risk Ranking */}
        <Panel
          title="Real Risk Priority (In Production)"
          subtitle="Multi-factor score: CVSS + CISA KEV + Server Value + Exposure"
          icon={<FiCheckCircle className="w-4 h-4 text-indigo-500" />}
          accent="indigo"
          badge={<Badge color="indigo" size="xs">Top 20 Operational</Badge>}
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-3.5">Rank</th>
                  <th className="py-2.5 px-3.5">CVE Identifier</th>
                  <th className="py-2.5 px-3.5">Score</th>
                  <th className="py-2.5 px-3.5">Band</th>
                  <th className="py-2.5 px-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                {contextualTop20.map((v, i) => (
                  <tr
                    key={v.cve_id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-2.5 px-3.5 font-medium text-slate-400">
                      <span className="tabular-nums">#{i + 1}</span>
                    </td>
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900 dark:text-slate-100">
                      <div className="flex items-center space-x-1.5">
                        <span>{v.cve_id}</span>
                        {v.in_kev && (
                          <Badge color="rose" size="xs">
                            KEV
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {v.risk_score.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-3.5 font-sans">
                      <Badge color={bandBadges[v.risk_band].color} size="xs">
                        {bandBadges[v.risk_band].label}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onSelectCve(v.cve_id)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
                      >
                        Investigate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Top 20 Displacements Matrix Table */}
      <Panel
        title="Key Priority Shifts (Displacement vs CVSS)"
        subtitle="Vulnerabilities exhibiting maximum divergence from standard CVSS baseline"
        icon={<FiSliders className="w-4 h-4 text-slate-500" />}
        accent="slate"
        badge={<Badge color="slate" size="xs">{`N = ${vulnerabilities.length.toLocaleString()} CVEs`}</Badge>}
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3.5">CVE Identifier</th>
                <th className="py-2.5 px-3.5">CVSS (Rank)</th>
                <th className="py-2.5 px-3.5">Real Risk (Rank)</th>
                <th className="py-2.5 px-3.5">Shift</th>
                <th className="py-2.5 px-3.5">Operational Driver</th>
                <th className="py-2.5 px-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
              {topDisplacements.map((v) => {
                const isEsc = v.rank_displacement > 0;
                const isDeesc = v.rank_displacement < 0;
                return (
                  <tr
                    key={v.cve_id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900 dark:text-slate-100">
                      {v.cve_id}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {v.cvss_score.toFixed(1)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1 tabular-nums">
                        (#{v.rank_cvss})
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        {v.risk_score.toFixed(3)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1 tabular-nums">
                        (#{v.rank_contextual})
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span
                        className={`inline-flex items-center space-x-1 font-medium px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
                          isEsc
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40'
                            : isDeesc
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {isEsc ? (
                          <FiArrowUpRight className="w-3 h-3" />
                        ) : isDeesc ? (
                          <FiArrowDownRight className="w-3 h-3" />
                        ) : null}
                        <span>
                          {v.rank_displacement > 0 ? `+${v.rank_displacement}` : v.rank_displacement} spots
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-xs text-slate-600 dark:text-slate-400 font-sans max-w-sm truncate">
                      {isEsc
                        ? `Urgent: Actively exploited in the wild on ${v.matched_asset_id}.`
                        : isDeesc
                        ? `Deprioritized: Internal asset with no weaponized exploits.`
                        : 'Identical standing.'}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onSelectCve(v.cve_id)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
                      >
                        Investigate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};
