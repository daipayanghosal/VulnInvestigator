import {
  ExternalApiEndpoints,
  KevCatalogSummary,
  KevEntry,
  Severity,
} from '../types';

export const DEFAULT_EXTERNAL_APIS: ExternalApiEndpoints = {
  nvd_base_url: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
  kev_url:
    'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json',
  kev_official_url:
    'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  epss_url: 'https://api.first.org/data/v1/epss',
  cve_org_url: 'https://cveawg.mitre.org/api/cve',
  osv_url: 'https://api.osv.dev/v1/vulns',
  github_advisories_url: 'https://api.github.com/advisories',
  attack_url:
    'https://raw.githubusercontent.com/mitre/cti/master/enterprise-attack/enterprise-attack.json',
};

const KEV_SESSION_STORAGE_KEY = 'vi_live_cisa_kev_v1';
const KEV_TTL_MS = 30 * 60 * 1000;

let inMemoryKevCache: KevCatalogSummary | null = null;
let inFlightKevPromise: Promise<KevCatalogSummary> | null = null;

interface RawCisaKevPayload {
  catalogVersion?: string;
  dateReleased?: string;
  count?: number;
  vulnerabilities?: KevEntry[];
}

function hydrateKevSummary(
  payload: RawCisaKevPayload,
  sourceUrl: string,
  syncedAt = new Date().toISOString(),
): KevCatalogSummary {
  const byCve = new Map<string, KevEntry>();
  const list = Array.isArray(payload.vulnerabilities) ? payload.vulnerabilities : [];
  for (const item of list) {
    const id = String(item.cveID || '').trim().toUpperCase();
    if (id) {
      byCve.set(id, { ...item, cveID: id });
    }
  }
  return {
    catalogVersion: String(payload.catalogVersion || 'live'),
    dateReleased: String(payload.dateReleased || ''),
    count: byCve.size || Number(payload.count || 0),
    byCve,
    sourceUrl,
    syncedAt,
  };
}

/**
 * Fetches the live CISA Known Exploited Vulnerabilities (KEV) catalogue via
 * the CORS-enabled official `cisagov/kev-data` feed and caches it in session storage.
 */
export async function fetchLiveCisaKevCatalog(
  endpoints: ExternalApiEndpoints = DEFAULT_EXTERNAL_APIS,
  forceRefresh = false,
): Promise<KevCatalogSummary> {
  if (!forceRefresh && inMemoryKevCache) {
    const age = Date.now() - Date.parse(inMemoryKevCache.syncedAt);
    if (!Number.isNaN(age) && age < KEV_TTL_MS) {
      return inMemoryKevCache;
    }
  }

  if (!forceRefresh && typeof window !== 'undefined') {
    try {
      const cachedRaw = window.sessionStorage.getItem(KEV_SESSION_STORAGE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as {
          syncedAt: string;
          sourceUrl: string;
          payload: RawCisaKevPayload;
        };
        const age = Date.now() - Date.parse(parsed.syncedAt);
        if (!Number.isNaN(age) && age < KEV_TTL_MS && parsed.payload?.vulnerabilities?.length) {
          inMemoryKevCache = hydrateKevSummary(parsed.payload, parsed.sourceUrl, parsed.syncedAt);
          return inMemoryKevCache;
        }
      }
    } catch {
      // Ignore storage errors and proceed with live fetch
    }
  }

  if (!forceRefresh && inFlightKevPromise) {
    return inFlightKevPromise;
  }

  const kevUrl = endpoints.kev_url || DEFAULT_EXTERNAL_APIS.kev_url;
  inFlightKevPromise = (async () => {
    const res = await fetch(kevUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`CISA KEV feed returned HTTP ${res.status}`);
    }
    const payload = (await res.json()) as RawCisaKevPayload;
    const syncedAt = new Date().toISOString();
    const summary = hydrateKevSummary(payload, kevUrl, syncedAt);
    inMemoryKevCache = summary;

    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(
          KEV_SESSION_STORAGE_KEY,
          JSON.stringify({ syncedAt, sourceUrl: kevUrl, payload }),
        );
      } catch {
        // Quota exceeded on private browsing; keep in-memory cache
      }
    }
    return summary;
  })();

  try {
    return await inFlightKevPromise;
  } finally {
    inFlightKevPromise = null;
  }
}

