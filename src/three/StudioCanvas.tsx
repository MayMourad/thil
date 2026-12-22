import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { useStore, type ViewPreset } from '../state/store';
import { instantShade } from '../engine/analysis';
import { Buildings, Ground, StructureMesh, ZoneFloors } from './Courtyard';
import { ShadeOverlay, ShadowOutlines, SunLight, SunPath, ZoneOverlay } from './Solar';
import { Manipulator } from './Manipulator';

const PRESETS: Record<Exclude<ViewPreset, 'top' | 'detail'>, { pos: [number, number, number]; target: [number, number, number] }> = {
  perspective: { pos: [56, 50, 70], target: [-2, 2, 0] },
  east: { pos: [64, 30, 12], target: [-2, 0, 0] },
  west: { pos: [-46, 28, 50], target: [2, 0, -2] },
  eye: { pos: [7, 1.65, 13.6], target: [-5, 2.6, -4] },
};

/** Close-up framing of the selected structure, keeping the current viewing direction. */
function detailPose(camera: THREE.Camera): { pos: THREE.Vector3; target: THREE.Vector3 } | null {
  const S = useStore.getState();
  const st = S.scenario.structures.find((x) => x.id === S.selectedId);
  if (!st) return null;
  const target = new THREE.Vector3(st.cx, st.height * 0.55, st.cz);
  const dir = camera.position.clone().sub(target);
  dir.y = 0;
  if (dir.lengthSq() < 1) dir.set(1, 0, 1);
  dir.normalize();
  const dist = Math.max(st.width, st.type === 'screen' ? 2 : st.length) * 1.1 + 9;
  return { pos: target.clone().addScaledVector(dir, dist).add(new THREE.Vector3(0, dist * 0.55, 0)), target };
}

function CameraRig({ onHeading }: { onHeading?: (deg: number) => void }) {
  const view = useStore((s) => s.view);
  const nonce = useStore((s) => s.viewNonce);
  const dragging = useStore((s) => s.dragging);
  const controls = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const { camera, size } = useThree();
  const panels = useStore((s) => s.panels);
  // fit the whole site (study area + 6 m margin) into the part of the canvas not covered by floating panels
  const wide = size.width > 980;
  const inset = wide ? { l: panels.left ? 330 : 16, r: panels.right ? 396 : 16, t: 150, b: 210 } : { l: 0, r: 0, t: 120, b: 40 };
  const visW = Math.max(200, size.width - inset.l - inset.r), visH = Math.max(160, size.height - inset.t - inset.b);
  const planZoom = Math.max(4, Math.min(visW / 52, visH / 42));
  const planOff: [number, number, number] = [-(inset.l - inset.r) / 2 / planZoom, 0, -(inset.t - inset.b) / 2 / planZoom];
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; t: number } | null>(null);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (view === 'top') return;
    if (view === 'detail') {
      const d = detailPose(camera);
      if (d) goal.current = { ...d, t: reduced ? 1 : 0 };
      return;
    }
    const p = PRESETS[view];
    goal.current = { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), t: reduced ? 1 : 0 };
  }, [view, nonce, reduced, camera]);

  useFrame((_, dt) => {
    const c = controls.current;
    const g = goal.current;
    if (g && c && view !== 'top') {
      g.t = Math.min(1, g.t + dt * 0.75);
      const k = g.t >= 1 ? 1 : 1 - Math.pow(1 - g.t, 3);
      camera.position.lerp(g.pos, k);
      c.target.lerp(g.target, k);
      c.update();
      if (g.t >= 1) goal.current = null;
    }
    if (onHeading) {
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      onHeading((Math.atan2(dir.x, -dir.z) * 180) / Math.PI);
    }
  });

  return (
    <>
      {view === 'top' ? (
        <OrthographicCamera makeDefault position={[planOff[0], 90, planOff[2] + 0.001]} zoom={planZoom} near={0.1} far={400} />
      ) : (
        <PerspectiveCamera makeDefault position={PRESETS.perspective.pos} fov={42} near={0.5} far={900} />
      )}
      <OrbitControls
        ref={controls}
        makeDefault
        enabled={!dragging}
        enableRotate={view !== 'top'}
        maxPolarAngle={Math.PI / 2 - 0.04}
        minDistance={6}
        maxDistance={210}
        target={view === 'top' ? planOff : [0, 0, 0]}
        enableDamping
      />
    </>
  );
}

function Animator() {
  const playing = useStore((s) => s.playing);
  const setTime = useStore((s) => s.setTime);
  const acc = useRef(0);
  useFrame((_, dt) => {
    if (!playing) return;
    acc.current += dt * 40; // 40 simulated minutes per second
    if (acc.current >= 1) {
      const t = useStore.getState().time + Math.floor(acc.current);
      acc.current -= Math.floor(acc.current);
      setTime(t >= 18 * 60 ? 6 * 60 : t);
    }
  });
  return null;
}

export default function StudioCanvas({ onHeading }: { onHeading?: (deg: number) => void }) {
  const sc = useStore((s) => s.scenario);
  const time = useStore((s) => s.time);
  const mode = useStore((s) => s.mode);
  const overlay = useStore((s) => s.overlay);
  const selectedId = useStore((s) => s.selectedId);
  const pulseId = useStore((s) => s.pulseId);
  const result = useStore((s) => s.analysis.result);
  const select = useStore((s) => s.select);
  const explode = useStore((s) => s.explode);
  const showSunPath = useStore((s) => s.showSunPath);
  const view = useStore((s) => s.view);
  const selected = sc.structures.find((x) => x.id === selectedId) ?? null;

  // instantaneous engine evaluation at the current time — same sun vector drives the light
  const inst = useMemo(() => instantShade(sc, time), [sc, time]);

  const overlayValues = useMemo(() => {
    if (mode !== 'analysis') return null;
    if (overlay === 'instant') return Float32Array.from(inst.mask);
    return result ? result.cellShade : null;
  }, [mode, overlay, inst, result]);

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      onPointerMissed={() => select(null)}
      aria-label="Interactive 3D courtyard"
    >
      <CameraRig onHeading={onHeading} />
      <Animator />
      <SunLight sun={inst.sun} altitude={inst.pos.altitudeDeg} />
      <Ground site={sc.site} />
      <ZoneFloors zones={sc.zones} />
      <Buildings site={sc.site} zones={sc.zones} time={time} />
      {sc.structures.map((st) => (
        <StructureMesh key={st.id} st={st} selected={st.id === selectedId} pulse={st.id === pulseId} interactive explode={explode && st.id === selectedId} />
      ))}
      {(mode === 'solar' || (showSunPath && view !== 'top' && view !== 'eye')) && <SunPath loc={sc.location} date={sc.analysis.date} time={time} radius={42} interactive emphasis={mode === 'solar'} />}
      {mode === 'solar' && <ShadowOutlines structures={sc.structures} sun={inst.sun} />}
      {selected && !selected.existing && !explode && <Manipulator st={selected} />}
      {mode === 'analysis' && overlayValues && <ShadeOverlay values={overlayValues} grid={inst.grid} opacity={0.94} />}
      {mode === 'analysis' && <ZoneOverlay zones={sc.zones} time={time} outlineOnly />}
      {mode === 'activity' && <ZoneOverlay zones={sc.zones} time={time} shade={inst.zones.map((z) => z.shade)} />}
    </Canvas>
  );
}
