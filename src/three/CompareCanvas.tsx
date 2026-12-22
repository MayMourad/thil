import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { instantShade, type AnalysisResult } from '../engine/analysis';
import type { Scenario } from '../engine/types';
import { Buildings, Ground, StructureMesh, ZoneFloors } from './Courtyard';
import { ShadeOverlay, SunLight } from './Solar';

/**
 * Synchronised before/after: ONE camera, ONE sun (same location, date and time), one shared
 * courtyard. The baseline structures are drawn left of the divider and the proposal's right
 * of it (scissor rendering), so only the intended intervention differs between the halves.
 */
function SplitRender({ split, a, b }: { split: number; a: React.RefObject<THREE.Group | null>; b: React.RefObject<THREE.Group | null> }) {
  useFrame(({ gl, scene, camera, size }) => {
    const x = Math.round(size.width * split);
    gl.autoClear = false;
    gl.clear();
    gl.setScissorTest(true);
    if (a.current) a.current.visible = true;
    if (b.current) b.current.visible = false;
    gl.setScissor(0, 0, x, size.height);
    gl.render(scene, camera);
    if (a.current) a.current.visible = false;
    if (b.current) b.current.visible = true;
    gl.setScissor(x, 0, size.width - x, size.height);
    gl.render(scene, camera);
    gl.setScissorTest(false);
  }, 1);
  return null;
}

export default function CompareCanvas({
  baseline, proposal, rb, rp, time, split, overlay,
}: { baseline: Scenario; proposal: Scenario; rb: AnalysisResult; rp: AnalysisResult; time: number; split: number; overlay: boolean }) {
  const A = useRef<THREE.Group>(null);
  const B = useRef<THREE.Group>(null);
  const inst = useMemo(() => instantShade(baseline, time), [baseline, time]);
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      aria-label="Before and after 3D comparison"
    >
      <PerspectiveCamera makeDefault position={[46, 46, 58]} fov={40} near={0.5} far={900} />
      <OrbitControls makeDefault target={[-1, 0, 0]} maxPolarAngle={Math.PI / 2 - 0.05} minDistance={10} maxDistance={180} enableDamping />
      <SunLight sun={inst.sun} altitude={inst.pos.altitudeDeg} />
      <Ground site={baseline.site} />
      <ZoneFloors zones={baseline.zones} />
      <Buildings site={baseline.site} zones={baseline.zones} time={time} />
      <group ref={A}>
        {baseline.structures.map((st) => <StructureMesh key={st.id} st={st} />)}
        {overlay && <ShadeOverlay values={rb.cellShade} grid={rb.grid} />}
      </group>
      <group ref={B} visible={false}>
        {proposal.structures.map((st) => <StructureMesh key={st.id} st={st} />)}
        {overlay && <ShadeOverlay values={rp.cellShade} grid={rp.grid} />}
      </group>
      <SplitRender split={split} a={A} b={B} />
    </Canvas>
  );
}
