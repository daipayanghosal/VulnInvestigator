import {
  Asset,
  InvestigationReport,
  InvestigationSection,
  SecurityLog,
  Technique,
  Vulnerability,
} from '../types';

const STORAGE_KEY = 'vuln_gemini_api_key';
const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
] as const;

let cachedSamples: Record<string, InvestigationReport> | null = null;

export function getStoredApiKey(): string {
  return localStorage.getItem(STORAGE_KEY) || '';
}

export function setStoredApiKey(key: string): void {
  if (key.trim()) {
    localStorage.setItem(STORAGE_KEY, key.trim());
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

async function loadSampleInvestigations(): Promise<Record<string, InvestigationReport>> {
  if (cachedSamples) return cachedSamples;
  try {
    const res = await fetch('./data/sample_investigations.json');
    if (res.ok) {
      cachedSamples = (await res.json()) as Record<string, InvestigationReport>;
      return cachedSamples;
    }
  } catch {
    // Offline or absent reference cache
  }
  cachedSamples = {};
  return cachedSamples;
}

export function buildInvestigationPrompt(
  vuln: Vulnerability,
  asset: Asset,
  techniques: Technique[],
  logs: SecurityLog[],
): { systemPrompt: string; userPrompt: string; evidenceBundleStr: string; validEntities: string[] } {
  const signalLogs = logs.filter((l) => !l.is_noise);
  const noiseLogs = logs.filter((l) => l.is_noise);

  const evidenceObj = {
    vulnerability: {
      cve_id: vuln.cve_id,
      cvss_score: vuln.cvss_score,
      cvss_severity: vuln.cvss_severity,
      cvss_vector: vuln.cvss_vector,
      in_kev: vuln.in_kev,
      epss_score: vuln.epss_score,
      cwe_ids: vuln.cwe_ids,
      contextual_risk_score: vuln.risk_score,
      contextual_risk_band: vuln.risk_band,
      rank_cvss: vuln.rank_cvss,
      rank_contextual: vuln.rank_contextual,
      rank_displacement: vuln.rank_displacement,
      description: vuln.description,
      affected_products: vuln.affected_products,
      kev_required_action: vuln.kev_required_action,
    },
    target_asset: {
      asset_id: asset.asset_id,
      hostname: asset.hostname,
      ip: asset.ip,
      os: asset.os,
      software: asset.software,
      criticality: asset.criticality,
      exposure: asset.exposure,
      owner: asset.owner,
      notes: asset.notes,
    },
    matched_techniques: techniques.map((t) => ({
      id: t.id,
      name: t.name,
      tactics: t.tactics,
    })),
    telemetry_signals: signalLogs.slice(0, 6).map((l) => ({
      event_id: l.event_id,
      timestamp: l.timestamp,
      source_ip: l.source_ip,
      event_type: l.event_type,
      technique_id: l.technique_id,
      description: l.description,
      raw_log: l.raw_log,
    })),
    noise_events_filtered: noiseLogs.length,
  };

  const evidenceBundleStr = JSON.stringify(evidenceObj, null, 2);
  const validEntities = Array.from(
    new Set(
      [
        vuln.cve_id,
        asset.asset_id,
        asset.hostname,
        asset.ip,
        ...techniques.map((t) => t.id),
        ...signalLogs.slice(0, 6).flatMap((l) => [l.event_id, l.source_ip]),
      ].filter(Boolean),
    ),
  );

  const systemPrompt = `You are a Principal Incident Response & Cybersecurity Risk Intelligence Analyst.
Produce a detailed, evidence-grounded Threat Investigation & Remediation Brief.

CRITICAL GROUNDING RULES:
1. Reference ONLY verified entities from the provided Evidence Bundle (CVE IDs, Asset IDs, hostnames, IP addresses, MITRE ATT&CK technique IDs, CWE IDs, EPSS/CVSS/Contextual scores, and SIEM event IDs).
2. If you infer any speculative hypothesis or unverified attribution beyond the Evidence Bundle, explicitly mark that sentence with [UNSUPPORTED].
3. Return strict Markdown containing these 5 numbered headers (##):
## 1. Threat Hypothesis & Initial Attack Vector
## 2. Telemetry Evidence Analysis & Signal-to-Noise Discrimination
## 3. Defensive SIEM Log Verification Queries (Splunk SPL & Elasticsearch)
## 4. Actionable Remediation & Containment Plan
## 5. Evidence-Grounding Confidence Assessment`;

  const userPrompt = `Analyze the following verified security evidence bundle and write the 5-section briefing:\n\n\`\`\`json\n${evidenceBundleStr}\n\`\`\``;

  return { systemPrompt, userPrompt, evidenceBundleStr, validEntities };
}

export function validateReportClaims(
  text: string,
  validEntities: string[],
  evidenceBundleStr = '',
): {
  citations: string[];
  unsupportedClaims: string[];
  groundingScore: number;
  sections: InvestigationSection[];
} {
  const cveMatches = text.match(/CVE-\d{4}-\d{4,7}/gi) || [];
  const techMatches = text.match(/T\d{4}(?:\.\d{3})?/g) || [];
  const assetMatches = text.match(/(?:SRV|WS|APP|DB|NET|FW)-[A-Z0-9-]+/gi) || [];
  const ipMatches = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || [];
  const evMatches = text.match(/(?:[0-9a-f]{8}-[0-9a-f]{4}|ev-\d{3})/gi) || [];

  const allExtracted = Array.from(
    new Set([...cveMatches, ...techMatches, ...assetMatches, ...ipMatches, ...evMatches]),
  );

  const lowerBundle = evidenceBundleStr.toLowerCase();
  const allowedLower = new Set(validEntities.map((e) => e.toLowerCase()));

  const verifiedCitations = allExtracted.filter((token) => {
    const low = token.toLowerCase();
    return allowedLower.has(low) || (lowerBundle.length > 0 && lowerBundle.includes(low));
  });

  const unsupportedEntities = allExtracted.filter(
    (token) => !verifiedCitations.includes(token),
  );

  const unsupportedClaims: string[] = [];
  const lines = text.split('\n');
  for (const line of lines) {
    if (line.includes('[UNSUPPORTED]')) {
      unsupportedClaims.push(line.replace(/\[UNSUPPORTED\]/g, '').replace(/[*#-]/g, '').trim());
    }
  }
  for (const unverified of unsupportedEntities) {
    unsupportedClaims.push(`Unverified entity citation outside Evidence Bundle: ${unverified}`);
  }

  const sections: InvestigationSection[] = [];
  const sectionRegex = /(?:^|\n)##\s*(\d+\.\s*[^\n]+)\n([\s\S]*?)(?=\n##\s*\d+\.|$)/g;
  let match: RegExpExecArray | null;
  while ((match = sectionRegex.exec(text)) !== null) {
    sections.push({
      title: match[1].trim(),
      content: match[2].trim(),
    });
  }

  if (sections.length === 0) {
    sections.push({
      title: '1. Complete Intelligence Report',
      content: text.trim(),
    });
  }

  const totalChecked = verifiedCitations.length + unsupportedClaims.length;
  const groundingScore =
    totalChecked === 0
      ? 0
      : Math.max(40, Math.min(99.5, (verifiedCitations.length / totalChecked) * 100));

  return {
    citations: verifiedCitations,
    unsupportedClaims,
    groundingScore: Number(groundingScore.toFixed(1)),
    sections,
  };
}

export async function runGeminiInvestigation(
  vuln: Vulnerability,
  asset: Asset,
  techniques: Technique[],
  logs: SecurityLog[],
): Promise<InvestigationReport> {
  const apiKey = getStoredApiKey();
  const { systemPrompt, userPrompt, evidenceBundleStr, validEntities } = buildInvestigationPrompt(
    vuln,
    asset,
    techniques,
    logs,
  );

  if (!apiKey) {
    const samples = await loadSampleInvestigations();
    if (samples[vuln.cve_id]) {
      return {
        ...samples[vuln.cve_id],
        is_live: false,
      };
    }

    const signalLogs = logs.filter((l) => !l.is_noise);
    const noiseCount = logs.length - signalLogs.length;
    const primaryTech = techniques[0] || { id: 'T1190', name: 'Exploit Public-Facing Application', tactics: 'Initial Access' };
    const logEv = signalLogs[0];
    const logLine = logEv
      ? `- Event \`${logEv.event_id}\` (${logEv.timestamp}): \`${logEv.raw_log}\` (source \`${logEv.source_ip}\`).`
      : `- Target Asset Telemetry Baseline: \`${asset.asset_id}\` (\`${asset.hostname}\`, \`${asset.ip}\`) monitored with ${noiseCount} noise probe(s) filtered.`;

    const synthText = `## 1. Threat Hypothesis & Initial Attack Vector
Active exposure analysis for \`${vuln.cve_id}\` (CVSS \`${vuln.cvss_score.toFixed(1)}\`, Contextual Risk \`${vuln.risk_score.toFixed(3)}\` [${vuln.risk_band}]) targeting asset \`${asset.asset_id}\` (\`${asset.hostname}\`, \`${asset.ip}\`). Affected component metadata: ${vuln.affected_products || 'unspecified package'}. Primary correlated ATT&CK pattern: \`${primaryTech.id}\` (${primaryTech.name}).

## 2. Telemetry Evidence Analysis & Signal-to-Noise Discrimination
${logLine}
- Benign Noise Discarded: ${noiseCount} low-confidence keep-alive/healthcheck record(s) separated from signal candidates.

## 3. Defensive SIEM Log Verification Queries (Splunk SPL & Elasticsearch)
\`\`\`spl
index=security host="${asset.hostname}" (dst_ip="${asset.ip}" OR dest="${asset.ip}")
| search "${vuln.cve_id}" OR "${primaryTech.id}"
| stats count earliest(_time) as first_seen latest(_time) as last_seen by src_ip, action, status
\`\`\`

## 4. Actionable Remediation & Containment Plan
1. **Priority Verification**: ${vuln.kev_required_action || `Apply vendor patch for ${vuln.affected_products || vuln.cve_id} affecting ${asset.asset_id}`}.
2. **Network Exposure Hardening**: Restrict inbound/lateral access to \`${asset.ip}\` (${asset.exposure.replace('_', ' ')}) per asset criticality tier (\`${asset.criticality}\`).
3. **Continuous Hunting**: Monitor process trees and authentication events tied to \`${primaryTech.id}\`.

## 5. Evidence-Grounding Confidence Assessment
Every identifier in this deterministic brief is traced directly to loaded asset, vulnerability, ATT&CK, and telemetry state (configure a Gemini API key to invoke live generative synthesis).`;

    const validated = validateReportClaims(synthText, validEntities, evidenceBundleStr);

    return {
      cve_id: vuln.cve_id,
      title: `${vuln.cve_id} (${asset.asset_id} Evidence Brief)`,
      grounding_score: validated.groundingScore,
      citations_found: validated.citations.length,
      unsupported_claims_count: validated.unsupportedClaims.length,
      citations: validated.citations,
      sections: validated.sections,
      unsupported_claims: validated.unsupportedClaims,
      is_live: false,
    };
  }

  let lastError: Error | null = null;

  for (const model of CANDIDATE_MODELS) {
    for (const invoker of [callInteractionsApi, callGenerateContentApi]) {
      try {
        const rawText = await invoker(model, systemPrompt, userPrompt, apiKey);
        const validation = validateReportClaims(rawText, validEntities, evidenceBundleStr);

        return {
          cve_id: vuln.cve_id,
          title: `${vuln.cve_id} Intelligence Report (${model})`,
          grounding_score: validation.groundingScore,
          citations_found: validation.citations.length,
          unsupported_claims_count: validation.unsupportedClaims.length,
          citations: validation.citations,
          sections: validation.sections,
          unsupported_claims: validation.unsupportedClaims,
          generated_at: new Date().toISOString(),
          is_live: true,
        };
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (isAuthError(err)) {
          throw lastError;
        }
      }
    }
  }

  throw lastError || new Error('All Gemini model invocation attempts failed');
}

interface ApiStatusError extends Error {
  status?: number;
}

function makeApiError(message: string, status?: number): ApiStatusError {
  const err: ApiStatusError = new Error(message);
  err.status = status;
  return err;
}

function isAuthError(err: unknown): boolean {
  const status = (err as ApiStatusError | undefined)?.status;
  return status === 401 || status === 403;
}

function extractInteractionsText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const payload = data as {
    steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    outputs?: Array<{ text?: string }>;
    output_text?: string;
  };

  if (Array.isArray(payload.steps)) {
    const stepText = payload.steps
      .filter((s) => !s.type || s.type === 'model_output')
      .flatMap((s) => (Array.isArray(s.content) ? s.content : []))
      .filter((c) => c?.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text as string)
      .join('');
    if (stepText) return stepText;
  }

  if (Array.isArray(payload.outputs)) {
    const outText = payload.outputs
      .filter((o) => typeof o?.text === 'string')
      .map((o) => o.text as string)
      .join('');
    if (outText) return outText;
  }

  return typeof payload.output_text === 'string' ? payload.output_text : '';
}

async function callInteractionsApi(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
): Promise<string> {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      model,
      system_instruction: systemPrompt,
      input: userPrompt,
      generation_config: {
        max_output_tokens: 2048,
      },
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw makeApiError(errData?.error?.message || `HTTP ${response.status}`, response.status);
  }

  const data = await response.json();
  const rawText = extractInteractionsText(data);
  if (!rawText) {
    throw new Error('Gemini Interactions API returned empty response content');
  }
  return rawText;
}

async function callGenerateContentApi(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: {
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw makeApiError(errData?.error?.message || `HTTP ${response.status}`, response.status);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Gemini returned empty response content');
  }
  return rawText;
}
