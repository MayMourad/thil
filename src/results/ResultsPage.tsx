import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { hasWebGL } from '../components/webgl';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../state/store';
import { useComparison } from './useComparison';
import ShadeMap from '../components/ShadeMap';
import { C_BASE, C_PROP, LineChart, PairedBars, Scatter } from '../charts/Charts';
import { fmtAED, interventionCost } from '../engine/cost';
import { fmtMinutes, solarPosition } from '../engine/solar';
import type { AnalysisResult } from '../engine/analysis';
import type { Scenario } from '../engine/types';
import { useT } from '../i18n';

export default function ResultsPage() {
  const [pid, setPid] = useState<string | null>(null);
  const cmp = useComparison(pid);
  const opt = useStore((s) => s.opt.result);
  const saved = useStore((s) => s.saved);
  const del = useStore((s) => s.deleteSaved);
  const load = useStore((s) => s.loadScenario);
  const nav = useNavigate();
  const t = useT();
  const { base, prop, baseline, chosen } = cmp;

  return (
    <div className="page results">
      <header className="phead">
        <div>
          <span className="eyebrow">{t('Scenario comparison')}</span>
          <h1 className="serif">{t('Before the shade, and after.')}</h1>
          <p className="lede">{t('Every figure below is recomputed by the THIL engine for the scenarios listed — nothing on this page is drawn by hand.')}</p>
        </div>
        <div className="pickers">
          <label className="field">
            <span className="lab">{t('Baseline')}</span>
            <input type="text" readOnly value={t.l(baseline.name)} />
          </label>
          <label className="field">
            <span className="lab">{t('Proposal')}</span>
            <select value={chosen?.id ?? ''} onChange={(e) => setPid(e.target.value)} disabled={!cmp.options.length}>
              {cmp.options.length === 0 && <option value="">{t('No proposal yet')}</option>}
              {cmp.options.map((o) => (
                <option key={o.id} value={o.id}>{t.l(o.name)}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {!chosen && (
        <section className="empty">
          <p>{t('There is no proposal to compare yet. Add a structure in the studio or run the optimiser, then come back.')}</p>
          <Link to="/studio" className="btn primary">{t('Open the studio')} <span className="arrow">→</span></Link>
        </section>
      )}

      {base && (
        <>
          {prop && chosen && <Compare3D baseline={baseline} proposal={chosen.scenario} rb={base} rp={prop} />}
          <MetricStrip baseline={baseline} proposal={chosen?.scenario ?? null} rb={base} rp={prop} />
          <section className="pgrid two">
            <div className="block">
              <h2 className="h2">{t('Plan-view shade over the analysis period')}</h2>
              <p className="note">{t('Colour = share of daylight time in {a}–{b} each {c} m cell is shaded. Drag the divider.', { a: fmtMinutes(base.settings.startMin), b: fmtMinutes(base.settings.endMin), c: base.cell })}</p>
              {prop && chosen ? <BeforeAfter baseline={baseline} proposal={chosen.scenario} rb={base} rp={prop} /> : <ShadeMap scenario={baseline} values={base.cellShade} grid={base.grid} />}
            </div>
            <div className="block">
              <h2 className="h2">{t('Through the school day')}</h2>
              <p className="note">{t('Useful shade = activity-weighted shaded share of zones in use at that moment (blank when nobody is scheduled outside). Thin lines = unweighted coverage of all ground.')}</p>
              <LineChart
                title={t('Useful shade and overall coverage by time')}
                xDomain={[base.settings.startMin, base.settings.endMin]}
                xTicks={hourTicks(base.settings.startMin, base.settings.endMin)}
                xFormat={fmtMinutes}
                bands={zoneBands(baseline)}
                series={[
                  { name: t('Baseline · useful'), color: C_BASE, dash: '5 4', points: base.samples.map((s) => [s.t, s.useful === null ? null : s.useful * 100]) },
                  ...(prop ? [{ name: t('Proposal · useful'), color: C_PROP, points: prop.samples.map((s) => [s.t, s.useful === null ? null : s.useful * 100] as [number, number | null]) }] : []),
                  { name: t('Baseline · coverage'), color: C_BASE, width: 1, dash: '1 3', points: base.samples.map((s) => [s.t, s.coverage * 100]) },
                  ...(prop ? [{ name: t('Proposal · coverage'), color: C_PROP, width: 1, dash: '1 3', points: prop.samples.map((s) => [s.t, s.coverage * 100] as [number, number | null]) }] : []),
                ]}
              />
            </div>
          </section>

          <section className="pgrid two">
            <div className="block">
              <h2 className="h2">{t('Useful Shade Index by zone')}</h2>
              <p className="note">{t('Zone USI = shaded share of the zone while it is in use, weighted by time. Decorative planting carries weight 0, so its shade is not "useful".')}</p>
              <PairedBars
                title={t('Zone USI, baseline versus proposal')}
                aLabel={t('Baseline')}
                bLabel={t('Proposal')}
                rows={base.zones.map((z, i) => ({ label: t.l(z.name), note: `w ${z.priority}`, a: z.usi, b: prop?.zones[i]?.usi ?? null }))}
              />
            </div>
            <div className="block">
              <h2 className="h2">{t('Across the seasons')}</h2>
              <p className="note">{t('Same geometry and schedules, re-analysed on five reference dates.')} {cmp.status !== 'done' && <span className="pulse">{t('computing…')}</span>}</p>
              <PairedBars title={t('USI on seasonal reference dates')} aLabel={t('Baseline')} bLabel={t('Proposal')} rows={cmp.seasonal.map((s) => ({ label: t(s.label), note: s.date, a: s.base, b: s.prop }))} />
            </div>
          </section>

          {opt && (
            <section className="block">
              <h2 className="h2">{t('The candidate search')}</h2>
              <p className="note">
                {t('Each dot is one feasible first-structure candidate the optimiser scored with the same ray-casting engine ({e} evaluated of {g} generated; plot thinned to {d} dots for display).', { e: opt.evaluated.toLocaleString('en-US'), g: opt.generated.toLocaleString('en-US'), d: opt.scatter.length.toLocaleString('en-US') })}
              </p>
              <Scatter
                title={t('Candidate performance versus cost')}
                points={opt.scatter}
                pareto={opt.pareto}
                chosen={opt.rounds[0]?.best ? { cost: opt.rounds[0].bestCost, usi: opt.rounds[0].bestUsi } : null}
                baseline={opt.baselineUsi}
                budget={opt.config.budget}
              />
            </section>
          )}
        </>
      )}

      <section className="block">
        <h2 className="h2">{t('Saved scenarios')}</h2>
        {saved.length === 0 ? (
          <p className="note">{t('Nothing saved yet. Use “Save for comparison” after applying an optimised design in the studio.')}</p>
        ) : (
          <table className="savedt">
            <thead><tr><th>{t('Name')}</th><th>{t('Type')}</th><th>{t('Structures')}</th><th>{t('Est. cost')}</th><th>{t('Saved')}</th><th /></tr></thead>
            <tbody>
              {saved.map((s) => (
                <tr key={s.id}>
                  <td>{t.l(s.name)}</td>
                  <td>{t(s.kind)}</td>
                  <td className="num">{s.scenario.structures.length}</td>
                  <td className="num">{fmtAED(interventionCost(s.scenario.structures, s.scenario.cost))}</td>
                  <td className="num">{new Date(s.savedAt).toLocaleString('en-GB')}</td>
                  <td className="act">
                    <button className="linkbtn" onClick={() => { load(s.scenario); nav('/studio'); }}>{t('Load in studio')}</button>
                    <button className="linkbtn" onClick={() => del(s.id)}>{t('Delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row-actions">
          <Link to="/report" className="btn primary">{t('Open preliminary assessment')} <span className="arrow">→</span></Link>
        </div>
      </section>
    </div>
  );
}

function hourTicks(a: number, b: number) {
  const t: number[] = [];
  for (let m = Math.ceil(a / 60) * 60; m <= b; m += 60) t.push(m);
  return t;
}

function zoneBands(sc: Scenario) {
  const out: { from: number; to: number; color: string }[] = [];
  for (const z of sc.zones) if (z.priority > 0) for (const w of z.schedule) out.push({ from: w.start, to: w.end, color: 'rgba(194,139,67,0.08)' });
  return out;
}

function MetricStrip({ baseline, proposal, rb, rp }: { baseline: Scenario; proposal: Scenario | null; rb: AnalysisResult; rp: AnalysisResult | null }) {
  const costB = interventionCost(baseline.structures, baseline.cost);
  const costP = proposal ? interventionCost(proposal.structures, proposal.cost) : null;
  const dUsi = rb.overall.usi !== null && rp?.overall.usi !== null && rp ? rp.overall.usi! - rb.overall.usi : null;
  const dCost = costP !== null ? costP - costB : null;
  const perPt = dUsi !== null && dCost !== null && dUsi > 0.05 ? dCost / dUsi : null;
  const t = useT();
  const cell = (v: string) => (/\d/.test(v) ? <bdi dir="ltr">{v}</bdi> : t(v));
  const rows: [string, string, string, string?][] = [
    ['Useful Shade Index', rb.overall.usi === null ? 'n/a' : rb.overall.usi.toFixed(1), rp ? (rp.overall.usi === null ? 'n/a' : rp.overall.usi.toFixed(1)) : '—', dUsi !== null ? `${dUsi >= 0 ? '+' : ''}${dUsi.toFixed(1)} pts` : undefined],
    ['Overall shade coverage', `${(rb.overall.coverage * 100).toFixed(1)}%`, rp ? `${(rp.overall.coverage * 100).toFixed(1)}%` : '—', rp ? `${((rp.overall.coverage - rb.overall.coverage) * 100 >= 0 ? '+' : '')}${((rp.overall.coverage - rb.overall.coverage) * 100).toFixed(1)} pts` : undefined],
    ['Average shaded area', `${rb.overall.shadedAreaAvg.toFixed(0)} m²`, rp ? `${rp.overall.shadedAreaAvg.toFixed(0)} m²` : '—', rp ? `${(rp.overall.shadedAreaAvg - rb.overall.shadedAreaAvg >= 0 ? '+' : '')}${(rp.overall.shadedAreaAvg - rb.overall.shadedAreaAvg).toFixed(0)} m²` : undefined],
    ['Direct sun on study area', `${(rb.overall.exposureM2h / 1000).toFixed(2)}k m²·h`, rp ? `${(rp.overall.exposureM2h / 1000).toFixed(2)}k m²·h` : '—', rp ? `${(((rp.overall.exposureM2h - rb.overall.exposureM2h) / rb.overall.exposureM2h) * 100).toFixed(1)}%` : undefined],
    ['Estimated intervention cost', fmtAED(costB), costP !== null ? fmtAED(costP) : '—', dCost !== null ? `+${fmtAED(dCost)}` : undefined],
    ['Cost per USI point', '—', perPt !== null ? fmtAED(perPt) : '—', perPt === null ? 'only shown when USI improves' : 'incremental'],
  ];
  return (
    <section className="mstrip" data-testid="metric-strip">
      <div className="mrow head"><span /><span className="eyebrow">{t('Baseline')}</span><span className="eyebrow">{t('Proposal')}</span><span className="eyebrow">{t('Change')}</span></div>
      {rows.map(([k, a, b, d]) => (
        <div className="mrow" key={k}>
          <span>{t(k)}</span>
          <span className="num">{cell(a)}</span>
          <span className="num strong">{cell(b)}</span>
          <span className="num muted">{d ? (d.endsWith(' pts') ? <><bdi dir="ltr">{d.slice(0, -4)}</bdi> {t('pts')}</> : cell(d)) : ''}</span>
        </div>
      ))}
    </section>
  );
}

const CompareCanvas = lazy(() => import('../three/CompareCanvas'));

/** Rendered before/after with a draggable divider; same camera, sun and time on both sides. */
function Compare3D({ baseline, proposal, rb, rp }: { baseline: Scenario; proposal: Scenario; rb: AnalysisResult; rp: AnalysisResult }) {
  const [split, setSplit] = useState(0.92);
  const [focusX, setFocusX] = useState<number | null>(null);
  const [time, setTime] = useState(() => Math.min(rb.settings.endMin, Math.max(rb.settings.startMin, 13 * 60 + 30)));
  // opening reveal: once the proposal's new structure is located on screen, sweep the divider onto it (once)
  useEffect(() => {
    if (focusX === null) return;
    const target = focusX;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setSplit(target); return; }
    let raf = 0;
    const from = 0.92;
    const t0 = performance.now() + 500;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 1800));
      const e = 1 - Math.pow(1 - k, 4);
      setSplit(from + (target - from) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [focusX]);
  const [overlay, setOverlay] = useState(false);
  const [webgl] = useState(hasWebGL);
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const same = baseline.location.latitude === proposal.location.latitude && baseline.location.longitude === proposal.location.longitude && baseline.analysis.date === proposal.analysis.date;
  if (!webgl) return null;
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setSplit(Math.min(0.97, Math.max(0.03, (clientX - r.left) / r.width)));
  };
  const sun = solarPosition(baseline.location, baseline.analysis.date, time);
  return (
    <section className="block cmp3d" data-testid="compare-3d">
      <div className="cmp3d-head">
        <h2 className="h2">{t('Before and after, rendered')}</h2>
        <p className="note">{t('One camera, one sun: {l}, {d}. Drag the divider; orbit the model; move the time. Rendered shadows come from the same sun vector the engine uses.', { l: t(baseline.location.label), d: baseline.analysis.date })}</p>
      </div>
      {!same && <p className="warn">{t('The two scenes use different locations or dates; the render uses the baseline’s sun for both.')}</p>}
      <div className="cmp3d-stage" ref={box} dir="ltr">
        <Suspense fallback={<div className="stage-loading eyebrow">{t('Loading 3D comparison…')}</div>}>
          <CompareCanvas baseline={baseline} proposal={proposal} rb={rb} rp={rp} time={time} split={split} overlay={overlay} onFocusX={(fx) => setFocusX((v) => (v === null ? fx : v))} />
        </Suspense>
        <span className="cmp3d-tag l">{t('Baseline')} · USI {rb.overall.usi?.toFixed(1) ?? '—'}</span>
        <span className="cmp3d-tag r">{t('Proposal')} · USI {rp.overall.usi?.toFixed(1) ?? '—'}</span>
        <div
          className="cmp3d-divider"
          style={{ left: `${split * 100}%` }}
          role="slider"
          tabIndex={0}
          aria-label={t('Before and after divider')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(split * 100)}
          onPointerDown={(e) => { dragging.current = true; move(e.clientX); (e.target as Element).setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => dragging.current && move(e.clientX)}
          onPointerUp={() => { dragging.current = false; }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplit((v) => Math.max(0.03, v - 0.05));
            if (e.key === 'ArrowRight') setSplit((v) => Math.min(0.97, v + 0.05));
          }}
        >
          <i />
        </div>
      </div>
      <div className="cmp3d-ctl">
        <label className="field inline">
          <span className="lab">{t('Time')} <b className="num">{fmtMinutes(time)}</b> <span className="num muted">{t('alt')} {sun.altitudeDeg.toFixed(1)}°</span></span>
          <input type="range" dir="ltr" min={rb.settings.startMin} max={rb.settings.endMin} step={5} value={time} onChange={(e) => setTime(+e.target.value)} aria-label={t('Time of day for the rendered comparison')} />
        </label>
        <div className="seg" role="group" aria-label={t('Comparison layer')}>
          <button aria-pressed={!overlay} onClick={() => setOverlay(false)}>{t('Rendered shadows')}</button>
          <button aria-pressed={overlay} onClick={() => setOverlay(true)}>{t('Period shade %')}</button>
        </div>
      </div>
    </section>
  );
}

function BeforeAfter({ baseline, proposal, rb, rp }: { baseline: Scenario; proposal: Scenario; rb: AnalysisResult; rp: AnalysisResult }) {
  const [split, setSplit] = useState(50);
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  const t = useT();
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.min(640, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="beforeafter" ref={wrap} dir="ltr">
      <div className="ba-stack" style={{ width: w }}>
        <ShadeMap scenario={proposal} values={rp.cellShade} grid={rp.grid} width={w} />
        <div className="ba-top" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          <ShadeMap scenario={baseline} values={rb.cellShade} grid={rb.grid} width={w} />
        </div>
        <div className="ba-line" style={{ left: `${split}%` }}><span>{t('baseline ◂ ▸ proposal')}</span></div>
        <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label={t('Plan view before and after divider')} />
      </div>
      <div className="ba-scale">
        <span className="num">{t('0% shaded')}</span>
        <i />
        <span className="num">{t('100% of period shaded')}</span>
      </div>
    </div>
  );
}
