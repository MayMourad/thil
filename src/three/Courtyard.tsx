import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { localToWorld, postCount } from '../engine/geometry';
import type { ActivityZone, Building, Site, Structure } from '../engine/types';
import { deckTexture, gravelTexture, paverTexture, rubberTexture, sandTexture } from './textures';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function repeatTex(t: THREE.Texture, rx: number, ry: number) {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

/* ------------------------------------------------------------------ ground */
export function Ground({ site }: { site: Site }) {
  const sand = useMemo(() => sandTexture(), []);
  const pavers = useMemo(() => repeatTex(paverTexture(), (site.maxX - site.minX) / 4, (site.maxZ - site.minZ) / 4), [site]);
  const w = site.maxX - site.minX, d = site.maxZ - site.minZ;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[420, 420]} />
        <meshStandardMaterial map={sand} roughness={1} color="#e6d6b8" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(site.minX + site.maxX) / 2, 0, (site.minZ + site.maxZ) / 2]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={pavers} roughness={0.92} />
      </mesh>
    </group>
  );
}

const zoneMaterial = (z: ActivityZone) => {
  const w = z.maxX - z.minX, d = z.maxZ - z.minZ;
  switch (z.kind) {
    case 'play': return { map: repeatTex(rubberTexture(), w / 4, d / 4), roughness: 0.95 };
    case 'seating': return { map: repeatTex(deckTexture(), w / 3, d / 3), roughness: 0.8 };
    case 'landscape': return { map: repeatTex(gravelTexture(), w / 3, d / 3), roughness: 1 };
    case 'circulation': return { map: repeatTex(paverTexture('#d9cfbb', '#bfb197', 'paver-dark'), w / 2, d / 2), roughness: 0.9 };
    default: return { map: repeatTex(paverTexture('#efe8da', '#d8ccb3', 'paver-light'), w / 3, d / 3), roughness: 0.9 };
  }
};

export function ZoneFloors({ zones }: { zones: ActivityZone[] }) {
  return (
    <group>
      {zones.map((z) => (
        <ZoneFloor key={z.id} z={z} />
      ))}
    </group>
  );
}

