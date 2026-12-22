import { fmtMinutes } from './solar';
import type { AnalysisResult } from './analysis';
import type { Scenario, Structure } from './types';
import { validateStructure } from './geometry';

export const SCHEMA = 'thil.scenario/v1';

export function scenarioToJSON(sc: Scenario, result?: AnalysisResult): string {
  return JSON.stringify(
    {
      schema: SCHEMA,
      exportedAt: new Date().toISOString(),
      disclaimer: 'Representative hypothetical environment. Computational estimates only; not a construction quotation or thermal-comfort assessment.',
      scenario: sc,
      results: result
        ? { overall: result.overall, zones: result.zones, daylightMinutes: result.daylightMinutes, cell: result.cell, warnings: result.warnings }
        : undefined,
    },
    null,
    2,
  );
}

export class ImportError extends Error {}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Parse and validate a THIL scenario JSON file. Throws ImportError with a readable message. */
export function scenarioFromJSON(text: string): Scenario {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('File is not valid JSON.');
  }
  const obj = raw as { schema?: string; scenario?: Scenario };
  if (!obj || obj.schema !== SCHEMA || !obj.scenario) throw new ImportError(`Not a THIL scenario file (expected schema ${SCHEMA}).`);
  const sc = obj.scenario;
  if (!sc.location || !isNum(sc.location.latitude) || !isNum(sc.location.longitude)) throw new ImportError('Scenario location is missing or invalid.');
  if (!sc.site || !Array.isArray(sc.site.buildings)) throw new ImportError('Scenario site is missing.');
  if (!Array.isArray(sc.zones) || !Array.isArray(sc.structures)) throw new ImportError('Zones or structures are missing.');
  for (const s of sc.structures as Structure[]) {
    const e = validateStructure(s);
    if (e.length) throw new ImportError(`Structure ${s.id ?? '?'} is invalid: ${e.join('; ')}`);
  }
  if (!sc.analysis || !isNum(sc.analysis.startMin) || !isNum(sc.analysis.endMin) || !isNum(sc.analysis.stepMin) || !isNum(sc.analysis.cell))
    throw new ImportError('Analysis settings are missing.');
  return sc;
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const row = (cols: unknown[]) => cols.map(csvCell).join(',');

export function resultsToCSV(sc: Scenario, r: AnalysisResult): string {
  const lines: string[] = [];
  lines.push(row(['# THIL analysis export', sc.name]));
  lines.push(row(['# location', sc.location.label, sc.location.latitude, sc.location.longitude, `UTC+${sc.location.utcOffsetHours}`]));
  lines.push(row(['# date', r.settings.date, 'period', `${fmtMinutes(r.settings.startMin)}-${fmtMinutes(r.settings.endMin)}`, 'step_min', r.settings.stepMin, 'cell_m', r.cell]));
  lines.push(row(['# overall_coverage_pct', (r.overall.coverage * 100).toFixed(2), 'usi', r.overall.usi === null ? 'unavailable' : r.overall.usi.toFixed(2), 'exposure_m2h', r.overall.exposureM2h.toFixed(1)]));
  lines.push('');
  lines.push(row(['section', 'zone_id', 'zone_name', 'area_m2', 'priority', 'shade_pct_time_avg', 'shaded_area_avg_m2', 'direct_sun_hours', 'zone_usi', 'weighted_minutes']));
  for (const z of r.zones)
    lines.push(row(['zone', z.id, z.name, z.area.toFixed(2), z.priority, (z.shadeFraction * 100).toFixed(2), z.shadedAreaAvg.toFixed(2), z.directSunHours.toFixed(3), z.usi === null ? '' : z.usi.toFixed(2), z.weightedMinutes]));
  lines.push('');
  lines.push(row(['section', 'time_mid', 'dt_min', 'sun_altitude_deg', 'sun_azimuth_deg', 'is_day', 'coverage_pct', 'useful_shade_pct', ...r.zones.map((z) => `shade_pct_${z.id}`)]));
  for (const s of r.samples)
    lines.push(row(['sample', fmtMinutes(s.t), s.dt, s.altitude.toFixed(3), s.azimuth.toFixed(3), s.isDay ? 1 : 0, (s.coverage * 100).toFixed(2), s.useful === null ? '' : (s.useful * 100).toFixed(2), ...s.zoneShade.map((v) => (v * 100).toFixed(2))]));
  return lines.join('\n');
}

export function download(filename: string, content: string | Blob, mime = 'text/plain') {
  const blob = typeof content === 'string' ? new Blob([content], { type: mime }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
