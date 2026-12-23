import { useEffect, useMemo, useRef, useState } from 'react';
import { Line } from '@react-three/drei';
import { useStore } from '../state/store';
import { Label } from './Label';
import { t0 } from '../i18n';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { localToWorld, postCount } from '../engine/geometry';
import type { ActivityZone, Site, Structure } from '../engine/types';
import { MODEL_BASE } from '../engine/decor';
import { CourtyardFurniture, DetailedBuildings, Figures, ModelBase, Palms, mats } from './Architecture';
import { deckTexture, gravelTexture, paverTexture, rubberTexture } from './textures';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function repeatTex(t: THREE.Texture, rx: number, ry: number) {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

/* ------------------------------------------------------------------ ground */
export function Ground({ site }: { site: Site }) {
  const pavers = useMemo(() => repeatTex(paverTexture(), (site.maxX - site.minX) / 4, (site.maxZ - site.minZ) / 4), [site]);
  const w = site.maxX - site.minX, d = site.maxZ - site.minZ;
  return (
    <group>
      <ModelBase site={site} />
      <mesh rotation-x={-Math.PI / 2} position={[(site.minX + site.maxX) / 2, 0.002, (site.minZ + site.maxZ) / 2]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={pavers} roughness={0.92} />
      </mesh>
      <ContactOcclusion site={site} />
    </group>
  );
}

/**
 * Soft ambient-occlusion "skirt" where ground meets walls, baked once from the building footprints.
 * Purely a rendering cue for sky-light occlusion (max 30 % darkening, fades within ~1.5 m);
 * it is not direct-beam shade and plays no part in the analysis.
 */
function ContactOcclusion({ site }: { site: Site }) {
  const B = MODEL_BASE;
  const tex = useMemo(() => {
    const k = 8;
    const W = (B.maxX - B.minX) * k, H = (B.maxZ - B.minZ) * k;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    const img = g.createImageData(W, H);
    for (let py = 0; py < H; py++) {
      const z = B.minZ + (py + 0.5) / k;
      for (let px = 0; px < W; px++) {
        const x = B.minX + (px + 0.5) / k;
        let dmin = 99, inside = false;
        for (const b of site.buildings) {
          const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
          if (dx === 0 && dz === 0) { inside = true; break; }
          const h = Math.min(1, b.height / 3);
          dmin = Math.min(dmin, Math.hypot(dx, dz) / h);
        }
        const a = inside ? 0 : 0.3 * Math.exp(-dmin / 0.55);
        img.data[(py * W + px) * 4 + 3] = Math.round(a * 255);
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }, [site, B]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[(B.minX + B.maxX) / 2, 0.018, (B.minZ + B.maxZ) / 2]} renderOrder={1}>
      <planeGeometry args={[B.maxX - B.minX, B.maxZ - B.minZ]} />
      <meshBasicMaterial map={tex} color="#2a2620" transparent depthWrite={false} toneMapped={false} />
    </mesh>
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
export function Buildings({ site, zones, time }: { site: Site; zones?: ActivityZone[]; time?: number }) {
  return (
    <group>
      <DetailedBuildings site={site} />
      <Palms />
      {zones && <CourtyardFurniture zones={zones} />}
      {zones && time !== undefined && <Figures zones={zones} time={time} />}
    </group>
  );
}

/* ------------------------------------------------------------------ structures */
const steel = new THREE.MeshStandardMaterial({ color: '#2f3533', roughness: 0.42, metalness: 0.65 });
const fabric = new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.88, side: THREE.DoubleSide });
const screenMat = new THREE.MeshStandardMaterial({ color: '#b98458', roughness: 0.7, side: THREE.DoubleSide });

export interface StructureProps {
  st: Structure;
  selected?: boolean;
  pulse?: boolean;
  /** studio mode: hover, select, drag to move (with placement constraints and undo) */
  interactive?: boolean;
  explode?: boolean;
}

const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

/**
 * Rendered shading structure. The analytical object is the roof plate (canopy / pergola:
 * opaque horizontal plate whose top is at `height`) or the panel (screen). Posts and frames
 * are drawn for realism; posts cast shadows but are excluded from the analysis (documented).
 */
export function StructureMesh({ st, selected, pulse, interactive, explode }: StructureProps) {
  const grp = useRef<THREE.Group>(null);
  const roof = useRef<THREE.Group>(null);
  const frame = useRef<THREE.Group>(null);
  const anim = useRef({ t: pulse && !reduced() ? 0 : 1 });
  const drag = useRef<{ dx: number; dz: number } | null>(null);
  const [hover, setHover] = useState(false);
  const blocked = useStore((s) => (interactive && s.blocked?.id === st.id ? s.blocked.at : 0));
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!blocked) return;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 650);
    return () => clearTimeout(t);
  }, [blocked]);
  const M = mats();

  useFrame((_, dt) => {
    if (!grp.current) return;
    const a = anim.current;
    if (a.t < 1) {
      a.t = Math.min(1, a.t + dt / 1.1);
      const e = 1 - Math.pow(1 - a.t, 3);
      grp.current.scale.set(0.2 + 0.8 * e, Math.max(0.001, e), 0.2 + 0.8 * e);
    } else grp.current.scale.set(1, 1, 1);
    const k = Math.min(1, dt * 6);
    const ex = explode ? 1 : 0;
    if (roof.current) roof.current.position.y += (ex * 2.2 - roof.current.position.y) * k;
    if (frame.current) frame.current.position.y += (ex * 1.05 - frame.current.position.y) * k;
  });

  const posts = useMemo(() => {
    if (st.type === 'screen') {
      const n = Math.max(2, Math.ceil(st.width / 3) + 1);
      return Array.from({ length: n }, (_, i) => [-st.width / 2 + (i * st.width) / (n - 1), 0] as [number, number]);
    }
    const n = postCount(st);
    const perSide = n / 2;
    const out: [number, number][] = [];
    const along = st.width >= st.length ? 'u' : 'v';
    for (let i = 0; i < perSide; i++) {
      const t = -0.5 + i / (perSide - 1);
      if (along === 'u') { out.push([t * (st.width - 0.5), -(st.length / 2 - 0.25)]); out.push([t * (st.width - 0.5), st.length / 2 - 0.25]); }
      else { out.push([-(st.width / 2 - 0.25), t * (st.length - 0.5)]); out.push([st.width / 2 - 0.25, t * (st.length - 0.5)]); }
    }
    return out;
  }, [st]);

  const handlers = interactive
    ? {
        onPointerDown: (e: ThreeEvent<PointerEvent>) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          const S = useStore.getState();
          S.select(st.id);
          if (st.existing) return; // existing structures are fixed context
          if (e.ray.intersectPlane(ground, hitPoint)) {
            drag.current = { dx: st.cx - hitPoint.x, dz: st.cz - hitPoint.z };
            (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
            S.checkpoint(`s:${st.id}`, true);
            S.setDragging(true);
          }
        },
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (!drag.current) return;
          e.stopPropagation();
          if (e.ray.intersectPlane(ground, hitPoint)) {
            const step = e.nativeEvent.shiftKey ? 0.05 : 0.25;
            const snap = (v: number) => Math.round(v / step) * step;
            useStore.getState().tryUpdateStructure(st.id, { cx: snap(hitPoint.x + drag.current.dx), cz: snap(hitPoint.z + drag.current.dz) });
          }
        },
        onPointerUp: (e: ThreeEvent<PointerEvent>) => {
          if (!drag.current) return;
          drag.current = null;
          (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
          const S = useStore.getState();
          S.setDragging(false);
          S.checkpoint(`s:${st.id}`, false);
        },
        onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(true); document.body.style.cursor = st.existing ? 'pointer' : 'grab'; },
        onPointerOut: () => { setHover(false); document.body.style.cursor = ''; },
      }
    : {};

  const rot = (st.rotationDeg * Math.PI) / 180;
  const h = st.height;
  const isPergola = st.type === 'pergola';
  const outline = flash ? '#b3412e' : selected ? '#c28b43' : hover ? '#7d6b4d' : null;

  return (
    <group position={[st.cx, 0, st.cz]} rotation-y={rot} {...handlers}>
      <group ref={grp}>
        {st.type !== 'screen' && (
          <>
            <group ref={roof}>
              {/* analytical plate: top surface exactly at st.height */}
              <mesh position={[0, h - (isPergola ? 0.08 : 0.04), 0]} castShadow receiveShadow material={isPergola ? M.timber : fabric}>
                <boxGeometry args={[st.width, isPergola ? 0.16 : 0.08, st.length]} />
              </mesh>
              {isPergola &&
                Array.from({ length: Math.max(3, Math.round(st.width / 0.9)) }, (_, i) => i).map((i, _k, arr) => (
                  <mesh key={i} position={[-st.width / 2 + 0.25 + (i * (st.width - 0.5)) / (arr.length - 1), h - 0.3, 0]} material={M.timber}>
                    <boxGeometry args={[0.1, 0.26, st.length + 0.3]} />
                  </mesh>
                ))}
              {!isPergola && (
                // fascia edge band
                <mesh position={[0, h - 0.13, 0]} material={steel}>
                  <boxGeometry args={[st.width + 0.06, 0.1, st.length + 0.06]} />
                </mesh>
              )}
            </group>
            <group ref={frame}>
              {[-1, 1].map((sg) => (
                <mesh key={`bu${sg}`} position={[0, h - 0.32, sg * (st.length / 2 - 0.25)]} material={isPergola ? M.timber : steel}>
                  <boxGeometry args={[st.width - 0.1, isPergola ? 0.32 : 0.22, isPergola ? 0.16 : 0.14]} />
                </mesh>
              ))}
              {[-1, 1].map((sg) => (
                <mesh key={`bv${sg}`} position={[sg * (st.width / 2 - 0.25), h - 0.32, 0]} material={isPergola ? M.timber : steel}>
                  <boxGeometry args={[isPergola ? 0.16 : 0.14, isPergola ? 0.32 : 0.22, st.length - 0.1]} />
                </mesh>
              ))}
            </group>
          </>
        )}
        {st.type === 'screen' && (
          <mesh position={[0, ((st.base ?? 0) + st.height) / 2, 0]} castShadow receiveShadow material={screenMat}>
            <boxGeometry args={[st.width, st.height - (st.base ?? 0), 0.08]} />
          </mesh>
        )}
        {posts.map(([u, v], i) => (
          <group key={`p${i}`} position={[u, 0, v]}>
            <mesh position={[0, (h - 0.42) / 2, 0]} castShadow material={isPergola ? M.timber : steel}>
              {isPergola ? <boxGeometry args={[0.2, h - 0.42, 0.2]} /> : <cylinderGeometry args={[0.075, 0.085, h - 0.42, 12]} />}
            </mesh>
            <mesh position={[0, 0.03, 0]} material={steel}>
              <boxGeometry args={[0.36, 0.06, 0.36]} />
            </mesh>
          </group>
        ))}
        {outline && <SelectionOutline st={st} color={outline} dashed={!selected && !flash} />}
        {explode && st.type !== 'screen' && <ExplodeLabels st={st} />}
      </group>
    </group>
  );
}

