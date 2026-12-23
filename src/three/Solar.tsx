import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { Label } from './Label';
import * as THREE from 'three';
import { paintShadeField } from '../components/shadeRamp';
import { shadowPolygon } from '../engine/geometry';
import { fmtMinutes, solarPosition, sunVector, type GeoLocation } from '../engine/solar';
import { useStore } from '../state/store';
import type { ActivityZone, Structure } from '../engine/types';
import { zoneWeight } from '../engine/analysis';
import { useT } from '../i18n';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Sky tint driven by the same solar altitude the engine uses. */
export function skyColor(alt: number): THREE.Color {
  const night = new THREE.Color('#1f2629');
  const dawn = new THREE.Color('#ecdcc2');
  const day = new THREE.Color('#eeeae1');
  if (alt <= -4) return night;
  if (alt < 8) return night.clone().lerp(dawn, smooth(-4, 8, alt));
  return dawn.clone().lerp(day, smooth(8, 35, alt));
}

/**
 * Directional light positioned along the analytical sun vector.
 * Renderer light and analysis engine share `sun` — never an independent angle.
 */
export function SunLight({ sun, altitude, shadowSize = typeof window !== 'undefined' && window.innerWidth > 900 ? 4096 : 2048, extent = 60 }: { sun: [number, number, number]; altitude: number; shadowSize?: number; extent?: number }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const { scene } = useThree();
  const day = altitude > 0;
  const k = smooth(0, 15, altitude);
  useEffect(() => {
    scene.background = skyColor(altitude);
    scene.fog = new THREE.Fog(skyColor(altitude), 150, 420);
  }, [altitude, scene]);
  useEffect(() => {
    if (light.current) {
      light.current.target.position.set(0, 0, 0);
      light.current.target.updateMatrixWorld();
    }
  }, []);
  const D = 110;
  // warm key, cool sky fill: shaded faces read cooler than sunlit ones, as in daylight
  const warm = new THREE.Color('#ffcf98').lerp(new THREE.Color('#fff0dc'), smooth(5, 45, altitude));
  return (
    <>
      <hemisphereLight args={['#cdd8df', '#b59c78', day ? 0.46 + 0.1 * k : 0.18]} />
      <ambientLight intensity={day ? 0.03 : 0.04} />
      <directionalLight
        ref={light}
        position={[sun[0] * D, Math.max(sun[1], 0.02) * D, sun[2] * D]}
        intensity={day ? 1.0 + 3.4 * k : 0}
        color={warm}
        castShadow={day}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={260}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}

/**
 * Sun trajectory for the analysed date on a dome, computed with the same NOAA solar
 * position used by the engine. The sun marker can be dragged along the trajectory: the
 * nearest computed sample sets the local time, which drives light, shadows and overlays.
 */
export function SunPath({ loc, date, time, radius = 38, interactive = false, emphasis = true }: { loc: GeoLocation; date: string; time: number; radius?: number; interactive?: boolean; emphasis?: boolean }) {
  const t = useT();
  const { pts, hours, samples } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const hours: { p: [number, number, number]; h: number }[] = [];
    const samples: { m: number; p: THREE.Vector3 }[] = [];
    for (let m = 0; m <= 24 * 60; m += 2) {
      const p = solarPosition(loc, date, m);
      if (p.altitudeDeg < -1) continue;
      const v = sunVector(Math.max(p.altitudeDeg, 0), p.azimuthDeg);
      const P = new THREE.Vector3(v[0] * radius, v[1] * radius, v[2] * radius);
      if (m % 6 === 0) pts.push(P);
      if (p.altitudeDeg > 0) samples.push({ m, p: P });
      if (m % 60 === 0 && p.altitudeDeg > 0) hours.push({ p: [P.x, P.y, P.z], h: m / 60 });
    }
    return { pts, hours, samples };
  }, [loc, date, radius]);
  const dragging = useRef(false);
  const [hot, setHot] = useState(false);
  const cur = solarPosition(loc, date, time);
  const v = sunVector(cur.altitudeDeg, cur.azimuthDeg);
  const sunP: [number, number, number] = [v[0] * radius, v[1] * radius, v[2] * radius];
  if (pts.length < 2) return null;

  const pick = (ray: THREE.Ray) => {
    let best = samples[0], bd = Infinity;
    for (const s of samples) {
      const d = ray.distanceSqToPoint(s.p);
      if (d < bd) { bd = d; best = s; }
    }
    if (best) useStore.getState().setTime(best.m);
  };
  const sunHandlers = interactive
    ? {
        onPointerDown: (e: ThreeEvent<PointerEvent>) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          dragging.current = true;
          (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
          const S = useStore.getState();
          S.setPlaying(false);
          S.setDragging(true);
        },
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (!dragging.current) return;
          e.stopPropagation();
          pick(e.ray);
        },
        onPointerUp: (e: ThreeEvent<PointerEvent>) => {
          if (!dragging.current) return;
          dragging.current = false;
          (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
          useStore.getState().setDragging(false);
        },
        onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHot(true); document.body.style.cursor = 'grab'; },
        onPointerOut: () => { setHot(false); document.body.style.cursor = ''; },
      }
    : {};
  return (
    <group>
      <Line points={pts} color="#c28b43" lineWidth={emphasis ? 1.8 : 1.2} dashed dashSize={0.9} gapSize={0.6} transparent opacity={emphasis ? 1 : 0.75} />
      {hours.map((h) => (
        <group key={h.h} position={h.p}>
          <mesh>
            <sphereGeometry args={[0.28, 12, 12]} />
            <meshBasicMaterial color="#9c6a2c" />
          </mesh>
          <Label text={`${String(h.h).padStart(2, '0')}:00`} position={[0, 1.4, 0]} height={emphasis ? 1.3 : 1.05} px={emphasis ? 13 : 11} mono color="#9c6a2c" border={null} bg={null} />
        </group>
      ))}
      {cur.isDay && (
        <>
          <mesh position={sunP} {...sunHandlers} scale={hot ? 1.18 : 1}>
            <sphereGeometry args={[1.6, 32, 32]} />
            <meshBasicMaterial color="#f4b45e" />
          </mesh>
          <mesh position={sunP} scale={hot ? 1.18 : 1}>
            <sphereGeometry args={[2.6, 32, 32]} />
            <meshBasicMaterial color="#f7c983" transparent opacity={0.28} depthWrite={false} />
          </mesh>
          {interactive && <Label text={fmtMinutes(time)} sub={`${t('alt')}\u200E ${cur.altitudeDeg.toFixed(1)}° · ${t('az')}\u200E ${cur.azimuthDeg.toFixed(1)}°`} position={[sunP[0], sunP[1] + 3.8, sunP[2]]} height={1.5} px={17} />}
          <Line points={[[0, 0.05, 0], sunP]} color="#c28b43" lineWidth={1} transparent opacity={0.55} />
        </>
      )}
      {emphasis && <CompassRing radius={radius} />}
    </group>
  );
}

