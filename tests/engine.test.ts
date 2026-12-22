import { describe, expect, it } from 'vitest';
import * as SunCalcNS from 'suncalc';
const SunCalc = ((SunCalcNS as unknown as { default?: typeof SunCalcNS }).default ?? SunCalcNS) as typeof SunCalcNS;
import { solarPosition, solarPositionUTC, localToUTC, solarNoonMinutes, sunVector, SolarInputError, parseISODate } from '../src/engine/solar';
import { hits, structureOccluder, validateStructure, placementIssue } from '../src/engine/geometry';
import { analyse, buildGrid, shadeMask, sceneOccluders } from '../src/engine/analysis';
import { defaultScenario, MADINAT_ZAYED } from '../src/engine/scene';
import { optimize, defaultOptimizeConfig } from '../src/engine/optimize';
import { structureCost, DEFAULT_COST } from '../src/engine/cost';
import { scenarioFromJSON, scenarioToJSON, resultsToCSV } from '../src/engine/serialize';
import type { Scenario, Structure } from '../src/engine/types';

const MZ = MADINAT_ZAYED;
export const validationLog: Record<string, unknown> = {};

// ---------------------------------------------------------------- solar
describe('solar geometry', () => {
  it('matches the NREL SPA published reference example (tolerance 0.05°)', () => {
    // NREL SPA (Reda & Andreas 2004) example: 17 Oct 2003 12:30:30 local, UTC-7,
    // lat 39.742476, lon -105.1786 -> zenith 50.11162°, azimuth 194.34024°
    const p = solarPosition({ latitude: 39.742476, longitude: -105.1786, utcOffsetHours: -7 }, '2003-10-17', 12 * 60 + 30.5);
    validationLog.spa = { zenith: p.zenithDeg, azimuth: p.azimuthDeg, dZen: p.zenithDeg - 50.11162, dAz: p.azimuthDeg - 194.34024 };
    expect(Math.abs(p.zenithDeg - 50.11162)).toBeLessThan(0.05);
    expect(Math.abs(p.azimuthDeg - 194.34024)).toBeLessThan(0.05);
  });

  it('agrees with independent SunCalc library for Madinat Zayed across a year (apparent altitude, ≤0.2°)', () => {
    let maxAlt = 0, maxAz = 0, n = 0;
    // SunCalc conventions differ by major version:
    //  v1.x: radians, azimuth measured from SOUTH, positive toward west, altitude without refraction
    //  v2.x: degrees, azimuth clockwise from NORTH, apparent (refraction-corrected) altitude
    const v2 = (SunCalc.getPosition(new Date(Date.UTC(2027, 4, 15, 6)), 23.68, 53.7).altitude as number) > Math.PI / 2;
    for (const date of ['2027-01-15', '2027-03-20', '2027-05-15', '2027-06-21', '2027-09-01', '2027-12-21'])
      for (let m = 6 * 60; m <= 18 * 60; m += 30) {
        const utc = localToUTC(date, m, 4);
        const mine = solarPositionUTC(utc, MZ.latitude, MZ.longitude);
        const sc = SunCalc.getPosition(utc, MZ.latitude, MZ.longitude);
        const scAlt = v2 ? sc.altitude : (sc.altitude * 180) / Math.PI;
        const scAz = v2 ? sc.azimuth : ((((sc.azimuth * 180) / Math.PI + 180) % 360) + 360) % 360;
        if (scAlt < 2) continue;
        maxAlt = Math.max(maxAlt, Math.abs((v2 ? mine.altitudeDeg : mine.geometricAltitudeDeg) - scAlt));
        let dAz = Math.abs(mine.azimuthDeg - scAz);
        if (dAz > 180) dAz = 360 - dAz;
        if (scAlt < 85) maxAz = Math.max(maxAz, dAz); // azimuth is ill-conditioned near zenith
        n++;
      }
    validationLog.suncalc = { samples: n, maxAltitudeDiffDeg: maxAlt, maxAzimuthDiffDeg: maxAz };
    expect(n).toBeGreaterThan(100);
    expect(maxAlt).toBeLessThan(0.2);
    expect(maxAz).toBeLessThan(0.3);
  });

  it('morning sun is in the east, afternoon sun in the west', () => {
    const am = solarPosition(MZ, '2027-05-15', 8 * 60);
    const pm = solarPosition(MZ, '2027-05-15', 16 * 60);
    expect(am.azimuthDeg).toBeGreaterThan(45);
    expect(am.azimuthDeg).toBeLessThan(135);
    expect(pm.azimuthDeg).toBeGreaterThan(225);
    expect(pm.azimuthDeg).toBeLessThan(315);
    const [ex] = sunVector(am.altitudeDeg, am.azimuthDeg);
    expect(ex).toBeGreaterThan(0); // +x is east
  });

  it('noon altitude follows the seasons at 23.65°N', () => {
    const noonW = solarNoonMinutes(MZ, '2026-12-21');
    const noonS = solarNoonMinutes(MZ, '2027-06-21');
    const w = solarPosition(MZ, '2026-12-21', noonW);
    const s = solarPosition(MZ, '2027-06-21', noonS);
    // expected geometric: 90 - |lat - decl|
    expect(w.geometricAltitudeDeg).toBeCloseTo(90 - (23.6522 + 23.44), 0);
    expect(s.geometricAltitudeDeg).toBeGreaterThan(89);
    validationLog.seasonal = { winterNoon: noonW, winterAlt: w.altitudeDeg, summerNoon: noonS, summerAlt: s.altitudeDeg };
    // solar noon in UAE local time is ~12:20 because 53.7°E lies west of the UTC+4 meridian (60°E)
    expect(noonW).toBeGreaterThan(12 * 60 + 15);
    expect(noonW).toBeLessThan(12 * 60 + 30);
  });

  it('converts UAE local time to UTC correctly', () => {
    const d = localToUTC('2027-05-15', 7 * 60, 4);
    expect(d.toISOString()).toBe('2027-05-15T03:00:00.000Z');
    const d2 = localToUTC('2027-01-01', 2 * 60, 4); // crosses midnight into previous UTC day
    expect(d2.toISOString()).toBe('2026-12-31T22:00:00.000Z');
  });

  it('flags the sun below the horizon at night', () => {
    const p = solarPosition(MZ, '2027-05-15', 23 * 60);
    expect(p.isDay).toBe(false);
    expect(p.altitudeDeg).toBeLessThan(0);
  });

  it('rejects invalid dates and locations', () => {
    expect(parseISODate('2027-02-30')).toBeNull();
    expect(() => solarPosition(MZ, '2027-13-01', 600)).toThrow(SolarInputError);
    expect(() => solarPosition({ ...MZ, latitude: 95 }, '2027-05-15', 600)).toThrow(SolarInputError);
  });
});

