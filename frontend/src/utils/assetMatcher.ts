import { Asset, SecurityLog, Technique, Vulnerability } from '../types';

const GENERIC_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over',
  'server', 'client', 'software', 'system', 'systems', 'desktop', 'workstation',
  'laptop', 'service', 'services', 'application', 'applications', 'app',
  'edition', 'version', 'release', 'update', 'pack', 'build', 'enterprise',
  'standard', 'professional', 'pro', 'home', 'core', 'base', 'main',
  'internal', 'public', 'facing', 'primary', 'secondary', 'unknown',
  'cpe', 'lts', 'sp1', 'sp2', 'x86', 'x64', 'amd64', 'arm64',
]);

const CRIT_ORDER: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  unknown: 0,
};

const EXPO_ORDER: Record<string, number> = {
  internet_facing: 4,
  dmz: 3,
  internal: 2,
  restricted: 1,
  air_gapped: 0,
};

function addTokensFromText(raw: string, target: Set<string>, limit?: number): void {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9.+_-]+/g, ' ').trim();
  if (!cleaned || cleaned === '*') return;

  if (!GENERIC_STOPWORDS.has(cleaned) && cleaned.length >= 2) {
    target.add(cleaned);
  }

  const parts = cleaned.split(/[\s/_-]+/);
  let added = 0;
  for (const part of parts) {
    const trimmed = part.replace(/^\.+|\.+$/g, '');
    if (
      trimmed.length >= 3 &&
      !/^\d+$/.test(trimmed) &&
      !GENERIC_STOPWORDS.has(trimmed)
    ) {
      target.add(trimmed);
      added++;
      if (limit !== undefined && added >= limit) break;
    }
  }
}

export function extractVulnerabilityKeywords(
  affectedProducts = '',
  description = '',
  vendorProject = '',
  product = '',
): { structured: Set<string>; descriptive: Set<string> } {
  const structured = new Set<string>();
  const descriptive = new Set<string>();

  if (vendorProject) addTokensFromText(vendorProject, structured);
  if (product) addTokensFromText(product, structured);

  if (affectedProducts) {
    for (const entry of affectedProducts.split(/[;\n]+/)) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('cpe:')) {
        const segments = trimmed.split(':');
        for (const idx of [3, 4]) {
          if (idx < segments.length && segments[idx] && segments[idx] !== '*') {
            addTokensFromText(segments[idx].replace(/[_-]/g, ' '), structured);
          }
        }
      } else {
        for (const chunk of trimmed.split(',')) {
          addTokensFromText(chunk, structured);
        }
      }
    }
  }

  if (description) {
    addTokensFromText(description, descriptive, 40);
    for (const kw of structured) {
      descriptive.delete(kw);
    }
  }

  return { structured, descriptive };
}

function normalizeListField(field?: string | string[]): string[] {
  if (!field) return [];
  if (Array.isArray(field)) return field.map((s) => String(s));
  return field.split('|').map((s) => s.trim()).filter(Boolean);
}

/**
 * Dynamically matches a CVE (from NVD/KEV/custom input) against enterprise
 * asset inventory metadata (`software`, `tags`, `type`, `os`, `notes`).
 * Mirrors Python `src.assets.inventory.match_vulnerability_to_asset`.
 */
export function matchVulnerabilityToAsset(
  params: {
    affected_products?: string;
    description?: string;
    vendor_project?: string;
    product?: string;
  },
  assets: Asset[],
): Asset | undefined {
  if (!assets.length) return undefined;

  const { structured, descriptive } = extractVulnerabilityKeywords(
    params.affected_products || '',
    params.description || '',
    params.vendor_project || '',
    params.product || '',
  );

  if (structured.size === 0 && descriptive.size === 0) return undefined;

  let bestAsset: Asset | undefined;
  let bestScore = 0;
  let bestCrit = -1;
  let bestExpo = -1;

  for (const asset of assets) {
    const swList = normalizeListField(asset.software).map((s) => s.toLowerCase());
    const swNoVersions = swList
      .map((s) => s.replace(/\b\d+(?:\.\d+)+\b/g, ' '))
      .join(' ');

    const swTokens = new Set<string>();
    for (const tok of swNoVersions.split(/[^a-z0-9]+/)) {
      if (tok.length >= 3 && !GENERIC_STOPWORDS.has(tok)) swTokens.add(tok);
    }

    const tagTokens = new Set<string>();
    for (const rawTag of normalizeListField(asset.tags)) {
      for (const tok of rawTag.toLowerCase().split(/[^a-z0-9]+/)) {
        if (tok.length >= 2 && !GENERIC_STOPWORDS.has(tok)) tagTokens.add(tok);
      }
    }

    const metaText = `${asset.os || ''} ${asset.type || ''} ${asset.notes || ''}`.toLowerCase();
    const metaTokens = new Set<string>();
    for (const tok of metaText.split(/[^a-z0-9]+/)) {
      if (tok.length >= 3 && !GENERIC_STOPWORDS.has(tok)) metaTokens.add(tok);
    }

    let score = 0;
    for (const kw of structured) {
      if (kw.includes(' ') && swNoVersions.includes(kw)) {
        score += 10;
      } else if (swTokens.has(kw) || (kw.length >= 4 && swList.some((s) => s.includes(kw)))) {
        score += 6;
      } else if (tagTokens.has(kw)) {
        score += 4;
      } else if (metaTokens.has(kw)) {
        score += 2;
      }
    }

    for (const kw of descriptive) {
      if (swTokens.has(kw)) {
        score += 3;
      } else if (tagTokens.has(kw)) {
        score += 1;
      }
    }

    if (score <= 0) continue;

    const crit = CRIT_ORDER[asset.criticality] ?? 0;
    const expo = EXPO_ORDER[asset.exposure] ?? 0;

    if (
      score > bestScore ||
      (score === bestScore && crit > bestCrit) ||
      (score === bestScore && crit === bestCrit && expo > bestExpo)
    ) {
      bestScore = score;
      bestCrit = crit;
      bestExpo = expo;
      bestAsset = asset;
    }
  }

  return bestAsset;
}

