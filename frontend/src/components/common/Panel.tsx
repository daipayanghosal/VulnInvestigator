import React from 'react';

export type PanelAccent =
  | 'none'
  | 'yellow'
  | 'cyan'
  | 'pink'
  | 'lime'
  | 'purple'
  | 'orange'
  | 'dark'
  | 'zinc'
  | 'rose'
  | 'amber'
  | 'emerald'
  | 'indigo'
  | 'slate'
  | 'oxide'
  | 'cobalt'
  | 'signal';

export interface PanelProps {
  title?: React.ReactNode;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  accent?: PanelAccent;
  accentColor?: PanelAccent;
  shadow?: 'none' | 'sm' | 'md' | 'lg' | 'yellow' | 'cyan' | 'pink' | 'lime';
  noPadding?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export const Panel: React.FC<PanelProps> = ({
  title,
  subtitle,
  icon,
  badge,
  actions,
  noPadding = false,
  children,
  footer,
  className = '',
}) => {
  const hasHeader = Boolean(title || subtitle || icon || badge || actions);

  return (
    <section
      className={`rounded-[6px] border border-dpy-border bg-dpy-surface dpy-panel-shadow overflow-hidden transition-colors ${className}`}
    >
      {hasHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-dpy-border bg-dpy-subtle">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <span className="text-dpy-muted flex items-center shrink-0" aria-hidden="true">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-sm sm:text-[15px] font-bold text-dpy-text tracking-[-0.02em]">
                    {title}
                  </h2>
                  {badge}
                </div>
              )}
              {subtitle && (
                <p className="text-xs text-dpy-muted mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {actions && (
            <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
              {actions}
            </div>
          )}
        </div>
      )}

      <div className={noPadding ? '' : 'p-5 sm:p-6'}>{children}</div>

      {footer && (
        <div className="px-5 py-3 border-t border-dpy-border bg-dpy-subtle text-xs text-dpy-muted">
          {footer}
        </div>
      )}
    </section>
  );
};

export default Panel;
