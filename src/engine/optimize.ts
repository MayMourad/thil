import { analyse, buildGrid, sceneOccluders, shadeMask, timeSamples, zoneWeight } from './analysis';
import { structureCost } from './cost';
import { hits, placementIssue, structureOccluder, type PlacementBounds, type PlacementIssue } from './geometry';
import type { Scenario, Structure, StructureType } from './types';

/**
 * Deterministic, bounded, greedy candidate search.
 *
 * Each round enumerates a fixed parameter grid (type × size × orientation × height × position),
 * rejects infeasible candidates, scores every feasible candidate with the SAME ray-casting
 * engine used by the studio, refines the best few with a finer local grid, and keeps the
 * best one. Rounds repeat (greedy addition) until the structure limit, the budget, or the
 * minimum-improvement threshold stops the search.
 *
 * It does NOT guarantee a global optimum.
 */

export interface OptimizeConfig {
  budget: number;
  types: StructureType[];
  bounds: PlacementBounds;
  /** zones counted in the objective; zones not listed get weight 0 during optimisation */
  zoneIds: string[];
  maxStructures: number;
  coarseStep: number;
  /** stop when the best candidate adds less than this many USI points */
  minGain: number;
}

export type RejectReason = PlacementIssue | 'over-budget';

export interface CandidateRecord {
  type: StructureType;
  cost: number;
  usi: number;
}

export interface RoundSummary {
  round: number;
  generated: number;
  evaluated: number;
  rejected: Record<RejectReason, number>;
  best: Structure | null;
  bestUsi: number;
  bestCost: number;
  gain: number;
}

export interface OptimizeResult {
  config: OptimizeConfig;
  feasible: boolean;
  message: string;
  baselineUsi: number | null;
  proposedUsi: number | null;
  /** USI recomputed from scratch by analyse() on the proposed scene (objective zones) */
  verifiedUsi: number | null;
  added: Structure[];
  totalCost: number;
  generated: number;
  evaluated: number;
  rejected: Record<RejectReason, number>;
  rounds: RoundSummary[];
  scatter: CandidateRecord[];
  pareto: CandidateRecord[];
  /** best distinct round-1 candidates (one per type/size/height/orientation family), as evaluated */
  gallery: GalleryCandidate[];
  /** exhaustive check of pairs from a shortlist of strong round-1 candidates (two-structure searches only) */
  pairSearch: { shortlist: number; pairsEvaluated: number; improvedOnGreedy: boolean; greedyUsi: number | null } | null;
  durationMs: number;
}

export interface GalleryCandidate {
  st: Structure;
  usi: number;
  cost: number;
  /** USI points over the baseline */
  gain: number;
}

const SIZES: Record<StructureType, [number, number][]> = {
  canopy: [[6, 4], [8, 6], [10, 6], [12, 8], [14, 10], [16, 10]],
  pergola: [[4, 4], [6, 4], [8, 6], [10, 8]],
  screen: [[4, 0.2], [6, 0.2], [10, 0.2]],
};
const HEIGHTS: Record<StructureType, number[]> = { canopy: [3.5, 4.5], pergola: [3, 3.6], screen: [2.5, 3.5] };
const ROTS: Record<StructureType, number[]> = { canopy: [0, 90, 45], pergola: [0, 90, 45], screen: [0, 45, 90, 135] };

const emptyRejects = (): Record<RejectReason, number> => ({
  'invalid-geometry': 0,
  'outside-boundary': 0,
  'overlaps-building': 0,
  'overlaps-structure': 0,
  'over-budget': 0,
});

export function defaultOptimizeConfig(sc: Scenario): OptimizeConfig {
  return {
    budget: sc.budget,
    types: ['canopy', 'pergola'],
    bounds: { minX: sc.site.minX + 0.5, maxX: sc.site.maxX - 0.5, minZ: sc.site.minZ + 0.5, maxZ: sc.site.maxZ - 0.5 },
    zoneIds: sc.zones.filter((z) => z.priority > 0).map((z) => z.id),
    maxStructures: 2,
    coarseStep: 2,
    minGain: 0.1,
  };
}