export interface ExternalCveLookupResult {
  cve_id: string;
  description: string;
  cvss_score: number | null;
  cvss_severity: Severity;
  cvss_vector: string;
  affected_products: string;
  cwe_ids: string[];
  published_date: string;
  in_kev: boolean;
  kev_entry?: KevEntry;
  epss_score?: number;
  epss_percentile?: number;
  aliases: string[];
  references: string[];
  sources_used: string[];
}

export async function fetchNvdCve(
  cveId: string,
  endpoints: ExternalApiEndpoints = DEFAULT_EXTERNAL_APIS,
): Promise<Partial<ExternalCveLookupResult> | null> {
  const cleanId = cveId.trim().toUpperCase();
  const baseUrl = endpoints.nvd_base_url || DEFAULT_EXTERNAL_APIS.nvd_base_url;
  const res = await fetch(`${baseUrl}?cveId=${encodeURIComponent(cleanId)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;

  const data = await res.json();
  const entry = data?.vulnerabilities?.[0]?.cve;
  if (!entry) return null;

  const descriptions: Array<{ lang?: string; value?: string }> = entry.descriptions || [];
  const enDesc = descriptions.find((d) => d.lang === 'en') || descriptions[0];
  const metrics = entry.metrics || {};

  let cvssScore: number | null = null;
  let cvssSeverity: Severity = 'UNKNOWN';
  let cvssVector = '';

  for (const key of ['cvssMetricV31', 'cvssMetricV30']) {
    const arr = metrics[key];
    if (Array.isArray(arr) && arr.length > 0) {
      const primary = arr.find((m) => m.type === 'Primary') || arr[0];
      const cvssData = primary.cvssData || {};
      if (typeof cvssData.baseScore === 'number') {
        cvssScore = cvssData.baseScore;
        cvssSeverity = (cvssData.baseSeverity || 'UNKNOWN').toUpperCase() as Severity;
        cvssVector = String(cvssData.vectorString || '');
        break;
      }
    }
  }

  if (cvssScore === null && Array.isArray(metrics.cvssMetricV2) && metrics.cvssMetricV2.length > 0) {
    const primary = metrics.cvssMetricV2[0];
    const cvssData = primary.cvssData || {};
    if (typeof cvssData.baseScore === 'number') {
      cvssScore = cvssData.baseScore;
      cvssSeverity = (primary.baseSeverity || 'MEDIUM').toUpperCase() as Severity;
      cvssVector = String(cvssData.vectorString || '');
    }
  }

  const products = new Set<string>();
  for (const cfg of entry.configurations || []) {
    for (const node of cfg.nodes || []) {
      for (const match of node.cpeMatch || []) {
        const crit = String(match.criteria || '');
        const parts = crit.split(':');
        if (parts.length >= 5) {
          const entryLabel = `${parts[3]} ${parts[4]}`.replace(/_/g, ' ').trim();
          if (entryLabel) products.add(entryLabel);
        }
      }
    }
  }

  const cwes = new Set<string>();
  for (const w of entry.weaknesses || []) {
    for (const d of w.description || []) {
      const val = String(d.value || '').trim();
      if (val.startsWith('CWE-')) cwes.add(val);
    }
  }

  const refs: string[] = (entry.references || [])
    .map((r: { url?: string }) => r.url)
    .filter((u: unknown): u is string => typeof u === 'string' && u.length > 0)
    .slice(0, 6);

  return {
    cve_id: cleanId,
    description: enDesc?.value || '',
    cvss_score: cvssScore,
    cvss_severity: cvssSeverity,
    cvss_vector: cvssVector,
    affected_products: Array.from(products).slice(0, 8).join(', '),
    cwe_ids: Array.from(cwes),
    published_date: String(entry.published || '').slice(0, 10),
    references: refs,
  };
}

export async function fetchMitreCveOrg(
  cveId: string,
  endpoints: ExternalApiEndpoints = DEFAULT_EXTERNAL_APIS,
): Promise<Partial<ExternalCveLookupResult> | null> {
  const cleanId = cveId.trim().toUpperCase();
  const baseUrl = (endpoints.cve_org_url || DEFAULT_EXTERNAL_APIS.cve_org_url).replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/${encodeURIComponent(cleanId)}`);
  if (!res.ok) return null;

  const payload = await res.json();
  const cna = payload?.containers?.cna;
  const meta = payload?.cveMetadata || {};
  if (!cna) return null;

  const descs: Array<{ lang?: string; value?: string }> = cna.descriptions || [];
  const enDesc = descs.find((d) => (d.lang || '').startsWith('en')) || descs[0];

  let cvssScore: number | null = null;
  let cvssSeverity: Severity = 'UNKNOWN';
  let cvssVector = '';
  for (const metric of cna.metrics || []) {
    const block = metric.cvssV3_1 || metric.cvssV3_0 || metric.cvssV4_0;
    if (block && typeof block.baseScore === 'number') {
      cvssScore = block.baseScore;
      cvssSeverity = String(block.baseSeverity || 'UNKNOWN').toUpperCase() as Severity;
      cvssVector = String(block.vectorString || '');
      break;
    }
  }

  const affected = new Set<string>();
  for (const item of cna.affected || []) {
    const combined = [item.vendor, item.product]
      .filter((s) => s && String(s).toLowerCase() !== 'n/a')
      .join(' ')
      .trim();
    if (combined) affected.add(combined);
  }

  const cwes = new Set<string>();
  for (const pt of cna.problemTypes || []) {
    for (const d of pt.descriptions || []) {
      if (d.cweId) cwes.add(String(d.cweId));
    }
  }

  const refs: string[] = (cna.references || [])
    .map((r: { url?: string }) => r.url)
    .filter((u: unknown): u is string => typeof u === 'string' && u.length > 0)
    .slice(0, 6);

  return {
    cve_id: cleanId,
    description: enDesc?.value || '',
    cvss_score: cvssScore,
    cvss_severity: cvssSeverity,
    cvss_vector: cvssVector,
    affected_products: Array.from(affected).slice(0, 8).join(', '),
    cwe_ids: Array.from(cwes),
    published_date: String(meta.datePublished || '').slice(0, 10),
    references: refs,
  };
}

