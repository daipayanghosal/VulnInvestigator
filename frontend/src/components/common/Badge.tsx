import React from 'react';

export type BadgeColor =
  | 'yellow'
  | 'pink'
  | 'cyan'
  | 'lime'
  | 'orange'
  | 'purple'
  | 'zinc'
  | 'white'
  | 'rose'
  | 'amber'
  | 'emerald'
  | 'indigo'
  | 'slate';

export interface BadgeProps {
  children: React.ReactNode;
  color?: BadgeColor;
  variant?: BadgeColor;
  size?: 'xs' | 'sm' | 'md';
  dot?: boolean;
  className?: string;
  onClick?: () => void;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  color,
  variant,
  size = 'sm',
  dot = false,
  className = '',
  onClick,
}) => {
  const activeColor: BadgeColor = variant || color || 'zinc';

  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[10px] gap-1 rounded',
    sm: 'px-2 py-0.5 text-[11px] gap-1.5 rounded-md',
    md: 'px-2.5 py-1 text-xs gap-1.5 rounded-md',
  };

  const colorClasses: Record<BadgeColor, string> = {
    // Critical / Danger
    pink: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    // Warning / High
    orange: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    // Attention / Medium
    yellow: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/20',
    // Good / Low / Verified
    lime: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    // Info / Data
    cyan: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
    // Accent / Highlight
    purple: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
    indigo: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
    // Neutral / Meta
    zinc: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
    slate: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
    white: 'bg-white/80 dark:bg-slate-800 text-slate-900 dark:text-slate-200 border-slate-200 dark:border-slate-700',
  };

  const dotColorClasses: Record<BadgeColor, string> = {
    pink: 'bg-rose-500',
    rose: 'bg-rose-500',
    orange: 'bg-amber-500',
    amber: 'bg-amber-500',
    yellow: 'bg-yellow-500',
    lime: 'bg-emerald-500',
    emerald: 'bg-emerald-500',
    cyan: 'bg-sky-500',
    purple: 'bg-indigo-500',
    indigo: 'bg-indigo-500',
    zinc: 'bg-slate-400 dark:bg-slate-500',
    slate: 'bg-slate-400 dark:bg-slate-500',
    white: 'bg-slate-900 dark:bg-white',
  };

  const Component = onClick ? 'button' : 'span';

  return (
    <Component
      onClick={onClick}
      className={`inline-flex items-center font-medium border tabular-nums transition-colors ${
        onClick ? 'cursor-pointer hover:bg-slate-500/15' : ''
      } ${sizeClasses[size]} ${colorClasses[activeColor]} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColorClasses[activeColor]}`}
        />
      )}
      {children}
    </Component>
  );
};

export default Badge;
