import { useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../state/store';
import { STRUCTURE_LIMITS, localToWorld, worldToLocal } from '../engine/geometry';
import { structureCost } from '../engine/cost';
import type { Structure } from '../engine/types';
import { Label } from './Label';
import { useT } from '../i18n';

/**
 * Direct-manipulation gizmo for the selected (non-existing) structure:
 *  - four edge handles resize width / length, keeping the opposite edge fixed;
 *  - a knob on a ground ring rotates (5° snap, Shift = 1°);
 *  - a vertical arrow sets height (0.1 m snap) within the documented limits.
 * Every change goes through tryUpdateStructure(): placement constraints are enforced, the
 * scientific scene state is updated, and the period analysis re-runs (debounced).
 */
type Kind = 'u+' | 'u-' | 'v+' | 'v-' | 'rot' | 'h';

const INK = '#242b29';
const OCHRE = '#c28b43';
const hit = new THREE.Vector3();

export function Manipulator({ st }: { st: Structure }) {
  const t = useT();
  const { camera } = useThree();
  const drag = useRef<{ kind: Kind; start: Structure; plane: THREE.Plane; dy: number } | null>(null);
  const [active, setActive] = useState<Kind | null>(null);
  const [hot, setHot] = useState<Kind | null>(null);
  const lim = STRUCTURE_LIMITS[st.type];
  const isScreen = st.type === 'screen';
  const h = st.height;
  const hw = st.width / 2, hl = isScreen ? 0.05 : st.length / 2;
  const R = Math.hypot(hw, hl) + 1.4;
  // keep handles a usable on-screen size at any zoom (re-render only on >10% change)
  const [zk, setZk] = useState(1);
  const zkRef = useRef(1);
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera & THREE.OrthographicCamera;
    const k = cam.isOrthographicCamera ? Math.max(1, 22 / cam.zoom) : Math.max(1, camera.position.distanceTo(new THREE.Vector3(st.cx, h, st.cz)) / 42);
    if (Math.abs(k - zkRef.current) / zkRef.current > 0.1) { zkRef.current = k; setZk(k); }
  });

  const begin = (kind: Kind) => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    let plane: THREE.Plane;
    if (kind === 'h') {
      const n = new THREE.Vector3();
      camera.getWorldDirection(n);
      n.y = 0;
      if (n.lengthSq() < 1e-6) n.set(0, 0, 1);
      n.normalize();
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(st.cx, 0, st.cz));
    } else if (kind === 'rot') plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    else plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(isScreen ? h / 2 : h));
    let dy = 0;
    if (kind === 'h' && e.ray.intersectPlane(plane, hit)) dy = st.height - hit.y;
    drag.current = { kind, start: { ...st }, plane, dy };
    (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
    const S = useStore.getState();
    S.checkpoint(`s:${st.id}`, true);
    S.setDragging(true);
    setActive(kind);
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(d.plane, hit)) return;
    const s0 = d.start;
    const fine = e.nativeEvent.shiftKey;
    const S = useStore.getState();
    const q = (v: number, step: number) => Math.round(v / step) * step;
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    if (d.kind === 'h') {
      const top = clamp(q(hit.y + d.dy, fine ? 0.05 : 0.1), Math.max(lim.minH, (s0.base ?? 0) + 0.6), lim.maxH);
      S.tryUpdateStructure(st.id, { height: +top.toFixed(2) });
      return;
    }
    if (d.kind === 'rot') {
      const dx = hit.x - s0.cx, dz = hit.z - s0.cz;
      if (Math.hypot(dx, dz) < 0.5) return;
      let deg = (Math.atan2(-dx, -dz) * 180) / Math.PI;
      deg = q(deg, fine ? 1 : 5);
      deg = ((deg % 180) + 180) % 180; // rectangles and panels are symmetric under 180°
      S.tryUpdateStructure(st.id, { rotationDeg: deg });
      return;
    }
    // resize: work in the structure's local frame at drag start
    const [u, v] = worldToLocal(hit.x - s0.cx, hit.z - s0.cz, s0.rotationDeg);
    const step = fine ? 0.05 : 0.25;
    if (d.kind === 'u+' || d.kind === 'u-') {
      const fixed = d.kind === 'u+' ? -s0.width / 2 : s0.width / 2;
      const w = clamp(q(Math.abs(u - fixed), step), lim.minW, lim.maxW);
      const uc = d.kind === 'u+' ? fixed + w / 2 : fixed - w / 2;
      const [ox, oz] = localToWorld(uc, 0, s0.rotationDeg);
      S.tryUpdateStructure(st.id, { width: w, cx: +(s0.cx + ox).toFixed(3), cz: +(s0.cz + oz).toFixed(3) });
    } else {
      const fixed = d.kind === 'v+' ? -s0.length / 2 : s0.length / 2;
      const l = clamp(q(Math.abs(v - fixed), step), lim.minL, lim.maxL);
      const vc = d.kind === 'v+' ? fixed + l / 2 : fixed - l / 2;
      const [ox, oz] = localToWorld(0, vc, s0.rotationDeg);
      S.tryUpdateStructure(st.id, { length: l, cx: +(s0.cx + ox).toFixed(3), cz: +(s0.cz + oz).toFixed(3) });
    }
  };

  const end = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    const S = useStore.getState();
    S.setDragging(false);
    S.checkpoint(`s:${st.id}`, false);
    setActive(null);
  };

  const ev = (kind: Kind) => ({
    onPointerDown: begin(kind),
    onPointerMove: move,
    onPointerUp: end,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHot(kind); document.body.style.cursor = kind === 'rot' ? 'grab' : kind === 'h' ? 'ns-resize' : 'ew-resize'; },
    onPointerOut: () => { setHot(null); document.body.style.cursor = ''; },
  });

  const yH = isScreen ? h / 2 : h;
  const handle = (kind: Kind, p: [number, number, number]) => {
    const on = hot === kind || active === kind;
    return (
      <group key={kind} position={p} scale={(on ? 1.3 : 1) * zk}>
        {/* ink rim (back faces) around a porcelain knob; ochre while hovered or dragged */}
        <mesh renderOrder={10}>
          <sphereGeometry args={[0.3, 20, 14]} />
          <meshBasicMaterial color={INK} side={THREE.BackSide} depthTest={false} transparent opacity={0.95} />
        </mesh>
        <mesh {...ev(kind)} renderOrder={11}>
          <sphereGeometry args={[0.24, 20, 14]} />
          <meshBasicMaterial color={on ? OCHRE : '#fcfaf5'} depthTest={false} transparent opacity={0.99} />
        </mesh>
      </group>
    );
  };

  const ring = useMemo(() => {
    const p: [number, number, number][] = [];
    for (let a = 0; a <= 360; a += 4) p.push([Math.sin((a * Math.PI) / 180) * R, 0.06, Math.cos((a * Math.PI) / 180) * R]);
    return p;
  }, [R]);

  const cost = structureCost(st, useStore.getState().scenario.cost).total;
  const usi = useStore((s) => s.analysis.result?.overall.usi ?? null);
  const status = useStore((s) => s.analysis.status);

  return (
    <group position={[st.cx, 0, st.cz]} rotation-y={(st.rotationDeg * Math.PI) / 180}>
      {/* resize handles */}
      {handle('u+', [hw, yH, 0])}
      {handle('u-', [-hw, yH, 0])}
      {!isScreen && handle('v+', [0, yH, hl])}
      {!isScreen && handle('v-', [0, yH, -hl])}
      {/* height arrow */}
      <group position={[0, h + 0.9 * zk, 0]}>
        <mesh {...ev('h')} renderOrder={10} scale={(hot === 'h' || active === 'h' ? 1.3 : 1) * zk}>
          <coneGeometry args={[0.32, 0.7, 16]} />
          <meshBasicMaterial color={hot === 'h' || active === 'h' ? OCHRE : INK} depthTest={false} />
        </mesh>
        <Line points={[[0, -0.9 * zk, 0], [0, -0.3 * zk, 0]]} color={INK} lineWidth={1.5} depthTest={false} />
      </group>
      {/* rotation ring + knob */}
      <Line points={ring} color={active === 'rot' || hot === 'rot' ? OCHRE : INK} lineWidth={1} transparent opacity={active === 'rot' || hot === 'rot' ? 0.9 : 0.35} dashed dashSize={0.5} gapSize={0.3} />
      <mesh position={[0, 0.25, -R]} {...ev('rot')} renderOrder={10} scale={(hot === 'rot' || active === 'rot' ? 1.3 : 1) * zk}>
        <sphereGeometry args={[0.38, 20, 16]} />
        <meshBasicMaterial color={hot === 'rot' || active === 'rot' ? OCHRE : '#fcfaf5'} depthTest={false} />
      </mesh>
      <Line points={[[0, 0.06, -hl - 0.1], [0, 0.06, -R + 0.4]]} color={INK} lineWidth={1} transparent opacity={0.5} />
      <Dimensions st={st} />
      <Label
        text={st.label ? t.l(st.label) : t(st.type)}
        sub={`${isScreen ? t('{w} m long', { w: st.width.toFixed(2) }) : `${(st.width * st.length).toFixed(1)} m²`} · ${t('rot')}\u200E ${st.rotationDeg.toFixed(0)}° · AED ${Math.round(cost).toLocaleString('en-US')}${usi !== null ? ` · USI ${usi.toFixed(1)}${status === 'running' ? '…' : ''}` : ''}`}
        position={[0, h + 2.4, 0]}
        height={1.25}
        px={22}
      />
    </group>
  );
}