export async function fetchEpssBatch(
  cveIds: string[],
  endpoints: ExternalApiEndpoints = DEFAULT_EXTERNAL_APIS,
): Promise<Map<string, { epss_score: number; epss_percentile: number }>> {
  const map = new Map<string, { epss_score: number; epss_percentile: number }>();
  if (!cveIds.length) return map;

  const baseUrl = endpoints.epss_url || DEFAULT_EXTERNAL_APIS.epss_url;
  const cleanList = cveIds.map((c) => c.trim().toUpperCase()).filter(Boolean).slice(0, 50);
  if (!cleanList.length) return map;

  const res = await fetch(`${baseUrl}?cve=${encodeURIComponent(cleanList.join(','))}`);
  if (!res.ok) return map;

  const payload = await res.json();
  for (const row of payload?.data || []) {
    const id = String(row.cve || '').toUpperCase();
    const score = Number(row.epss);
    const pct = Number(row.percentile);
    if (id && Number.isFinite(score)) {
      map.set(id, {
        epss_score: score,
        epss_percentile: Number.isFinite(pct) ? pct : 0,
      });
    }
  }
  return map;
}

export async function fetchOsvAdvisory(
  cveId: string,
  endpoints: ExternalApiEndpoints = DEFAULT_EXTERNAL_APIS,
): Promise<{ aliases: string[]; packages: string[]; references: string[] } | null> {
  const cleanId = cveId.trim().toUpperCase();
  const baseUrl = (endpoints.osv_url || DEFAULT_EXTERNAL_APIS.osv_url).replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/${encodeURIComponent(cleanId)}`);
  if (!res.ok) return null;

  const payload = await res.json();
  const packages: string[] = [];
  for (const aff of payload?.affected || []) {
    const eco = aff?.package?.ecosystem || '';
    const name = aff?.package?.name || '';
    const label = eco && name ? `${eco}:${name}` : name;
    if (label && !packages.includes(label)) packages.push(label);
  }
  const refs: string[] = (payload?.references || [])
    .map((r: { url?: string }) => r.url)
    .filter((u: unknown): u is string => typeof u === 'string' && u.length > 0)
    .slice(0, 4);

  return {
    aliases: Array.isArray(payload?.aliases) ? payload.aliases : [],
    packages: packages.slice(0, 8),
    references: refs,
  };
}

export async function fetchGitHubAdvisories(
  cveId: string,
  endpoints: ExternalApiEndpoints = DEFAULT_EXTERNAL_APIS,
): Promise<{
  aliases: string[];
  packages: string[];
  cwes: string[];
  cvss_score: number | null;
  cvss_vector: string;
} | null> {
  const cleanId = cveId.trim().toUpperCase();
  const baseUrl = endpoints.github_advisories_url || DEFAULT_EXTERNAL_APIS.github_advisories_url;
  const res = await fetch(`${baseUrl}?cve_id=${encodeURIComponent(cleanId)}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) return null;

  const items = await res.json();
  if (!Array.isArray(items) || !items.length) return null;

  const first = items[0];
  const aliases = first.ghsa_id ? [String(first.ghsa_id)] : [];
  const packages: string[] = [];
  for (const v of first.vulnerabilities || []) {
    const eco = v?.package?.ecosystem || '';
    const name = v?.package?.name || '';
    const label = eco && name ? `${eco}:${name}` : name;
    if (label && !packages.includes(label)) packages.push(label);
  }
  const cwes: string[] = (first.cwes || [])
    .map((c: { cwe_id?: string }) => c.cwe_id)
    .filter((c: unknown): c is string => typeof c === 'string' && c.length > 0);

  return {
    aliases,
    packages: packages.slice(0, 8),
    cwes,
    cvss_score: typeof first?.cvss?.score === 'number' ? first.cvss.score : null,
    cvss_vector: String(first?.cvss?.vector_string || ''),
  };
}

