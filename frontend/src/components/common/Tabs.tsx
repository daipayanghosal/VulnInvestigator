import React from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  accent?: 'signal' | 'oxide' | 'cobalt' | 'yellow' | 'cyan' | 'pink' | 'lime' | 'purple';
  size?: 'sm' | 'md';
  className?: string;
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  accent = 'signal',
  size = 'md',
  className = '',
}: TabsProps<T>) {
  const activeBorder =
    accent === 'oxide' || accent === 'pink'
      ? 'border-b-dpy-oxide'
      : accent === 'cobalt' || accent === 'cyan' || accent === 'purple'
      ? 'border-b-dpy-cobalt'
      : 'border-b-dpy-primary';

  const sizeClasses = {
    sm: 'text-xs py-1.5 px-2.5 gap-1.5',
    md: 'text-xs sm:text-sm py-2 px-3.5 gap-2',
  };

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap p-0.5 rounded-[6px] border border-dpy-border bg-dpy-subtle gap-0.5 ${className}`}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center font-sans font-medium rounded-[4px] select-none transition-colors cursor-pointer border-b-2 ${
              sizeClasses[size]
            } ${
              isActive
                ? `bg-dpy-raised text-dpy-text ${activeBorder}`
                : 'border-b-transparent text-dpy-muted hover:text-dpy-text hover:bg-dpy-surface'
            }`}
          >
            {item.icon && <span className="inline-flex shrink-0" aria-hidden="true">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] leading-none border ${
                  isActive
                    ? 'bg-dpy-surface text-dpy-text border-dpy-border'
                    : 'bg-dpy-bg text-dpy-muted border-dpy-border-subtle'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
