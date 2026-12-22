import { buildingOccluder, hits, structureOccluder, validateStructure, type Occluder } from './geometry';
import { solarPosition, sunVector, type GeoLocation, type SolarPosition } from './solar';
import type { ActivityZone, AnalysisSettings, Scenario, Site, Structure } from './types';

/** Regular ground sampling grid over the study area. Cells are assigned to a zone by their centre. */
export interface Grid {
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  cell: number;
  n: number;
  px: Float64Array;
  pz: Float64Array;
  /** zone index per cell, -1 = general courtyard floor */
  zone: Int16Array;
  zoneCells: number[];
}

export function buildGrid(site: Site, zones: ActivityZone[], cell: number): Grid {
  if (!(cell > 0)) throw new Error('Cell size must be positive');
  const nx = Math.round((site.maxX - site.minX) / cell);
  const nz = Math.round((site.maxZ - site.minZ) / cell);
  const n = nx * nz;
  const px = new Float64Array(n), pz = new Float64Array(n);
  const zone = new Int16Array(n).fill(-1);
  const zoneCells = zones.map(() => 0);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const x = site.minX + (i + 0.5) * cell;
      const z = site.minZ + (j + 0.5) * cell;
      px[k] = x;
      pz[k] = z;
      for (let zi = 0; zi < zones.length; zi++) {
        const zn = zones[zi];
        if (x >= zn.minX && x < zn.maxX && z >= zn.minZ && z < zn.maxZ) {
          zone[k] = zi;
          zoneCells[zi]++;
          break;
        }
      }
    }
  return { x0: site.minX, z0: site.minZ, nx, nz, cell, n, px, pz, zone, zoneCells };
}

export interface TimeSample {
  /** midpoint of the represented interval, minutes after local midnight */
  t: number;
  /** represented duration, minutes */
  dt: number;
  pos: SolarPosition;
  sun: [number, number, number];
}

export function timeSamples(loc: GeoLocation, a: AnalysisSettings): TimeSample[] {
  if (!(a.stepMin > 0)) throw new Error('Time step must be positive');
  if (!(a.endMin > a.startMin)) throw new Error('Analysis end must be after start');
  const out: TimeSample[] = [];
  for (let s = a.startMin; s < a.endMin - 1e-9; s += a.stepMin) {
    const e = Math.min(s + a.stepMin, a.endMin);
    const t = (s + e) / 2;
    const pos = solarPosition(loc, a.date, t);
    out.push({ t, dt: e - s, pos, sun: sunVector(pos.altitudeDeg, pos.azimuthDeg) });
  }
  return out;
}

/** Usage-priority weight of a zone at time t (minutes). */
export function zoneWeight(z: ActivityZone, t: number): number {
  const p = Math.max(0, Number.isFinite(z.priority) ? z.priority : 0);
  if (p === 0) return 0;
  for (const w of z.schedule) if (t >= w.start && t < w.end) return p;
  return 0;
}

export function sceneOccluders(site: Site, structures: Structure[]): Occluder[] {
  return [
    ...site.buildings.map(buildingOccluder),
    ...structures.filter((s) => validateStructure(s).length === 0).map(structureOccluder),
  ];
}

/** Boolean shade mask for every cell at one sun direction. Night => all zeros (no direct sun to block). */
export function shadeMask(grid: Grid, occ: Occluder[], sun: [number, number, number]): Uint8Array {
  const m = new Uint8Array(grid.n);
  const [dx, dy, dz] = sun;
  if (dy <= 0) return m;
  for (let k = 0; k < grid.n; k++) {
    const x = grid.px[k], z = grid.pz[k];
    for (let o = 0; o < occ.length; o++) {
      if (hits(occ[o], x, 0, z, dx, dy, dz)) {
        m[k] = 1;
        break;
      }
    }
  }
  return m;
}

export interface ZoneResult {
  id: string;
  name: string;
  area: number;
  priority: number;
  /** area-time-averaged shaded fraction over daylight samples in the period (unweighted) */
  shadeFraction: number;
  shadedAreaAvg: number;
  /** mean hours of direct sun received by a point in the zone during the period */
  directSunHours: number;
  /** zone-level Useful Shade Index, null when zone weight is zero throughout */
  usi: number | null;
  /** minutes during which the zone carries non-zero weight */
  weightedMinutes: number;
}

export interface SampleResult {
  t: number;
  dt: number;
  altitude: number;
  azimuth: number;
  isDay: boolean;
  /** shaded fraction of the whole study area */
  coverage: number;
  /** instantaneous activity-weighted shade fraction, null when no zone is in use */
  useful: number | null;
  zoneShade: number[];
}

export interface AnalysisResult {
  settings: AnalysisSettings;
  cell: number;
  studyArea: number;
  daylightMinutes: number;
  samples: SampleResult[];
  zones: ZoneResult[];
  overall: {
    /** unweighted area-time shade coverage of the whole study area, 0..1 */
    coverage: number;
    /** USI 0..100, null if every weight is zero */
    usi: number | null;
    shadedAreaAvg: number;
    /** m²·h of direct sun on the study area */
    exposureM2h: number;
  };
  /** per-cell daylight shade fraction 0..1 */
  cellShade: Float32Array;
  grid: Pick<Grid, 'x0' | 'z0' | 'nx' | 'nz' | 'cell'>;
  warnings: string[];
  /** number of ray tests evaluated */
  rays: number;
}

