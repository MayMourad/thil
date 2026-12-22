import { useEffect, useRef } from 'react';
import { footprint } from '../engine/geometry';
import type { Scenario } from '../engine/types';

export interface MapGrid { x0: number; z0: number; nx: number; nz: number; cell: number }

/**
 * Plan-view (north up) shade map drawn directly from engine cell values.
 * Used for comparisons, the printable assessment and as the no-WebGL fallback.
 */
export default function ShadeMap({
  scenario,
  values,
  grid,
  width = 560,
  showZones = true,
  showStructures = true,
  label,
  className,
}: {
  scenario: Scenario;
  values: ArrayLike<number> | null;
  grid: MapGrid;
  width?: number;
  showZones?: boolean;
  showStructures?: boolean;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const site = scenario.site;
  const margin = 7; // metres of context around the courtyard
  const wM = site.maxX - site.minX + margin * 2;
  const hM = site.maxZ - site.minZ + margin * 2;
  const height = Math.round((width * hM) / wM);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = width * dpr;
    c.height = height * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = width / wM;
    const X = (x: number) => (x - site.minX + margin) * s;
    const Z = (z: number) => (z - site.minZ + margin) * s;
    g.fillStyle = '#e3d6bd';
    g.fillRect(0, 0, width, height);
    // buildings
    for (const b of site.buildings) {
      g.fillStyle = '#cfc3ad';
      g.fillRect(X(b.minX), Z(b.minZ), (b.maxX - b.minX) * s, (b.maxZ - b.minZ) * s);
      g.strokeStyle = 'rgba(36,43,41,.5)';
      g.lineWidth = 1;
      g.strokeRect(X(b.minX) + 0.5, Z(b.minZ) + 0.5, (b.maxX - b.minX) * s - 1, (b.maxZ - b.minZ) * s - 1);
    }
    // cells
    if (values) {
      for (let j = 0; j < grid.nz; j++)
        for (let i = 0; i < grid.nx; i++) {
          const v = values[j * grid.nx + i];
          const r = 214 + (56 - 214) * v, gg = 150 + (92 - 150) * v, b = 72 + (86 - 72) * v;
          g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
          g.fillRect(X(grid.x0 + i * grid.cell), Z(grid.z0 + j * grid.cell), grid.cell * s + 0.6, grid.cell * s + 0.6);
        }
    } else {
      g.fillStyle = '#ece5d7';
      g.fillRect(X(site.minX), Z(site.minZ), (site.maxX - site.minX) * s, (site.maxZ - site.minZ) * s);
    }
    if (showZones)
      for (const z of scenario.zones) {
        g.strokeStyle = z.color;
        g.lineWidth = 2;
        g.setLineDash(z.priority === 0 ? [4, 3] : []);
        g.strokeRect(X(z.minX), Z(z.minZ), (z.maxX - z.minX) * s, (z.maxZ - z.minZ) * s);
        g.setLineDash([]);
        g.fillStyle = '#242b29';
        g.font = '600 10px Manrope Variable, sans-serif';
        g.fillText(z.name, X(z.minX) + 4, Z(z.minZ) + 12);
      }
    if (showStructures)
      for (const st of scenario.structures) {
        const fp = footprint(st);
        g.beginPath();
        fp.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
        g.closePath();
        g.strokeStyle = st.existing ? '#242b29' : '#fcfaf5';
        g.lineWidth = 1.6;
        g.setLineDash(st.existing ? [5, 3] : []);
        g.stroke();
        g.setLineDash([]);
      }
    // north arrow + scale bar
    g.fillStyle = '#242b29';
    g.font = '600 11px IBM Plex Mono, monospace';
    g.fillText('N ↑', width - 34, 16);
    const bar = 10 * s;
    g.fillRect(12, height - 14, bar, 2);
    g.fillText('10 m', 12 + bar + 6, height - 9);
  }, [values, grid, scenario, width, height, wM, site, showZones, showStructures]);

  return (
    <figure className={`shademap ${className ?? ''}`} style={{ width }}>
      <canvas ref={ref} style={{ width, height }} role="img" aria-label={label ?? 'Plan view shade map'} />
      {label && <figcaption className="eyebrow">{label}</figcaption>}
    </figure>
  );
}
