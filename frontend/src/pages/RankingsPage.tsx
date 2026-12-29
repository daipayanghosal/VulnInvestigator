import React, { useMemo, useState } from 'react';
import {
  FiAlertTriangle,
  FiArrowDownRight,
  FiArrowUpRight,
  FiBarChart2,
  FiCheckCircle,
  FiInfo,
  FiMinus,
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

const capitalize = (val: string) =>
  val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : '';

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

  const cvssTop20 = useMemo(() => {
    return [...filteredVulns]
      .sort((a, b) => b.cvss_score - a.cvss_score)
      .slice(0, 20);
  }, [filteredVulns]);

  const contextualTop20 = useMemo(() => {
    return [...filteredVulns]
      .sort((a, b) => b.risk_score - a.risk_score)
      .slice(0, 20);
  }, [filteredVulns]);

  const topDisplacements = useMemo(() => {
    return [...filteredVulns]
      .sort((a, b) => Math.abs(b.rank_displacement) - Math.abs(a.rank_displacement))
      .slice(0, 20);
  }, [filteredVulns]);

  const bandBadges: Record<RiskBand, { color: BadgeColor; label: string; icon: React.ReactNode }> = {
    Critical: { color: 'oxide', label: 'Critical', icon: <FiAlertTriangle className="w-2.5 h-2.5" /> },
    High: { color: 'orange', label: 'High', icon: <FiArrowUpRight className="w-2.5 h-2.5" /> },
    Medium: { color: 'cobalt', label: 'Medium', icon: <FiInfo className="w-2.5 h-2.5" /> },
    Low: { color: 'slate', label: 'Low', icon: <FiMinus className="w-2.5 h-2.5" /> },
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="pb-5 border-b border-dpy-border flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="dpy-meta-eyebrow text-dpy-primary-text">
              Rankings / Comparison
            </span>
            <span className="hidden sm:inline text-dpy-border" aria-hidden="true">/</span>
            <span className="font-mono text-[11px] text-dpy-muted">CVSS vs Priority</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-dpy-text">
            Vulnerability rankings
          </h1>
          <p className="text-sm text-dpy-muted max-w-3xl leading-relaxed">
            Compare NVD CVSS base scores with CRITIC asset-weighted priority rankings to see which flaws escalate due to active exploits and exposure.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={<FiPlus className="w-4 h-4" />}
          onClick={onOpenCustomCveModal}
        >
          Add CVE
        </Button>
      </div>

      {/* Filter & Search Ribbon */}
      <div className="rounded-[6px] border border-dpy-border bg-dpy-surface p-3 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <FiSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-dpy-muted" aria-hidden="true" />
          <label htmlFor="rankings-search-input" className="sr-only">
            Search vulnerabilities by CVE ID, asset, or keyword
          </label>
          <input
            id="rankings-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search CVE ID, asset, or keyword"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text placeholder:text-dpy-muted/70 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <label htmlFor="rankings-band-select" className="font-medium text-dpy-muted">
              Band:
            </label>
            <select
              id="rankings-band-select"
              value={selectedBand}
              onChange={(e) => setSelectedBand(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text cursor-pointer"
            >
              <option value="All">All bands</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div
            role="group"
            aria-label="Filter by CISA KEV status"
            className="flex items-center p-0.5 rounded-[6px] border border-dpy-border bg-dpy-subtle gap-0.5"
          >
            <button
              type="button"
              aria-pressed={kevFilter === 'all'}
              onClick={() => setKevFilter('all')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer ${
                kevFilter === 'all'
                  ? 'bg-dpy-raised text-dpy-text border border-dpy-border'
                  : 'text-dpy-muted hover:text-dpy-text border border-transparent'
              }`}
            >
              All
            </button>
            <button
              type="button"
              aria-pressed={kevFilter === 'in_kev'}
              onClick={() => setKevFilter('in_kev')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer ${
                kevFilter === 'in_kev'
                  ? 'bg-dpy-danger-tint text-dpy-danger-text border border-dpy-oxide'
                  : 'text-dpy-muted hover:text-dpy-text border border-transparent'
              }`}
            >
              In KEV
            </button>
            <button
              type="button"
              aria-pressed={kevFilter === 'not_in_kev'}
              onClick={() => setKevFilter('not_in_kev')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer ${
                kevFilter === 'not_in_kev'
                  ? 'bg-dpy-raised text-dpy-text border border-dpy-border'
                  : 'text-dpy-muted hover:text-dpy-text border border-transparent'
              }`}
            >
              Not in KEV
            </button>
          </div>
        </div>
      </div>

      <div className="font-mono text-xs text-dpy-muted tabular-nums px-0.5">
        Showing <strong className="text-dpy-text">{filteredVulns.length.toLocaleString()}</strong> of {vulnerabilities.length.toLocaleString()} vulnerabilities
      </div>

      {/* Dual Side-by-Side Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel
          title="CVSS baseline"
          subtitle="Sorted strictly by NVD CVSS base score"
          icon={<FiBarChart2 className="w-4 h-4 text-dpy-cobalt" />}
          badge={<Badge color="cobalt" size="xs">Top 20 CVSS</Badge>}
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-dpy-subtle border-b border-dpy-border text-[11px] font-mono font-medium text-dpy-muted">
                  <th scope="col" className="py-2.5 px-3.5 font-medium">Rank</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium">CVE ID</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium">CVSS</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dpy-border-subtle font-mono tabular-nums">
                {cvssTop20.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center font-sans text-xs text-dpy-muted">
                      No vulnerabilities match your current filters.
                    </td>
                  </tr>
                ) : (
                  cvssTop20.map((v, i) => (
                    <tr key={v.cve_id} className="hover:bg-dpy-raised transition-colors">
                      <td className="py-2.5 px-3.5 text-dpy-muted">#{i + 1}</td>
                      <td className="py-2.5 px-3.5 font-semibold text-dpy-text whitespace-nowrap">
                        {v.cve_id}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className="font-semibold text-dpy-text">{v.cvss_score.toFixed(1)}</span>
                        <span className="text-[11px] text-dpy-muted ml-1.5 font-sans">
                          {capitalize(v.cvss_severity)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-sans">
                        <Button variant="ghost" size="xs" onClick={() => onSelectCve(v.cve_id)}>
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Priority ranking"
          subtitle="Sorted by KEV status, exposure, criticality, and CVSS"
          icon={<FiCheckCircle className="w-4 h-4 text-dpy-primary-text" />}
          badge={<Badge color="signal" size="xs">Top 20 priority</Badge>}
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-dpy-subtle border-b border-dpy-border text-[11px] font-mono font-medium text-dpy-muted">
                  <th scope="col" className="py-2.5 px-3.5 font-medium">Rank</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium">CVE ID</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium">Score</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium">Band</th>
                  <th scope="col" className="py-2.5 px-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dpy-border-subtle font-mono tabular-nums">
                {contextualTop20.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center font-sans text-xs text-dpy-muted">
                      No vulnerabilities match your current filters.
                    </td>
                  </tr>
                ) : (
                  contextualTop20.map((v, i) => (
                    <tr key={v.cve_id} className="hover:bg-dpy-raised transition-colors">
                      <td className="py-2.5 px-3.5 text-dpy-muted">#{i + 1}</td>
                      <td className="py-2.5 px-3.5 font-semibold text-dpy-text whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{v.cve_id}</span>
                          {v.in_kev && (
                            <Badge color="oxide" size="xs" icon={<FiAlertTriangle className="w-2.5 h-2.5" />}>
                              KEV
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-dpy-primary-text">
                        {v.risk_score.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3.5 font-sans">
                        <Badge
                          color={bandBadges[v.risk_band].color}
                          size="xs"
                          icon={bandBadges[v.risk_band].icon}
                        >
                          {bandBadges[v.risk_band].label}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-sans">
                        <Button variant="secondary" size="xs" onClick={() => onSelectCve(v.cve_id)}>
                          Investigate
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Largest Rank Shifts */}
      <Panel
        title="Largest rank shifts"
        subtitle="Vulnerabilities with the largest position change from CVSS base order"
        icon={<FiSliders className="w-4 h-4" />}
        badge={<Badge color="slate" size="xs">{`${vulnerabilities.length.toLocaleString()} CVEs`}</Badge>}
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-dpy-subtle border-b border-dpy-border text-[11px] font-mono font-medium text-dpy-muted">
                <th scope="col" className="py-2.5 px-3.5 font-medium">CVE ID</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">CVSS (Rank)</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Priority (Rank)</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Shift</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium">Reason</th>
                <th scope="col" className="py-2.5 px-3.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dpy-border-subtle font-mono tabular-nums">
              {topDisplacements.map((v) => {
                const isEsc = v.rank_displacement > 0;
                const isDeesc = v.rank_displacement < 0;
                return (
                  <tr key={v.cve_id} className="hover:bg-dpy-raised transition-colors">
                    <td className="py-2.5 px-3.5 font-semibold text-dpy-text whitespace-nowrap">
                      {v.cve_id}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span className="font-semibold text-dpy-text">{v.cvss_score.toFixed(1)}</span>
                      <span className="text-[11px] text-dpy-muted ml-1">(#{v.rank_cvss})</span>
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span className="font-semibold text-dpy-primary-text">{v.risk_score.toFixed(3)}</span>
                      <span className="text-[11px] text-dpy-muted ml-1">(#{v.rank_contextual})</span>
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <Badge
                        color={isEsc ? 'oxide' : isDeesc ? 'cobalt' : 'slate'}
                        size="xs"
                        icon={
                          isEsc ? (
                            <FiArrowUpRight className="w-3 h-3" />
                          ) : isDeesc ? (
                            <FiArrowDownRight className="w-3 h-3" />
                          ) : (
                            <FiMinus className="w-3 h-3" />
                          )
                        }
                      >
                        {v.rank_displacement > 0 ? `+${v.rank_displacement}` : v.rank_displacement} spots
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3.5 text-xs text-dpy-muted font-sans max-w-sm truncate">
                      {isEsc
                        ? `In CISA KEV on ${v.matched_asset_id || 'unmapped host'}`
                        : isDeesc
                        ? 'Internal or unmapped asset with no KEV record'
                        : 'No rank change'}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-sans">
                      <Button variant="secondary" size="xs" onClick={() => onSelectCve(v.cve_id)}>
                        Investigate
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <ExecutiveGuide title="How ranking shifts work">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm leading-relaxed">
            <div className="p-3.5 rounded-[4px] bg-dpy-surface border border-dpy-border">
              <span className="font-display font-bold text-dpy-text block mb-1">
                CVSS baseline
              </span>
              <p className="text-dpy-muted text-xs leading-relaxed">
                Scores software flaws in isolation without exploit activity, host importance, or network reachability.
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] bg-dpy-surface border border-dpy-border">
              <span className="font-display font-bold text-dpy-text block mb-1">
                Priority score
              </span>
              <p className="text-dpy-muted text-xs leading-relaxed">
                Combines CVSS severity with CISA KEV status, network exposure, and asset criticality to order remediation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-[4px] border border-dpy-oxide bg-dpy-danger-tint">
              <div className="font-semibold flex items-center gap-1.5 mb-1 text-dpy-danger-text">
                <FiArrowUpRight className="w-4 h-4 text-dpy-oxide" aria-hidden="true" />
                <span>Moved up (+): active or exposed flaws</span>
              </div>
              <p className="text-[11px] text-dpy-text leading-relaxed">
                Moderate-CVSS bugs on public gateways with active exploits in CISA KEV move higher in the queue.
              </p>
            </div>

            <div className="p-3.5 rounded-[4px] border border-dpy-cobalt bg-dpy-info-tint">
              <div className="font-semibold flex items-center gap-1.5 mb-1 text-dpy-info-text">
                <FiArrowDownRight className="w-4 h-4 text-dpy-cobalt" aria-hidden="true" />
                <span>Moved down (&minus;): isolated hosts</span>
              </div>
              <p className="text-[11px] text-dpy-text leading-relaxed">
                High-CVSS bugs on internal or unmapped servers without known exploits drop below active internet-facing threats.
              </p>
            </div>
          </div>
        </div>
      </ExecutiveGuide>
    </div>
  );
};