/** Architectural dimension strings on the ground plane, plus a height leader. */
function Dimensions({ st }: { st: Structure }) {
  const isScreen = st.type === 'screen';
  const hw = st.width / 2, hl = isScreen ? 0.05 : st.length / 2;
  const off = 1.0, y = 0.07, t = 0.25;
  const wLine: [number, number, number][] = [[-hw, y, hl + off], [hw, y, hl + off]];
  const lLine: [number, number, number][] = [[hw + off, y, -hl], [hw + off, y, hl]];
  return (
    <group>
      <Line points={wLine} color={INK} lineWidth={1.1} />
      {[-hw, hw].map((x) => (
        <group key={`w${x}`}>
          <Line points={[[x, y, hl + 0.2], [x, y, hl + off + 0.3]]} color={INK} lineWidth={0.8} transparent opacity={0.6} />
          <Line points={[[x - t, y, hl + off + t], [x + t, y, hl + off - t]]} color={INK} lineWidth={1.6} />
        </group>
      ))}
      <Label text={`${st.width.toFixed(2)} m`} position={[0, 0.6, hl + off + 0.2]} height={0.7} px={17} mono bg="rgba(252,250,245,0.95)" />
      {!isScreen && (
        <>
          <Line points={lLine} color={INK} lineWidth={1.1} />
          {[-hl, hl].map((z) => (
            <group key={`l${z}`}>
              <Line points={[[hw + 0.2, y, z], [hw + off + 0.3, y, z]]} color={INK} lineWidth={0.8} transparent opacity={0.6} />
              <Line points={[[hw + off - t, y, z - t], [hw + off + t, y, z + t]]} color={INK} lineWidth={1.6} />
            </group>
          ))}
          <Label text={`${st.length.toFixed(2)} m`} position={[hw + off + 0.2, 0.6, 0]} height={0.7} px={17} mono bg="rgba(252,250,245,0.95)" />
        </>
      )}
      <Line points={[[-hw - 0.6, 0.02, -hl], [-hw - 0.6, st.height, -hl]]} color={INK} lineWidth={1} dashed dashSize={0.2} gapSize={0.15} />
      <Label text={`h ${st.height.toFixed(2)} m`} position={[-hw - 0.6, st.height * 0.55, -hl]} height={0.62} px={17} mono bg="rgba(252,250,245,0.95)" />
    </group>
  );
}
