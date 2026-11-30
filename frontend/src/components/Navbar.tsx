import React, { useState } from 'react';
import {
  RiBarChartBoxLine,
  RiDashboardLine,
  RiGithubFill,
  RiPulseLine,
  RiSearchEyeLine,
  RiTerminalBoxLine,
} from 'react-icons/ri';
import {
  FiKey,
  FiMenu,
  FiMonitor,
  FiMoon,
  FiPlus,
  FiSun,
  FiX,
} from 'react-icons/fi';
import { Button } from './common/Button';

export type ActivePage = 'overview' | 'rankings' | 'investigation' | 'ai_assistant' | 'evaluation';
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
    { id: 'overview' as ActivePage, label: 'Overview', icon: RiDashboardLine },
    { id: 'rankings' as ActivePage, label: 'Rankings', icon: RiBarChartBoxLine },
    { id: 'investigation' as ActivePage, label: 'Investigate', icon: RiSearchEyeLine },
    { id: 'ai_assistant' as ActivePage, label: 'AI Assistant', icon: RiTerminalBoxLine },
    { id: 'evaluation' as ActivePage, label: 'Benchmarks', icon: RiPulseLine },
  ];

  const handleNavClick = (page: ActivePage) => {
    onPageChange(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md transition-colors">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
        {/* Brand / Logo */}
        <div
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-3 cursor-pointer select-none group shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-semibold text-xs flex items-center justify-center tracking-tight shadow-xs group-hover:bg-indigo-500 transition-colors">
            VI
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm sm:text-base tracking-tight text-slate-900 dark:text-slate-100">
                VulnInvestigator
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Live
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
              Smart Vulnerability Triage
            </div>
          </div>
        </div>

        {/* Desktop Navigation Segmented Control */}
        <nav className="hidden lg:flex items-center p-1 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/50 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-750'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0 opacity-70" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Action Controls */}
        <div className="flex items-center gap-2">
          {/* Corpus Telemetry Meta Badge */}
          {totalCves > 0 && (
            <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-100/60 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/40 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{totalCves.toLocaleString()} CVEs</span>
              <span>&bull;</span>
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                {kevCount.toLocaleString()} KEV
              </span>
            </div>
          )}

          {/* Custom CVE Ingest Action Button */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenCustomCveModal}
            icon={<FiPlus className="w-3.5 h-3.5" />}
          >
            <span className="hidden sm:inline">Add CVE</span>
            <span className="sm:hidden">Add</span>
          </Button>

          {/* Gemini API Key Status Button */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenKeyModal}
            icon={<FiKey className="w-3.5 h-3.5" />}
          >
            <span className="hidden md:inline">{hasApiKey ? 'API Key' : 'Set Key'}</span>
            {hasApiKey && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            )}
          </Button>

          {/* 3-Way Theme Toggle: Light, Dark, System */}
          <div className="flex items-center p-0.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/50">
            <button
              type="button"
              onClick={() => onThemeModeChange('light')}
              className={`p-1.5 rounded text-xs transition-colors cursor-pointer ${
                themeMode === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              title="Light Mode"
            >
              <FiSun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onThemeModeChange('dark')}
              className={`p-1.5 rounded text-xs transition-colors cursor-pointer ${
                themeMode === 'dark'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              title="Dark Mode"
            >
              <FiMoon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onThemeModeChange('system')}
              className={`p-1.5 rounded text-xs transition-colors cursor-pointer ${
                themeMode === 'system'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              title="System Theme"
            >
              <FiMonitor className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* GitHub Link */}
          <a
            href="https://github.com/daipayanghosal/VulnInvestigator"
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-xs hidden sm:flex items-center justify-center transition-colors"
            title="View Source on GitHub"
          >
            <RiGithubFill className="w-4 h-4" />
          </a>

          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 shadow-xs cursor-pointer"
            aria-label="Toggle Navigation"
          >
            {mobileMenuOpen ? <FiX className="w-5 h-5" /> : <FiMenu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 animate-in slide-in-from-top-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'border-indigo-500/30 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
