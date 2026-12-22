import type { Building, Structure, Site } from './types';

const RAD = Math.PI / 180;
const EPS = 1e-9;

export const STRUCTURE_LIMITS = {
  canopy: { minW: 2, maxW: 20, minL: 2, maxL: 20, minH: 2.7, maxH: 7 },
  pergola: { minW: 2, maxW: 16, minL: 2, maxL: 16, minH: 2.7, maxH: 5 },
  screen: { minW: 1, maxW: 16, minL: 0.1, maxL: 0.3, minH: 1.5, maxH: 5 },
} as const;

/** Returns a list of human-readable problems; empty list = valid. */
export function validateStructure(s: Structure): string[] {
  const errs: string[] = [];
  const nums = [s.cx, s.cz, s.width, s.length, s.height, s.rotationDeg, s.base ?? 0];
  if (nums.some((n) => !Number.isFinite(n))) return ['Non-numeric geometry value'];
  const lim = STRUCTURE_LIMITS[s.type];
  if (!lim) return [`Unsupported type ${String(s.type)}`];
  if (s.width < lim.minW || s.width > lim.maxW) errs.push(`Width must be ${lim.minW}–${lim.maxW} m`);
  if (s.type !== 'screen' && (s.length < lim.minL || s.length > lim.maxL))
    errs.push(`Length must be ${lim.minL}–${lim.maxL} m`);
  if (s.height < lim.minH || s.height > lim.maxH) errs.push(`Height must be ${lim.minH}–${lim.maxH} m`);
  if (s.type === 'screen') {
    const b = s.base ?? 0;
    if (b < 0 || b >= s.height - 0.5) errs.push('Screen base must be ≥ 0 and at least 0.5 m below its top');
  }
  return errs;
}

/** Rotate a local (u, v) offset into world (dx, dz), matching Three.js rotation.y */
export function localToWorld(u: number, v: number, rotDeg: number): [number, number] {
  const c = Math.cos(rotDeg * RAD), s = Math.sin(rotDeg * RAD);
  return [u * c + v * s, -u * s + v * c];
}
export function worldToLocal(dx: number, dz: number, rotDeg: number): [number, number] {
  const c = Math.cos(rotDeg * RAD), s = Math.sin(rotDeg * RAD);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** Plan-view footprint polygon (world x,z) of a structure. Screens use a 0.2 m thick strip. */
export function footprint(s: Structure): [number, number][] {
  const hw = s.width / 2;
  const hl = s.type === 'screen' ? 0.1 : s.length / 2;
  return [
    [-hw, -hl],
    [hw, -hl],
    [hw, hl],
    [-hw, hl],
  ].map(([u, v]) => {
    const [dx, dz] = localToWorld(u, v, s.rotationDeg);
    return [s.cx + dx, s.cz + dz] as [number, number];
  });
}

/** Precomputed analytical occluder for fast ray tests. */
export type Occluder =
  | { kind: 'plate'; cx: number; cz: number; h: number; hw: number; hl: number; c: number; s: number }
  | { kind: 'panel'; cx: number; cz: number; base: number; top: number; hw: number; c: number; s: number }
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number; h: number };

export function structureOccluder(st: Structure): Occluder {
  const c = Math.cos(st.rotationDeg * RAD), s = Math.sin(st.rotationDeg * RAD);
  if (st.type === 'screen')
    return { kind: 'panel', cx: st.cx, cz: st.cz, base: st.base ?? 0, top: st.height, hw: st.width / 2, c, s };
  return { kind: 'plate', cx: st.cx, cz: st.cz, h: st.height, hw: st.width / 2, hl: st.length / 2, c, s };
}

export function buildingOccluder(b: Building): Occluder {
  return { kind: 'box', minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, h: b.height };
}

/**
 * Does a ray from ground point (px, py, pz) toward the sun (unit dir d, d[1] > 0) hit the occluder?
 * All tests are exact analytical intersections.
 */
