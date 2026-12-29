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
  | 'slate'
  | 'oxide'
  | 'cobalt'
  | 'signal';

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

function getTopRuleClass(accent?: KpiAccent): string {
  switch (accent) {
    case 'pink':
    case 'rose':
    case 'oxide':
    case 'orange':
    case 'amber':
      return 'border-t-2 border-t-dpy-oxide';
    case 'cyan':
    case 'indigo':
    case 'purple':
    case 'cobalt':
      return 'border-t-2 border-t-dpy-cobalt';
    case 'lime':
    case 'emerald':
    case 'signal':
      return 'border-t-2 border-t-dpy-primary';
    default:
      return '';
  }
}

export const KpiTile: React.FC<KpiTileProps> = ({
  label,
  title,
  value,
  sublabel,
  subtitle,
  accent,
  accentColor,
  icon,
  badge,
  delta,
  deltaType = 'neutral',
  onClick,
  className = '',
}) => {
  const activeLabel = title || label || '';
  const activeSublabel = subtitle || sublabel;
  const activeAccent = accent || accentColor;

  return (
    <div
      onClick={onClick}
      className={`rounded-[6px] border border-dpy-border bg-dpy-surface p-4 sm:p-5 dpy-panel-shadow transition-colors ${getTopRuleClass(activeAccent)} ${
        onClick ? 'cursor-pointer hover:bg-dpy-raised' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-medium text-dpy-muted truncate">
          {activeLabel}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {badge &&
            (typeof badge === 'string' ? (
              <span className="px-1.5 py-0.5 rounded-[2px] border border-dpy-border bg-dpy-subtle font-mono text-[10px] font-medium text-dpy-muted leading-none">
                {badge}
              </span>
            ) : (
              badge
            ))}
          {icon && (
            <span className="text-dpy-muted flex items-center" aria-hidden="true">
              {icon}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-baseline gap-2 my-1">
        <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-dpy-text tracking-tight leading-none">
          {value}
        </span>

        {delta && (
          <span
            className={`font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-[2px] border tabular-nums ${
              deltaType === 'positive'
                ? 'bg-dpy-primary-tint text-dpy-primary-text border-dpy-primary/70'
                : deltaType === 'negative'
                ? 'bg-dpy-danger-tint text-dpy-danger-text border-dpy-oxide'
                : 'bg-dpy-subtle text-dpy-muted border-dpy-border'
            }`}
          >
            {delta}
          </span>
        )}
      </div>

      {activeSublabel && (
        <p className="text-xs text-dpy-muted mt-2 leading-snug">
          {activeSublabel}
        </p>
      )}
    </div>
  );
};

export default KpiTile;
