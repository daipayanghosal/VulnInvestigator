import React, { useState } from 'react';
import {
  FiBookOpen,
  FiChevronDown,
  FiChevronUp,
  FiCpu,
  FiServer,
  FiShield,
  FiTarget,
} from 'react-icons/fi';
import { Badge } from './common/Badge';
import { getActiveScoringConfig } from '../utils/scoring';

interface ExecutiveGuideProps {
  title?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}

export const ExecutiveGuide: React.FC<ExecutiveGuideProps> = ({
  title = 'Quick Guide: How It Works',
  defaultExpanded = false,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(defaultExpanded);

  return (
    <div className="mb-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-xs overflow-hidden transition-colors">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <FiBookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </span>
          <Badge variant="purple" size="xs">
            Guide
          </Badge>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0 ml-2">
          <span className="hidden sm:inline">
            {isOpen ? 'Hide guide' : 'Show guide'}
          </span>
          {isOpen ? <FiChevronUp className="w-4 h-4" /> : <FiChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="px-5 pb-5 pt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800/60">
          {children}
        </div>
      )}
    </div>
  );
};

export const OverviewExecutiveGuide: React.FC = () => {
  const w = getActiveScoringConfig().weights;
  const pct = (val: number) => `${(val * 100).toFixed(1)}%`;

  return (
    <ExecutiveGuide title="How priority scoring differs from CVSS" defaultExpanded={false}>
      <div className="space-y-4 pt-1">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Why CVSS scores alone fall short
          </h4>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Vulnerability scanners rate flaws using <strong>CVSS scores</strong> (0.0 to 10.0), which only measure technical severity in isolation. Without exploit status and host exposure, engineers spend time patching isolated test machines while public-facing servers remain exposed.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-2">
            Four CRITIC data-driven scoring factors
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
              <div className="flex items-center gap-2 mb-1.5 text-slate-900 dark:text-slate-100">
                <FiTarget className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="text-xs font-semibold">1. Active exploits ({pct(w.kev)})</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">
                Checks CISA KEV to verify whether attackers are actively exploiting the flaw.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
              <div className="flex items-center gap-2 mb-1.5 text-slate-900 dark:text-slate-100">
                <FiServer className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="text-xs font-semibold">2. Asset criticality ({pct(w.asset_criticality)})</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">
                Weights customer databases and identity servers above internal test machines.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
              <div className="flex items-center gap-2 mb-1.5 text-slate-900 dark:text-slate-100">
                <FiShield className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-xs font-semibold">3. Network exposure ({pct(w.exposure)})</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">
                Separates internet-facing servers from hosts isolated inside private networks.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
              <div className="flex items-center gap-2 mb-1.5 text-slate-900 dark:text-slate-100">
                <FiCpu className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="text-xs font-semibold">4. CVSS severity ({pct(w.cvss)})</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">
                Uses the NVD base score to measure the underlying technical severity.
              </p>
            </div>
          </div>
        </div>
      </div>
    </ExecutiveGuide>
  );
};

export default ExecutiveGuide;