export function analyse(sc: Scenario): AnalysisResult {
  const warnings: string[] = [];
  for (const s of sc.structures) {
    const e = validateStructure(s);
    if (e.length) warnings.push(`${s.label ?? s.id} excluded from analysis: ${e.join('; ')}`);
  }
  const grid = buildGrid(sc.site, sc.zones, sc.analysis.cell);
  const occ = sceneOccluders(sc.site, sc.structures);
  const samples = timeSamples(sc.location, sc.analysis);
  const cellA = grid.cell * grid.cell;
  const nz = sc.zones.length;

  const cellShadeTime = new Float64Array(grid.n);
  const zShadeTime = new Float64Array(nz);
  const zNum = new Float64Array(nz), zDen = new Float64Array(nz), zWmin = new Float64Array(nz);
  let num = 0, den = 0, covTime = 0, dayMin = 0, exposure = 0, rays = 0;
  const out: SampleResult[] = [];

  for (const smp of samples) {
    const isDay = smp.pos.isDay;
    if (!isDay) {
      out.push({ t: smp.t, dt: smp.dt, altitude: smp.pos.altitudeDeg, azimuth: smp.pos.azimuthDeg, isDay, coverage: 0, useful: null, zoneShade: sc.zones.map(() => 0) });
      continue;
    }
    const mask = shadeMask(grid, occ, smp.sun);
    rays += grid.n;
    const zShaded = new Float64Array(nz);
    let total = 0;
    for (let k = 0; k < grid.n; k++) {
      if (mask[k]) {
        total++;
        cellShadeTime[k] += smp.dt;
        const zi = grid.zone[k];
        if (zi >= 0) zShaded[zi]++;
      }
    }
    dayMin += smp.dt;
    const coverage = total / grid.n;
    covTime += coverage * smp.dt;
    exposure += (grid.n - total) * cellA * (smp.dt / 60);
    let iNum = 0, iDen = 0;
    const zoneShade: number[] = [];
    for (let zi = 0; zi < nz; zi++) {
      const cells = grid.zoneCells[zi];
      const s = cells ? zShaded[zi] / cells : 0;
      zoneShade.push(s);
      zShadeTime[zi] += s * smp.dt;
      const A = cells * cellA;
      const w = zoneWeight(sc.zones[zi], smp.t);
      if (w > 0 && A > 0) {
        num += A * w * s * smp.dt;
        den += A * w * smp.dt;
        zNum[zi] += A * w * s * smp.dt;
        zDen[zi] += A * w * smp.dt;
        zWmin[zi] += smp.dt;
        iNum += A * w * s;
        iDen += A * w;
      }
    }
    out.push({ t: smp.t, dt: smp.dt, altitude: smp.pos.altitudeDeg, azimuth: smp.pos.azimuthDeg, isDay, coverage, useful: iDen > 0 ? iNum / iDen : null, zoneShade });
  }

  const cellShade = new Float32Array(grid.n);
  for (let k = 0; k < grid.n; k++) cellShade[k] = dayMin > 0 ? cellShadeTime[k] / dayMin : 0;
  const studyArea = grid.n * cellA;
  if (dayMin === 0) warnings.push('The sun is below the horizon for the whole analysis period — no direct-sun shade metrics are defined.');
  if (den === 0) warnings.push('All activity weights are zero during daylight in this period — the Useful Shade Index is unavailable.');

  return {
    settings: { ...sc.analysis },
    cell: grid.cell,
    studyArea,
    daylightMinutes: dayMin,
    samples: out,
    zones: sc.zones.map((z, zi) => {
      const area = grid.zoneCells[zi] * cellA;
      const sf = dayMin > 0 ? zShadeTime[zi] / dayMin : 0;
      return {
        id: z.id,
        name: z.name,
        area,
        priority: z.priority,
        shadeFraction: sf,
        shadedAreaAvg: sf * area,
        directSunHours: dayMin > 0 ? (dayMin - zShadeTime[zi]) / 60 : 0,
        usi: zDen[zi] > 0 ? (100 * zNum[zi]) / zDen[zi] : null,
        weightedMinutes: zWmin[zi],
      };
    }),
    overall: {
      coverage: dayMin > 0 ? covTime / dayMin : 0,
      usi: den > 0 ? (100 * num) / den : null,
      shadedAreaAvg: dayMin > 0 ? (covTime / dayMin) * studyArea : 0,
      exposureM2h: exposure,
    },
    cellShade,
    grid: { x0: grid.x0, z0: grid.z0, nx: grid.nx, nz: grid.nz, cell: grid.cell },
    warnings,
    rays,
  };
}

/** Instantaneous shade at one local time (for the live studio). */
export function instantShade(sc: Scenario, minutes: number) {
  const grid = buildGrid(sc.site, sc.zones, sc.analysis.cell);
  const pos = solarPosition(sc.location, sc.analysis.date, minutes);
  const sun = sunVector(pos.altitudeDeg, pos.azimuthDeg);
  const mask = pos.isDay ? shadeMask(grid, sceneOccluders(sc.site, sc.structures), sun) : new Uint8Array(grid.n);
  const zShaded = sc.zones.map(() => 0);
  let total = 0;
  for (let k = 0; k < grid.n; k++)
    if (mask[k]) {
      total++;
      if (grid.zone[k] >= 0) zShaded[grid.zone[k]]++;
    }
  return {
    pos,
    sun,
    mask,
    grid: { x0: grid.x0, z0: grid.z0, nx: grid.nx, nz: grid.nz, cell: grid.cell },
    coverage: pos.isDay ? total / grid.n : null,
    zones: sc.zones.map((z, i) => ({
      id: z.id,
      shade: pos.isDay && grid.zoneCells[i] ? zShaded[i] / grid.zoneCells[i] : null,
      weight: zoneWeight(z, minutes),
    })),
  };
}
