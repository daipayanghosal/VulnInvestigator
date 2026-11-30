import { Asset, Technique, Vulnerability } from '../types';

export interface PropagationStage {
  id: string;
  title: string;
  description: string;
  techniqueId: string;
  protocol: string;
}

export interface PropagationEndpoint {
  label: string;
  sub: string;
  ip: string;
}

export interface VulnerabilityPropagationProfile {
  cveId: string;
  vulnType: string;
  cweLabel: string;
  ingressPort: string;
  threatActorIp: string;
  affectedSoftwareName: string;
  lateralTarget: PropagationEndpoint;
  impactTarget: PropagationEndpoint;
  nodeLabels: {
    node2Title: string;
    node2Sub: string;
    node2Ip: string;
  };
  trajectoryBadges: {
    ingress: string;
    trigger: string;
    lateral: string;
    impact: string;
  };
  stages: PropagationStage[];
  executiveBrief: {
    headline: string;
    businessImpact: string;
    blastRadius: string;
    regulatoryImpact: string;
    executiveAction: string;
  };
  technicalDeepDive: {
    rootCause: string;
    protocolVector: string;
    vlanExposure: string;
    detectionSignatures: string[];
    containmentControls: string[];
  };
}

interface ParsedCvssVector {
  attackVector: string;
  complexity: string;
  privilegesRequired: string;
  userInteraction: string;
  scope: string;
}

function parseCvssVector(vector?: string): ParsedCvssVector {
  const parts = new Map<string, string>();
  for (const segment of (vector || '').toUpperCase().split('/')) {
    const [k, v] = segment.split(':');
    if (k && v) parts.set(k, v);
  }
  return {
    attackVector: parts.get('AV') || 'N',
    complexity: parts.get('AC') || 'L',
    privilegesRequired: parts.get('PR') || 'N',
    userInteraction: parts.get('UI') || 'N',
    scope: parts.get('S') || 'U',
  };
}

