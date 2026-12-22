import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL_BASE, PALMS, type Palm } from '../engine/decor';
import { zoneWeight } from '../engine/analysis';
import type { ActivityZone, Building, Site } from '../engine/types';
import { courtTexture, frondTexture, imageTex, latticeTexture, worldUV } from './textures';

/**
 * Detailed architectural rendering of the representative courtyard.
 *
 * Analytical consistency rules (see KNOWN_LIMITATIONS.md):
 *  - Every building keeps exactly its analytical envelope (footprint × height). Arcades and
 *    window recesses are carved INSIDE the envelope, and roof parapets top out at the
 *    analytical height, so the rendered silhouette — and its shadow — equals the analysed box.
 *  - Details that sit outside an envelope (string courses, fins, stepped merlons, rooftop
 *    plant, lattice screens, benches, planters, figures' shadows aside) do not cast shadows.
 *  - Palms cast shadows but are placed where a modelled building always blocks them first
 *    (tests/decor.test.ts).
 */

/* ------------------------------------------------------------------ materials */
type Mats = ReturnType<typeof makeMats>;
let MATS: Mats | null = null;
function makeMats() {
  const relief = imageTex('sand_nor', 3);
  const wall = new THREE.MeshStandardMaterial({ color: '#efe8dc', roughness: 0.9, normalMap: relief, normalScale: new THREE.Vector2(0.22, 0.22) });
  const wallShade = new THREE.MeshStandardMaterial({ color: '#e6dccb', roughness: 0.92, normalMap: relief, normalScale: new THREE.Vector2(0.22, 0.22) });
  const trim = new THREE.MeshStandardMaterial({ color: '#ddd0b8', roughness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: '#2d3a38', roughness: 0.12, metalness: 0.55, envMapIntensity: 1.2 });
  const frame = new THREE.MeshStandardMaterial({ color: '#3a3f3b', roughness: 0.5, metalness: 0.4 });
  const lattice = new THREE.MeshStandardMaterial({ color: '#d8c7a6', roughness: 0.8, alphaMap: latticeTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  const plinth = new THREE.MeshStandardMaterial({ color: '#cdbca2', roughness: 0.95 });
  const sand = new THREE.MeshStandardMaterial({ color: '#efe1c6', map: imageTex('sand_col', 14), normalMap: imageTex('sand_nor', 14), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1 });
  const table = new THREE.MeshStandardMaterial({ color: '#e7e1d5', roughness: 1 });
  const asphalt = new THREE.MeshStandardMaterial({ color: '#9b958a', roughness: 0.95, normalMap: relief, normalScale: new THREE.Vector2(0.3, 0.3) });
  const kerb = new THREE.MeshStandardMaterial({ color: '#e9e2d4', roughness: 0.85 });
  const paint = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.8 });
  const trunk = new THREE.MeshStandardMaterial({ color: '#8b7158', roughness: 1, normalMap: imageTex('timber_nor', 0.6), normalScale: new THREE.Vector2(1.2, 1.2) });
  const frond = new THREE.MeshStandardMaterial({ color: '#6e8150', roughness: 0.85, alphaMap: frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide });
  const shrub = new THREE.MeshStandardMaterial({ color: '#7a8a5a', roughness: 1, flatShading: true });
  const timber = new THREE.MeshStandardMaterial({ color: '#c08a58', map: imageTex('timber_col', 2), normalMap: imageTex('timber_nor', 2), roughness: 0.7 });
  const figure = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.7 });
  const plant = new THREE.MeshStandardMaterial({ color: '#d8ccb6', roughness: 0.9 });
  return { wall, wallShade, trim, glass, frame, lattice, plinth, sand, table, asphalt, kerb, paint, trunk, frond, shrub, timber, figure, plant };
}
export const mats = () => (MATS ??= makeMats());