function objectiveScenario(sc: Scenario, zoneIds: string[]): Scenario {
  return { ...sc, zones: sc.zones.map((z) => (zoneIds.includes(z.id) ? z : { ...z, priority: 0 })) };
}

let uid = 0;
const mk = (type: StructureType, cx: number, cz: number, w: number, l: number, h: number, r: number): Structure => ({
  id: `opt-${++uid}`,
  type,
  cx: Math.round(cx * 100) / 100,
  cz: Math.round(cz * 100) / 100,
  width: w,
  length: l,
  height: h,
  base: type === 'screen' ? 0.3 : undefined,
  rotationDeg: ((r % 180) + 180) % 180,
  label: `Proposed ${type}`,
});

export function optimize(scIn: Scenario, cfg: OptimizeConfig, onProgress?: (p: number) => void): OptimizeResult {
  const t0 = performance.now();
  uid = 0;
  const sc = objectiveScenario(scIn, cfg.zoneIds);
  const grid = buildGrid(sc.site, sc.zones, sc.analysis.cell);
  const samples = timeSamples(sc.location, sc.analysis);
  const cellA = grid.cell * grid.cell;

  // ---- objective pairs (cell, sample) that carry weight in daylight
  let den = 0, num = 0;
  const pk: number[] = [], pt: number[] = [], pw: number[] = [];
  const baseOcc = sceneOccluders(sc.site, sc.structures);
  for (let ti = 0; ti < samples.length; ti++) {
    const s = samples[ti];
    if (!s.pos.isDay) continue;
    const weights = sc.zones.map((z) => zoneWeight(z, s.t));
    if (weights.every((w) => w === 0)) continue;
    const mask = shadeMask(grid, baseOcc, s.sun);
    for (let k = 0; k < grid.n; k++) {
      const zi = grid.zone[k];
      if (zi < 0) continue;
      const w = weights[zi];
      if (w <= 0) continue;
      const wt = cellA * w * s.dt;
      den += wt;
      if (mask[k]) num += wt;
      else { pk.push(k); pt.push(ti); pw.push(wt); }
    }
  }
  const P = pk.length;
  const PX = new Float64Array(P), PZ = new Float64Array(P), PW = new Float64Array(pw);
  const SD = new Float64Array(P * 3);
  const alive = new Uint8Array(P).fill(1);
  for (let i = 0; i < P; i++) {
    PX[i] = grid.px[pk[i]];
    PZ[i] = grid.pz[pk[i]];
    const sun = samples[pt[i]].sun;
    SD[i * 3] = sun[0]; SD[i * 3 + 1] = sun[1]; SD[i * 3 + 2] = sun[2];
  }

  const baselineUsi = den > 0 ? (100 * num) / den : null;
  const base: OptimizeResult = {
    config: cfg, feasible: false, message: '', baselineUsi, proposedUsi: baselineUsi, verifiedUsi: baselineUsi,
    added: [], totalCost: 0, generated: 0, evaluated: 0, rejected: emptyRejects(), rounds: [], scatter: [], pareto: [], gallery: [], pairSearch: null,
    durationMs: 0,
  };
  if (den === 0) {
    base.message = 'No zone in the objective carries weight during daylight in this analysis period, so the Useful Shade Index is unavailable and nothing can be optimised.';
    base.durationMs = performance.now() - t0;
    return base;
  }

  // ---- spatial index: per sample time, a dense cell -> pair map (pairs are unique per cell & time)
  type Group = { dx: number; dy: number; dz: number; map: Int32Array; i0: number; i1: number; j0: number; j1: number; pairs: number[] };
  const groupsByT = new Map<number, Group>();
  for (let i = 0; i < P; i++) {
    let g = groupsByT.get(pt[i]);
    if (!g) {
      const s = samples[pt[i]].sun;
      g = { dx: s[0], dy: s[1], dz: s[2], map: new Int32Array(grid.n).fill(-1), i0: grid.nx, i1: -1, j0: grid.nz, j1: -1, pairs: [] };
      groupsByT.set(pt[i], g);
    }
    const k = pk[i];
    const ci = k % grid.nx, cj = (k - ci) / grid.nx;
    g.map[k] = i;
    g.pairs.push(i);
    g.i0 = Math.min(g.i0, ci); g.i1 = Math.max(g.i1, ci); g.j0 = Math.min(g.j0, cj); g.j1 = Math.max(g.j1, cj);
  }
  const groups = [...groupsByT.values()];
  const { x0, z0, cell, nx } = grid;

  /** Weighted gain of a candidate. Plates use AABB culling + the same exact test as geometry.hits(). */
  const gainOf = (st: Structure): number => {
    const o = structureOccluder(st);
    let g = 0;
    if (o.kind !== 'plate') {
      for (let i = 0; i < P; i++) if (alive[i] && hits(o, PX[i], 0, PZ[i], SD[i * 3], SD[i * 3 + 1], SD[i * 3 + 2])) g += PW[i];
      return g;
    }
    // footprint AABB (world)
    const ex = Math.abs(o.hw * o.c) + Math.abs(o.hl * o.s);
    const ez = Math.abs(o.hw * o.s) + Math.abs(o.hl * o.c);
    for (const gr of groups) {
      if (gr.dy <= 1e-9) continue;
      const t = o.h / gr.dy;
      const ox = t * gr.dx, oz = t * gr.dz;
      // ground cells p with p + (ox, oz) inside the footprint AABB
      let i0 = Math.ceil((o.cx - ex - ox - x0) / cell - 0.5 - 1e-9);
      let i1 = Math.floor((o.cx + ex - ox - x0) / cell - 0.5 + 1e-9);
      let j0 = Math.ceil((o.cz - ez - oz - z0) / cell - 0.5 - 1e-9);
      let j1 = Math.floor((o.cz + ez - oz - z0) / cell - 0.5 + 1e-9);
      if (i0 < gr.i0) i0 = gr.i0;
      if (i1 > gr.i1) i1 = gr.i1;
      if (j0 < gr.j0) j0 = gr.j0;
      if (j1 > gr.j1) j1 = gr.j1;
      if (i0 > i1 || j0 > j1) continue;
      for (let j = j0; j <= j1; j++) {
        const row = j * nx;
        for (let i = i0; i <= i1; i++) {
          const idx = gr.map[row + i];
          if (idx < 0 || !alive[idx]) continue;
          // identical arithmetic to geometry.hits() for a plate
          const X = PX[idx] + t * gr.dx - o.cx;
          const Z = PZ[idx] + t * gr.dz - o.cz;
          const u = X * o.c - Z * o.s;
          const v = X * o.s + Z * o.c;
          if (Math.abs(u) <= o.hw && Math.abs(v) <= o.hl) g += PW[idx];
        }
      }
    }
    return g;
  };

  const placed: Structure[] = [...sc.structures];
  const shortlist: { st: Structure; cost: number; covered: Int32Array }[] = [];
  let remaining = cfg.budget;
  let currentNum = num;
  const maxS = Math.max(1, Math.min(3, Math.round(cfg.maxStructures)));

  for (let round = 1; round <= maxS; round++) {
    const rej = emptyRejects();
    let generated = 0, evaluated = 0;
    type Scored = { st: Structure; usi: number; cost: number; idx: number };
    const scored: Scored[] = [];
    const seen = new Set<string>();

    const consider = (st: Structure) => {
      const key = `${st.type}|${st.cx}|${st.cz}|${st.width}|${st.length}|${st.height}|${st.rotationDeg}`;
      if (seen.has(key)) return null;
      seen.add(key);
      generated++;
      const issue = placementIssue(st, cfg.bounds, sc.site, placed);
      if (issue) { rej[issue]++; return null; }
      const cost = structureCost(st, sc.cost).total;
      if (cost > remaining) { rej['over-budget']++; return null; }
      evaluated++;
      const usi = (100 * (currentNum + gainOf(st))) / den;
      const rec = { st, usi, cost, idx: generated };
      scored.push(rec);
      if (round === 1) base.scatter.push({ type: st.type, cost, usi });
      return rec;
    };

    // ---- coarse grid
    const xs: number[] = [], zs: number[] = [];
    for (let x = cfg.bounds.minX; x <= cfg.bounds.maxX + 1e-9; x += cfg.coarseStep) xs.push(x);
    for (let z = cfg.bounds.minZ; z <= cfg.bounds.maxZ + 1e-9; z += cfg.coarseStep) zs.push(z);
    const total = cfg.types.reduce((n, t) => n + SIZES[t].length * HEIGHTS[t].length * ROTS[t].length, 0) * xs.length * zs.length;
    let done = 0;
    for (const type of cfg.types)
      for (const [w, l] of SIZES[type])
        for (const h of HEIGHTS[type])
          for (const r of ROTS[type]) {
            for (const x of xs) for (const z of zs) consider(mk(type, x, z, w, l, h, r));
            done += xs.length * zs.length;
            onProgress?.(((round - 1) + 0.85 * (done / total)) / maxS);
          }

    const rank = (a: Scored, b: Scored) => (Math.abs(b.usi - a.usi) > 1e-9 ? b.usi - a.usi : a.cost !== b.cost ? a.cost - b.cost : a.idx - b.idx);
    scored.sort(rank);

    // ---- local refinement around the best distinct configurations
    const seeds: Scored[] = [];
    const famSeen = new Set<string>();
    for (const s of scored) {
      const fam = `${s.st.type}|${s.st.width}|${s.st.length}|${s.st.height}|${s.st.rotationDeg}`;
      if (famSeen.has(fam)) continue;
      famSeen.add(fam);
      seeds.push(s);
      if (seeds.length >= 8) break;
    }
    for (const s of seeds)
      for (const dx of [-1, -0.5, 0, 0.5, 1])
        for (const dz of [-1, -0.5, 0, 0.5, 1])
          for (const dr of [-15, 0, 15])
            consider(mk(s.st.type, s.st.cx + dx, s.st.cz + dz, s.st.width, s.st.length, s.st.height, s.st.rotationDeg + dr));
    scored.sort(rank);

    const best = scored[0] ?? null;
    const prevUsi = (100 * currentNum) / den;
    if (round === 1 && maxS >= 2) {
      // shortlist for the pair search: per type, the strongest candidates (max 4 positions per design family)
      const perFam = new Map<string, number>();
      const perType = new Map<string, number>();
      for (const c of scored) {
        if (c.usi - prevUsi < cfg.minGain) continue;
        const fam = `${c.st.type}|${c.st.width}|${c.st.length}|${c.st.height}|${((c.st.rotationDeg % 180) + 180) % 180}`;
        if ((perFam.get(fam) ?? 0) >= 4 || (perType.get(c.st.type) ?? 0) >= 60) continue;
        perFam.set(fam, (perFam.get(fam) ?? 0) + 1);
        perType.set(c.st.type, (perType.get(c.st.type) ?? 0) + 1);
        const o = structureOccluder(c.st);
        const covered: number[] = [];
        for (let i = 0; i < P; i++) if (hits(o, PX[i], 0, PZ[i], SD[i * 3], SD[i * 3 + 1], SD[i * 3 + 2])) covered.push(i);
        shortlist.push({ st: c.st, cost: c.cost, covered: Int32Array.from(covered) });
      }
    }
    if (round === 1) {
      const fam = new Set<string>();
      for (const c of scored) {
        const k = `${c.st.type}|${c.st.width}|${c.st.length}|${c.st.height}|${((c.st.rotationDeg % 180) + 180) % 180}`;
        if (fam.has(k)) continue;
        fam.add(k);
        base.gallery.push({ st: { ...c.st, id: `cand-${base.gallery.length + 1}` }, usi: c.usi, cost: c.cost, gain: c.usi - prevUsi });
        if (base.gallery.length >= 6) break;
      }
    }
    const gain = best ? best.usi - prevUsi : 0;
    base.generated += generated;
    base.evaluated += evaluated;
    for (const k of Object.keys(rej) as RejectReason[]) base.rejected[k] += rej[k];
    base.rounds.push({ round, generated, evaluated, rejected: rej, best: best?.st ?? null, bestUsi: best?.usi ?? prevUsi, bestCost: best?.cost ?? 0, gain });
    onProgress?.(round / maxS);

    if (!best || gain < cfg.minGain) break;

    // accept: mark newly shaded pairs, deduct budget
    const o = structureOccluder(best.st);
    for (let i = 0; i < P; i++)
      if (alive[i] && hits(o, PX[i], 0, PZ[i], SD[i * 3], SD[i * 3 + 1], SD[i * 3 + 2])) { alive[i] = 0; currentNum += PW[i]; }
    const accepted = { ...best.st, id: `proposed-${round}`, label: `Proposed ${best.st.type} ${round}` };
    placed.push(accepted);
    base.added.push(accepted);
    base.totalCost += best.cost;
    remaining -= best.cost;
  }

  // ---- pair search: greedy rounds can miss complementary designs (e.g. a roof for midday PE plus a
  // vertical screen for low morning sun) when the first pick uses most of the budget. Every feasible,
  // non-overlapping, within-budget pair from the shortlist is scored exactly (union of shaded pairs).
  if (maxS >= 2 && shortlist.length > 1) {
    const greedyNum = currentNum;
    const stamp = new Int32Array(P);
    let pairsEvaluated = 0;
    let bestPair: { a: number; b: number; num: number; cost: number } | null = null;
    for (let a = 0; a < shortlist.length; a++) {
      const A = shortlist[a];
      const gainA = A.covered.reduce((g, i) => g + PW[i], 0);
      for (let b = a + 1; b < shortlist.length; b++) {
        const B = shortlist[b];
        const cost = A.cost + B.cost;
        if (cost > cfg.budget) continue;
        if (placementIssue(B.st, cfg.bounds, sc.site, [...sc.structures, A.st])) continue;
        pairsEvaluated++;
        const mark = a * shortlist.length + b + 1;
        for (const i of A.covered) stamp[i] = mark;
        let g = gainA;
        for (const i of B.covered) if (stamp[i] !== mark) g += PW[i];
        const n = num + g;
        if (!bestPair || n > bestPair.num + 1e-9 || (Math.abs(n - bestPair.num) <= 1e-9 && cost < bestPair.cost)) bestPair = { a, b, num: n, cost };
      }
    }
    const improved = !!bestPair && (100 * (bestPair.num - greedyNum)) / den >= cfg.minGain;
    base.pairSearch = { shortlist: shortlist.length, pairsEvaluated, improvedOnGreedy: improved, greedyUsi: (100 * greedyNum) / den };
    if (improved && bestPair) {
      const picks = [shortlist[bestPair.a].st, shortlist[bestPair.b].st].map((st, i) => ({ ...st, id: `proposed-${i + 1}`, label: `Proposed ${st.type} ${i + 1}` }));
      placed.splice(sc.structures.length);
      placed.push(...picks);
      base.added = picks;
      base.totalCost = bestPair.cost;
      currentNum = bestPair.num;
    }
  }

  // ---- Pareto frontier (lowest cost for a given USI) of round-1 candidates
  const sortedByCost = [...base.scatter].sort((a, b) => a.cost - b.cost || b.usi - a.usi);
  let bestSoFar = -Infinity;
  for (const c of sortedByCost) if (c.usi > bestSoFar + 1e-9) { base.pareto.push(c); bestSoFar = c.usi; }
  // keep the scatter light for the UI (deterministic thinning)
  if (base.scatter.length > 2500) {
    const step = base.scatter.length / 2500;
    base.scatter = Array.from({ length: 2500 }, (_, i) => base.scatter[Math.floor(i * step)]);
  }

  base.proposedUsi = (100 * currentNum) / den;
  base.feasible = base.added.length > 0;
  const verify = analyse({ ...sc, structures: placed });
  base.verifiedUsi = verify.overall.usi;
  base.message = base.feasible
    ? `Best feasible design found adds ${base.added.length} structure${base.added.length > 1 ? 's' : ''} within the budget.`
    : 'No candidate improved the Useful Shade Index by the minimum threshold within the budget and placement constraints. The baseline remains the recommended option.';
  base.durationMs = performance.now() - t0;
  return base;
}