function ExplodeLabels({ st }: { st: Structure }) {
  const x = st.width / 2 + 0.9;
  return (
    <group>
      <Label text={t0(st.type === 'pergola' ? 'Solid timber roof deck' : 'Opaque fabric roof')} sub={t0('analysed plate')} position={[x, st.height + 2.2, 0]} height={0.75} />
      <Label text={t0('Perimeter beams')} sub={t0('illustrative')} position={[x, st.height + 0.7, 0]} height={0.6} />
      <Label text={t0('Posts + base plates')} sub={t0('not a structural design')} position={[x, st.height * 0.45, 0]} height={0.6} />
    </group>
  );
}

function SelectionOutline({ st, color, dashed }: { st: Structure; color: string; dashed?: boolean }) {
  const pts = useMemo(() => {
    const hw = st.width / 2 + 0.2, hl = (st.type === 'screen' ? 0.04 : st.length / 2) + 0.2;
    const y = 0.05;
    // corner brackets on the ground, architectural-drawing style
    const L = Math.min(1.2, hw * 0.6, Math.max(0.3, hl * 0.6));
    const segs: [number, number, number][][] = [];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const c: [number, number, number] = [sx * hw, y, sz * hl];
        segs.push([[c[0] - sx * L, y, c[2]], c, [c[0], y, c[2] - sz * Math.min(L, hl)]]);
      }
    return segs;
  }, [st.width, st.length, st.type]);
  return (
    <group>
      {pts.map((p, i) => (
        <Line key={i} points={p} color={color} lineWidth={2.2} dashed={dashed} dashSize={0.25} gapSize={0.15} />
      ))}
    </group>
  );
}

/** footprint corner in world coords — used by labels */
export function structureTop(st: Structure): [number, number, number] {
  const [dx, dz] = localToWorld(0, 0, st.rotationDeg);
  return [st.cx + dx, st.height + 0.6, st.cz + dz];
}
