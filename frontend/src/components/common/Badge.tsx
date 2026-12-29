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
  | 'slate'
  | 'oxide'
  | 'cobalt'
  | 'signal';

export interface BadgeProps {
  children: React.ReactNode;
  color?: BadgeColor;
  variant?: BadgeColor;
  size?: 'xs' | 'sm' | 'md';
  dot?: boolean;
  icon?: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

type SemanticTone = 'critical' | 'high' | 'info' | 'verified' | 'neutral';

const TONE_MAP: Record<BadgeColor, SemanticTone> = {
  oxide: 'critical',
  pink: 'critical',
  rose: 'critical',
  orange: 'high',
  amber: 'high',
  yellow: 'high',
  cobalt: 'info',
  cyan: 'info',
  indigo: 'info',
  purple: 'info',
  signal: 'verified',
  lime: 'verified',
  emerald: 'verified',
  zinc: 'neutral',
  slate: 'neutral',
  white: 'neutral',
};

const TONE_CLASSES: Record<SemanticTone, string> = {
  critical: 'bg-dpy-danger-tint text-dpy-danger-text border-dpy-oxide',
  high: 'bg-dpy-surface-raised text-dpy-text border-dpy-oxide/75',
  info: 'bg-dpy-info-tint text-dpy-info-text border-dpy-cobalt',
  verified: 'bg-dpy-primary-tint text-dpy-primary-text border-dpy-primary/70',
  neutral: 'bg-dpy-subtle text-dpy-muted border-dpy-border',
};

const DOT_CLASSES: Record<SemanticTone, string> = {
  critical: 'bg-dpy-oxide',
  high: 'bg-dpy-oxide',
  info: 'bg-dpy-cobalt',
  verified: 'bg-dpy-primary',
  neutral: 'bg-dpy-muted',
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  color,
  variant,
  size = 'sm',
  dot = false,
  icon,
  className = '',
  onClick,
}) => {
  const activeColor: BadgeColor = variant || color || 'neutral' as BadgeColor;
  const tone: SemanticTone = TONE_MAP[activeColor] || 'neutral';

  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[11px] gap-1 rounded-[2px]',
    sm: 'px-2 py-0.5 text-[11px] gap-1.5 rounded-[2px]',
    md: 'px-2.5 py-1 text-xs gap-1.5 rounded-[2px]',
  };

  const Component = onClick ? 'button' : 'span';

  return (
    <Component
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`inline-flex items-center font-mono font-medium leading-none border tabular-nums transition-colors ${
        onClick ? 'cursor-pointer hover:bg-dpy-raised' : ''
      } ${sizeClasses[size]} ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon && <span className="inline-flex shrink-0" aria-hidden="true">{icon}</span>}
      {dot && !icon && (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
        />
      )}
      <span>{children}</span>
    </Component>
  );
};

export default Badge;
