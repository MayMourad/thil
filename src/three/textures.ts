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
