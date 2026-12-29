import {
  Asset,
  FactorBreakdown,
  KevCatalogSummary,
  RiskBand,
  ScoringConfig,
  Vulnerability,
} from '../types';
import { matchVulnerabilityToAsset } from './assetMatcher';
import {
  DEFAULT_EXTERNAL_APIS,
  fetchEpssBatch,
  fetchGitHubAdvisories,
  fetchLiveCisaKevCatalog,
  fetchMitreCveOrg,
  fetchNvdCve,
  fetchOsvAdvisory,
} from './catalogues';
import { calculateFactorBreakdown, getRiskBand } from './scoring';

export type MatrixResolutionStatus = 'local' | 'external' | 'partial' | 'not_found';

export interface MatrixAssetScore {
  asset_id: string;
  hostname: string;
  score: number;
  band: RiskBand;
  is_matched: boolean;
  breakdown: FactorBreakdown;
}

export interface BatchMatrixRow {
  cve_id: string;
  status: MatrixResolutionStatus;
  cvss_score: number | null;
  cvss_severity: string;
  in_kev: boolean;
  epss_score?: number;
  epss_percentile?: number;
  description: string;
  affected_products?: string;
  matched_asset_id?: string;
  matched_hostname?: string;
  sources_used: string[];
  asset_scores: Record<string, MatrixAssetScore>;
  max_score: number | null;
  min_score: number | null;
  avg_score: number | null;
  critical_count: number;
  high_count: number;
}

export interface ParsedCveInput {
  cveIds: string[];
  totalTokensDetected: number;
  duplicateCount: number;
  unrecognizedLines: string[];
}

export interface BatchProgress {
  total: number;
  completed: number;
  cachedCount: number;
  externalResolvedCount: number;
  notFoundCount: number;
  currentCve?: string;
  phase: 'preparing' | 'resolving_external' | 'scoring' | 'done';
}

const CVE_PATTERN = /\bCVE-\d{4}-\d{4,7}\b/gi;