export function hits(o: Occluder, px: number, py: number, pz: number, dx: number, dy: number, dz: number): boolean {
  if (o.kind === 'plate') {
    if (dy <= EPS) return false;
    const t = (o.h - py) / dy;
    if (t <= 0) return false;
    const X = px + t * dx - o.cx;
    const Z = pz + t * dz - o.cz;
    const u = X * o.c - Z * o.s;
    const v = X * o.s + Z * o.c;
    return Math.abs(u) <= o.hw && Math.abs(v) <= o.hl;
  }
  if (o.kind === 'panel') {
    // panel lies in local plane v = 0
    const X0 = px - o.cx, Z0 = pz - o.cz;
    const v0 = X0 * o.s + Z0 * o.c;
    const dv = dx * o.s + dz * o.c;
    if (Math.abs(dv) <= EPS) return false;
    const t = -v0 / dv;
    if (t <= 0) return false;
    const y = py + t * dy;
    if (y < o.base || y > o.top) return false;
    const u = X0 * o.c - Z0 * o.s + t * (dx * o.c - dz * o.s);
    return Math.abs(u) <= o.hw;
  }
  // axis-aligned box, slab method
  let tmin = 0, tmax = Infinity;
  const slab = (p: number, d: number, lo: number, hi: number): boolean => {
    if (Math.abs(d) <= EPS) return p >= lo && p <= hi;
    let t1 = (lo - p) / d, t2 = (hi - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };
  if (!slab(px, dx, o.minX, o.maxX)) return false;
  if (!slab(py, dy, 0, o.h)) return false;
  if (!slab(pz, dz, o.minZ, o.maxZ)) return false;
  return tmax > EPS;
}

/** Ground shadow polygon of a horizontal plate or the top edge sweep of a screen (for display). */
export function shadowPolygon(st: Structure, sun: [number, number, number]): [number, number][] | null {
  const [dx, dy, dz] = sun;
  if (dy <= 0.01) return null;
  const proj = (x: number, y: number, z: number): [number, number] => [x - (y / dy) * dx, z - (y / dy) * dz];
  if (st.type !== 'screen') return footprint(st).map(([x, z]) => proj(x, st.height, z));
  const hw = st.width / 2;
  const b = st.base ?? 0;
  const ends = [-hw, hw].map((u) => {
    const [ox, oz] = localToWorld(u, 0, st.rotationDeg);
    return [st.cx + ox, st.cz + oz] as [number, number];
  });
  return [proj(ends[0][0], b, ends[0][1]), proj(ends[1][0], b, ends[1][1]), proj(ends[1][0], st.height, ends[1][1]), proj(ends[0][0], st.height, ends[0][1])];
}

/** Separating-axis test for two convex polygons (plan view). */
export function polygonsOverlap(a: [number, number][], b: [number, number][]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % poly.length];
      const nx = z2 - z1, nz = x1 - x2;
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const [x, z] of a) { const p = x * nx + z * nz; aMin = Math.min(aMin, p); aMax = Math.max(aMax, p); }
      for (const [x, z] of b) { const p = x * nx + z * nz; bMin = Math.min(bMin, p); bMax = Math.max(bMax, p); }
      if (aMax <= bMin + 1e-9 || bMax <= aMin + 1e-9) return false;
    }
  }
  return true;
}

export type PlacementIssue = 'outside-boundary' | 'overlaps-building' | 'overlaps-structure' | 'invalid-geometry';

export interface PlacementBounds { minX: number; maxX: number; minZ: number; maxZ: number }

export function placementIssue(
  st: Structure,
  bounds: PlacementBounds,
  site: Site,
  others: Structure[],
): PlacementIssue | null {
  if (validateStructure(st).length) return 'invalid-geometry';
  const fp = footprint(st);
  for (const [x, z] of fp) {
    if (x < bounds.minX - 1e-9 || x > bounds.maxX + 1e-9 || z < bounds.minZ - 1e-9 || z > bounds.maxZ + 1e-9)
      return 'outside-boundary';
  }
  for (const b of site.buildings) {
    const bp: [number, number][] = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]];
    if (polygonsOverlap(fp, bp)) return 'overlaps-building';
  }
  for (const o of others) if (o.id !== st.id && polygonsOverlap(fp, footprint(o))) return 'overlaps-structure';
  return null;
}

/** Plan area used for costing: roof area for plates, face area for screens. */
export function costArea(st: Structure): number {
  if (st.type === 'screen') return st.width * (st.height - (st.base ?? 0));
  return st.width * st.length;
}

export function postCount(st: Structure): number {
  if (st.type === 'screen') return Math.max(2, Math.ceil(st.width / 3) + 1);
  const span = Math.max(st.width, st.length);
  return span <= 8 ? 4 : span <= 12 ? 6 : 8;
}