// ---------------------------------------------------------------- geometry
const emptySite = (): Scenario => {
  const sc = defaultScenario();
  sc.site.buildings = [];
  sc.structures = [];
  return sc;
};
const canopy = (o: Partial<Structure> = {}): Structure => ({ id: 'c', type: 'canopy', cx: 0, cz: 0, width: 4, length: 2, height: 3, rotationDeg: 0, ...o });

describe('geometric shade analysis', () => {
  it('empty scene casts no shade in daylight', () => {
    const sc = emptySite();
    const r = analyse(sc);
    expect(r.daylightMinutes).toBeGreaterThan(0);
    expect(r.overall.coverage).toBe(0);
    expect(r.overall.usi).toBe(0);
  });

  it('a known opaque rectangle produces the analytically predicted shadow area and position', () => {
    const sc = emptySite();
    const grid = buildGrid(sc.site, [], 0.25);
    const sun = sunVector(45, 90); // sun due east at 45°: shadow shifts 3 m west for a 3 m high roof
    const mask = shadeMask(grid, sceneOccluders(sc.site, [canopy()]), sun);
    let n = 0, sx = 0;
    for (let k = 0; k < grid.n; k++) if (mask[k]) { n++; sx += grid.px[k]; }
    expect(n * 0.0625).toBeCloseTo(8, 6); // 4 m × 2 m
    expect(sx / n).toBeCloseTo(-3, 6); // centroid displaced west by h / tan(45°)
  });

  it('a vertical object of known height casts the expected shadow length', () => {
    const H = 3, alt = 30;
    const L = H / Math.tan((alt * Math.PI) / 180); // 5.196 m
    const screen = structureOccluder({ id: 's', type: 'screen', cx: 0, cz: 0, width: 10, length: 0.2, height: H, base: 0, rotationDeg: 0 });
    const sun = sunVector(alt, 180); // sun due south, shadow falls north (-z)
    expect(hits(screen, 0, 0, -(L - 0.01), ...sun)).toBe(true);
    expect(hits(screen, 0, 0, -(L + 0.01), ...sun)).toBe(false);
    expect(hits(screen, 0, 0, 0.5, ...sun)).toBe(false); // sunny side
    validationLog.shadowLength = { H, alt, expected: L };
  });

  it('overlapping structures do not double-count shade', () => {
    const sc = emptySite();
    sc.structures = [canopy({ id: 'a' })];
    const one = analyse(sc).overall.coverage;
    sc.structures = [canopy({ id: 'a' }), canopy({ id: 'b', height: 3.2 })];
    const two = analyse(sc).overall.coverage;
    expect(two).toBeGreaterThanOrEqual(one);
    expect(two).toBeLessThan(one * 1.2); // nearly identical shadows, union not sum
    expect(two).toBeLessThanOrEqual(1);
  });

  it('moving and rotating a structure moves its shadow correctly', () => {
    const sun = sunVector(90 - 1e-6, 0); // near-zenith: shadow = footprint
    const o = structureOccluder(canopy({ cx: 5, cz: 2 }));
    expect(hits(o, 5, 0, 2, ...sun)).toBe(true);
    expect(hits(o, 0, 0, 0, ...sun)).toBe(false);
    const rot = structureOccluder(canopy({ rotationDeg: 90 })); // 4 m now runs north–south
    expect(hits(rot, 0, 0, 1.8, ...sun)).toBe(true);
    expect(hits(rot, 1.8, 0, 0, ...sun)).toBe(false);
  });

  it('rejects invalid geometry', () => {
    expect(validateStructure(canopy({ width: -1 })).length).toBeGreaterThan(0);
    expect(validateStructure(canopy({ height: 1 })).length).toBeGreaterThan(0);
    expect(validateStructure(canopy({ cx: NaN })).length).toBeGreaterThan(0);
    const sc = defaultScenario();
    sc.structures.push(canopy({ id: 'bad', width: 100 }));
    expect(analyse(sc).warnings.some((w) => w.includes('excluded'))).toBe(true);
    expect(placementIssue(canopy({ cx: 19.5 }), { minX: -19.5, maxX: 19.5, minZ: -14.5, maxZ: 14.5 }, sc.site, [])).toBe('outside-boundary');
  });

  it('sampling resolution converges', () => {
    const out: Record<string, number> = {};
    for (const cell of [2, 1, 0.5, 0.25]) {
      const sc = defaultScenario();
      sc.analysis.cell = cell;
      sc.structures.push(canopy({ id: 'p', cx: 0, cz: 3, width: 12, length: 8, height: 4, rotationDeg: 30 }));
      out[cell] = analyse(sc).overall.usi!;
    }
    validationLog.convergence = out;
    expect(Math.abs(out[0.5] - out[0.25])).toBeLessThan(Math.abs(out[2] - out[0.25]) + 1e-9);
    expect(Math.abs(out[0.5] - out[0.25])).toBeLessThan(1.5);
  });
});

