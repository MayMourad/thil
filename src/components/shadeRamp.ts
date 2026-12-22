/**
 * Shared colour scale for "share of the period in shade".
 * Ochre marks ground in sun for (almost) the whole period; from 20 % upward luminance falls
 * steadily to deep eucalyptus at 100 %, so darker means more shade.
 */
export const RAMP: [number, [number, number, number]][] = [
  [0.0, [228, 172, 104]],
  [0.2, [234, 212, 174]],
  [0.45, [176, 190, 172]],
  [0.7, [104, 138, 124]],
  [1.0, [38, 66, 60]],
];
export const CONTOURS = [0.25, 0.5, 0.75];
export const RAMP_CSS = `linear-gradient(90deg, ${RAMP.map(([t, c]) => `rgb(${c.join(',')}) ${Math.round(t * 100)}%`).join(', ')})`;

export function shadeRGB(v: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, v));
  for (let k = 1; k < RAMP.length; k++) {
    const [t1, c1] = RAMP[k];
    if (x <= t1) {
      const [t0, c0] = RAMP[k - 1];
      const f = (x - t0) / (t1 - t0);
      return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
    }
  }
  return RAMP[RAMP.length - 1][1];
}

export interface FieldGrid { nx: number; nz: number }

/**
 * Paints the cell field smoothly (bilinear between cell centres) with 25/50/75 % contour lines.
 * Row 0 of the output is grid row 0 (north, −z). Values are not altered — interpolation is display only.
 */
export function paintShadeField(values: ArrayLike<number>, grid: FieldGrid, k = 8, contours = true): HTMLCanvasElement {
  const W = grid.nx * k, H = grid.nz * k;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const at = (i: number, j: number) => values[Math.min(grid.nz - 1, Math.max(0, j)) * grid.nx + Math.min(grid.nx - 1, Math.max(0, i))] ?? 0;
  const f = new Float32Array(W * H);
  for (let py = 0; py < H; py++) {
    const v = (py + 0.5) / k - 0.5;
    const j0 = Math.floor(v), fv = v - j0;
    for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / k - 0.5;
      const i0 = Math.floor(u), fu = u - i0;
      const a = at(i0, j0) * (1 - fu) + at(i0 + 1, j0) * fu;
      const b = at(i0, j0 + 1) * (1 - fu) + at(i0 + 1, j0 + 1) * fu;
      f[py * W + px] = a * (1 - fv) + b * fv;
    }
  }
  for (let p = 0; p < W * H; p++) {
    const [r, gg, b] = shadeRGB(f[p]);
    img.data[p * 4] = r;
    img.data[p * 4 + 1] = gg;
    img.data[p * 4 + 2] = b;
    img.data[p * 4 + 3] = 255;
  }
  if (contours) {
    const cross = (a: number, b: number) => CONTOURS.some((t) => (a < t) !== (b < t));
    for (let py = 0; py < H - 1; py++)
      for (let px = 0; px < W - 1; px++) {
        const p = py * W + px;
        if (cross(f[p], f[p + 1]) || cross(f[p], f[p + W])) {
          const dark = f[p] > 0.6;
          const ink = dark ? [236, 230, 214] : [36, 43, 41];
          const a = dark ? 0.55 : 0.5;
          for (let q = 0; q < 3; q++) img.data[p * 4 + q] = img.data[p * 4 + q] * (1 - a) + ink[q] * a;
        }
      }
  }
  g.putImageData(img, 0, 0);
  return c;
}