export function parseCveListInput(raw: string): ParsedCveInput {
  const seen = new Set<string>();
  const cveIds: string[] = [];
  let totalTokensDetected = 0;

  const matches = raw.match(CVE_PATTERN) ?? [];
  for (const match of matches) {
    const id = match.toUpperCase();
    totalTokensDetected += 1;
    if (!seen.has(id)) {
      seen.add(id);
      cveIds.push(id);
    }
  }

  const unrecognizedLines: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const stripped = trimmed.replace(CVE_PATTERN, '').replace(/[\s,;|"\t]+/g, '');
    const lineHasCve = /\bCVE-\d{4}-\d{4,7}\b/i.test(trimmed);
    if (stripped && !lineHasCve && !/^(cve|cve_id|id|vulnerability|asset)/i.test(trimmed)) {
      unrecognizedLines.push(trimmed);
    }
  }

  return {
    cveIds,
    totalTokensDetected,
    duplicateCount: Math.max(0, totalTokensDetected - cveIds.length),
    unrecognizedLines,
  };
}

export function sampleRepresentativeCves(
  vulns: Vulnerability[],
  count = 50,
): string[] {
  if (!vulns.length) return [];

  const criticalKev = vulns.filter((v) => v.in_kev && v.risk_band === 'Critical');
  const escalatedNonKev = vulns.filter((v) => !v.in_kev && v.rank_displacement >= 200);
  const highCvssNonKev = vulns.filter((v) => !v.in_kev && v.cvss_score >= 8.5);
  const moderateLower = vulns.filter((v) => v.cvss_score > 0 && v.cvss_score < 7);

  const picked = new Set<string>();
  const takeSpread = (pool: Vulnerability[], quota: number) => {
    if (!pool.length || quota <= 0) return;
    const step = Math.max(1, Math.floor(pool.length / Math.max(1, quota)));
    let added = 0;
    for (let i = 0; i < pool.length && added < quota && picked.size < count; i += step) {
      if (!picked.has(pool[i].cve_id)) {
        picked.add(pool[i].cve_id);
        added += 1;
      }
    }
  };

  takeSpread(criticalKev, Math.max(1, Math.round(count * 0.3)));
  takeSpread(escalatedNonKev, Math.max(1, Math.round(count * 0.2)));
  takeSpread(highCvssNonKev, Math.max(1, Math.round(count * 0.25)));
  takeSpread(moderateLower, count - picked.size);

  for (const v of vulns) {
    if (picked.size >= count) break;
    picked.add(v.cve_id);
  }

  return Array.from(picked).slice(0, count);
}

function severityFromCvss(score: number | null): string {
  if (score === null) return 'UNKNOWN';
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MEDIUM';
  if (score > 0) return 'LOW';
  return 'NONE';
}

interface ResolvedCveRecord {
  cve_id: string;
  status: MatrixResolutionStatus;
  cvss_score: number | null;
  cvss_severity: string;
  in_kev: boolean;
  epss_score?: number;
  epss_percentile?: number;
  description: string;
  affected_products?: string;
  preferred_asset_id?: string;
  sources_used: string[];
}

async function resolveExternalCve(
  cveId: string,
  config: ScoringConfig,
  kevCatalog: KevCatalogSummary | null,
  epssMap: Map<string, { epss_score: number; epss_percentile: number }>,
): Promise<ResolvedCveRecord> {
  const endpoints = config.external_apis ?? DEFAULT_EXTERNAL_APIS;
  const sources: string[] = [];
  let cvssScore: number | null = null;
  let cvssSeverity = 'UNKNOWN';
  let description = '';
  let affectedProducts: string | undefined;

  const kevEntry = kevCatalog?.byCve.get(cveId);
  const inKev = Boolean(kevEntry);
  if (inKev) sources.push('CISA KEV');

  const epss = epssMap.get(cveId);
  if (epss) sources.push('FIRST EPSS');

  const mitre = await fetchMitreCveOrg(cveId, endpoints).catch(() => null);
  if (mitre) {
    sources.push('MITRE CVE.org');
    if (typeof mitre.cvss_score === 'number' && mitre.cvss_score > 0) {
      cvssScore = mitre.cvss_score;
      cvssSeverity = mitre.cvss_severity || severityFromCvss(cvssScore);
    }
    if (mitre.description) description = mitre.description;
    if (mitre.affected_products) affectedProducts = mitre.affected_products;
  }

  if (cvssScore === null || !description) {
    const nvd = await fetchNvdCve(cveId, endpoints).catch(() => null);
    if (nvd) {
      sources.push('NVD API v2');
      if (cvssScore === null && typeof nvd.cvss_score === 'number' && nvd.cvss_score > 0) {
        cvssScore = nvd.cvss_score;
        cvssSeverity = nvd.cvss_severity || severityFromCvss(cvssScore);
      }
      if (!description && nvd.description) description = nvd.description;
      if (!affectedProducts && nvd.affected_products) affectedProducts = nvd.affected_products;
    }
  }

  if (cvssScore === null || !affectedProducts) {
    const gh = await fetchGitHubAdvisories(cveId, endpoints).catch(() => null);
    if (gh) {
      sources.push('GitHub Advisory');
      if (cvssScore === null && typeof gh.cvss_score === 'number' && gh.cvss_score > 0) {
        cvssScore = gh.cvss_score;
        cvssSeverity = severityFromCvss(cvssScore);
      }
      if (!affectedProducts && gh.packages.length > 0) {
        affectedProducts = gh.packages.join(', ');
      }
    }
  }

  if (!affectedProducts) {
    const osv = await fetchOsvAdvisory(cveId, endpoints).catch(() => null);
    if (osv && osv.packages.length > 0) {
      sources.push('OSV.dev');
      affectedProducts = osv.packages.join(', ');
    }
  }

  if (kevEntry && !description && kevEntry.shortDescription) {
    description = kevEntry.shortDescription;
  }
  if (kevEntry && !affectedProducts) {
    const prod = [kevEntry.vendorProject, kevEntry.product].filter(Boolean).join(' ').trim();
    if (prod) affectedProducts = prod;
  }

  let status: MatrixResolutionStatus = 'external';
  if (sources.length === 0 || (cvssScore === null && !description)) {
    status = 'not_found';
  } else if (cvssScore === null) {
    status = 'partial';
    cvssScore = inKev ? 7.5 : 5.0;
    cvssSeverity = inKev ? 'HIGH (KEV Est.)' : 'ESTIMATED';
  }

  return {
    cve_id: cveId,
    status,
    cvss_score: cvssScore,
    cvss_severity: cvssSeverity,
    in_kev: inKev,
    epss_score: epss?.epss_score,
    epss_percentile: epss?.epss_percentile,
    description: description || 'No public description retrieved from MITRE/NVD/GitHub/OSV.',
    affected_products: affectedProducts,
    sources_used: Array.from(new Set(sources)),
  };
}

function scoreRecordAcrossAssets(
  record: ResolvedCveRecord,
  assets: Asset[],
  config: ScoringConfig,
): BatchMatrixRow {
  if (record.cvss_score === null || record.status === 'not_found') {
    return {
      cve_id: record.cve_id,
      status: 'not_found',
      cvss_score: null,
      cvss_severity: 'UNKNOWN',
      in_kev: record.in_kev,
      epss_score: record.epss_score,
      epss_percentile: record.epss_percentile,
      description: record.description,
      affected_products: record.affected_products,
      sources_used: record.sources_used,
      asset_scores: {},
      max_score: null,
      min_score: null,
      avg_score: null,
      critical_count: 0,
      high_count: 0,
    };
  }

  const matchedAsset =
    (record.preferred_asset_id
      ? assets.find((a) => a.asset_id === record.preferred_asset_id)
      : undefined) ??
    matchVulnerabilityToAsset(
      { affected_products: record.affected_products, description: record.description },
      assets,
    );

  const assetScores: Record<string, MatrixAssetScore> = {};
  const numericScores: number[] = [];
  let criticalCount = 0;
  let highCount = 0;

  for (const asset of assets) {
    const breakdown = calculateFactorBreakdown(
      { cvss_score: record.cvss_score, in_kev: record.in_kev },
      asset,
      config,
    );
    const score = Number(breakdown.total_score.toFixed(3));
    const band = getRiskBand(breakdown.total_score, config);
    if (band === 'Critical') criticalCount += 1;
    else if (band === 'High') highCount += 1;
    numericScores.push(score);

    assetScores[asset.asset_id] = {
      asset_id: asset.asset_id,
      hostname: asset.hostname,
      score,
      band,
      is_matched: asset.asset_id === matchedAsset?.asset_id,
      breakdown,
    };
  }

  const maxScore = numericScores.length ? Math.max(...numericScores) : null;
  const minScore = numericScores.length ? Math.min(...numericScores) : null;
  const avgScore = numericScores.length
    ? Number((numericScores.reduce((acc, s) => acc + s, 0) / numericScores.length).toFixed(3))
    : null;

  return {
    cve_id: record.cve_id,
    status: record.status,
    cvss_score: Number(record.cvss_score.toFixed(1)),
    cvss_severity: record.cvss_severity,
    in_kev: record.in_kev,
    epss_score: record.epss_score,
    epss_percentile: record.epss_percentile,
    description: record.description,
    affected_products: record.affected_products,
    matched_asset_id: matchedAsset?.asset_id,
    matched_hostname: matchedAsset?.hostname,
    sources_used: record.sources_used,
    asset_scores: assetScores,
    max_score: maxScore,
    min_score: minScore,
    avg_score: avgScore,
    critical_count: criticalCount,
    high_count: highCount,
  };
}

export async function evaluateBatchMatrix(params: {
  cveIds: string[];
  localVulns: Vulnerability[];
  assets: Asset[];
  scoringConfig: ScoringConfig;
  kevCatalog: KevCatalogSummary | null;
  onProgress?: (progress: BatchProgress) => void;
  signal?: AbortSignal;
}): Promise<BatchMatrixRow[]> {
  const { cveIds, localVulns, assets, scoringConfig, kevCatalog, onProgress, signal } = params;
  const total = cveIds.length;
  const localMap = new Map<string, Vulnerability>();
  for (const v of localVulns) {
    localMap.set(v.cve_id.toUpperCase(), v);
  }

  onProgress?.({
    total,
    completed: 0,
    cachedCount: 0,
    externalResolvedCount: 0,
    notFoundCount: 0,
    phase: 'preparing',
  });

  const liveKev =
    kevCatalog ?? (await fetchLiveCisaKevCatalog(scoringConfig.external_apis).catch(() => null));

  const resolvedMap = new Map<string, ResolvedCveRecord>();
  const missingIds: string[] = [];

  for (const id of cveIds) {
    const local = localMap.get(id);
    if (local) {
      const inKev = Boolean(local.in_kev || liveKev?.byCve.has(id));
      const sources = ['Local Corpus'];
      if (inKev) sources.push('CISA KEV');
      resolvedMap.set(id, {
        cve_id: id,
        status: 'local',
        cvss_score: local.cvss_score,
        cvss_severity: local.cvss_severity,
        in_kev: inKev,
        epss_score: local.epss_score,
        epss_percentile: local.epss_percentile,
        description: local.description,
        affected_products: local.affected_products,
        preferred_asset_id: local.matched_asset_id,
        sources_used: Array.from(new Set([...(local.sources_used ?? []), ...sources])),
      });
    } else {
      missingIds.push(id);
    }
  }

  const cachedCount = resolvedMap.size;
  let externalResolvedCount = 0;
  let notFoundCount = 0;

  if (missingIds.length > 0) {
    const epssMap = new Map<string, { epss_score: number; epss_percentile: number }>();
    for (let i = 0; i < missingIds.length && !signal?.aborted; i += 50) {
      const chunk = missingIds.slice(i, i + 50);
      const batch = await fetchEpssBatch(chunk, scoringConfig.external_apis).catch(
        () => new Map<string, { epss_score: number; epss_percentile: number }>(),
      );
      batch.forEach((val, key) => epssMap.set(key, val));
    }

    let cursor = 0;
    const workerCount = Math.min(3, missingIds.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (cursor < missingIds.length) {
        if (signal?.aborted) return;
        const idx = cursor;
        cursor += 1;
        const id = missingIds[idx];
        onProgress?.({
          total,
          completed: cachedCount + externalResolvedCount + notFoundCount,
          cachedCount,
          externalResolvedCount,
          notFoundCount,
          currentCve: id,
          phase: 'resolving_external',
        });

        const record = await resolveExternalCve(id, scoringConfig, liveKev, epssMap);
        resolvedMap.set(id, record);
        if (record.status === 'not_found') {
          notFoundCount += 1;
        } else {
          externalResolvedCount += 1;
        }

        onProgress?.({
          total,
          completed: cachedCount + externalResolvedCount + notFoundCount,
          cachedCount,
          externalResolvedCount,
          notFoundCount,
          currentCve: id,
          phase: 'resolving_external',
        });

        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    });

    await Promise.all(workers);
  }

  onProgress?.({
    total,
    completed: resolvedMap.size,
    cachedCount,
    externalResolvedCount,
    notFoundCount,
    phase: 'scoring',
  });

  const rows = cveIds
    .filter((id) => resolvedMap.has(id))
    .map((id) => scoreRecordAcrossAssets(resolvedMap.get(id)!, assets, scoringConfig));

  onProgress?.({
    total,
    completed: rows.length,
    cachedCount,
    externalResolvedCount,
    notFoundCount,
    phase: 'done',
  });

  return rows;
}