const CWE_CONCEPT_HINTS: Array<{ pattern: RegExp; hints: string[] }> = [
  { pattern: /\b(CWE-77|CWE-78|CWE-94|CWE-95|CWE-917)\b/i, hints: ['command', 'scripting', 'interpreter', 'shell', 'execution'] },
  { pattern: /\b(CWE-89)\b/i, hints: ['sql', 'exploit public-facing', 'database', 'injection'] },
  { pattern: /\b(CWE-287|CWE-306|CWE-798|CWE-255|CWE-522)\b/i, hints: ['valid accounts', 'credential', 'authentication', 'access'] },
  { pattern: /\b(CWE-264|CWE-269|CWE-250|CWE-732)\b/i, hints: ['privilege escalation', 'exploitation'] },
  { pattern: /\b(CWE-22|CWE-434)\b/i, hints: ['web shell', 'file', 'server software component', 'upload'] },
  { pattern: /\b(CWE-119|CWE-120|CWE-125|CWE-416|CWE-787|CWE-502)\b/i, hints: ['exploitation', 'exploit public-facing', 'remote'] },
  { pattern: /\b(CWE-200|CWE-312|CWE-532)\b/i, hints: ['unsecured credentials', 'collection', 'discovery', 'disclosure'] },
];

/**
 * Dynamically correlates a vulnerability, target asset, and SIEM telemetry
 * against the full loaded MITRE ATT&CK Enterprise technique corpus.
 */
export function correlateAttackTechniques(
  vuln: Vulnerability,
  asset: Asset | undefined,
  techniques: Technique[],
  logs: SecurityLog[],
  limit = 6,
): Technique[] {
  if (!techniques.length) return [];

  const observedTechIds = new Set(
    logs
      .filter((l) => !l.is_noise && l.technique_id)
      .map((l) => l.technique_id.toUpperCase()),
  );

  const vector = (vuln.cvss_vector || '').toUpperCase();
  const cweJoined = (vuln.cwe_ids || []).join(' ');
  const combinedText = `${vuln.description || ''} ${vuln.affected_products || ''} ${cweJoined} ${
    asset?.notes || ''
  }`.toLowerCase();

  const boostedTerms = new Set<string>();
  for (const rule of CWE_CONCEPT_HINTS) {
    if (rule.pattern.test(cweJoined)) {
      rule.hints.forEach((h) => boostedTerms.add(h));
    }
  }

  if (vector.includes('AV:N')) {
    boostedTerms.add('public-facing');
    boostedTerms.add('initial access');
  } else if (vector.includes('AV:L')) {
    boostedTerms.add('privilege escalation');
    boostedTerms.add('local');
  }

  const textPhrases = [
    ['remote code execution', ['command', 'scripting', 'exploit public-facing']],
    ['command injection', ['command', 'scripting', 'interpreter', 'unix shell']],
    ['powershell', ['powershell', 'command']],
    ['web shell', ['web shell', 'server software component']],
    ['authentication bypass', ['valid accounts', 'credentials', 'external remote services']],
    ['privilege escalation', ['privilege escalation', 'exploitation for privilege escalation']],
    ['memory corruption', ['exploitation', 'client execution']],
    ['buffer overflow', ['exploitation', 'exploit public-facing']],
    ['vpn', ['external remote services', 'valid accounts']],
    ['sql injection', ['exploit public-facing', 'data from information repositories']],
  ] as const;

  for (const [needle, targets] of textPhrases) {
    if (combinedText.includes(needle)) {
      targets.forEach((t) => boostedTerms.add(t));
    }
  }

  const scored: Array<{ tech: Technique; score: number }> = [];
  for (const tech of techniques) {
    let score = 0;
    const tidUpper = tech.id.toUpperCase();
    const hay = `${tech.name} ${tech.tactics} ${tech.description}`.toLowerCase();

    if (observedTechIds.has(tidUpper)) {
      score += 50;
    }

    for (const term of boostedTerms) {
      if (tech.name.toLowerCase().includes(term)) {
        score += 10;
      } else if (hay.includes(term)) {
        score += 4;
      }
    }

    if (asset?.exposure === 'internet_facing' && hay.includes('initial access')) {
      score += 3;
    }

    // Prefer parent techniques slightly over ultra-niche subtechniques unless directly observed
    if (score > 0 && !tidUpper.includes('.')) {
      score += 2;
    }

    if (score > 0) {
      scored.push({ tech, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.tech.id.localeCompare(b.tech.id));
  if (scored.length > 0) {
    return scored.slice(0, limit).map((s) => s.tech);
  }

  // Fallback by attack vector / exposure using real loaded catalogue entries
  const fallbackNeedle = vector.includes('AV:N')
    ? 'public-facing'
    : vector.includes('AV:L')
    ? 'privilege escalation'
    : 'execution';
  const matches = techniques.filter((t) =>
    `${t.name} ${t.tactics}`.toLowerCase().includes(fallbackNeedle),
  );
  return (matches.length ? matches : techniques).slice(0, limit);
}