/* ------------------------------------------------------------------ helpers */
function Box({ p, s, m, cast = false, receive = true }: { p: [number, number, number]; s: [number, number, number]; m: THREE.Material; cast?: boolean; receive?: boolean }) {
  const geo = useMemo(() => worldUV(new THREE.BoxGeometry(...s), ...s), [s[0], s[1], s[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return <mesh position={p} geometry={geo} material={m} castShadow={cast} receiveShadow={receive} />;
}

/** Extrude a façade outline (x along façade, y up) to thickness t, front face at z = 0. */
function extrude(shape: THREE.Shape, t: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -t);
  // ExtrudeGeometry UVs are in shape units (metres) on caps; good for tiled relief.
  return g;
}

/** Arcade wall with pointed (two-centred) arches. */
function arcadeShape(e0: number, e1: number, H: number, bays: number) {
  const P = (e1 - e0) / bays;
  const ow = Math.min(2.4, P * 0.66);
  const R = 0.75 * ow;
  const rise = Math.sqrt(R * R - (R - ow / 2) ** 2);
  const sh = H - 0.5 - rise;
  const s = new THREE.Shape();
  s.moveTo(e0, 0);
  for (let i = 0; i < bays; i++) {
    const xl = e0 + i * P + (P - ow) / 2, xr = xl + ow, mid = (xl + xr) / 2;
    const c1 = xl + R, c2 = xr - R;
    s.lineTo(xl, 0);
    s.lineTo(xl, sh);
    s.absarc(c1, sh, R, Math.PI, Math.atan2(rise, mid - c1), true);
    s.absarc(c2, sh, R, Math.atan2(rise, mid - c2), 0, true);
    s.lineTo(xr, 0);
  }
  s.lineTo(e1, 0);
  s.lineTo(e1, H);
  s.lineTo(e0, H);
  s.closePath();
  return { shape: s, P, ow, sh, rise };
}

/** Wall panel with rectangular window openings, one per bay. */
function windowWall(e0: number, e1: number, y0: number, y1: number, bays: number, win: { w: number; sill: number; h: number }) {
  const s = new THREE.Shape();
  s.moveTo(e0, y0); s.lineTo(e1, y0); s.lineTo(e1, y1); s.lineTo(e0, y1); s.closePath();
  const P = (e1 - e0) / bays;
  const centres: number[] = [];
  for (let i = 0; i < bays; i++) {
    const c = e0 + (i + 0.5) * P;
    centres.push(c);
    const h = new THREE.Path();
    const a = c - win.w / 2, b = c + win.w / 2, lo = y0 + win.sill, hi = lo + win.h;
    h.moveTo(a, lo); h.lineTo(a, hi); h.lineTo(b, hi); h.lineTo(b, lo); h.closePath();
    s.holes.push(h);
  }
  return { shape: s, centres };
}

/* ------------------------------------------------------------------ model base */
export function ModelBase({ site }: { site: Site }) {
  const M = mats();
  const B = MODEL_BASE;
  const W = B.maxX - B.minX, D = B.maxZ - B.minZ, cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2;
  const sandGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(W, D);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * D);
    return g;
  }, [W, D]);
  const wall = site.buildings.find((b) => b.id === 'b-south');
  const streetZ0 = (wall?.maxZ ?? site.maxZ) + 0.1;
  return (
    <group>
      {/* display table */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, -1.62, cz]} receiveShadow material={M.table}>
        <planeGeometry args={[900, 900]} />
      </mesh>
      {/* plinth */}
      <Box p={[cx, -0.81, cz]} s={[W, 1.6, D]} m={M.plinth} cast />
      <mesh rotation-x={-Math.PI / 2} position={[cx, -0.004, cz]} receiveShadow geometry={sandGeo} material={M.sand} />
      {/* street south of the boundary wall */}
      <Box p={[cx, 0.06, streetZ0 + 2.2]} s={[W, 0.12, 4.4]} m={M.kerb} />
      <Box p={[cx, 0.02, streetZ0 + 4.4 + 4.2]} s={[W, 0.04, 8.4]} m={M.asphalt} />
      {Array.from({ length: Math.floor(W / 6) }, (_, i) => (
        <Box key={i} p={[B.minX + 3 + i * 6, 0.045, streetZ0 + 8.6]} s={[2.6, 0.01, 0.16]} m={M.paint} />
      ))}
      <Box p={[cx, 0.06, streetZ0 + 12.6 + 1.6]} s={[W, 0.12, 3.2]} m={M.kerb} />
      {/* east approach path through the gate */}
      <Box p={[(site.maxX + 5 + B.maxX) / 2, 0.03, 10.6]} s={[B.maxX - site.maxX - 5, 0.06, 3]} m={M.kerb} />
      {/* low hedge outside the wall (visual only) */}
      {Array.from({ length: 16 }, (_, i) => (
        <mesh key={`h${i}`} position={[B.minX + 6 + i * 4.6, 0.45, streetZ0 + 1]} scale={[1.6, 0.55, 0.6]} material={M.shrub} receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ buildings */
export function DetailedBuildings({ site }: { site: Site }) {
  return (
    <group>
      {site.buildings.map((b) => (
        <BuildingDetailed key={b.id} b={b} site={site} />
      ))}
    </group>
  );
}

type Face = 'S' | 'E' | 'W';
function faceOf(b: Building, site: Site): Face | null {
  if (b.maxZ <= site.minZ + 1e-6 && b.height >= 4) return 'S';
  if (b.maxX <= site.minX + 1e-6 && b.height >= 4) return 'E';
  if (b.minX >= site.maxX - 1e-6 && b.height >= 4) return 'W';
  return null;
}

function BuildingDetailed({ b, site }: { b: Building; site: Site }) {
  const M = mats();
  const face = faceOf(b, site);
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  if (!face) {
    // boundary wall / gate pier: solid mass with a coping, top exactly at analytical height
    return (
      <group>
        <Box p={[cx, (b.height - 0.14) / 2, cz]} s={[w, b.height - 0.14, d]} m={M.wall} cast />
        <Box p={[cx, b.height - 0.07, cz]} s={[w + 0.08, 0.14, d + 0.08]} m={M.trim} cast />
      </group>
    );
  }
  const L = face === 'S' ? w : d;
  const D = face === 'S' ? d : w;
  const pos: [number, number, number] = face === 'S' ? [cx, 0, b.maxZ] : face === 'E' ? [b.maxX, 0, cz] : [b.minX, 0, cz];
  const rot = face === 'S' ? 0 : face === 'E' ? Math.PI / 2 : -Math.PI / 2;
  let e0: number, e1: number;
  if (face === 'S') { e0 = Math.max(b.minX, site.minX) - cx; e1 = Math.min(b.maxX, site.maxX) - cx; }
  else if (face === 'E') { e0 = cz - Math.min(b.maxZ, site.maxZ); e1 = cz - Math.max(b.minZ, site.minZ); }
  else { e0 = Math.max(b.minZ, site.minZ) - cz; e1 = Math.min(b.maxZ, site.maxZ) - cz; }
  return (
    <group position={pos} rotation-y={rot}>
      {b.height >= 7 ? <TwoStorey L={L} D={D} H={b.height} e0={e0} e1={e1} /> : <SingleStorey L={L} D={D} H={b.height} e0={e0} e1={e1} />}
    </group>
  );
}

const A = 3.0; // arcade depth
const T = 0.5; // façade wall thickness (window reveal depth)

function TwoStorey({ L, D, H, e0, e1 }: { L: number; D: number; H: number; e0: number; e1: number }) {
  const M = mats();
  const AH = 3.9;
  const bays = Math.max(1, Math.round((e1 - e0) / 3.3));
  const arc = useMemo(() => arcadeShape(e0, e1, AH, bays), [e0, e1, bays]);
  const arcGeo = useMemo(() => extrude(arc.shape, T), [arc]);
  const win = useMemo(() => windowWall(e0, e1, AH, H - 0.9, bays, { w: 1.15, sill: 0.75, h: 2.25 }), [e0, e1, H, bays]);
  const winGeo = useMemo(() => extrude(win.shape, T), [win]);
  const roofY = H;
  return (
    <group>
      {/* back mass and end masses: analytical envelope minus the arcade strip */}
      <Box p={[0, H / 2, -(A + D) / 2]} s={[L, H, D - A]} m={M.wall} cast />
      {e0 > -L / 2 + 1e-6 ? (
        <Box p={[(-L / 2 + e0) / 2, H / 2, -A / 2]} s={[e0 + L / 2, H, A]} m={M.wall} cast />
      ) : (
        <Box p={[e0 + 0.2, AH / 2, -A / 2]} s={[0.4, AH, A]} m={M.wall} cast />
      )}
      {e1 < L / 2 - 1e-6 ? (
        <Box p={[(L / 2 + e1) / 2, H / 2, -A / 2]} s={[L / 2 - e1, H, A]} m={M.wall} cast />
      ) : (
        <Box p={[e1 - 0.2, AH / 2, -A / 2]} s={[0.4, AH, A]} m={M.wall} cast />
      )}
      {/* upper floor behind the façade wall */}
      <Box p={[(e0 + e1) / 2, (AH + H) / 2, -(A + T) / 2]} s={[e1 - e0, H - AH, A - T]} m={M.wallShade} cast />
      <mesh geometry={winGeo} material={M.wall} castShadow receiveShadow />
      {/* parapet strip above the façade wall up to the analytical height */}
      <Box p={[(e0 + e1) / 2, (H - 0.9 + H) / 2, -T / 2]} s={[e1 - e0, 0.9, T]} m={M.wall} cast />
      <mesh geometry={arcGeo} material={M.wall} castShadow receiveShadow />
      {/* arcade floor, back-wall glazing and doors */}
      <Box p={[(e0 + e1) / 2, 0.06, -A / 2]} s={[e1 - e0, 0.12, A - 0.02]} m={M.trim} />
      {win.centres.map((c, i) => (
        <group key={i}>
          <Box p={[c, 1.55, -A + 0.03]} s={[i % 3 === 1 ? 1.8 : 1.4, i % 3 === 1 ? 2.9 : 2.0, 0.04]} m={M.glass} />
          <Box p={[c, AH + 0.75 + 1.125, -T + 0.02]} s={[1.15, 2.25, 0.03]} m={M.glass} />
          <Box p={[c, AH + 0.75 + 1.125, -T + 0.05]} s={[0.05, 2.25, 0.05]} m={M.frame} receive={false} />
          {i % 2 === 0 && (
            <mesh position={[c, AH + 0.75 + 1.125, -0.12]} material={M.lattice}>
              <planeGeometry args={[1.1, 2.2]} />
            </mesh>
          )}
        </group>
      ))}
      {/* string course and cornice (thin projections, visual only) */}
      <Box p={[(e0 + e1) / 2, AH + 0.12, 0.05]} s={[e1 - e0, 0.24, 0.1]} m={M.trim} />
      <Box p={[0, H - 0.1, -D / 2]} s={[L + 0.1, 0.2, D + 0.1]} m={M.trim} />
      <Merlons from={e0} to={e1} y={H} />
      <RoofPlant L={L} D={D} y={roofY} />
    </group>
  );
}

function SingleStorey({ L, D, H, e0, e1 }: { L: number; D: number; H: number; e0: number; e1: number }) {
  const M = mats();
  const bays = Math.max(1, Math.round((e1 - e0) / 3));
  const win = useMemo(() => windowWall(e0, e1, 0, H - 0.6, bays, { w: 1.5, sill: 0.55, h: 2.55 }), [e0, e1, H, bays]);
  const winGeo = useMemo(() => extrude(win.shape, T), [win]);
  return (
    <group>
      <Box p={[0, H / 2, -(T + D) / 2]} s={[L, H, D - T]} m={M.wall} cast />
      {e0 > -L / 2 + 1e-6 && <Box p={[(-L / 2 + e0) / 2, H / 2, -T / 2]} s={[e0 + L / 2, H, T]} m={M.wall} cast />}
      {e1 < L / 2 - 1e-6 && <Box p={[(L / 2 + e1) / 2, H / 2, -T / 2]} s={[L / 2 - e1, H, T]} m={M.wall} cast />}
      <mesh geometry={winGeo} material={M.wall} castShadow receiveShadow />
      <Box p={[(e0 + e1) / 2, H - 0.3, -T / 2]} s={[e1 - e0, 0.6, T]} m={M.wall} cast />
      {win.centres.map((c, i) => (
        <group key={i}>
          <Box p={[c, 0.55 + 1.275, -T + 0.02]} s={[1.5, 2.55, 0.03]} m={M.glass} />
          {/* vertical fins between windows: shallow, visual only */}
          <Box p={[c + (e1 - e0) / bays / 2, H / 2 - 0.2, 0.22]} s={[0.14, H - 0.6, 0.44]} m={M.trim} receive={false} />
        </group>
      ))}
      <Box p={[0, H - 0.08, -D / 2]} s={[L + 0.08, 0.16, D + 0.08]} m={M.trim} />
      <Merlons from={e0} to={e1} y={H} small />
    </group>
  );
}

/** Stepped crenellation (shurafat) along the courtyard parapet — above the envelope, so no shadow. */
function Merlons({ from, to, y, small }: { from: number; to: number; y: number; small?: boolean }) {
  const M = mats();
  const ref = useRef<THREE.InstancedMesh>(null);
  const k = small ? 0.75 : 1;
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    const w = 0.42 * k, st = 0.17 * k;
    s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, st); s.lineTo(w * 0.62, st); s.lineTo(w * 0.62, st * 2); s.lineTo(w * 0.28, st * 2);
    s.lineTo(w * 0.28, st * 3); s.lineTo(-w * 0.28, st * 3); s.lineTo(-w * 0.28, st * 2); s.lineTo(-w * 0.62, st * 2); s.lineTo(-w * 0.62, st); s.lineTo(-w, st); s.closePath();
    return extrude(s, 0.22);
  }, [k]);
  const pitch = 1.1 * k;
  const n = Math.max(0, Math.floor((to - from) / pitch));
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      m.makeTranslation(from + (i + 0.5) * ((to - from) / n), y, -0.04);
      ref.current?.setMatrixAt(i, m);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [from, to, y, n]);
  return <instancedMesh ref={ref} args={[geo, M.trim, n]} receiveShadow />;
}

