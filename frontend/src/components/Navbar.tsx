import React, { useState } from 'react';
import {
  FiActivity,
  FiBarChart2,
  FiGithub,
  FiGrid,
  FiKey,
  FiLayers,
  FiMenu,
  FiMonitor,
  FiMoon,
  FiPlus,
  FiSearch,
  FiSun,
  FiTerminal,
  FiX,
} from 'react-icons/fi';
import { Button } from './common/Button';

export type ActivePage = 'overview' | 'rankings' | 'matrix' | 'investigation' | 'ai_assistant' | 'evaluation';
export type ThemeMode = 'light' | 'dark' | 'system';

interface NavbarProps {
  activePage: ActivePage;
  onPageChange: (page: ActivePage) => void;
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  onOpenKeyModal: () => void;
  onOpenCustomCveModal: () => void;
  hasApiKey: boolean;
  totalCves?: number;
  kevCount?: number;
  groundingRate?: number;
  kevCatalogVersion?: string;
}

const BrandMark: React.FC = () => (
  <svg
    width="32"
    height="32"
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect
      x="1"
      y="1"
      width="30"
      height="30"
      rx="6"
      fill="var(--dpy-night-forest)"
      stroke="var(--dpy-border)"
      strokeWidth="1.5"
    />
    <circle cx="16" cy="16" r="7" stroke="var(--dpy-signal)" strokeWidth="2" />
    <path
      d="M16 5.5V10.5M16 21.5V26.5M5.5 16H10.5M21.5 16H26.5"
      stroke="var(--dpy-signal)"
      strokeWidth="2"
      strokeLinecap="square"
    />
    <rect x="14.25" y="14.25" width="3.5" height="3.5" fill="var(--dpy-field-paper)" />
  </svg>
);

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  onPageChange,
  themeMode,
  onThemeModeChange,
  onOpenKeyModal,
  onOpenCustomCveModal,
  hasApiKey,
  totalCves = 0,
  kevCount = 0,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { id: 'overview' as ActivePage, label: 'Overview', icon: FiGrid },
    { id: 'rankings' as ActivePage, label: 'Rankings', icon: FiBarChart2 },
    { id: 'matrix' as ActivePage, label: 'Asset Matrix', icon: FiLayers },
    { id: 'investigation' as ActivePage, label: 'Investigate', icon: FiSearch },
    { id: 'ai_assistant' as ActivePage, label: 'AI Assistant', icon: FiTerminal },
    { id: 'evaluation' as ActivePage, label: 'Benchmarks', icon: FiActivity },
  ];

  const handleNavClick = (page: ActivePage) => {
    onPageChange(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-dpy-border bg-dpy-header">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-2.5 text-left select-none cursor-pointer shrink-0 rounded-[6px] py-1"
          aria-label="VulnInvestigator overview"
        >
          <BrandMark />
          <div className="min-w-0">
            <span className="font-display font-bold text-sm sm:text-[15px] tracking-[-0.025em] text-dpy-text block leading-tight">
              VulnInvestigator
            </span>
            <span className="font-mono text-[11px] text-dpy-muted hidden sm:block leading-tight mt-0.5">
              Contextual Triage
            </span>
          </div>
        </button>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center p-0.5 rounded-[6px] bg-dpy-subtle border border-dpy-border gap-0.5"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-dpy-raised text-dpy-text border-b-dpy-primary'
                    : 'border-b-transparent text-dpy-muted hover:text-dpy-text hover:bg-dpy-surface'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {totalCves > 0 && (
            <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-dpy-subtle border border-dpy-border font-mono text-[11px] text-dpy-muted tabular-nums whitespace-nowrap">
              <span>{totalCves.toLocaleString()} CVEs</span>
              <span className="text-dpy-border" aria-hidden="true">/</span>
              <span className="inline-flex items-center gap-1 text-dpy-danger-text font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-dpy-oxide" aria-hidden="true" />
                {kevCount.toLocaleString()} KEV
              </span>
            </div>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenCustomCveModal}
            icon={<FiPlus className="w-3.5 h-3.5" />}
            className="whitespace-nowrap"
          >
            <span className="hidden sm:inline">Add CVE</span>
            <span className="sm:hidden">Add</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenKeyModal}
            icon={<FiKey className="w-3.5 h-3.5" />}
            aria-label={hasApiKey ? 'Configure Gemini API key (active)' : 'Add Gemini API key'}
            className="whitespace-nowrap"
          >
            <span className="hidden md:inline">{hasApiKey ? 'API Key' : 'Add Key'}</span>
            {hasApiKey && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-dpy-primary shrink-0"
                aria-hidden="true"
              />
            )}
          </Button>

          {/* 3-State Theme Switcher: Dark (Default), Light (Field Paper), System */}
          <div
            role="group"
            aria-label="Theme mode"
            className="hidden sm:flex items-center p-0.5 rounded-[6px] bg-dpy-subtle border border-dpy-border"
          >
            <button
              type="button"
              onClick={() => onThemeModeChange('light')}
              aria-label="Light Field Paper theme"
              aria-pressed={themeMode === 'light'}
              title="Light theme (Field Paper)"
              className={`p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                themeMode === 'light'
                  ? 'bg-dpy-raised text-dpy-text border border-dpy-border'
                  : 'text-dpy-muted hover:text-dpy-text border border-transparent'
              }`}
            >
              <FiSun className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onThemeModeChange('dark')}
              aria-label="Dark Night Forest theme"
              aria-pressed={themeMode === 'dark'}
              title="Dark theme (Night Forest)"
              className={`p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                themeMode === 'dark'
                  ? 'bg-dpy-raised text-dpy-text border border-dpy-border'
                  : 'text-dpy-muted hover:text-dpy-text border border-transparent'
              }`}
            >
              <FiMoon className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onThemeModeChange('system')}
              aria-label="System preference theme"
              aria-pressed={themeMode === 'system'}
              title="System theme"
              className={`p-1.5 rounded-[4px] transition-colors cursor-pointer ${
                themeMode === 'system'
                  ? 'bg-dpy-raised text-dpy-text border border-dpy-border'
                  : 'text-dpy-muted hover:text-dpy-text border border-transparent'
              }`}
            >
              <FiMonitor className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <a
            href="https://github.com/daipayanghosal/VulnInvestigator"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View source repository on GitHub"
            title="View Source on GitHub"
            className="w-8 h-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-dpy-text hover:bg-dpy-raised hidden sm:flex items-center justify-center transition-colors shrink-0"
          >
            <FiGithub className="w-4 h-4" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden w-8 h-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-dpy-text hover:bg-dpy-raised flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <FiX className="w-4 h-4" /> : <FiMenu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-dpy-border bg-dpy-surface p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-[6px] border transition-colors cursor-pointer ${
                    isActive
                      ? 'border-dpy-primary bg-dpy-primary-tint text-dpy-primary-text'
                      : 'border-dpy-border bg-dpy-subtle text-dpy-text hover:bg-dpy-raised'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="sm:hidden pt-3 border-t border-dpy-border flex items-center justify-between">
            <span className="font-mono text-[11px] text-dpy-muted">Theme</span>
            <div role="group" aria-label="Theme mode" className="flex items-center p-0.5 rounded-[6px] bg-dpy-subtle border border-dpy-border">
              <button
                type="button"
                onClick={() => onThemeModeChange('light')}
                aria-label="Light Field Paper theme"
                aria-pressed={themeMode === 'light'}
                className={`p-1.5 rounded-[4px] ${themeMode === 'light' ? 'bg-dpy-raised text-dpy-text' : 'text-dpy-muted'}`}
              >
                <FiSun className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onThemeModeChange('dark')}
                aria-label="Dark Night Forest theme"
                aria-pressed={themeMode === 'dark'}
                className={`p-1.5 rounded-[4px] ${themeMode === 'dark' ? 'bg-dpy-raised text-dpy-text' : 'text-dpy-muted'}`}
              >
                <FiMoon className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onThemeModeChange('system')}
                aria-label="System preference theme"
                aria-pressed={themeMode === 'system'}
                className={`p-1.5 rounded-[4px] ${themeMode === 'system' ? 'bg-dpy-raised text-dpy-text' : 'text-dpy-muted'}`}
              >
                <FiMonitor className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
