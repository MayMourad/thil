import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../state/store';
import { useComparison } from './useComparison';
import ShadeMap from '../components/ShadeMap';
import { C_BASE, C_PROP, LineChart, PairedBars, Scatter } from '../charts/Charts';
import { fmtAED, interventionCost } from '../engine/cost';
import { fmtMinutes } from '../engine/solar';
import type { AnalysisResult } from '../engine/analysis';
import type { Scenario } from '../engine/types';

export default function ResultsPage() {
  const [pid, setPid] = useState<string | null>(null);
  const cmp = useComparison(pid);
  const opt = useStore((s) => s.opt.result);
  const saved = useStore((s) => s.saved);
  const del = useStore((s) => s.deleteSaved);
  const load = useStore((s) => s.loadScenario);
  const nav = useNavigate();
  const { base, prop, baseline, chosen } = cmp;

  return (
    <div className="page results">
      <header className="phead">
        <div>
          <span className="eyebrow">Scenario comparison</span>
          <h1 className="serif">Before the shade, and after.</h1>
          <p className="lede">Every figure below is recomputed by the THIL engine for the scenarios listed — nothing on this page is drawn by hand.</p>
        </div>
        <div className="pickers">
          <label className="field">
            <span className="lab">Baseline</span>
            <input type="text" readOnly value={baseline.name} />
          </label>
          <label className="field">
            <span className="lab">Proposal</span>
            <select value={chosen?.id ?? ''} onChange={(e) => setPid(e.target.value)} disabled={!cmp.options.length}>
              {cmp.options.length === 0 && <option value="">No proposal yet</option>}
              {cmp.options.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {!chosen && (
        <section className="empty">
          <p>There is no proposal to compare yet. Add a structure in the studio or run the optimiser, then come back.</p>
          <Link to="/studio" className="btn primary">Open the studio <span className="arrow">→</span></Link>
        </section>
      )}

      {base && (
        <>
          <MetricStrip baseline={baseline} proposal={chosen?.scenario ?? null} rb={base} rp={prop} />
          <section className="pgrid two">
            <div className="block">
              <h2 className="h2">Plan-view shade over the analysis period</h2>
              <p className="note">Colour = share of daylight time in {fmtMinutes(base.settings.startMin)}–{fmtMinutes(base.settings.endMin)} each {base.cell} m cell is shaded. Drag the divider.</p>
              {prop && chosen ? <BeforeAfter baseline={baseline} proposal={chosen.scenario} rb={base} rp={prop} /> : <ShadeMap scenario={baseline} values={base.cellShade} grid={base.grid} />}
            </div>
            <div className="block">
              <h2 className="h2">Through the school day</h2>
              <p className="note">Useful shade = activity-weighted shaded share of zones in use at that moment (blank when nobody is scheduled outside). Thin lines = unweighted coverage of all ground.</p>
              <LineChart
                title="Useful shade and overall coverage by time"
                xDomain={[base.settings.startMin, base.settings.endMin]}
                xTicks={hourTicks(base.settings.startMin, base.settings.endMin)}
                xFormat={fmtMinutes}
                bands={zoneBands(baseline)}
                series={[
                  { name: 'Baseline · useful', color: C_BASE, dash: '5 4', points: base.samples.map((s) => [s.t, s.useful === null ? null : s.useful * 100]) },
                  ...(prop ? [{ name: 'Proposal · useful', color: C_PROP, points: prop.samples.map((s) => [s.t, s.useful === null ? null : s.useful * 100] as [number, number | null]) }] : []),
                  { name: 'Baseline · coverage', color: C_BASE, width: 1, dash: '1 3', points: base.samples.map((s) => [s.t, s.coverage * 100]) },
                  ...(prop ? [{ name: 'Proposal · coverage', color: C_PROP, width: 1, dash: '1 3', points: prop.samples.map((s) => [s.t, s.coverage * 100] as [number, number | null]) }] : []),
                ]}
              />
            </div>
          </section>

          <section className="pgrid two">
            <div className="block">
              <h2 className="h2">Useful Shade Index by zone</h2>
              <p className="note">Zone USI = shaded share of the zone while it is in use, weighted by time. Decorative planting carries weight 0, so its shade is not "useful".</p>
              <PairedBars
                title="Zone USI, baseline versus proposal"
                rows={base.zones.map((z, i) => ({ label: z.name, note: `w ${z.priority}`, a: z.usi, b: prop?.zones[i]?.usi ?? null }))}
              />
            </div>
            <div className="block">
              <h2 className="h2">Across the seasons</h2>
              <p className="note">Same geometry and schedules, re-analysed on five reference dates. {cmp.status !== 'done' && <span className="pulse">computing…</span>}</p>
              <PairedBars title="USI on seasonal reference dates" rows={cmp.seasonal.map((s) => ({ label: s.label, note: s.date, a: s.base, b: s.prop }))} />
            </div>
          </section>

          {opt && (
            <section className="block">
              <h2 className="h2">The candidate search</h2>
              <p className="note">
                Each dot is one feasible first-structure candidate the optimiser scored with the same ray-casting engine ({opt.evaluated.toLocaleString()} evaluated of {opt.generated.toLocaleString()} generated; plot thinned to {opt.scatter.length.toLocaleString()} dots for display).
              </p>
              <Scatter
                title="Candidate performance versus cost"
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
        <h2 className="h2">Saved scenarios</h2>
        {saved.length === 0 ? (
          <p className="note">Nothing saved yet. Use “Save for comparison” after applying an optimised design in the studio.</p>
        ) : (
          <table className="savedt">
            <thead><tr><th>Name</th><th>Type</th><th>Structures</th><th>Est. cost</th><th>Saved</th><th /></tr></thead>
            <tbody>
              {saved.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.kind}</td>
                  <td className="num">{s.scenario.structures.length}</td>
                  <td className="num">{fmtAED(interventionCost(s.scenario.structures, s.scenario.cost))}</td>
                  <td className="num">{new Date(s.savedAt).toLocaleString()}</td>
                  <td className="act">
                    <button className="linkbtn" onClick={() => { load(s.scenario); nav('/studio'); }}>Load in studio</button>
                    <button className="linkbtn" onClick={() => del(s.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row-actions">
          <Link to="/report" className="btn primary">Open preliminary assessment <span className="arrow">→</span></Link>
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
      <div className="mrow head"><span /><span className="eyebrow">Baseline</span><span className="eyebrow">Proposal</span><span className="eyebrow">Change</span></div>
      {rows.map(([k, a, b, d]) => (
        <div className="mrow" key={k}>
          <span>{k}</span>
          <span className="num">{a}</span>
          <span className="num strong">{b}</span>
          <span className="num muted">{d ?? ''}</span>
        </div>
      ))}
    </section>
  );
}

function BeforeAfter({ baseline, proposal, rb, rp }: { baseline: Scenario; proposal: Scenario; rb: AnalysisResult; rp: AnalysisResult }) {
  const [split, setSplit] = useState(50);
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.min(640, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="beforeafter" ref={wrap}>
      <div className="ba-stack" style={{ width: w }}>
        <ShadeMap scenario={proposal} values={rp.cellShade} grid={rp.grid} width={w} />
        <div className="ba-top" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          <ShadeMap scenario={baseline} values={rb.cellShade} grid={rb.grid} width={w} />
        </div>
        <div className="ba-line" style={{ left: `${split}%` }}><span>baseline ◂ ▸ proposal</span></div>
        <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Before and after divider" />
      </div>
      <div className="ba-scale">
        <span className="num">0% shaded</span>
        <i />
        <span className="num">100% of period shaded</span>
      </div>
    </div>
  );
}
