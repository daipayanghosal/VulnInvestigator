import React from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'danger'
  | 'success'
  | 'purple'
  | 'dark'
  | 'ghost';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  fullWidth?: boolean;
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  fullWidth = false,
  isLoading = false,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses =
    'inline-flex items-center justify-center font-sans font-medium rounded-[6px] transition-colors duration-150 select-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const sizeClasses: Record<ButtonSize, string> = {
    xs: 'h-7 px-2.5 text-[11px] gap-1.5',
    sm: 'h-8 px-3 text-xs gap-1.5',
    md: 'h-9 px-3.5 text-xs sm:text-sm gap-2',
    lg: 'h-10 px-4 text-sm gap-2',
  };

  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      'bg-dpy-primary hover:bg-dpy-primary-hover text-dpy-primary-ink border border-dpy-primary font-semibold',
    secondary:
      'bg-dpy-surface hover:bg-dpy-raised text-dpy-text border border-dpy-border',
    accent:
      'bg-dpy-cobalt hover:opacity-90 text-dpy-info-ink border border-dpy-cobalt font-semibold',
    danger:
      'bg-dpy-danger-fill hover:bg-dpy-danger-fill-hover text-dpy-danger-ink border border-dpy-danger-fill font-semibold',
    success:
      'bg-dpy-primary hover:bg-dpy-primary-hover text-dpy-primary-ink border border-dpy-primary font-semibold',
    purple:
      'bg-dpy-cobalt hover:opacity-90 text-dpy-info-ink border border-dpy-cobalt font-semibold',
    dark:
      'bg-dpy-graphite hover:opacity-90 text-dpy-paper border border-dpy-console-border font-semibold',
    ghost:
      'bg-transparent hover:bg-dpy-raised text-dpy-muted hover:text-dpy-text border border-transparent',
  };

  const widthClass = fullWidth ? 'w-full' : '';

  return (
    <button
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${widthClass} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span
          aria-hidden="true"
          className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0"
        />
      ) : (
        icon && <span className="inline-flex shrink-0 text-current" aria-hidden="true">{icon}</span>
      )}
      {children && <span>{children}</span>}
      {!isLoading && iconRight && (
        <span className="inline-flex shrink-0 text-current" aria-hidden="true">{iconRight}</span>
      )}
    </button>
  );
};

export default Button;
