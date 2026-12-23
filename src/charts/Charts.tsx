import { useState } from 'react';
import { useT } from '../i18n';

export const C_BASE = '#8a8378';
export const C_PROP = '#3d544b';
export const C_ACCENT = '#c28b43';

type Pt = [number, number | null];
export interface Series { name: string; color: string; dash?: string; points: Pt[]; width?: number }

/** Multi-series line chart; null values break the line (e.g. no zone in use). */
export function LineChart({
  series, xDomain, yDomain = [0, 100], xTicks, xFormat, yFormat = (v) => `${v}%`, height = 220, bands, title,
}: {
  series: Series[];
  xDomain: [number, number];
  yDomain?: [number, number];
  xTicks: number[];
  xFormat: (v: number) => string;
  yFormat?: (v: number) => string;
  height?: number;
  bands?: { from: number; to: number; color: string; label?: string }[];
  title: string;
}) {
  const W = 640, H = height, L = 40, R = 14, T = 12, B = 26;
  const x = (v: number) => L + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * (W - L - R);
  const y = (v: number) => T + (1 - (v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (H - T - B);
  const [hover, setHover] = useState<number | null>(null);
  const t = useT();
  const allX = series[0]?.points.map((p) => p[0]) ?? [];
  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={title}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const v = xDomain[0] + ((px - L) / (W - L - R)) * (xDomain[1] - xDomain[0]);
          let best = 0;
          allX.forEach((xx, i) => { if (Math.abs(xx - v) < Math.abs(allX[best] - v)) best = i; });
          setHover(allX.length ? best : null);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {bands?.map((b, i) => (
          <rect key={i} x={x(b.from)} y={T} width={Math.max(1, x(b.to) - x(b.from))} height={H - T - B} fill={b.color} />
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((k) => {
          const v = yDomain[0] + k * (yDomain[1] - yDomain[0]);
          return (
            <g key={k}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(36,43,41,.1)" />
              <text x={L - 6} y={y(v) + 3} textAnchor="end" className="tick">{yFormat(Math.round(v))}</text>
            </g>
          );
        })}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="tick">{xFormat(t)}</text>
        ))}
        {series.map((s) => {
          let d = '';
          let pen = false;
          for (const [xx, yy] of s.points) {
            if (yy === null) { pen = false; continue; }
            d += `${pen ? 'L' : 'M'}${x(xx).toFixed(1)},${y(yy).toFixed(1)}`;
            pen = true;
          }
          return <path key={s.name} d={d} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash} strokeLinejoin="round" />;
        })}
        {hover !== null && (
          <g>
            <line x1={x(allX[hover])} x2={x(allX[hover])} y1={T} y2={H - B} stroke="#242b29" strokeWidth={0.8} />
            {series.map((s) => {
              const v = s.points[hover]?.[1];
              return v === null || v === undefined ? null : <circle key={s.name} cx={x(allX[hover])} cy={y(v)} r={3.5} fill={s.color} />;
            })}
          </g>
        )}
      </svg>
      <figcaption className="legendrow">
        {series.map((s) => {
          const v = hover !== null ? s.points[hover]?.[1] : null;
          return (
            <span key={s.name}>
              <svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} /></svg>
              {s.name}
              {hover !== null && <b className="num"> {v === null || v === undefined ? '—' : yFormat(Math.round(v * 10) / 10)}</b>}
            </span>
          );
        })}
        {hover !== null && <span className="num muted">{t('at')} {xFormat(allX[hover])}</span>}
      </figcaption>
    </figure>
  );
}

/** Horizontal paired bars — baseline vs proposal per category, values printed. */
export function PairedBars({
  rows, max = 100, format = (v) => v.toFixed(0), title, aLabel = 'Baseline', bLabel = 'Proposal',
}: {
  rows: { label: string; a: number | null; b: number | null; note?: string }[];
  max?: number;
  format?: (v: number) => string;
  title: string;
  aLabel?: string;
  bLabel?: string;
}) {
  return (
    <figure className="pbars" role="img" aria-label={title}>
      <div className="pb-legend">
        <span><i className="hatch" /> {aLabel}</span>
        <span><i style={{ background: C_PROP }} /> {bLabel}</span>
      </div>
      {rows.map((r) => (
        <div className="pb-row" key={r.label}>
          <div className="pb-label">
            {r.label}
            {r.note && <span className="muted"> {r.note}</span>}
          </div>
          <div className="pb-bars">
            <div className="pb-track"><i className="hatch" style={{ width: `${((r.a ?? 0) / max) * 100}%` }} /><b className="num">{r.a === null ? 'n/a' : format(r.a)}</b></div>
            <div className="pb-track"><i style={{ width: `${((r.b ?? 0) / max) * 100}%`, background: C_PROP }} /><b className="num">{r.b === null ? 'n/a' : format(r.b)}</b></div>
          </div>
        </div>
      ))}
    </figure>
  );
}