function normalizeSoftwareList(asset: Asset): string[] {
  if (Array.isArray(asset.software)) return asset.software;
  return String(asset.software || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function inferProtocolFromAsset(asset: Asset, cvss: ParsedCvssVector): string {
  const swJoined = normalizeSoftwareList(asset).join(' ').toLowerCase();
  const tagsJoined = (Array.isArray(asset.tags) ? asset.tags.join(' ') : String(asset.tags || '')).toLowerCase();
  const hay = `${swJoined} ${tagsJoined} ${asset.notes || ''}`.toLowerCase();

  if (hay.includes('vpn') || hay.includes('globalprotect') || hay.includes('netscaler')) return 'TLS/VPN:443';
  if (hay.includes('postgres') || hay.includes('5432')) return 'PostgreSQL:5432';
  if (hay.includes('mysql') || hay.includes('mariadb')) return 'MySQL:3306';
  if (hay.includes('apache') || hay.includes('nginx') || hay.includes('http') || hay.includes('web')) return 'HTTPS:443';
  if (hay.includes('ssh')) return 'SSH:22';
  if (hay.includes('ldap') || hay.includes('active directory') || hay.includes('smb')) return 'LDAP/SMB:389';
  if (cvss.attackVector === 'L') return 'Local Bus / IPC';
  return asset.exposure === 'internet_facing' ? 'TCP/443' : 'Internal RPC';
}

function classifyWeakness(vuln: Vulnerability): { vulnType: string; cweLabel: string; triggerStep: string } {
  const desc = (vuln.description || '').toLowerCase();
  const cwes = vuln.cwe_ids?.length ? vuln.cwe_ids.join(', ') : '';

  if (desc.includes('jndi') || desc.includes('command injection') || desc.includes('os command')) {
    return {
      vulnType: 'OS Command / Expression Injection',
      cweLabel: cwes || 'CWE-78 / OS Command Injection',
      triggerStep: 'Payload triggers arbitrary OS command execution in service process',
    };
  }
  if (desc.includes('remote code execution') || desc.includes('arbitrary code')) {
    return {
      vulnType: 'Remote Code Execution (RCE)',
      cweLabel: cwes || 'CWE-94 / Code Injection',
      triggerStep: 'Untrusted input hijacks control flow to execute arbitrary code',
    };
  }
  if (desc.includes('buffer') || desc.includes('overflow') || desc.includes('out-of-bounds') || desc.includes('use-after-free')) {
    return {
      vulnType: 'Memory Safety / Buffer Corruption',
      cweLabel: cwes || 'CWE-119 / Memory Corruption',
      triggerStep: 'Malformed frame corrupts heap/stack state or discloses process memory',
    };
  }
  if (desc.includes('authentication') || desc.includes('bypass') || desc.includes('credential')) {
    return {
      vulnType: 'Authentication / Access Control Bypass',
      cweLabel: cwes || 'CWE-287 / Improper Authentication',
      triggerStep: 'Forged request or token bypasses authorization enforcement',
    };
  }
  if (desc.includes('sql')) {
    return {
      vulnType: 'SQL Injection',
      cweLabel: cwes || 'CWE-89 / SQL Injection',
      triggerStep: 'Crafted parameter manipulates backend relational database queries',
    };
  }
  if (desc.includes('traversal') || desc.includes('arbitrary file')) {
    return {
      vulnType: 'Path Traversal / Arbitrary File Access',
      cweLabel: cwes || 'CWE-22 / Path Traversal',
      triggerStep: 'Escaped filesystem path accesses configuration or secret files',
    };
  }
  if (desc.includes('privilege') || desc.includes('elevation')) {
    return {
      vulnType: 'Privilege Escalation',
      cweLabel: cwes || 'CWE-269 / Privilege Escalation',
      triggerStep: 'Local caller elevates context to system or root privileges',
    };
  }
  return {
    vulnType: `${vuln.cvss_severity || 'CONTEXTUAL'} Software Vulnerability`,
    cweLabel: cwes || 'NVD Advisory Metadata',
    triggerStep: 'Crafted input exploits vulnerable component state on target runtime',
  };
}

function selectAdjacentAssets(
  primaryAsset: Asset,
  allAssets: Asset[],
): { lateral: PropagationEndpoint; impact: PropagationEndpoint } {
  const others = allAssets.filter((a) => a.asset_id !== primaryAsset.asset_id);

  const lateralCandidate =
    others.find((a) => {
      const hay = `${a.hostname} ${a.notes || ''} ${(Array.isArray(a.tags) ? a.tags.join(' ') : a.tags || '')}`.toLowerCase();
      return (hay.includes('auth') || hay.includes('identity') || hay.includes('directory') || a.exposure === 'internal') &&
        (a.criticality === 'critical' || a.criticality === 'high');
    }) || others.find((a) => a.exposure === 'internal') || others[0];

  const impactCandidate =
    others.find((a) => {
      const hay = `${a.hostname} ${a.notes || ''} ${(Array.isArray(a.tags) ? a.tags.join(' ') : a.tags || '')}`.toLowerCase();
      return a.asset_id !== lateralCandidate?.asset_id &&
        (hay.includes('db') || hay.includes('database') || hay.includes('pii') || hay.includes('finance') || a.criticality === 'critical');
    }) || others.find((a) => a.asset_id !== lateralCandidate?.asset_id) || lateralCandidate;

  return {
    lateral: lateralCandidate
      ? {
          label: `${lateralCandidate.asset_id} Pivot`,
          sub: lateralCandidate.hostname,
          ip: lateralCandidate.ip,
        }
      : {
          label: 'Internal Segment Pivot',
          sub: `${primaryAsset.hostname} Adjacent Subnet`,
          ip: primaryAsset.ip,
        },
    impact: impactCandidate
      ? {
          label: `${impactCandidate.asset_id} Tier`,
          sub: impactCandidate.notes?.slice(0, 46) || impactCandidate.hostname,
          ip: impactCandidate.ip,
        }
      : {
          label: 'Asset Data Plane',
          sub: `${primaryAsset.owner || 'Enterprise'} Workload`,
          ip: primaryAsset.ip,
        },
  };
}

/**
 * Dynamically synthesizes a 5-stage attack propagation profile directly from
 * the vulnerability's NVD/KEV/EPSS/CWE metadata, CVSS vector string, real
 * target asset inventory coordinates, and correlated MITRE ATT&CK techniques.
 */
export function getVulnerabilityPropagationProfile(
  vuln: Vulnerability,
  asset: Asset,
  sourceIp = '',
  allAssets: Asset[] = [],
  correlatedTechniques: Technique[] = [],
): VulnerabilityPropagationProfile {
  const cvss = parseCvssVector(vuln.cvss_vector);
  const { vulnType, cweLabel, triggerStep } = classifyWeakness(vuln);
  const ingressPort = inferProtocolFromAsset(asset, cvss);
  const softwareList = normalizeSoftwareList(asset);
  const affectedSoftwareName =
    vuln.affected_products?.split(',')[0]?.trim() ||
    softwareList[0] ||
    asset.os ||
    'Target Component';

  const { lateral, impact } = selectAdjacentAssets(asset, allAssets);
  const observedSource = sourceIp || (cvss.attackVector === 'N' ? 'External Unauthenticated Surface' : 'Adjacent / Authenticated Segment');
  const authSummary =
    cvss.privilegesRequired === 'N' ? 'Unauthenticated' : `Authenticated (PR:${cvss.privilegesRequired})`;

  const t0 = correlatedTechniques[0];
  const t1 = correlatedTechniques[1] || t0;
  const t2 = correlatedTechniques[2] || t1;
  const t3 = correlatedTechniques[3] || t2;

  const kevSummary = vuln.in_kev
    ? 'Confirmed in CISA KEV catalog (known active exploitation in the wild).'
    : `Not listed in CISA KEV; prioritized using CVSS ${vuln.cvss_score.toFixed(1)} and asset exposure.`;

  const epssPhrase =
    typeof vuln.epss_score === 'number'
      ? ` FIRST EPSS 30-day exploitation probability: ${(vuln.epss_score * 100).toFixed(2)}% (percentile ${((vuln.epss_percentile || 0) * 100).toFixed(1)}%).`
      : '';

  const exposureLabel = asset.exposure.replace(/_/g, ' ').toUpperCase();

  return {
    cveId: vuln.cve_id,
    vulnType,
    cweLabel,
    ingressPort,
    threatActorIp: observedSource,
    affectedSoftwareName,
    lateralTarget: lateral,
    impactTarget: impact,
    nodeLabels: {
      node2Title: asset.hostname || asset.asset_id,
      node2Sub: affectedSoftwareName.slice(0, 38),
      node2Ip: `${asset.ip} (${asset.exposure})`,
    },
    trajectoryBadges: {
      ingress: `${authSummary} -> ${ingressPort}`,
      trigger: vulnType.slice(0, 34),
      lateral: lateral.label,
      impact: impact.label,
    },
    stages: [
      {
        id: 'weaponization',
        title: '1. Threat Surface & Reconnaissance',
        description: `${kevSummary}${epssPhrase} Attack vector AV:${cvss.attackVector}, complexity AC:${cvss.complexity}, ${authSummary}.`,
        techniqueId: t0?.id || 'T1190',
        protocol: observedSource,
      },
      {
        id: 'stage_ingress',
        title: '2. Perimeter & Service Ingress',
        description: `Inbound traffic targets ${asset.asset_id} (${asset.hostname}, ${asset.ip}) in ${exposureLabel} exposure zone via ${ingressPort}.`,
        techniqueId: t0?.id || 'T1190',
        protocol: ingressPort,
      },
      {
        id: 'stage_execution',
        title: `3. Vulnerability Trigger (${vuln.cve_id})`,
        description: `${triggerStep}. Matched software component: ${affectedSoftwareName}. ${vuln.description.slice(0, 180)}`,
        techniqueId: t1?.id || 'T1059',
        protocol: cweLabel,
      },
      {
        id: 'stage_propagation',
        title: '4. Lateral Pivot Assessment',
        description: `Potential pivot from compromised host ${asset.hostname} toward internal asset ${lateral.sub} (${lateral.ip}).`,
        techniqueId: t2?.id || 'T1078',
        protocol: `${lateral.label} (${lateral.ip})`,
      },
      {
        id: 'stage_impact',
        title: '5. Critical Asset Impact Surface',
        description: `Downstream exposure impacts ${impact.sub} (${impact.ip}). Asset criticality tier: ${asset.criticality.toUpperCase()}.`,
        techniqueId: t3?.id || 'T1068',
        protocol: `Scope:${cvss.scope} / Impact:${impact.label}`,
      },
    ],
    executiveBrief: {
      headline: `${vuln.cve_id} (${vulnType}) threatens ${asset.asset_id} (${asset.criticality} criticality, ${exposureLabel})`,
      businessImpact: `${vuln.description.slice(0, 220)}${vuln.description.length > 220 ? '...' : ''}`,
      blastRadius: `Primary host ${asset.hostname} (${asset.ip}) connects to ${lateral.sub} (${lateral.ip}) and ${impact.sub}. Contextual Risk Score: ${vuln.risk_score.toFixed(3)} (${vuln.risk_band}).`,
      regulatoryImpact: `${kevSummary} Target owner: ${asset.owner || 'Security Operations'}.`,
      executiveAction:
        vuln.kev_required_action ||
        `Apply vendor remediation for ${affectedSoftwareName}, validate network segmentation for ${asset.asset_id}, and inspect telemetry logs.`,
    },
    technicalDeepDive: {
      rootCause: `${cweLabel} in ${affectedSoftwareName}. Vector: ${vuln.cvss_vector || 'Not specified by NVD'}.${epssPhrase}`,
      protocolVector: `${ingressPort} (${authSummary}, Attack Vector=${cvss.attackVector}, UI=${cvss.userInteraction})`,
      vlanExposure: `${exposureLabel} -> ${asset.ip} (${asset.os || 'OS unspecified'})`,
      detectionSignatures: [
        `Correlate SIEM logs for target host="${asset.hostname}" dst="${asset.ip}" matched against ${vuln.cve_id}`,
        `Monitor anomalous process creation or unexpected outbound connections from ${asset.asset_id}`,
        t0 ? `Hunt ATT&CK ${t0.id} (${t0.name}) telemetry signatures on ${asset.os}` : `Inspect ${ingressPort} perimeter logs`,
      ],
      containmentControls: [
        vuln.kev_required_action || `Patch or isolate vulnerable component: ${affectedSoftwareName}`,
        `Restrict egress & lateral paths from ${asset.ip} to ${lateral.ip} and ${impact.ip}`,
        `Rotate service credentials and active tokens hosted on ${asset.hostname}`,
      ],
    },
  };
}
