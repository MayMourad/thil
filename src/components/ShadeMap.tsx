import { useEffect, useRef } from 'react';
import { footprint } from '../engine/geometry';
import { paintShadeField } from './shadeRamp';
import type { Scenario } from '../engine/types';
import { useT } from '../i18n';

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
  const t = useT();
  const lang = t.lang;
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
      g.imageSmoothingEnabled = true;
      g.drawImage(paintShadeField(values, grid, 8), X(grid.x0), Z(grid.z0), grid.nx * grid.cell * s, grid.nz * grid.cell * s);
    } else {
      g.fillStyle = '#ece5d7';
      g.fillRect(X(site.minX), Z(site.minZ), (site.maxX - site.minX) * s, (site.maxZ - site.minZ) * s);
    }
    if (showZones)
      for (const z of scenario.zones) {
        g.strokeStyle = '#242b29';
        g.lineWidth = 1.4;
        g.setLineDash(z.priority === 0 ? [4, 3] : []);
        g.strokeRect(X(z.minX), Z(z.minZ), (z.maxX - z.minX) * s, (z.maxZ - z.minZ) * s);
        g.setLineDash([]);
        g.font = '600 10px Manrope Variable, IBM Plex Sans Arabic, sans-serif';
        const name = t.l(z.name);
        const tw = g.measureText(name).width;
        g.fillStyle = 'rgba(252,250,245,.9)';
        g.fillRect(X(z.minX) + 1, Z(z.minZ) + 1, tw + 8, 15);
        g.fillStyle = '#242b29';
        g.fillText(name, X(z.minX) + 5, Z(z.minZ) + 12);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, grid, scenario, width, height, wM, site, showZones, showStructures, lang]);

  return (
    <figure className={`shademap ${className ?? ''}`} style={{ width }}>
      <canvas ref={ref} style={{ width, height }} role="img" aria-label={label ?? t('Plan view shade map')} />
      {label && <figcaption className="eyebrow">{label}</figcaption>}
    </figure>
  );
}