/** Candidate cloud: cost vs USI, with Pareto frontier and chosen point. */
export function Scatter({
  points, pareto, chosen, baseline, budget, title,
}: {
  points: { cost: number; usi: number; type: string }[];
  pareto: { cost: number; usi: number }[];
  chosen?: { cost: number; usi: number } | null;
  baseline: number | null;
  budget: number;
  title: string;
}) {
  const W = 640, H = 260, L = 46, R = 14, T = 12, B = 30;
  const maxC = Math.max(budget, ...points.map((p) => p.cost), chosen?.cost ?? 0) * 1.04;
  const maxU = Math.min(100, Math.max(10, ...points.map((p) => p.usi), chosen?.usi ?? 0) * 1.08);
  const x = (v: number) => L + (v / maxC) * (W - L - R);
  const y = (v: number) => T + (1 - v / maxU) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => Math.round((k * maxC) / 5000) * 5000);
  const tr = useT();
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {[0, 0.25, 0.5, 0.75, 1].map((k) => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={y(k * maxU)} y2={y(k * maxU)} stroke="rgba(36,43,41,.1)" />
            <text x={L - 6} y={y(k * maxU) + 3} textAnchor="end" className="tick">{(k * maxU).toFixed(0)}</text>
          </g>
        ))}
        {ticks.map((t) => (
          <text key={t} x={x(t)} y={H - 10} textAnchor="middle" className="tick">{t >= 1000 ? `${t / 1000}k` : t}</text>
        ))}
        <line x1={x(budget)} x2={x(budget)} y1={T} y2={H - B} stroke={C_ACCENT} strokeDasharray="4 3" />
        <text x={x(budget) - 4} y={T + 10} textAnchor="end" className="tick" fill={C_ACCENT}>{tr('budget')}</text>
        {baseline !== null && (
          <>
            <line x1={L} x2={W - R} y1={y(baseline)} y2={y(baseline)} stroke={C_BASE} strokeDasharray="2 3" />
            <text x={W - R} y={y(baseline) - 4} textAnchor="end" className="tick">{tr('baseline USI')}</text>
          </>
        )}
        {points.map((p, i) => (
          <circle key={i} cx={x(p.cost)} cy={y(p.usi)} r={1.6} fill={p.type === 'pergola' ? '#a77c4f' : p.type === 'screen' ? '#b98458' : '#60798b'} opacity={0.35} />
        ))}
        <path d={pareto.map((p, i) => `${i ? 'L' : 'M'}${x(p.cost)},${y(p.usi)}`).join('')} fill="none" stroke="#242b29" strokeWidth={1.4} />
        {chosen && (
          <g>
            <circle cx={x(chosen.cost)} cy={y(chosen.usi)} r={7} fill="none" stroke={C_ACCENT} strokeWidth={2} />
            <circle cx={x(chosen.cost)} cy={y(chosen.usi)} r={3} fill={C_ACCENT} />
          </g>
        )}
        <text x={(L + W - R) / 2} y={H - 0} textAnchor="middle" className="tick">{tr('first-structure cost (AED)')}</text>
      </svg>
      <figcaption className="legendrow">
        <span><i className="dot" style={{ background: '#60798b' }} />{tr('canopy')}</span>
        <span><i className="dot" style={{ background: '#a77c4f' }} />{tr('pergola')}</span>
        <span><i className="dot" style={{ background: '#b98458' }} />{tr('screen')}</span>
        <span><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="#242b29" strokeWidth="1.4" /></svg>{tr('best USI for cost (Pareto)')}</span>
        <span><i className="dot ring" />{tr('selected')}</span>
      </figcaption>
    </figure>
  );
}
