import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import { useComparison } from '../results/useComparison';
import ShadeMap from '../components/ShadeMap';
import { fmtAED, interventionCost, structureCost } from '../engine/cost';
import { fmtMinutes, solarNoonMinutes, solarPosition } from '../engine/solar';
import { download, resultsToCSV, scenarioToJSON } from '../engine/serialize';
import type { AnalysisResult } from '../engine/analysis';
import { TEAM, SCHOOL } from '../content/team';
import type { Scenario } from '../engine/types';

export default function ReportPage() {
  const cmp = useComparison(null);
  const opt = useStore((s) => s.opt.result);
  const { baseline, chosen, base, prop } = cmp;
  const proposal = chosen?.scenario ?? null;
  const sc = proposal ?? baseline;
  const r = prop ?? base;
  const now = new Date();
  const noon = solarNoonMinutes(sc.location, sc.analysis.date);
  const sunAt = (m: number) => solarPosition(sc.location, sc.analysis.date, m);
  const ready = !!base && (!proposal || !!prop);

  return (
    <div className="report">
      <div className="report-bar noprint">
        <Link to="/studio" className="btn sm ghost">← Studio</Link>
        <span className="eyebrow">{ready ? 'Assessment ready' : 'Computing…'}</span>
        <div className="spacer" />
        <button className="btn sm ghost" onClick={() => download(`thil-scenario-${sc.analysis.date}.json`, scenarioToJSON(sc, r ?? undefined), 'application/json')}>JSON</button>
        <button className="btn sm ghost" disabled={!r} onClick={() => r && download(`thil-results-${sc.analysis.date}.csv`, resultsToCSV(sc, r), 'text/csv')}>CSV</button>
        <button className="btn sm primary" onClick={() => window.print()} data-testid="print">Print / save as PDF</button>
      </div>

      <article className="sheet" data-testid="report">
        <header className="r-head">
          <div className="r-brand">
            <span className="serif big">THIL</span>
            <span className="ar">ظل</span>
          </div>
          <div>
            <span className="eyebrow">Preliminary shade intervention assessment</span>
            <h1 className="serif">{proposal ? proposal.name : baseline.name}</h1>
            <p className="r-meta num">Generated {now.toLocaleString('en-GB', { timeZone: 'Asia/Dubai' })} (UAE) · THIL prototype v1.0</p>
          </div>
        </header>

        <aside className="r-disclaimer">
          <b>Read this first.</b> This is a computational, preliminary design comparison for a <b>representative hypothetical courtyard</b> — not a survey of any named school, not a construction quotation, and not a thermal-comfort, structural, wind-load or code-compliance assessment. Costs are editable illustrative planning assumptions.
        </aside>

        <section>
          <h2>1 · Location and analysis settings</h2>
          <dl className="r-dl num">
            <div><dt>Location</dt><dd>{sc.location.label} — {sc.location.latitude.toFixed(4)}°N, {sc.location.longitude.toFixed(4)}°E, UTC+{sc.location.utcOffsetHours}</dd></div>
            <div><dt>Analysis date</dt><dd>{sc.analysis.date}</dd></div>
            <div><dt>Analysis period</dt><dd>{fmtMinutes(sc.analysis.startMin)}–{fmtMinutes(sc.analysis.endMin)} local, {sc.analysis.stepMin}-minute steps (daylight samples only)</dd></div>
            <div><dt>Sampling resolution</dt><dd>{sc.analysis.cell} m ground grid · {r ? `${r.studyArea.toFixed(0)} m² study area` : ''}</dd></div>
            <div><dt>Sun at start</dt><dd>alt {sunAt(sc.analysis.startMin).altitudeDeg.toFixed(1)}°, az {sunAt(sc.analysis.startMin).azimuthDeg.toFixed(1)}°</dd></div>
            <div><dt>Solar noon</dt><dd>{fmtMinutes(noon)} — alt {sunAt(noon).altitudeDeg.toFixed(1)}°</dd></div>
            <div><dt>Sun at end</dt><dd>alt {sunAt(sc.analysis.endMin).altitudeDeg.toFixed(1)}°, az {sunAt(sc.analysis.endMin).azimuthDeg.toFixed(1)}°</dd></div>
          </dl>
        </section>

        <section>
          <h2>2 · Baseline configuration</h2>
          <p>{baseline.site.name}: {baseline.site.maxX - baseline.site.minX} m × {baseline.site.maxZ - baseline.site.minZ} m study area enclosed by {baseline.site.buildings.map((b) => `${b.label.toLowerCase()} (${b.height} m)`).join(', ')}.</p>
          <StructTable sc={baseline} empty="No shading structures in the baseline." />
        </section>

        <section>
          <h2>3 · Proposed intervention</h2>
          {proposal ? <StructTable sc={proposal} onlyNew empty="The proposal adds no new structures." /> : <p>No proposal has been created yet — results below describe the baseline only.</p>}
        </section>

        <section>
          <h2>4 · Activity priorities (illustrative, user-defined)</h2>
          <table className="r-table">
            <thead><tr><th>Zone</th><th>Area</th><th>Weight w</th><th>Use windows</th></tr></thead>
            <tbody>
              {sc.zones.map((z) => (
                <tr key={z.id}>
                  <td>{z.name}</td>
                  <td className="num">{((z.maxX - z.minX) * (z.maxZ - z.minZ)).toFixed(0)} m²</td>
                  <td className="num">{z.priority}</td>
                  <td className="num">{z.schedule.length ? z.schedule.map((w) => `${fmtMinutes(w.start)}–${fmtMinutes(w.end)}`).join(', ') : 'none'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2>5 · Results</h2>
          {base ? <ResultsTable rb={base} rp={prop} /> : <p className="muted">Computing…</p>}
          {base && (
            <div className="r-maps">
              <ShadeMap scenario={baseline} values={base.cellShade} grid={base.grid} width={330} label="Baseline · share of period shaded" />
              {prop && proposal && <ShadeMap scenario={proposal} values={prop.cellShade} grid={prop.grid} width={330} label="Proposal · share of period shaded" />}
            </div>
          )}
          {cmp.seasonal.length > 0 && (
            <p className="num small">
              Seasonal USI (baseline → proposal): {cmp.seasonal.map((s) => `${s.label} ${s.base?.toFixed(1) ?? 'n/a'} → ${s.prop?.toFixed(1) ?? '—'}`).join(' · ')}
            </p>
          )}
        </section>

        <section>
          <h2>6 · Estimated cost (preliminary)</h2>
          <dl className="r-dl num">
            <div><dt>Physical intervention (this proposal)</dt><dd>{fmtAED(proposal ? interventionCost(proposal.structures, proposal.cost) : 0)} — budget {fmtAED(sc.budget)}</dd></div>
            <div><dt>Rates (illustrative)</dt><dd>canopy {sc.cost.ratePerM2.canopy} · pergola {sc.cost.ratePerM2.pergola} · screen {sc.cost.ratePerM2.screen} AED/m²; fixed {fmtAED(sc.cost.fixedPerStructure)}/structure; {fmtAED(sc.cost.perPost)}/post; +{(sc.cost.heightFactorPerM * 100).toFixed(0)}% per m above 3 m</dd></div>
            <div><dt>Software prototype</dt><dd>Built by the student team with free and open-source tools; hosting on a free static tier — no licence cost assumed.</dd></div>
            <div><dt>Pilot</dt><dd>A pilot needs a measured site survey, a qualified engineer and a contractor quotation before any figure here is used for procurement.</dd></div>
          </dl>
        </section>

        {opt && (
          <section>
            <h2>7 · Optimisation record</h2>
            <p>
              Deterministic bounded greedy grid search over {opt.config.types.join(', ')}{opt.pairSearch ? `, followed by an exact check of ${opt.pairSearch.pairsEvaluated.toLocaleString()} two-structure pairs (${opt.pairSearch.improvedOnGreedy ? 'a better pair was found and used' : 'greedy result confirmed'})` : ''}; placement boundary x {opt.config.bounds.minX}…{opt.config.bounds.maxX} m, z {opt.config.bounds.minZ}…{opt.config.bounds.maxZ} m; ≤ {opt.config.maxStructures} new structures; budget {fmtAED(opt.config.budget)}; objective zones: {opt.config.zoneIds.join(', ')}.
            </p>
            <p className="num">
              {opt.generated.toLocaleString()} candidates generated · {opt.evaluated.toLocaleString()} feasible and evaluated · rejected: {Object.entries(opt.rejected).filter(([, n]) => n).map(([k, n]) => `${k.replace(/-/g, ' ')} ${n.toLocaleString()}`).join(', ')}. USI {opt.baselineUsi?.toFixed(2)} → {opt.proposedUsi?.toFixed(2)} (re-verified {opt.verifiedUsi?.toFixed(2)}). Not a guaranteed global optimum.
            </p>
          </section>
        )}

        <section>
          <h2>{opt ? 8 : 7} · Method, limitations and references</h2>
          <p>
            Solar position: NOAA Global Monitoring Laboratory solar equations (validated against the NREL SPA reference example to 0.003° and against SunCalc to ≤0.03°). Shade: exact ray–geometry intersection from the centre of each ground cell toward the sun, for opaque buildings, horizontal roofs and vertical panels; overlapping shadows counted once. USI = 100 × Σ(A·w·s·Δt) / Σ(A·w·Δt) over daylight samples.
          </p>
          <p>
            Not modelled: air or surface temperature, mean radiant temperature, UTCI or thermal comfort, diffuse and reflected radiation, wind, structural adequacy, permeable fabrics (all roofs treated as opaque), posts and fins, vegetation shade, building-code compliance, actual occupancy. Results apply to the representative geometry only.
          </p>
          <p className="small">
            References: NOAA GML Solar Calculation Details (gml.noaa.gov/grad/solcalc/calcdetails.html); Reda &amp; Andreas, Solar Position Algorithm, NREL (midcdmz.nlr.gov/spa); SunCalc (github.com/mourner/suncalc); Ladybug Tools direct sun hours &amp; shade benefit documentation (docs.ladybug.tools); Abu Dhabi DMT Urban Spaces (pages.dmt.gov.ae/en/urban-space).
          </p>
        </section>
        <footer className="r-foot num">THIL | ظل · Every shadow has a purpose · Tatweer Hackathon 2026 — Al Dhafra Students Track · {TEAM.map((m) => m.name).join(', ')} · {SCHOOL} · prototype output</footer>
      </article>
    </div>
  );
}

function StructTable({ sc, onlyNew, empty }: { sc: Scenario; onlyNew?: boolean; empty: string }) {
  const list = onlyNew ? sc.structures.filter((s) => !s.existing) : sc.structures;
  if (!list.length) return <p>{empty}</p>;
  return (
    <table className="r-table">
      <thead><tr><th>Structure</th><th>Type</th><th>Size</th><th>Height</th><th>Rotation</th><th>Centre (x, z)</th><th>Est. cost</th></tr></thead>
      <tbody>
        {list.map((s) => (
          <tr key={s.id}>
            <td>{s.label ?? s.id}{s.existing ? ' (existing)' : ''}</td>
            <td>{s.type}</td>
            <td className="num">{s.type === 'screen' ? `${s.width} m long` : `${s.width} × ${s.length} m (${(s.width * s.length).toFixed(0)} m²)`}</td>
            <td className="num">{s.type === 'screen' ? `${s.base ?? 0}–${s.height} m` : `${s.height} m`}</td>
            <td className="num">{s.rotationDeg}°</td>
            <td className="num">({s.cx}, {s.cz}) m</td>
            <td className="num">{s.existing ? '—' : fmtAED(structureCost(s, sc.cost).total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultsTable({ rb, rp }: { rb: AnalysisResult; rp: AnalysisResult | null }) {
  const f = (v: number | null) => (v === null ? 'n/a' : v.toFixed(1));
  return (
    <table className="r-table">
      <thead><tr><th>Metric</th><th>Baseline</th><th>Proposal</th></tr></thead>
      <tbody>
        <tr><td><b>Useful Shade Index (USI)</b></td><td className="num">{f(rb.overall.usi)}</td><td className="num"><b>{rp ? f(rp.overall.usi) : '—'}</b></td></tr>
        <tr><td>Overall shade coverage (unweighted)</td><td className="num">{(rb.overall.coverage * 100).toFixed(1)}%</td><td className="num">{rp ? `${(rp.overall.coverage * 100).toFixed(1)}%` : '—'}</td></tr>
        <tr><td>Average shaded area</td><td className="num">{rb.overall.shadedAreaAvg.toFixed(0)} m²</td><td className="num">{rp ? `${rp.overall.shadedAreaAvg.toFixed(0)} m²` : '—'}</td></tr>
        <tr><td>Direct sun on study area</td><td className="num">{rb.overall.exposureM2h.toFixed(0)} m²·h</td><td className="num">{rp ? `${rp.overall.exposureM2h.toFixed(0)} m²·h` : '—'}</td></tr>
        {rb.zones.map((z, i) => (
          <tr key={z.id}>
            <td>Zone USI — {z.name} (w {z.priority}) · mean direct sun {z.directSunHours.toFixed(2)} h</td>
            <td className="num">{f(z.usi)}</td>
            <td className="num">{rp ? `${f(rp.zones[i].usi)} · ${rp.zones[i].directSunHours.toFixed(2)} h` : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
