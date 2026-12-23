import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Canvas-texture sprite label. Rendered inside WebGL so it appears in PNG exports
 * (unlike DOM overlays) and needs no extra React roots.
 */
export function Label({
  text,
  sub,
  position,
  height = 1,
  color = '#242b29',
  bg = 'rgba(252,250,245,0.92)',
  border = 'rgba(36,43,41,0.35)',
  mono = false,
  bold = false,
  px,
}: {
  text: string;
  sub?: string;
  position: [number, number, number];
  height?: number;
  color?: string;
  bg?: string | null;
  border?: string | null;
  mono?: boolean;
  bold?: boolean;
  /** constant on-screen height in CSS pixels (perspective cameras); world `height` otherwise */
  px?: number;
}) {
  const camera = useThree((s) => s.camera);
  const vh = useThree((s) => s.size.height);
  const { tex, aspect } = useMemo(() => {
    const scale = 3;
    const f1 = `${bold ? 600 : 500} ${26 * scale}px ${mono ? 'IBM Plex Mono, IBM Plex Sans Arabic, monospace' : 'Manrope Variable, IBM Plex Sans Arabic, sans-serif'}`;
    const f2 = `400 ${19 * scale}px IBM Plex Mono, IBM Plex Sans Arabic, monospace`;
    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    g.font = f1;
    const w1 = g.measureText(text).width;
    g.font = f2;
    const w2 = sub ? g.measureText(sub).width : 0;
    const pad = 12 * scale;
    const W = Math.ceil(Math.max(w1, w2) + pad * 2);
    const H = Math.ceil((sub ? 66 : 40) * scale);
    c.width = W;
    c.height = H;
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
    }
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 2 * scale;
      g.strokeRect(scale, scale, W - 2 * scale, H - 2 * scale);
    }
    g.fillStyle = color;
    g.textBaseline = 'middle';
    g.font = f1;
    g.fillText(text, pad, sub ? 22 * scale : H / 2);
    if (sub) {
      g.font = f2;
      g.globalAlpha = 0.75;
      g.fillText(sub, pad, 48 * scale);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return { tex: t, aspect: W / H };
  }, [text, sub, color, bg, border, mono, bold]);
  useEffect(() => () => tex.dispose(), [tex]);
  const persp = (camera as THREE.PerspectiveCamera).isPerspectiveCamera;
  const screen = px !== undefined && persp;
  const base = screen ? ((px! / Math.max(1, vh)) * 2) / camera.projectionMatrix.elements[5] : height;
  const h = sub ? base * 1.6 : base;
  return (
    <sprite position={position} scale={[h * aspect, h, 1]} renderOrder={10}>
      <spriteMaterial map={tex} transparent depthTest={false} depthWrite={false} toneMapped={false} sizeAttenuation={!screen} />
    </sprite>
  );
}
