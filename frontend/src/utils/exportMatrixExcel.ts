import writeXlsxFile, { type CellObject, type Row } from 'write-excel-file/browser';
import { Asset, RiskBand, ScoringConfig } from '../types';
import { BatchMatrixRow } from './batchMatrix';

function bandPalette(band: RiskBand): { bg: string; text: string; bold?: 'bold' } {
  switch (band) {
    case 'Critical':
      return { bg: '#F4E4DF', text: '#8D2F18', bold: 'bold' };
    case 'High':
      return { bg: '#EFE7DE', text: '#7A3E1D', bold: 'bold' };
    case 'Medium':
      return { bg: '#E4E9F8', text: '#2241A8' };
    default:
      return { bg: '#E8EADF', text: '#3F4F43' };
  }
}

function headerCell(label: string, bg = '#071B10'): CellObject {
  return {
    type: String,
    value: label,
    backgroundColor: bg,
    textColor: '#F2F0E6',
    fontWeight: 'bold',
    align: 'center',
    alignVertical: 'center',
    wrap: true,
    borderColor: '#355442',
    borderStyle: 'thin',
    height: 30,
  };
}

export async function exportMatrixToExcel(
  rows: BatchMatrixRow[],
  assets: Asset[],
  config: ScoringConfig,
  customFileName?: string,
): Promise<string> {
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = customFileName ?? `VulnInvestigator_${assets.length}Asset_RiskMatrix_${stamp}.xlsx`;

  // Sheet 1: Risk Score Matrix
  const s1Header: Row = [
    headerCell('CVE ID', '#071B10'),
    headerCell('CVSS Score', '#071B10'),
    ...assets.map((asset) => headerCell(`${asset.hostname} (${asset.asset_id})`, '#123522')),
  ];

  const s1Data: Row[] = rows.map((row) => {
    const cvssCell: CellObject =
      row.cvss_score === null
        ? {
            type: String,
            value: 'N/A',
            align: 'center',
            textColor: '#536257',
            backgroundColor: '#F2F0E6',
            borderColor: '#C6D0C5',
            borderStyle: 'thin',
          }
        : {
            type: Number,
            value: row.cvss_score,
            format: '0.0',
            align: 'center',
            alignVertical: 'center',
            fontWeight: 'bold',
            backgroundColor:
              row.cvss_score >= 9
                ? '#F4E4DF'
                : row.cvss_score >= 7
                ? '#EFE7DE'
                : '#F2F0E6',
            textColor:
              row.cvss_score >= 9
                ? '#8D2F18'
                : row.cvss_score >= 7
                ? '#7A3E1D'
                : '#17221A',
            borderColor: '#C6D0C5',
            borderStyle: 'thin',
          };

    const hostCells: CellObject[] = assets.map((asset) => {
      const cell = row.asset_scores[asset.asset_id];
      if (!cell) {
        return {
          type: String,
          value: '-',
          align: 'center',
          textColor: '#536257',
          backgroundColor: '#F2F0E6',
          borderColor: '#C6D0C5',
          borderStyle: 'thin',
        };
      }
      const colors = bandPalette(cell.band);
      return {
        type: Number,
        value: cell.score,
        format: '0.000',
        align: 'center',
        alignVertical: 'center',
        backgroundColor: colors.bg,
        textColor: colors.text,
        fontWeight: colors.bold,
        borderColor: cell.is_matched ? '#087C32' : '#C6D0C5',
        borderStyle: cell.is_matched ? 'medium' : 'thin',
      };
    });

    const idCell: CellObject = {
      type: String,
      value: row.cve_id,
      fontWeight: 'bold',
      align: 'left',
      alignVertical: 'center',
      textColor: row.in_kev ? '#8D2F18' : '#17221A',
      backgroundColor: row.in_kev ? '#F4E4DF' : '#FFFFFF',
      borderColor: '#C6D0C5',
      borderStyle: 'thin',
    };

    return [idCell, cvssCell, ...hostCells];
  });

  // Sheet 2: Detailed Triage
  const s2Header: Row = [
    headerCell('CVE ID', '#071B10'),
    headerCell('Resolution Status'),
    headerCell('Sources Used'),
    headerCell('CVSS Score'),
    headerCell('CISA KEV'),
    headerCell('EPSS (%)'),
    headerCell('Matched Asset'),
    headerCell('Matched Score'),
    headerCell('Fleet Max'),
    headerCell('Fleet Avg'),
    headerCell('Critical Hosts'),
    headerCell('Summary'),
  ];

  const s2Data: Row[] = rows.map((row) => {
    const matchedScore =
      row.matched_asset_id && row.asset_scores[row.matched_asset_id]
        ? row.asset_scores[row.matched_asset_id].score
        : null;

    const statusLabel =
      row.status === 'local'
        ? 'Local Corpus'
        : row.status === 'external'
        ? 'Live API'
        : row.status === 'partial'
        ? 'Partial Est.'
        : 'Not Found';

    return [
      { type: String, value: row.cve_id, fontWeight: 'bold', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: statusLabel, borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: row.sources_used.join(', ') || 'None', borderColor: '#C6D0C5', borderStyle: 'thin' },
      row.cvss_score === null
        ? { type: String, value: 'N/A', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' }
        : { type: Number, value: row.cvss_score, format: '0.0', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      {
        type: String,
        value: row.in_kev ? 'YES' : 'No',
        align: 'center',
        fontWeight: row.in_kev ? 'bold' : undefined,
        textColor: row.in_kev ? '#8D2F18' : '#536257',
        backgroundColor: row.in_kev ? '#F4E4DF' : '#FFFFFF',
        borderColor: '#C6D0C5',
        borderStyle: 'thin',
      },
      typeof row.epss_score === 'number'
        ? {
            type: Number,
            value: Number((row.epss_score * 100).toFixed(2)),
            format: '0.00',
            align: 'center',
            borderColor: '#C6D0C5',
            borderStyle: 'thin',
          }
        : { type: String, value: '-', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      {
        type: String,
        value: row.matched_hostname ? `${row.matched_hostname} (${row.matched_asset_id})` : 'Unmatched',
        borderColor: '#C6D0C5',
        borderStyle: 'thin',
      },
      matchedScore === null
        ? { type: String, value: '-', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' }
        : { type: Number, value: matchedScore, format: '0.000', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      row.max_score === null
        ? { type: String, value: '-', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' }
        : { type: Number, value: row.max_score, format: '0.000', align: 'center', fontWeight: 'bold', borderColor: '#C6D0C5', borderStyle: 'thin' },
      row.avg_score === null
        ? { type: String, value: '-', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' }
        : { type: Number, value: row.avg_score, format: '0.000', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: Number, value: row.critical_count, align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: row.description.slice(0, 320), wrap: true, borderColor: '#C6D0C5', borderStyle: 'thin' },
    ];
  });

  // Sheet 3: Asset Inventory
  const s3Header: Row = [
    headerCell('Asset ID', '#071B10'),
    headerCell('Hostname'),
    headerCell('Criticality Tier'),
    headerCell('Criticality Weight'),
    headerCell('Exposure Tier'),
    headerCell('Exposure Weight'),
    headerCell('Type'),
    headerCell('OS'),
    headerCell('IP Address'),
    headerCell('Software Stack'),
    headerCell('Notes'),
  ];

  const s3Data: Row[] = assets.map((asset) => {
    const critWeight = config.asset_criticality[asset.criticality] ?? 0.5;
    const expoWeight = config.exposure[asset.exposure] ?? 0.5;
    const stack = Array.isArray(asset.software)
      ? asset.software.join(', ')
      : String(asset.software ?? '');

    return [
      { type: String, value: asset.asset_id, fontWeight: 'bold', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.hostname, fontWeight: 'bold', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.criticality.toUpperCase(), align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: Number, value: critWeight, format: '0.00', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.exposure, align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: Number, value: expoWeight, format: '0.00', align: 'center', borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.type, borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.os, borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.ip, borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: stack, wrap: true, borderColor: '#C6D0C5', borderStyle: 'thin' },
      { type: String, value: asset.notes ?? '', wrap: true, borderColor: '#C6D0C5', borderStyle: 'thin' },
    ];
  });

  await writeXlsxFile(
    [
      {
        sheet: 'Risk Score Matrix',
        data: [s1Header, ...s1Data],
        columns: [{ width: 22 }, { width: 13 }, ...assets.map(() => ({ width: 20 }))],
        stickyRowsCount: 1,
        stickyColumnsCount: 2,
        orientation: 'landscape',
      },
      {
        sheet: 'Detailed Triage',
        data: [s2Header, ...s2Data],
        columns: [
          { width: 17 },
          { width: 16 },
          { width: 26 },
          { width: 12 },
          { width: 11 },
          { width: 11 },
          { width: 28 },
          { width: 14 },
          { width: 12 },
          { width: 12 },
          { width: 14 },
          { width: 65 },
        ],
        stickyRowsCount: 1,
        stickyColumnsCount: 1,
        orientation: 'landscape',
      },
      {
        sheet: 'Asset Inventory',
        data: [s3Header, ...s3Data],
        columns: [
          { width: 20 },
          { width: 22 },
          { width: 16 },
          { width: 17 },
          { width: 16 },
          { width: 16 },
          { width: 18 },
          { width: 26 },
          { width: 16 },
          { width: 42 },
          { width: 38 },
        ],
        stickyRowsCount: 1,
        stickyColumnsCount: 2,
        orientation: 'landscape',
      },
    ],
    {
      fontFamily: 'Calibri',
      fontSize: 10,
    },
  ).toFile(fileName);

  return fileName;
}
