import React from 'react';

export type KpiAccent =
  | 'yellow'
  | 'pink'
  | 'cyan'
  | 'lime'
  | 'orange'
  | 'purple'
  | 'zinc'
  | 'rose'
  | 'amber'
  | 'emerald'
  | 'indigo'
  | 'slate';

export interface KpiTileProps {
  label?: string;
  title?: string;
  value: string | number;
  sublabel?: string;
  subtitle?: string;
  accent?: KpiAccent;
  accentColor?: KpiAccent;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  delta?: string;
  deltaType?: 'positive' | 'negative' | 'neutral';
  onClick?: () => void;
  className?: string;
}

export const KpiTile: React.FC<KpiTileProps> = ({
  label,
  title,
  value,
  sublabel,
  subtitle,
  icon,
  badge,
  delta,
  deltaType = 'neutral',
  onClick,
  className = '',
}) => {
  const activeLabel = title || label || '';
  const activeSublabel = subtitle || sublabel;

  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 sm:p-5 shadow-xs transition-colors ${
        onClick ? 'cursor-pointer hover:border-slate-300 dark:hover:border-slate-700' : ''
      } ${className}`}
    >
      {/* Top row: Label and optional Badge / Icon */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
          {activeLabel}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {badge}
          {icon && (
            <span className="text-slate-400 dark:text-slate-500 flex items-center">
              {icon}
            </span>
          )}
        </div>
      </div>

      {/* Main value display */}
      <div className="flex items-baseline gap-2 my-1">
        <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 tracking-tight">
          {value}
        </span>

        {delta && (
          <span
            className={`font-mono text-xs font-medium px-1.5 py-0.5 rounded ${
              deltaType === 'positive'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : deltaType === 'negative'
                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {delta}
          </span>
        )}
      </div>

      {/* Sublabel */}
      {activeSublabel && (
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">
          {activeSublabel}
        </p>
      )}
    </div>
  );
};

export default KpiTile;