function CompassRing({ radius }: { radius: number }) {
  const ring = useMemo(() => {
    const p: THREE.Vector3[] = [];
    for (let a = 0; a <= 360; a += 3) p.push(new THREE.Vector3(Math.sin((a * Math.PI) / 180) * radius, 0.05, -Math.cos((a * Math.PI) / 180) * radius));
    return p;
  }, [radius]);
  const labels: [string, number][] = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  return (
    <group>
      <Line points={ring} color="#242b29" lineWidth={0.6} transparent opacity={0.35} />
      {labels.map(([l, a]) => (
        <Label key={l} text={l} position={[Math.sin((a * Math.PI) / 180) * (radius + 2.5), 0.8, -Math.cos((a * Math.PI) / 180) * (radius + 2.5)]} height={2.2} px={15} mono bold color={l === 'N' ? '#9c6a2c' : '#242b29'} bg={null} border={null} />
      ))}
    </group>
  );
}

/** Analytically projected shadow outlines (same geometry the engine uses). */
export function ShadowOutlines({ structures, sun }: { structures: Structure[]; sun: [number, number, number] }) {
  if (sun[1] <= 0.01) return null;
  return (
    <group>
      {structures.map((st) => {
        const poly = shadowPolygon(st, sun);
        if (!poly) return null;
        const pts = [...poly, poly[0]].map(([x, z]) => [x, 0.06, z] as [number, number, number]);
        return <Line key={st.id} points={pts} color="#242b29" lineWidth={1.4} dashed dashSize={0.4} gapSize={0.25} />;
      })}
    </group>
  );
}

/** Cell-exact shade overlay. values: 0..1 per cell (row-major, j = z index). */
export function ShadeOverlay({ values, grid, opacity = 0.82 }: { values: ArrayLike<number>; grid: { x0: number; z0: number; nx: number; nz: number; cell: number }; opacity?: number }) {
  const tex = useMemo(() => {
    // canvas row 0 = north (−z); a CanvasTexture with flipY maps it to the plane's top edge = −z after rotation
    const t = new THREE.CanvasTexture(paintShadeField(values, grid, 8));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }, [values, grid]);
  useEffect(() => () => tex.dispose(), [tex]);
  const w = grid.nx * grid.cell, d = grid.nz * grid.cell;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[grid.x0 + w / 2, 0.03, grid.z0 + d / 2]}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial map={tex} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Activity zones with schedule-aware labels. */
export function ZoneOverlay({ zones, time, shade, outlineOnly = false }: { zones: ActivityZone[]; time: number; shade?: (number | null)[]; outlineOnly?: boolean }) {
  const t = useT();
  return (
    <group>
      {zones.map((z, i) => {
        const w = z.maxX - z.minX, d = z.maxZ - z.minZ;
        const active = zoneWeight(z, time) > 0;
        const outline: [number, number, number][] = [
          [z.minX, 0.07, z.minZ], [z.maxX, 0.07, z.minZ], [z.maxX, 0.07, z.maxZ], [z.minX, 0.07, z.maxZ], [z.minX, 0.07, z.minZ],
        ];
        return (
          <group key={z.id}>
            {!outlineOnly && (
              <mesh rotation-x={-Math.PI / 2} position={[(z.minX + z.maxX) / 2, 0.04, (z.minZ + z.maxZ) / 2]}>
                <planeGeometry args={[w, d]} />
                <meshBasicMaterial color={z.color} transparent opacity={active ? 0.62 : z.priority === 0 ? 0.14 : 0.3} depthWrite={false} />
              </mesh>
            )}
            <Line points={outline} color={outlineOnly ? '#242b29' : z.color} lineWidth={outlineOnly ? 1.4 : active ? 3 : 1.5} dashed={z.priority === 0} dashSize={0.6} gapSize={0.4} />
            <Label
              position={[(z.minX + z.maxX) / 2, outlineOnly ? 0.3 : 1.2, (z.minZ + z.maxZ) / 2]}
              height={1.15}
              px={outlineOnly ? 12 : 13}
              text={t.l(z.name)}
              bold={active}
              border={active ? '#242b29' : 'rgba(36,43,41,0.3)'}
              sub={outlineOnly ? undefined : `w ${z.priority} · ${t(active ? 'in use' : z.priority === 0 ? 'not weighted' : 'idle')}${shade && shade[i] !== null && shade[i] !== undefined ? ` · ${t('{p}% shaded', { p: Math.round(shade[i]! * 100) })}` : ''}`}
            />
          </group>
        );
      })}
    </group>
  );
}