function ZoneFloor({ z }: { z: ActivityZone }) {
  const mat = useMemo(() => zoneMaterial(z), [z.kind, z.minX, z.maxX, z.minZ, z.maxZ]);
  const w = z.maxX - z.minX, d = z.maxZ - z.minZ;
  const shrubs = useMemo(() => {
    if (z.kind !== 'landscape') return [];
    const out: [number, number, number][] = [];
    let s = 13;
    const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 26; i++) out.push([z.minX + 0.6 + r() * (w - 1.2), z.minZ + 0.6 + r() * (d - 1.2), 0.25 + r() * 0.35]);
    return out;
  }, [z.kind, z.minX, z.minZ, w, d]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[(z.minX + z.maxX) / 2, 0.006, (z.minZ + z.maxZ) / 2]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial {...mat} />
      </mesh>
      {/* low planting: visual only, excluded from analysis and from shadow casting */}
      {shrubs.map(([x, zz, r], i) => (
        <mesh key={i} position={[x, r * 0.55, zz]} scale={[r, r * 0.8, r]} receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color={i % 3 ? '#6f7f55' : '#83905f'} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ buildings */
const stone = new THREE.MeshStandardMaterial({ color: '#ebe3d3', roughness: 0.88 });
const stoneDark = new THREE.MeshStandardMaterial({ color: '#d8cdb8', roughness: 0.9 });
const glass = new THREE.MeshStandardMaterial({ color: '#3c4a4a', roughness: 0.25, metalness: 0.4 });

export function Buildings({ site }: { site: Site }) {
  return (
    <group>
      {site.buildings.map((b) => (
        <BuildingMesh key={b.id} b={b} site={site} />
      ))}
    </group>
  );
}

function BuildingMesh({ b, site }: { b: Building; site: Site }) {
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  // which facade faces the courtyard
  const face = b.maxZ <= site.minZ + 1e-6 ? 'S' : b.maxX <= site.minX + 1e-6 ? 'E' : b.minX >= site.maxX - 1e-6 ? 'W' : null;
  const details = useMemo(() => {
    if (!face || b.height < 4) return null;
    const along = face === 'S' ? w : d;
    const fins: { p: [number, number, number]; s: [number, number, number] }[] = [];
    const glazing: { p: [number, number, number]; s: [number, number, number] }[] = [];
    const storeys = Math.max(1, Math.round(b.height / 4));
    const pitch = 1.5;
    const count = Math.floor(along / pitch);
    const start = -(count * pitch) / 2;
    for (let i = 0; i <= count; i++) {
      const t = start + i * pitch;
      const finSize: [number, number, number] = face === 'S' ? [0.12, b.height - 0.6, 0.55] : [0.55, b.height - 0.6, 0.12];
      const pos: [number, number, number] =
        face === 'S' ? [cx + t, (b.height - 0.6) / 2, b.maxZ + 0.27] : face === 'E' ? [b.maxX + 0.27, (b.height - 0.6) / 2, cz + t] : [b.minX - 0.27, (b.height - 0.6) / 2, cz + t];
      fins.push({ p: pos, s: finSize });
    }
    for (let k = 0; k < storeys; k++) {
      const y = k * 4 + 1.9;
      const s: [number, number, number] = face === 'S' ? [along - 1, 1.7, 0.02] : [0.02, 1.7, along - 1];
      const p: [number, number, number] = face === 'S' ? [cx, y, b.maxZ + 0.01] : face === 'E' ? [b.maxX + 0.01, y, cz] : [b.minX - 0.01, y, cz];
      glazing.push({ p, s });
    }
    return { fins, glazing };
  }, [face, b, w, d, cx, cz]);

  return (
    <group>
      <mesh position={[cx, b.height / 2, cz]} castShadow receiveShadow material={stone}>
        <boxGeometry args={[w, b.height, d]} />
      </mesh>
      {b.height >= 4 && (
        <mesh position={[cx, b.height + 0.15, cz]} material={stoneDark} receiveShadow>
          <boxGeometry args={[w + 0.2, 0.3, d + 0.2]} />
        </mesh>
      )}
      {details?.glazing.map((g, i) => (
        <mesh key={`g${i}`} position={g.p} material={glass}>
          <boxGeometry args={g.s} />
        </mesh>
      ))}
      {/* brise-soleil fins: visual detail, excluded from casting to stay consistent with the analytical model */}
      {details?.fins.map((f, i) => (
        <mesh key={`f${i}`} position={f.p} material={stoneDark} receiveShadow>
          <boxGeometry args={f.s} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ structures */
const steel = new THREE.MeshStandardMaterial({ color: '#2f3533', roughness: 0.45, metalness: 0.6 });
const fabric = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.85, side: THREE.DoubleSide });
const timber = new THREE.MeshStandardMaterial({ color: '#a77c4f', roughness: 0.75 });
const timberDark = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.8 });
const screenMat = new THREE.MeshStandardMaterial({ color: '#b98458', roughness: 0.7, side: THREE.DoubleSide });

export interface StructureProps {
  st: Structure;
  selected?: boolean;
  pulse?: boolean;
  interactive?: boolean;
  onSelect?: (id: string) => void;
  onDrag?: (id: string, x: number, z: number) => void;
  onDragState?: (d: boolean) => void;
  ghost?: boolean;
}

const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

export function StructureMesh({ st, selected, pulse, interactive, onSelect, onDrag, onDragState, ghost }: StructureProps) {
  const grp = useRef<THREE.Group>(null);
  const anim = useRef({ t: pulse && !reduced() ? 0 : 1 });
  const drag = useRef<{ dx: number; dz: number } | null>(null);

  useFrame((_, dt) => {
    if (!grp.current) return;
    const a = anim.current;
    if (a.t < 1) {
      a.t = Math.min(1, a.t + dt / 1.1);
      const e = 1 - Math.pow(1 - a.t, 3);
      grp.current.scale.set(0.2 + 0.8 * e, Math.max(0.001, e), 0.2 + 0.8 * e);
    } else grp.current.scale.set(1, 1, 1);
  });

  const posts = useMemo(() => {
    if (st.type === 'screen') {
      const n = 2;
      return Array.from({ length: n }, (_, i) => [(-st.width / 2) + (i * st.width) / (n - 1), 0] as [number, number]);
    }
    const n = postCount(st);
    const perSide = n / 2;
    const out: [number, number][] = [];
    const along = st.width >= st.length ? 'u' : 'v';
    for (let i = 0; i < perSide; i++) {
      const t = -0.5 + i / (perSide - 1);
      if (along === 'u') { out.push([t * (st.width - 0.4), -(st.length / 2 - 0.2)]); out.push([t * (st.width - 0.4), st.length / 2 - 0.2]); }
      else { out.push([-(st.width / 2 - 0.2), t * (st.length - 0.4)]); out.push([st.width / 2 - 0.2, t * (st.length - 0.4)]); }
    }
    return out;
  }, [st]);

  const handlers = interactive
    ? {
        onPointerDown: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onSelect?.(st.id);
          if (e.ray.intersectPlane(ground, hitPoint)) {
            drag.current = { dx: st.cx - hitPoint.x, dz: st.cz - hitPoint.z };
            (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
            onDragState?.(true);
          }
        },
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (!drag.current) return;
          e.stopPropagation();
          if (e.ray.intersectPlane(ground, hitPoint)) {
            const snap = (v: number) => Math.round(v * 4) / 4;
            onDrag?.(st.id, snap(hitPoint.x + drag.current.dx), snap(hitPoint.z + drag.current.dz));
          }
        },
        onPointerUp: (e: ThreeEvent<PointerEvent>) => {
          if (!drag.current) return;
          drag.current = null;
          (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
          onDragState?.(false);
        },
        onPointerOver: () => { document.body.style.cursor = 'grab'; },
        onPointerOut: () => { document.body.style.cursor = ''; },
      }
    : {};

  const rot = (st.rotationDeg * Math.PI) / 180;
  const roofMat = st.type === 'pergola' ? timber : fabric;
  const outline = selected ? '#c28b43' : null;

  return (
    <group position={[st.cx, 0, st.cz]} rotation-y={rot} {...handlers}>
      <group ref={grp}>
        {st.type !== 'screen' && (
          <>
            {/* roof: top surface at st.height (analytical plate) */}
            <mesh position={[0, st.height - (st.type === 'pergola' ? 0.09 : 0.03), 0]} castShadow receiveShadow material={roofMat}>
              <boxGeometry args={[st.width, st.type === 'pergola' ? 0.18 : 0.06, st.length]} />
            </mesh>
            {st.type === 'pergola' &&
              Array.from({ length: Math.max(2, Math.round(st.width / 1.2)) }, (_, i) => i).map((i, _k, arr) => (
                <mesh key={i} position={[-st.width / 2 + 0.3 + (i * (st.width - 0.6)) / (arr.length - 1), st.height - 0.32, 0]} material={timberDark}>
                  <boxGeometry args={[0.12, 0.28, st.length]} />
                </mesh>
              ))}
            {/* perimeter frame */}
            {[[0, -st.length / 2, st.width, 0.12], [0, st.length / 2, st.width, 0.12]].map(([u, v, w, d], i) => (
              <mesh key={`fr${i}`} position={[u, st.height - 0.12, v]} material={steel}>
                <boxGeometry args={[w, 0.14, d]} />
              </mesh>
            ))}
            {[[-st.width / 2, 0], [st.width / 2, 0]].map(([u, v], i) => (
              <mesh key={`fs${i}`} position={[u, st.height - 0.12, v]} material={steel}>
                <boxGeometry args={[0.12, 0.14, st.length]} />
              </mesh>
            ))}
          </>
        )}
        {st.type === 'screen' && (
          <mesh position={[0, ((st.base ?? 0) + st.height) / 2, 0]} castShadow receiveShadow material={screenMat}>
            <boxGeometry args={[st.width, st.height - (st.base ?? 0), 0.08]} />
          </mesh>
        )}
        {posts.map(([u, v], i) => (
          <mesh key={`p${i}`} position={[u, (st.height - 0.1) / 2, v]} castShadow material={st.type === 'pergola' ? timberDark : steel}>
            {st.type === 'pergola' ? <boxGeometry args={[0.18, st.height - 0.1, 0.18]} /> : <cylinderGeometry args={[0.07, 0.08, st.height - 0.1, 10]} />}
          </mesh>
        ))}
        {outline && <SelectionOutline st={st} />}
        {ghost && null}
      </group>
    </group>
  );
}

function SelectionOutline({ st }: { st: Structure }) {
  const geo = useMemo(() => {
    const h = st.type === 'screen' ? st.height - (st.base ?? 0) : st.height;
    const b = new THREE.BoxGeometry(st.width + 0.3, h + 0.2, (st.type === 'screen' ? 0.08 : st.length) + 0.3);
    return new THREE.EdgesGeometry(b);
  }, [st.width, st.length, st.height, st.base, st.type]);
  const y = st.type === 'screen' ? ((st.base ?? 0) + st.height) / 2 : st.height / 2;
  return (
    <lineSegments geometry={geo} position={[0, y, 0]}>
      <lineBasicMaterial color="#c28b43" />
    </lineSegments>
  );
}

/** footprint corner in world coords — used by labels */
export function structureTop(st: Structure): [number, number, number] {
  const [dx, dz] = localToWorld(0, 0, st.rotationDeg);
  return [st.cx + dx, st.height + 0.6, st.cz + dz];
}
