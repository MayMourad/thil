import { useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Buildings, Ground, StructureMesh, ZoneFloors } from '../three/Courtyard';
import { ShadeOverlay, ZoneOverlay, skyColor } from '../three/Solar';
import { solarPosition, sunVector } from '../engine/solar';
import type { AnalysisResult } from '../engine/analysis';
import type { Scenario, Structure } from '../engine/types';

import { BOUNDS, type StoryState } from './story';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};



// camera keyframes per narrative stage: [position, target]
const KEYS: [number[], number[]][] = [
  [[70, 44, 66], [-40, -12, 8]], // hero — model sits right of the headline
  [[40, 66, 54], [0, 0, 0]], // 1 challenge
  [[-58, 34, 46], [0, 0, 0]], // 2 observation
  [[-44, 24, 36], [-8, 2, 3]], // 3 intervention
  [[0, 82, 22], [0, 0, 2]], // 4 intelligence (near plan, north up)
  [[58, 34, -40], [-2, 0, 2]], // 5 outcome
  [[78, 70, 90], [0, 0, 0]], // 6 invitation
];

/** Scroll progress p in [0,1] → stage time, camera and sun, all read every frame from a ref. */
function Director({ story, sc, reduced }: { story: MutableRefObject<StoryState>; sc: Scenario; reduced: boolean }) {
  const { camera, scene } = useThree();
  const light = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const look = useRef(new THREE.Vector3());
  const clock = useRef(0);
  const tmpP = useMemo(() => new THREE.Vector3(), []);
  const tmpT = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    clock.current += dt;
    const { p } = story.current;
    // --- time of day for the story
    let t: number;
    if (p < 0.12) t = reduced ? 7 * 60 + 30 : 7 * 60 + 5 + 70 * (0.5 + 0.5 * Math.sin(clock.current * 0.1 - 1.2)); // hero: low morning sun 07:05–08:15, long shadows
    else if (p < 0.28) t = 12 * 60;
    else if (p < 0.46) t = 6 * 60 + 40 + smooth(0.28, 0.46, p) * (11 * 60); // sweep 06:40 → 17:40
    else t = 11 * 60 + 55; // lunch break
    const pos = solarPosition(sc.location, sc.analysis.date, t);
    const v = sunVector(Math.max(pos.altitudeDeg, 1), pos.azimuthDeg);
    if (light.current) {
      light.current.position.set(v[0] * 80, v[1] * 80, v[2] * 80);
      light.current.intensity = 1.0 + 3.4 * smooth(0, 15, pos.altitudeDeg);
      light.current.color.set('#ffcf98').lerp(new THREE.Color('#fff0dc'), smooth(5, 45, pos.altitudeDeg));
    }
    if (hemi.current) hemi.current.intensity = 0.46 + 0.1 * smooth(0, 15, pos.altitudeDeg);
    (scene.background as THREE.Color | null)?.copy?.(skyColor(pos.altitudeDeg).lerp(new THREE.Color('#f3efe6'), 0.35));
    (window as unknown as { __thilHeroTime?: number }).__thilHeroTime = t;

    // --- camera along keyframes
    let i = 0;
    while (i < BOUNDS.length - 2 && p >= BOUNDS[i + 1]) i++;
    const f = smooth(0, 1, (p - BOUNDS[i]) / (BOUNDS[i + 1] - BOUNDS[i]));
    const a = KEYS[Math.min(i, KEYS.length - 1)], b = KEYS[Math.min(i + 1, KEYS.length - 1)];
    tmpP.set(a[0][0] + (b[0][0] - a[0][0]) * f, a[0][1] + (b[0][1] - a[0][1]) * f, a[0][2] + (b[0][2] - a[0][2]) * f);
    tmpT.set(a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f);
    if (!reduced && i === 0) {
      const drift = clock.current * 0.05;
      tmpP.x += Math.sin(drift) * 2.5;
      tmpP.z += Math.cos(drift) * 2.5;
    }
    const k = reduced ? 1 : Math.min(1, dt * 3.2);
    camera.position.lerp(tmpP, k);
    look.current.lerp(tmpT, k);
    camera.lookAt(look.current);
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#cdd8df', '#b59c78', 0.5]} />
      <ambientLight intensity={0.03} />
      <directionalLight
        ref={light}
        castShadow
        color="#fff4e2"
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-far={260}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}

/** Proposed structures rise as the intervention stage is reached. */
function Rising({ st, story, from, show }: { st: Structure; story: MutableRefObject<StoryState>; from: number; show: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const e = show ? smooth(from, from + 0.07, story.current.p) : 0;
    g.current.scale.set(1, Math.max(0.001, e), 1);
    g.current.visible = e > 0.002;
  });
  return (
    <group ref={g}>
      <StructureMesh st={st} />
    </group>
  );
}

export default function HeroScene({
  story, stage, sc, proposal, baseResult, propResult, reduced,
}: {
  story: MutableRefObject<StoryState>;
  stage: number;
  sc: Scenario;
  proposal: Structure[];
  baseResult: AnalysisResult | null;
  propResult: AnalysisResult | null;
  reduced: boolean;
}) {
  // stage 4 analyses the baseline (proposal hidden); stage 5 shows the proposal and its analysis
  const overlay = stage === 4 ? baseResult : stage === 5 ? propResult : null;
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ position: [44, 30, 50], fov: 36, near: 0.5, far: 900 }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        scene.background = new THREE.Color('#eeeae1');
        scene.fog = new THREE.Fog('#eeeae1', 150, 420);
      }}
      aria-label="Animated 3D courtyard illustrating the story"
    >
      <Director story={story} sc={sc} reduced={reduced} />
      <Ground site={sc.site} />
      <ZoneFloors zones={sc.zones} />
      <Buildings site={sc.site} zones={sc.zones} time={7 * 60 + 30} />
      {sc.structures.map((st) => (
        <StructureMesh key={st.id} st={st} />
      ))}
      {proposal.map((st) => (
        <Rising key={st.id} st={st} story={story} from={0.47} show={stage !== 4} />
      ))}
      {overlay && <ShadeOverlay values={overlay.cellShade} grid={overlay.grid} opacity={0.78} />}
      {stage === 4 && <ZoneOverlay zones={sc.zones} time={7 * 60 + 30} />}
    </Canvas>
  );
}