// ---------------------------------------------------------------- metrics
describe('Useful Shade Index', () => {
  it('stays within 0–100 and reconciles zone and overall values', () => {
    const r = analyse(defaultScenario());
    expect(r.overall.usi).not.toBeNull();
    expect(r.overall.usi!).toBeGreaterThanOrEqual(0);
    expect(r.overall.usi!).toBeLessThanOrEqual(100);
    for (const z of r.zones) if (z.usi !== null) expect(z.usi).toBeGreaterThanOrEqual(0);
    validationLog.baseline = { usi: r.overall.usi, coverage: r.overall.coverage };
  });

  it('equal weights over the full period reproduce area-time-weighted zone shade', () => {
    const sc = defaultScenario();
    sc.zones = sc.zones.map((z) => ({ ...z, priority: 1, schedule: [{ start: 0, end: 24 * 60 }] }));
    const r = analyse(sc);
    const expected = (100 * r.zones.reduce((s, z) => s + z.area * z.shadeFraction, 0)) / r.zones.reduce((s, z) => s + z.area, 0);
    expect(r.overall.usi!).toBeCloseTo(expected, 9);
  });

  it('changing priorities changes USI in the expected direction', () => {
    const sc = defaultScenario();
    const base = analyse(sc);
    const shadiest = [...base.zones].filter((z) => z.usi !== null).sort((a, b) => b.usi! - a.usi!)[0];
    sc.zones = sc.zones.map((z) => (z.id === shadiest.id ? { ...z, priority: z.priority * 10 } : z));
    expect(analyse(sc).overall.usi!).toBeGreaterThan(base.overall.usi!);
  });

  it('reports USI as unavailable when all weights are zero', () => {
    const sc = defaultScenario();
    sc.zones = sc.zones.map((z) => ({ ...z, priority: 0 }));
    const r = analyse(sc);
    expect(r.overall.usi).toBeNull();
    expect(r.warnings.join(' ')).toMatch(/unavailable/);
  });

  it('never scores night-time as useful shade', () => {
    const sc = defaultScenario();
    sc.analysis = { ...sc.analysis, startMin: 20 * 60, endMin: 23 * 60 };
    sc.zones = sc.zones.map((z) => ({ ...z, schedule: [{ start: 20 * 60, end: 23 * 60 }] }));
    const r = analyse(sc);
    expect(r.daylightMinutes).toBe(0);
    expect(r.overall.usi).toBeNull();
    expect(r.overall.coverage).toBe(0);
  });
});

