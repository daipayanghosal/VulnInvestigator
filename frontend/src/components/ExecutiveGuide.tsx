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
import { getActiveScoringConfig } from '../utils/scoring';

interface ExecutiveGuideProps {
  title?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}

export const ExecutiveGuide: React.FC<ExecutiveGuideProps> = ({
  title = 'Quick guide: how it works',
  defaultExpanded = false,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(defaultExpanded);

  return (
    <div className="rounded-[6px] border border-dpy-border bg-dpy-surface overflow-hidden transition-colors">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-3 flex items-center justify-between text-left hover:bg-dpy-raised transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <FiBookOpen className="w-4 h-4 text-dpy-primary-text shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-semibold text-dpy-text truncate">
            {title}
          </span>
        </div>
        <div className="font-mono text-[11px] text-dpy-muted flex items-center gap-1.5 shrink-0 ml-2">
          <span className="hidden sm:inline">{isOpen ? 'Hide' : 'Read'}</span>
          {isOpen ? (
            <FiChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <FiChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="px-5 pb-5 pt-4 text-sm text-dpy-text leading-relaxed border-t border-dpy-border bg-dpy-subtle">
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
      <div className="space-y-4">
        <div>
          <h3 className="font-display text-sm font-bold text-dpy-text mb-1">
            Why CVSS scores alone fall short
          </h3>
          <p className="text-xs sm:text-sm text-dpy-muted leading-relaxed">
            Vulnerability scanners rate flaws using <strong className="text-dpy-text font-medium">CVSS scores</strong> (0.0 to 10.0), which measure technical severity in isolation. Without exploit status and host exposure, teams spend cycles patching isolated machines while internet-facing servers remain exposed.
          </p>
        </div>

        <div>
          <h4 className="dpy-meta-eyebrow text-dpy-muted mb-2.5">
            CRITIC data-driven scoring weights
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <div className="flex items-center gap-2 mb-1.5 text-dpy-text">
                <FiTarget className="w-4 h-4 text-dpy-oxide shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold tabular-nums">1. Active exploits ({pct(w.kev)})</span>
              </div>
              <p className="text-xs text-dpy-muted leading-normal">
                Checks CISA KEV to verify whether attackers are actively exploiting the flaw.
              </p>
            </div>

            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <div className="flex items-center gap-2 mb-1.5 text-dpy-text">
                <FiShield className="w-4 h-4 text-dpy-cobalt shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold tabular-nums">2. Network exposure ({pct(w.exposure)})</span>
              </div>
              <p className="text-xs text-dpy-muted leading-normal">
                Separates internet-facing servers from hosts isolated inside private networks.
              </p>
            </div>

            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <div className="flex items-center gap-2 mb-1.5 text-dpy-text">
                <FiServer className="w-4 h-4 text-dpy-oxide shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold tabular-nums">3. Asset criticality ({pct(w.asset_criticality)})</span>
              </div>
              <p className="text-xs text-dpy-muted leading-normal">
                Weights customer databases and identity servers above internal test machines.
              </p>
            </div>

            <div className="p-3.5 rounded-[4px] border border-dpy-border bg-dpy-surface">
              <div className="flex items-center gap-2 mb-1.5 text-dpy-text">
                <FiCpu className="w-4 h-4 text-dpy-primary-text shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold tabular-nums">4. CVSS severity ({pct(w.cvss)})</span>
              </div>
              <p className="text-xs text-dpy-muted leading-normal">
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
