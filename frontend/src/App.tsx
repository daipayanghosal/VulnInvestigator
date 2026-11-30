import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { FiLoader } from 'react-icons/fi';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CustomCveModal } from './components/CustomCveModal';
import { ActivePage, Navbar, ThemeMode } from './components/Navbar';
import { OverviewPage } from './pages/OverviewPage';
import { RankingsPage } from './pages/RankingsPage';

const InvestigationPage = lazy(() =>
  import('./pages/InvestigationPage').then((m) => ({ default: m.InvestigationPage })),
);
const AiAssistantPage = lazy(() =>
  import('./pages/AiAssistantPage').then((m) => ({ default: m.AiAssistantPage })),
);
const EvaluationPage = lazy(() =>
  import('./pages/EvaluationPage').then((m) => ({ default: m.EvaluationPage })),
);
import {
  Asset,
  EvaluationData,
  KevCatalogSummary,
  ScoringConfig,
  SecurityLog,
  Technique,
  Vulnerability,
} from './types';
import { fetchLiveCisaKevCatalog } from './utils/catalogues';
import { getStoredApiKey } from './utils/gemini';
import {
  calculateFactorBreakdown,
  DEFAULT_SCORING_CONFIG,
  getRiskBand,
  recalculatePortfolioRanks,
  setActiveScoringConfig,
} from './utils/scoring';

const DATA_BASE = `${import.meta.env.BASE_URL}data`;