// ---------------------------------------------------------------- cost
describe('cost model', () => {
  it('scales with footprint and height', () => {
    const a = structureCost(canopy({ width: 6, length: 4 }), DEFAULT_COST).total;
    const b = structureCost(canopy({ width: 8, length: 6 }), DEFAULT_COST).total;
    const c = structureCost(canopy({ width: 8, length: 6, height: 5 }), DEFAULT_COST).total;
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });
});

// ---------------------------------------------------------------- optimisation
describe('budget-constrained optimisation', () => {
  const fastCfg = (sc: Scenario) => ({ ...defaultOptimizeConfig(sc), coarseStep: 3, maxStructures: 2 });

  it('respects budget, placement bounds and reports accurate counts', () => {
    const sc = defaultScenario();
    const cfg = fastCfg(sc);
    const r = optimize(sc, cfg);
    expect(r.feasible).toBe(true);
    expect(r.totalCost).toBeLessThanOrEqual(cfg.budget);
    expect(r.generated).toBe(r.evaluated + Object.values(r.rejected).reduce((a, b) => a + b, 0));
    for (const s of r.added) expect(placementIssue(s, cfg.bounds, sc.site, sc.structures)).toBeNull();
    expect(r.proposedUsi!).toBeGreaterThan(r.baselineUsi!);
    validationLog.optimisation = { baseline: r.baselineUsi, proposed: r.proposedUsi, verified: r.verifiedUsi, cost: r.totalCost, generated: r.generated, evaluated: r.evaluated, rejected: r.rejected, ms: r.durationMs, added: r.added };
  });

  it('is reproducible for identical inputs', () => {
    const sc = defaultScenario();
    const a = optimize(sc, fastCfg(sc));
    const b = optimize(sc, fastCfg(sc));
    expect(JSON.stringify(a.added)).toBe(JSON.stringify(b.added));
    expect(a.proposedUsi).toBe(b.proposedUsi);
    expect(a.generated).toBe(b.generated);
  });

  it('handles the no-feasible-candidate case', () => {
    const sc = defaultScenario();
    const r = optimize(sc, { ...fastCfg(sc), budget: 1000 });
    expect(r.feasible).toBe(false);
    expect(r.added).toHaveLength(0);
    expect(r.proposedUsi).toBe(r.baselineUsi);
    expect(r.rejected['over-budget']).toBeGreaterThan(0);
  });

  it('applying the recommendation reproduces its calculated performance', () => {
    const sc = defaultScenario();
    const r = optimize(sc, fastCfg(sc));
    const applied = analyse({ ...sc, structures: [...sc.structures, ...r.added] });
    expect(Math.abs(applied.overall.usi! - r.proposedUsi!)).toBeLessThan(1e-6);
    expect(Math.abs(r.verifiedUsi! - r.proposedUsi!)).toBeLessThan(1e-6);
  });
});

// ---------------------------------------------------------------- serialisation
describe('export and import', () => {
  it('round-trips scenario JSON and writes CSV for the analysed scenario', () => {
    const sc = defaultScenario();
    const r = analyse(sc);
    const back = scenarioFromJSON(scenarioToJSON(sc, r));
    expect(back.structures).toEqual(sc.structures);
    const csv = resultsToCSV(sc, r);
    expect(csv).toContain('zone,assembly');
    expect(csv.split('\n').filter((l) => l.startsWith('sample,')).length).toBe(r.samples.length);
    expect(() => scenarioFromJSON('{"schema":"x"}')).toThrow();
  });
});

import { afterAll } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
afterAll(() => {
  mkdirSync('evidence', { recursive: true });
  writeFileSync('evidence/validation-results.json', JSON.stringify({ generatedAt: new Date().toISOString(), ...validationLog }, null, 2));
});
