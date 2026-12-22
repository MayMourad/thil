import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { useStore, type ViewPreset } from '../state/store';
import { instantShade } from '../engine/analysis';
import { Buildings, Ground, StructureMesh, ZoneFloors } from './Courtyard';
import { ShadeOverlay, ShadowOutlines, SunLight, SunPath, ZoneOverlay } from './Solar';

const PRESETS: Record<Exclude<ViewPreset, 'top'>, { pos: [number, number, number]; target: [number, number, number] }> = {
  perspective: { pos: [52, 46, 66], target: [0, 0, 0] },
  east: { pos: [62, 34, 10], target: [-2, 0, 0] },
  west: { pos: [-44, 30, 46], target: [2, 0, -2] },
  eye: { pos: [6, 1.7, 13.5], target: [-6, 2.5, -4] },
};

function CameraRig({ onHeading }: { onHeading?: (deg: number) => void }) {
  const view = useStore((s) => s.view);
  const nonce = useStore((s) => s.viewNonce);
  const dragging = useStore((s) => s.dragging);
  const controls = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const { camera, size } = useThree();
  const planZoom = Math.max(4, Math.min(size.width / 60, size.height / 46));
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; t: number } | null>(null);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (view === 'top') return;
    const p = PRESETS[view];
    goal.current = { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), t: reduced ? 1 : 0 };
  }, [view, nonce, reduced]);

  useFrame((_, dt) => {
    const c = controls.current;
    const g = goal.current;
    if (g && c && view !== 'top') {
      g.t = Math.min(1, g.t + dt * 0.9);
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
        <OrthographicCamera makeDefault position={[0, 80, 0.001]} zoom={planZoom} near={0.1} far={400} />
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
        maxDistance={160}
        target={[0, 0, 0]}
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
  const update = useStore((s) => s.updateStructure);
  const setDragging = useStore((s) => s.setDragging);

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
      <Buildings site={sc.site} />
      {sc.structures.map((st) => (
        <StructureMesh
          key={st.id}
          st={st}
          selected={st.id === selectedId}
          pulse={st.id === pulseId}
          interactive
          onSelect={select}
          onDrag={(id, x, z) => update(id, { cx: x, cz: z })}
          onDragState={setDragging}
        />
      ))}
      {mode === 'solar' && (
        <>
          <SunPath loc={sc.location} date={sc.analysis.date} time={time} />
          <ShadowOutlines structures={sc.structures} sun={inst.sun} />
        </>
      )}
      {mode === 'analysis' && overlayValues && <ShadeOverlay values={overlayValues} grid={inst.grid} />}
      {mode === 'activity' && <ZoneOverlay zones={sc.zones} time={time} shade={inst.zones.map((z) => z.shade)} />}
    </Canvas>
  );
}