function RoofPlant({ L, D, y }: { L: number; D: number; y: number }) {
  const M = mats();
  // kept ≥ 2 m from every roof edge and no shadow casting (visual only)
  const units = [-0.3, 0.05, 0.32].map((f) => f * L).filter((x) => Math.abs(x) < L / 2 - 3);
  return (
    <group>
      {units.map((x, i) => (
        <Box key={i} p={[x, y + 0.5, -A - (D - A) / 2]} s={[2.2, 1.0, 1.4]} m={M.plant} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ palms */
function palmGeometry(p: Palm) {
  let s = p.seed * 9301 + 49297;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const trunk = new THREE.CylinderGeometry(0.17, 0.27, p.h, 9, 12);
  trunk.translate(0, p.h / 2, 0);
  const pos = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ring = 1 + 0.06 * Math.sin(y * 9);
    pos.setXYZ(i, pos.getX(i) * ring + Math.sin(p.lean) * (y * y) / p.h, y, pos.getZ(i) * ring);
  }
  trunk.computeVertexNormals();
  const fronds: THREE.BufferGeometry[] = [];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const len = p.r * (0.95 + r() * 0.35);
    const g = new THREE.PlaneGeometry(len, 1.05, 10, 1);
    g.translate(len / 2, 0, 0);
    const fp = g.attributes.position as THREE.BufferAttribute;
    const droop = 0.35 + r() * 0.35;
    for (let k = 0; k < fp.count; k++) {
      const x = fp.getX(k), t = x / len;
      // taper the blade; curve rises then droops (z becomes −y after rotateX below)
      fp.setXYZ(k, x, fp.getY(k) * (1 - 0.35 * t), -(0.5 * t - droop * t * t) * len);
    }
    g.rotateX(Math.PI / 2);
    g.rotateZ((r() - 0.5) * 0.2);
    g.rotateY((i / n) * Math.PI * 2 + r() * 0.3);
    fronds.push(g);
  }
  const crown = mergeGeometries(fronds)!;
  crown.translate(Math.sin(p.lean) * p.h, p.h, 0);
  return { trunk, crown };
}

export function Palms() {
  const M = mats();
  const geos = useMemo(() => PALMS.map((p) => ({ p, ...palmGeometry(p) })), []);
  return (
    <group>
      {geos.map(({ p, trunk, crown }, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh geometry={trunk} material={M.trunk} castShadow receiveShadow />
          <mesh geometry={crown} material={M.frond} castShadow receiveShadow />
          <mesh position={[0, 0.2, 0]} material={M.kerb} receiveShadow>
            <cylinderGeometry args={[1.1, 1.2, 0.4, 16]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ courtyard furniture */
export function CourtyardFurniture({ zones }: { zones: ActivityZone[] }) {
  const M = mats();
  const play = zones.find((z) => z.kind === 'play');
  const seat = zones.find((z) => z.kind === 'seating');
  const bed = zones.find((z) => z.kind === 'landscape');
  return (
    <group>
      {play && (
        <mesh rotation-x={-Math.PI / 2} position={[(play.minX + play.maxX) / 2, 0.014, (play.minZ + play.maxZ) / 2]}>
          <planeGeometry args={[play.maxX - play.minX, play.maxZ - play.minZ]} />
          <meshStandardMaterial map={courtTexture(play.maxX - play.minX, play.maxZ - play.minZ)} transparent depthWrite={false} roughness={0.9} />
        </mesh>
      )}
      {seat &&
        [0.25, 0.75].flatMap((f) =>
          [0.3, 0.7].map((g) => {
            const x = seat.minX + (seat.maxX - seat.minX) * f, z = seat.minZ + (seat.maxZ - seat.minZ) * g;
            return (
              <group key={`${f}-${g}`} position={[x, 0, z]}>
                <Box p={[0, 0.42, 0]} s={[2.6, 0.08, 0.5]} m={M.timber} />
                <Box p={[-1.05, 0.2, 0]} s={[0.12, 0.4, 0.42]} m={M.kerb} />
                <Box p={[1.05, 0.2, 0]} s={[0.12, 0.4, 0.42]} m={M.kerb} />
              </group>
            );
          }),
        )}
      {bed && (
        <group>
          {/* raised limestone planter edge around the decorative bed */}
          <Box p={[(bed.minX + bed.maxX) / 2, 0.2, bed.minZ + 0.12]} s={[bed.maxX - bed.minX, 0.4, 0.24]} m={M.kerb} />
          <Box p={[(bed.minX + bed.maxX) / 2, 0.2, bed.maxZ - 0.12]} s={[bed.maxX - bed.minX, 0.4, 0.24]} m={M.kerb} />
          <Box p={[bed.minX + 0.12, 0.2, (bed.minZ + bed.maxZ) / 2]} s={[0.24, 0.4, bed.maxZ - bed.minZ]} m={M.kerb} />
          <Box p={[bed.maxX - 0.12, 0.2, (bed.minZ + bed.maxZ) / 2]} s={[0.24, 0.4, bed.maxZ - bed.minZ]} m={M.kerb} />
        </group>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ scale figures */
const FIG_COUNT: Record<ActivityZone['kind'], number> = { assembly: 18, seating: 7, play: 9, circulation: 6, landscape: 0, other: 3 };

/**
 * White scale-model figures, shown only in zones that are in use at the displayed time
 * (their schedule weight is above zero) — the activity schedule made visible.
 */
export function Figures({ zones, time }: { zones: ActivityZone[]; time: number }) {
  const M = mats();
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    // simple architectural scale figure: two legs, tapered torso with shoulders, head (≈1.55 m)
    const legL = new THREE.CapsuleGeometry(0.055, 0.62, 2, 6);
    legL.translate(-0.075, 0.36, 0);
    const legR = legL.clone();
    legR.translate(0.15, 0, 0);
    const torso = new THREE.CylinderGeometry(0.19, 0.12, 0.56, 8);
    torso.scale(1, 1, 0.62);
    torso.translate(0, 1.0, 0);
    const neck = new THREE.CylinderGeometry(0.045, 0.05, 0.08, 6);
    neck.translate(0, 1.32, 0);
    const head = new THREE.SphereGeometry(0.11, 12, 9);
    head.translate(0, 1.45, 0);
    const armL = new THREE.CapsuleGeometry(0.04, 0.5, 2, 6);
    armL.rotateZ(0.08);
    armL.translate(-0.215, 0.98, 0);
    const armR = armL.clone();
    armR.rotateZ(-0.16);
    armR.translate(0.43, 0, 0);
    const parts = [legL, legR, torso, neck, head, armL, armR].map((g) => (g.index ? g.toNonIndexed() : g));
    parts.forEach((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); });
    return mergeGeometries(parts)!;
  }, []);
  const spots = useMemo(() => {
    const out: { zone: string; x: number; z: number; ry: number }[] = [];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const z of zones) {
      const n = FIG_COUNT[z.kind] ?? 0;
      const cols = Math.ceil(Math.sqrt(n * ((z.maxX - z.minX) / Math.max(1, z.maxZ - z.minZ))));
      for (let i = 0; i < n; i++) {
        const fx = z.kind === 'assembly' ? ((i % cols) + 0.5) / cols : 0.12 + r() * 0.76;
        const fz = z.kind === 'assembly' ? (Math.floor(i / cols) + 0.5) / Math.ceil(n / cols) : 0.12 + r() * 0.76;
        out.push({ zone: z.id, x: z.minX + (z.maxX - z.minX) * fx + (r() - 0.5) * 0.3, z: z.minZ + (z.maxZ - z.minZ) * fz, ry: r() * Math.PI * 2 });
      }
    }
    return out;
  }, [zones]);
  const active = useMemo(() => new Set(zones.filter((z) => zoneWeight(z, time) > 0).map((z) => z.id)), [zones, time]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    let k = 0;
    for (const sp of spots) {
      if (!active.has(sp.zone)) continue;
      o.position.set(sp.x, 0, sp.z);
      o.rotation.y = sp.ry;
      o.updateMatrix();
      m.setMatrixAt(k++, o.matrix);
    }
    m.count = k;
    m.instanceMatrix.needsUpdate = true;
  }, [spots, active]);
  return <instancedMesh ref={ref} args={[geo, M.figure, Math.max(1, spots.length)]} castShadow receiveShadow />;
}
