import * as THREE from 'three';

/** Procedural material textures (no external downloads): stone pavers, sand, fabric weave. */
const cache = new Map<string, THREE.Texture>();

function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat: [number, number]) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

// deterministic pseudo-random for reproducible textures
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function paverTexture(base = '#e9e2d3', joint = '#cfc4ae', key = 'paver') {
  return canvasTex(
    key,
    512,
    (g, s) => {
      const r = rng(7);
      g.fillStyle = base;
      g.fillRect(0, 0, s, s);
      const n = 4; // 4 slabs per texture tile
      const cell = s / n;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const v = (r() - 0.5) * 14;
          g.fillStyle = `rgb(${233 + v},${226 + v},${211 + v})`;
          if (base !== '#e9e2d3') g.fillStyle = base;
          g.globalAlpha = 0.55;
          g.fillRect(i * cell + 2, j * cell + 2, cell - 4, cell - 4);
          g.globalAlpha = 1;
          for (let k = 0; k < 90; k++) {
            g.fillStyle = `rgba(80,70,50,${r() * 0.06})`;
            g.fillRect(i * cell + r() * cell, j * cell + r() * cell, 2, 2);
          }
        }
      g.strokeStyle = joint;
      g.lineWidth = 3;
      for (let i = 0; i <= n; i++) {
        g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, s); g.stroke();
        g.beginPath(); g.moveTo(0, i * cell); g.lineTo(s, i * cell); g.stroke();
      }
    },
    [10, 7.5],
  );
}

export function sandTexture() {
  return canvasTex(
    'sand',
    512,
    (g, s) => {
      const r = rng(3);
      g.fillStyle = '#d9c7a6';
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 9000; k++) {
        const a = r() * 0.08;
        g.fillStyle = r() > 0.5 ? `rgba(255,248,230,${a})` : `rgba(120,95,60,${a})`;
        g.fillRect(r() * s, r() * s, 1 + r() * 2, 1);
      }
      // wind ripples
      g.strokeStyle = 'rgba(150,120,80,0.08)';
      for (let y = 0; y < s; y += 9) {
        g.beginPath();
        for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin(x * 0.03 + y) * 3);
        g.stroke();
      }
    },
    [24, 24],
  );
}

export function rubberTexture() {
  return canvasTex(
    'rubber',
    256,
    (g, s) => {
      const r = rng(11);
      g.fillStyle = '#8e9da6';
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 4000; k++) {
        g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '30,40,50'},${r() * 0.12})`;
        g.fillRect(r() * s, r() * s, 2, 2);
      }
    },
    [4, 8],
  );
}

export function gravelTexture() {
  return canvasTex(
    'gravel',
    256,
    (g, s) => {
      const r = rng(5);
      g.fillStyle = '#b9ad94';
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 2600; k++) {
        const v = 120 + r() * 100;
        g.fillStyle = `rgba(${v},${v - 10},${v - 30},0.5)`;
        g.beginPath();
        g.arc(r() * s, r() * s, 1 + r() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    },
    [3, 4],
  );
}

export function deckTexture() {
  return canvasTex(
    'deck',
    256,
    (g, s) => {
      const r = rng(9);
      for (let i = 0; i < 16; i++) {
        const v = (r() - 0.5) * 18;
        g.fillStyle = `rgb(${178 + v},${142 + v},${104 + v})`;
        g.fillRect(0, (i * s) / 16, s, s / 16 - 2);
        g.fillStyle = 'rgba(70,50,30,0.35)';
        g.fillRect(0, ((i + 1) * s) / 16 - 2, s, 2);
      }
    },
    [2, 2],
  );
}

/* ---------------------------------------------------------------- image textures (CC0, Poly Haven) */
const imgCache = new Map<string, THREE.Texture>();
const loader = typeof window !== 'undefined' ? new THREE.TextureLoader() : null;
/**
 * Tiled image texture. `metres` = real-world size of one texture tile, for geometry whose
 * UVs are expressed in metres (see worldUV()).
 */
export function imageTex(name: 'sand_col' | 'sand_nor' | 'timber_col' | 'timber_nor' | 'plaster_nor' | 'limestone_nor', metres: number) {
  const key = `${name}@${metres}`;
  const hit = imgCache.get(key);
  if (hit) return hit;
  const t = loader!.load(`/textures/${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / metres);
  t.anisotropy = 8;
  if (name.endsWith('_col')) t.colorSpace = THREE.SRGBColorSpace;
  imgCache.set(key, t);
  return t;
}

/** Rescale a BoxGeometry's per-face 0..1 UVs to metres so tiled materials keep a constant scale. */
export function worldUV(g: THREE.BoxGeometry, w: number, h: number, d: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // face order: +x, -x, +y, -y, +z, -z (4 vertices each when segments = 1)
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
    }
  uv.needsUpdate = true;
  return g;
}

/** Mashrabiya-style geometric lattice (8-point star grid) used as an alpha mask. */
export function latticeTexture() {
  return canvasTex(
    'lattice',
    256,
    (g, s) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = '#fff';
      g.lineWidth = 7;
      g.lineJoin = 'miter';
      const n = 2, c = s / n;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const cx = i * c + c / 2, cy = j * c + c / 2, r = c * 0.42;
          for (const rot of [0, Math.PI / 4]) {
            g.beginPath();
            for (let k = 0; k < 4; k++) {
              const a = rot + (k * Math.PI) / 2 + Math.PI / 4;
              const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
              if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
            }
            g.closePath();
            g.stroke();
          }
          g.beginPath(); g.arc(cx, cy, r * 0.32, 0, Math.PI * 2); g.stroke();
        }
      g.lineWidth = 9;
      g.strokeRect(0, 0, s, s);
    },
    [1, 1],
  );
}

/** Feathered palm-frond alpha mask: central rib with leaflets. */
export function frondTexture() {
  return canvasTex(
    'frond',
    256,
    (g, s) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = '#fff';
      g.lineCap = 'round';
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
      for (let x = 10; x < s - 6; x += 7) {
        const len = (s / 2 - 6) * Math.sin((Math.PI * x) / s) ** 0.6;
        g.lineWidth = 3.2;
        for (const dir of [-1, 1]) {
          g.beginPath(); g.moveTo(x, s / 2); g.lineTo(x + len * 0.55, s / 2 + dir * len); g.stroke();
        }
      }
    },
    [1, 1],
  );
}

/** Painted court markings on a transparent background (play zone). */
export function courtTexture(w: number, d: number) {
  return canvasTex(
    `court-${w}x${d}`,
    512,
    (g, s) => {
      g.clearRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,252,245,0.92)';
      const sx = s / w, sy = s / d;
      g.lineWidth = Math.max(3, 0.08 * sx);
      g.strokeRect(0.6 * sx, 0.6 * sy, (w - 1.2) * sx, (d - 1.2) * sy);
      g.beginPath(); g.moveTo(0.6 * sx, (d / 2) * sy); g.lineTo((w - 0.6) * sx, (d / 2) * sy); g.stroke();
      g.beginPath(); g.ellipse((w / 2) * sx, (d / 2) * sy, 1.6 * sx, 1.6 * sy, 0, 0, Math.PI * 2); g.stroke();
      for (const end of [0.6, d - 0.6]) {
        const dir = end < d / 2 ? 1 : -1;
        g.strokeRect((w / 2 - 1.6) * sx, Math.min(end, end + dir * 4.2) * sy, 3.2 * sx, 4.2 * sy);
      }
    },
    [1, 1],
  );
}