/**
 * Multi-catalogue aggregator: queries NIST NVD v2, Live CISA KEV, FIRST EPSS,
 * and falls back / enriches from MITRE CVE.org, OSV, and GitHub Advisories.
 */
export async function lookupCveFromExternalApis(
  cveId: string,
  options?: { endpoints?: ExternalApiEndpoints; cachedKevSummary?: KevCatalogSummary | null },
): Promise<ExternalCveLookupResult> {
  const cleanId = cveId.trim().toUpperCase();
  const endpoints = options?.endpoints || DEFAULT_EXTERNAL_APIS;

  const [nvdSettled, kevSettled, epssSettled, cveOrgSettled, osvSettled, ghSettled] =
    await Promise.allSettled([
      fetchNvdCve(cleanId, endpoints),
      options?.cachedKevSummary
        ? Promise.resolve(options.cachedKevSummary)
        : fetchLiveCisaKevCatalog(endpoints),
      fetchEpssBatch([cleanId], endpoints),
      fetchMitreCveOrg(cleanId, endpoints),
      fetchOsvAdvisory(cleanId, endpoints),
      fetchGitHubAdvisories(cleanId, endpoints),
    ]);

  const nvd = nvdSettled.status === 'fulfilled' ? nvdSettled.value : null;
  const kevSummary = kevSettled.status === 'fulfilled' ? kevSettled.value : null;
  const epssMap = epssSettled.status === 'fulfilled' ? epssSettled.value : null;
  const cveOrg = cveOrgSettled.status === 'fulfilled' ? cveOrgSettled.value : null;
  const osv = osvSettled.status === 'fulfilled' ? osvSettled.value : null;
  const gh = ghSettled.status === 'fulfilled' ? ghSettled.value : null;

  const sourcesUsed: string[] = [];
  if (nvd) sourcesUsed.push('NIST NVD v2');
  if (kevSummary) sourcesUsed.push(`CISA KEV (${kevSummary.catalogVersion})`);
  const epss = epssMap?.get(cleanId);
  if (epss) sourcesUsed.push('FIRST EPSS');
  if (cveOrg) sourcesUsed.push('MITRE CVE.org');
  if (osv) sourcesUsed.push('OSV');
  if (gh) sourcesUsed.push('GitHub Advisories');

  const kevEntry = kevSummary?.byCve.get(cleanId);

  const cvssScore =
    nvd?.cvss_score ??
    cveOrg?.cvss_score ??
    gh?.cvss_score ??
    null;

  const cvssSeverity: Severity =
    nvd?.cvss_severity && nvd.cvss_severity !== 'UNKNOWN'
      ? nvd.cvss_severity
      : cveOrg?.cvss_severity && cveOrg.cvss_severity !== 'UNKNOWN'
      ? cveOrg.cvss_severity
      : cvssScore !== null
      ? cvssScore >= 9.0
        ? 'CRITICAL'
        : cvssScore >= 7.0
        ? 'HIGH'
        : cvssScore >= 4.0
        ? 'MEDIUM'
        : 'LOW'
      : 'UNKNOWN';

  const cvssVector = nvd?.cvss_vector || cveOrg?.cvss_vector || gh?.cvss_vector || '';
  const description =
    nvd?.description ||
    cveOrg?.description ||
    kevEntry?.shortDescription ||
    '';

  const kevProd = [kevEntry?.vendorProject, kevEntry?.product].filter(Boolean).join(' ').trim();
  const affectedProducts =
    nvd?.affected_products ||
    cveOrg?.affected_products ||
    gh?.packages.join(', ') ||
    osv?.packages.join(', ') ||
    kevProd ||
    '';

  const cwes = Array.from(
    new Set([
      ...(nvd?.cwe_ids || []),
      ...(cveOrg?.cwe_ids || []),
      ...(gh?.cwes || []),
      ...(kevEntry?.cwes || []),
    ]),
  );

  const aliases = Array.from(
    new Set([...(osv?.aliases || []), ...(gh?.aliases || [])]),
  );

  const references = Array.from(
    new Set([
      ...(nvd?.references || []),
      ...(cveOrg?.references || []),
      ...(osv?.references || []),
    ]),
  ).slice(0, 8);

  if (!nvd && !cveOrg && !kevEntry && !osv && !gh) {
    throw new Error(`No vulnerability metadata found for ${cleanId} across external catalogues.`);
  }

  return {
    cve_id: cleanId,
    description,
    cvss_score: cvssScore,
    cvss_severity: cvssSeverity,
    cvss_vector: cvssVector,
    affected_products: affectedProducts,
    cwe_ids: cwes,
    published_date: nvd?.published_date || cveOrg?.published_date || kevEntry?.dateAdded || '',
    in_kev: Boolean(kevEntry),
    kev_entry: kevEntry,
    epss_score: epss?.epss_score,
    epss_percentile: epss?.epss_percentile,
    aliases,
    references,
    sources_used: sourcesUsed,
  };
}
