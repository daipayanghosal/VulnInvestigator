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
  | 'slate';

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
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs overflow-hidden transition-colors ${className}`}
    >
      {/* Clean Header Bar */}
      {hasHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <span className="text-slate-400 dark:text-slate-500 flex items-center shrink-0">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {title}
                  </h3>
                  {badge}
                </div>
              )}
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {actions && (
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              {actions}
            </div>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <div className={noPadding ? '' : 'p-5 sm:p-6'}>{children}</div>

      {/* Optional Card Footer */}
      {footer && (
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/20 text-xs text-slate-500 dark:text-slate-400">
          {footer}
        </div>
      )}
    </div>
  );
};

export default Panel;