async function fetchDataJson<T>(fileName: string): Promise<T> {
  const res = await fetch(`${DATA_BASE}/${fileName}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${fileName} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

function applyKevEnrichment(
  vulns: Vulnerability[],
  kev: KevCatalogSummary,
  assetById: Map<string, Asset>,
  config: ScoringConfig,
): Vulnerability[] {
  let changed = false;
  const enriched = vulns.map((v) => {
    const entry = kev.byCve.get(v.cve_id);
    if (!entry) return v;

    const needsScoreUpdate = !v.in_kev;
    const needsMetaUpdate =
      !v.kev_date_added || !v.kev_required_action || (entry.cwes?.length && !v.cwe_ids?.length);

    if (!needsScoreUpdate && !needsMetaUpdate) {
      return v;
    }

    changed = true;
    const mergedCwes = Array.from(new Set([...(v.cwe_ids || []), ...(entry.cwes || [])]));
    if (needsScoreUpdate) {
      const asset = v.matched_asset_id ? assetById.get(v.matched_asset_id) : undefined;
      const breakdown = calculateFactorBreakdown({ cvss_score: v.cvss_score, in_kev: true }, asset, config);
      return {
        ...v,
        in_kev: true,
        risk_score: breakdown.total_score,
        risk_band: getRiskBand(breakdown.total_score, config),
        cwe_ids: mergedCwes,
        kev_date_added: entry.dateAdded || v.kev_date_added,
        kev_required_action: entry.requiredAction || v.kev_required_action,
      };
    }

    return {
      ...v,
      cwe_ids: mergedCwes,
      kev_date_added: entry.dateAdded || v.kev_date_added,
      kev_required_action: entry.requiredAction || v.kev_required_action,
    };
  });

  if (!changed) return vulns;
  return recalculatePortfolioRanks(enriched);
}

export const App: React.FC = () => {
  const [activePage, setActivePage] = useState<ActivePage>('overview');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme_mode') || localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved as ThemeMode;
      }
    }
    return 'system';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const isDark = themeMode === 'system' ? systemPrefersDark : themeMode === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    localStorage.setItem('theme_mode', themeMode);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  }, [themeMode, isDark]);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scoringConfig, setScoringConfig] = useState<ScoringConfig>(DEFAULT_SCORING_CONFIG);
  const [vulnerabilities, setVulnerabilities] = useState<Vulnerability[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [techniques, setTechniques] = useState<Technique[]>([]);
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [evaluationData, setEvaluationData] = useState<EvaluationData | null>(null);
  const [kevCatalog, setKevCatalog] = useState<KevCatalogSummary | null>(null);

  const [selectedCveId, setSelectedCveId] = useState<string>('');
  const [isCustomCveOpen, setIsCustomCveOpen] = useState(false);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(() => Boolean(getStoredApiKey()));

  useEffect(() => {
    let cancelled = false;

    async function bootstrapDatasets() {
      try {
        const [cfgRes, assetsRes, topRes, logsRes, evalRes] = await Promise.all([
          fetchDataJson<ScoringConfig>('scoring_config.json').catch(() => DEFAULT_SCORING_CONFIG),
          fetchDataJson<Asset[]>('assets.json'),
          fetchDataJson<Vulnerability[]>('vulnerabilities_top.json'),
          fetchDataJson<SecurityLog[]>('logs.json').catch(() => []),
          fetchDataJson<EvaluationData>('evaluation.json').catch(() => null),
        ]);

        if (cancelled) return;

        setActiveScoringConfig(cfgRes);
        setScoringConfig(cfgRes);
        setAssets(assetsRes);
        setVulnerabilities(topRes);
        setLogs(logsRes);
        setEvaluationData(evalRes);
        setSelectedCveId((prev) => prev || topRes[0]?.cve_id || '');
        setIsLoading(false);

        const assetMap = new Map(assetsRes.map((a) => [a.asset_id, a]));

        // Hydrate full corpus, full ATT&CK taxonomy, and live CISA KEV feed in background
        const [allSettled, techSettled, kevSettled] = await Promise.allSettled([
          fetchDataJson<Vulnerability[]>('vulnerabilities_all.json'),
          fetchDataJson<Technique[]>('techniques.json'),
          fetchLiveCisaKevCatalog(cfgRes.external_apis),
        ]);

        if (cancelled) return;

        if (techSettled.status === 'fulfilled') {
          setTechniques(techSettled.value);
        }

        const liveKev = kevSettled.status === 'fulfilled' ? kevSettled.value : null;
        if (liveKev) {
          setKevCatalog(liveKev);
        }

        if (allSettled.status === 'fulfilled' && Array.isArray(allSettled.value)) {
          const allList = allSettled.value;
          setVulnerabilities((prev) => {
            const existingMap = new Map(prev.map((v) => [v.cve_id, v]));
            const corpusIds = new Set(allList.map((v) => v.cve_id));
            const customAdded = prev.filter((v) => !corpusIds.has(v.cve_id));
            const mergedCorpus = allList.map((item) => existingMap.get(item.cve_id) || item);
            const combined = [...customAdded, ...mergedCorpus];
            const finalVulns = liveKev
              ? applyKevEnrichment(combined, liveKev, assetMap, cfgRes)
              : customAdded.length
              ? recalculatePortfolioRanks(combined)
              : combined;
            return finalVulns;
          });
        } else if (liveKev) {
          setVulnerabilities((prev) => applyKevEnrichment(prev, liveKev, assetMap, cfgRes));
        }
      } catch (err: any) {
        if (!cancelled) {
          setLoadError(err?.message || 'Unable to load vulnerability datasets.');
          setIsLoading(false);
        }
      }
    }

    bootstrapDatasets();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectCve = useCallback((cveId: string) => {
    setSelectedCveId(cveId);
    setActivePage('investigation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleRunAiInvestigation = useCallback((cveId: string) => {
    setSelectedCveId(cveId);
    setActivePage('ai_assistant');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAddCustomCve = useCallback(
    (newVuln: Vulnerability) => {
      setVulnerabilities((prev) =>
        recalculatePortfolioRanks([newVuln, ...prev.filter((v) => v.cve_id !== newVuln.cve_id)]),
      );
      setSelectedCveId(newVuln.cve_id);
      setActivePage('investigation');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const kevDisplayCount = kevCatalog
    ? kevCatalog.count
    : vulnerabilities.filter((v) => v.in_kev).length;

  const rawGroundingRate = evaluationData?.grounding_metrics.evidence_citation_rate;
  const groundingRatePct =
    rawGroundingRate !== undefined
      ? Math.round((rawGroundingRate <= 1 ? rawGroundingRate * 100 : rawGroundingRate) * 10) / 10
      : undefined;

  return (
    <div className="min-h-screen bg-[#FDFBF7] dark:bg-[#0B0E14] text-black dark:text-[#E2E8F0] font-sans antialiased transition-colors flex flex-col selection:bg-[#C4A1FF] selection:text-black">
      <Navbar
        activePage={activePage}
        onPageChange={(page) => {
          setActivePage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        themeMode={themeMode}
        onThemeModeChange={setThemeMode}
        onOpenKeyModal={() => setIsKeyModalOpen(true)}
        onOpenCustomCveModal={() => setIsCustomCveOpen(true)}
        hasApiKey={hasApiKey}
        totalCves={vulnerabilities.length || evaluationData?.summary.total_cves}
        kevCount={kevDisplayCount}
        groundingRate={groundingRatePct}
        kevCatalogVersion={kevCatalog?.catalogVersion}
      />

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-6">
        {isLoading ? (
          <div className="p-10 border-2 border-black dark:border-[#2D3448] bg-white dark:bg-[#141824] font-mono text-sm neo-shadow flex items-center justify-center space-x-3">
            <FiLoader className="w-5 h-5 animate-spin text-black dark:text-[#FACC15]" />
            <span>Initializing contextual risk engine &amp; telemetry catalogues...</span>
          </div>
        ) : loadError ? (
          <div className="p-6 border-2 border-black dark:border-[#2D3448] bg-[#FF5376] text-white font-mono text-sm neo-shadow">
            <strong>Dataset Initialization Error:</strong> {loadError}
          </div>
        ) : (
          <>
            {activePage === 'overview' && (
              <OverviewPage
                vulnerabilities={vulnerabilities}
                onSelectCve={handleSelectCve}
                onNavigateToRankings={() => setActivePage('rankings')}
                onNavigateToInvestigation={() => setActivePage('investigation')}
              />
            )}

            {activePage === 'rankings' && (
              <RankingsPage
                vulnerabilities={vulnerabilities}
                onSelectCve={handleSelectCve}
                onOpenCustomCveModal={() => setIsCustomCveOpen(true)}
              />
            )}

            <Suspense
              fallback={
                <div className="p-8 border-2 border-black dark:border-[#2D3448] bg-white dark:bg-[#141824] font-mono text-sm neo-shadow flex items-center space-x-3">
                  <FiLoader className="w-4 h-4 animate-spin text-black dark:text-[#FACC15]" />
                  <span>Loading workbench module...</span>
                </div>
              }
            >
              {activePage === 'investigation' && (
                <InvestigationPage
                  vulnerabilities={vulnerabilities}
                  assets={assets}
                  techniques={techniques}
                  logs={logs}
                  selectedCveId={selectedCveId}
                  onSelectCve={(id) => setSelectedCveId(id)}
                  onRunAiInvestigation={handleRunAiInvestigation}
                  onOpenCustomCveModal={() => setIsCustomCveOpen(true)}
                  onAddCustomCve={handleAddCustomCve}
                  scoringConfig={scoringConfig}
                  endpoints={scoringConfig.external_apis}
                  kevCatalog={kevCatalog}
                />
              )}

              {activePage === 'ai_assistant' && (
                <AiAssistantPage
                  vulnerabilities={vulnerabilities}
                  assets={assets}
                  techniques={techniques}
                  logs={logs}
                  selectedCveId={selectedCveId}
                  onSelectCve={(id) => setSelectedCveId(id)}
                  onOpenKeyModal={() => setIsKeyModalOpen(true)}
                  hasApiKey={hasApiKey}
                />
              )}

              {activePage === 'evaluation' && (
                <EvaluationPage
                  vulnerabilities={vulnerabilities}
                  evaluationData={evaluationData}
                  scoringConfig={scoringConfig}
                />
              )}
            </Suspense>
          </>
        )}
      </main>

      <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 px-4 sm:px-8 text-xs text-slate-500 dark:text-slate-400 transition-colors">
        <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
            <span className="font-semibold text-slate-800 dark:text-slate-200">VulnInvestigator</span>
            <span>&bull;</span>
            <span>Contextual Vulnerability Prioritization</span>
          </div>
          <div className="flex items-center gap-3">
            <span>By <strong className="font-medium text-slate-700 dark:text-slate-300">Daipayan Ghosal</strong></span>
            <span>&bull;</span>
            <a
              href="https://daipayanghosal.github.io/VulnInvestigator/"
              target="_blank"
              rel="noreferrer"
              className="text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Live Demo
            </a>
          </div>
        </div>
      </footer>

      <CustomCveModal
        isOpen={isCustomCveOpen}
        onClose={() => setIsCustomCveOpen(false)}
        onAddCve={handleAddCustomCve}
        assets={assets}
        scoringConfig={scoringConfig}
        endpoints={scoringConfig.external_apis}
        kevCatalog={kevCatalog}
      />

      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        onKeySaved={(hasKey) => setHasApiKey(hasKey)}
      />
    </div>
  );
};

export default App;
