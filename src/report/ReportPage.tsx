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
import { useT } from '../i18n';
import LangToggle from '../components/LangToggle';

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
  const t = useT();

  return (
    <div className="report">
      <div className="report-bar noprint">
        <Link to="/studio" className="btn sm ghost">{t('← Studio')}</Link>
        <span className="eyebrow">{t(ready ? 'Assessment ready' : 'Computing…')}</span>
        <div className="spacer" />
        <LangToggle />
        <button className="btn sm ghost" onClick={() => download(`thil-scenario-${sc.analysis.date}.json`, scenarioToJSON(sc, r ?? undefined), 'application/json')}>JSON</button>
        <button className="btn sm ghost" disabled={!r} onClick={() => r && download(`thil-results-${sc.analysis.date}.csv`, resultsToCSV(sc, r), 'text/csv')}>CSV</button>
        <button className="btn sm primary" onClick={() => window.print()} data-testid="print">{t('Print / save as PDF')}</button>
      </div>

      <article className="sheet" data-testid="report">
        <header className="r-head">
          <div className="r-brand">
            <span className="serif big">THIL</span>
            <span className="ar">ظل</span>
          </div>
          <div>
            <span className="eyebrow">{t('Preliminary shade intervention assessment')}</span>
            <h1 className="serif">{t.l(proposal ? proposal.name : baseline.name)}</h1>
            <p className="r-meta num">{t('Generated {d} (UAE) · THIL prototype v1.0', { d: now.toLocaleString('en-GB', { timeZone: 'Asia/Dubai' }) })}</p>
          </div>
        </header>

        <aside className="r-disclaimer">
          <b>{t('Read this first.')}</b> {t('This is a computational, preliminary design comparison for a representative hypothetical courtyard — not a survey of any named school, not a construction quotation, and not a thermal-comfort, structural, wind-load or code-compliance assessment. Costs are editable illustrative planning assumptions.')}
        </aside>

        <section>
          <h2>{t('1 · Location and analysis settings')}</h2>
          <dl className="r-dl num">
            <div><dt>{t('Location')}</dt><dd>{t(sc.location.label)} — {sc.location.latitude.toFixed(4)}°N, {sc.location.longitude.toFixed(4)}°E, UTC+{sc.location.utcOffsetHours}</dd></div>
            <div><dt>{t('Analysis date')}</dt><dd>{sc.analysis.date}</dd></div>
            <div><dt>{t('Analysis period')}</dt><dd>{t('{a}–{b} local, {s}-minute steps (daylight samples only)', { a: fmtMinutes(sc.analysis.startMin), b: fmtMinutes(sc.analysis.endMin), s: sc.analysis.stepMin })}</dd></div>
            <div><dt>{t('Sampling resolution')}</dt><dd>{t('{c} m ground grid', { c: sc.analysis.cell })} · {r ? t('{a} m² study area', { a: r.studyArea.toFixed(0) }) : ''}</dd></div>
            <div><dt>{t('Sun at start')}</dt><dd>{t('alt')} {sunAt(sc.analysis.startMin).altitudeDeg.toFixed(1)}°, {t('az')} {sunAt(sc.analysis.startMin).azimuthDeg.toFixed(1)}°</dd></div>
            <div><dt>{t('Solar noon')}</dt><dd>{fmtMinutes(noon)} — {t('alt')} {sunAt(noon).altitudeDeg.toFixed(1)}°</dd></div>
            <div><dt>{t('Sun at end')}</dt><dd>{t('alt')} {sunAt(sc.analysis.endMin).altitudeDeg.toFixed(1)}°, {t('az')} {sunAt(sc.analysis.endMin).azimuthDeg.toFixed(1)}°</dd></div>
          </dl>
        </section>

        <section>
          <h2>{t('2 · Baseline configuration')}</h2>
          <p>{t('{site}: {w} m × {d} m study area enclosed by {b}.', { site: t.l(baseline.site.name), w: baseline.site.maxX - baseline.site.minX, d: baseline.site.maxZ - baseline.site.minZ, b: baseline.site.buildings.map((b) => `${t.lang === 'ar' ? t(b.label) : b.label.toLowerCase()} (${b.height} m)`).join(t(', ')) })}</p>
          <StructTable sc={baseline} empty={t('No shading structures in the baseline.')} />
        </section>

        <section>
          <h2>{t('3 · Proposed intervention')}</h2>
          {proposal ? <StructTable sc={proposal} onlyNew empty={t('The proposal adds no new structures.')} /> : <p>{t('No proposal has been created yet — results below describe the baseline only.')}</p>}
        </section>

        <section>
          <h2>{t('4 · Activity priorities (illustrative, user-defined)')}</h2>
          <table className="r-table">
            <thead><tr><th>{t('Zone')}</th><th>{t('Area')}</th><th>{t('Weight w')}</th><th>{t('Use windows')}</th></tr></thead>
            <tbody>
              {sc.zones.map((z) => (
                <tr key={z.id}>
                  <td>{t.l(z.name)}</td>
                  <td className="num">{((z.maxX - z.minX) * (z.maxZ - z.minZ)).toFixed(0)} m²</td>
                  <td className="num">{z.priority}</td>
                  <td className="num" dir="ltr">{z.schedule.length ? z.schedule.map((w) => `${fmtMinutes(w.start)}–${fmtMinutes(w.end)}`).join(', ') : t('none')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2>{t('5 · Results')}</h2>
          {base ? <ResultsTable rb={base} rp={prop} /> : <p className="muted">{t('Computing…')}</p>}
          {base && (
            <div className="r-maps">
              <ShadeMap scenario={baseline} values={base.cellShade} grid={base.grid} width={330} label={t('Baseline · share of period shaded')} />
              {prop && proposal && <ShadeMap scenario={proposal} values={prop.cellShade} grid={prop.grid} width={330} label={t('Proposal · share of period shaded')} />}
            </div>
          )}
          {cmp.seasonal.length > 0 && (
            <p className="num small">
              {t('Seasonal USI (baseline → proposal):')} {cmp.seasonal.map((s) => `${t(s.label)} \u2066${s.base?.toFixed(1) ?? t('n/a')} → ${s.prop?.toFixed(1) ?? '—'}\u2069`).join(' · ')}
            </p>
          )}
        </section>

        <section>
          <h2>{t('6 · Estimated cost (preliminary)')}</h2>
          <dl className="r-dl num">
            <div><dt>{t('Physical intervention (this proposal)')}</dt><dd>{fmtAED(proposal ? interventionCost(proposal.structures, proposal.cost) : 0)} — {t('budget')} {fmtAED(sc.budget)}</dd></div>
            <div><dt>{t('Rates (illustrative)')}</dt><dd>{t('canopy {c} · pergola {p} · screen {s} AED/m²; fixed {f}/structure; {pp}/post; +{h}% per m above 3 m', { c: sc.cost.ratePerM2.canopy, p: sc.cost.ratePerM2.pergola, s: sc.cost.ratePerM2.screen, f: fmtAED(sc.cost.fixedPerStructure), pp: fmtAED(sc.cost.perPost), h: (sc.cost.heightFactorPerM * 100).toFixed(0) })}</dd></div>
            <div><dt>{t('Software prototype')}</dt><dd>{t('Built by the student team with free and open-source tools; hosting on a free static tier — no licence cost assumed.')}</dd></div>
            <div><dt>{t('Pilot')}</dt><dd>{t('A pilot needs a measured site survey, a qualified engineer and a contractor quotation before any figure here is used for procurement.')}</dd></div>
          </dl>
        </section>

        {opt && (
          <section>
            <h2>{t('7 · Optimisation record')}</h2>
            <p>
              {t('Deterministic bounded greedy grid search over {types}', { types: opt.config.types.map((x) => t(x)).join(t(', ')) })}{opt.pairSearch ? t(opt.pairSearch.improvedOnGreedy ? ', followed by an exact check of {n} two-structure pairs (a better pair was found and used)' : ', followed by an exact check of {n} two-structure pairs (greedy result confirmed)', { n: opt.pairSearch.pairsEvaluated.toLocaleString('en-US') }) : ''}{t('; placement boundary x {x0}…{x1} m, z {z0}…{z1} m; ≤ {m} new structures; budget {b}; objective zones: {z}.', { x0: opt.config.bounds.minX, x1: opt.config.bounds.maxX, z0: opt.config.bounds.minZ, z1: opt.config.bounds.maxZ, m: opt.config.maxStructures, b: fmtAED(opt.config.budget), z: opt.config.zoneIds.map((id) => t.l(sc.zones.find((zz) => zz.id === id)?.name ?? id)).join(t(', ')) })}
            </p>
            <p className="num">
              {t('{g} candidates generated · {e} feasible and evaluated · rejected: {r}. USI {a} → {b} (re-verified {v}). Not a guaranteed global optimum.', { g: opt.generated.toLocaleString('en-US'), e: opt.evaluated.toLocaleString('en-US'), r: Object.entries(opt.rejected).filter(([, n]) => n).map(([k, n]) => `${t(k.replace(/-/g, ' '))} ${n.toLocaleString('en-US')}`).join(t(', ')), a: opt.baselineUsi?.toFixed(2) ?? '—', b: opt.proposedUsi?.toFixed(2) ?? '—', v: opt.verifiedUsi?.toFixed(2) ?? '—' })}
            </p>
          </section>
        )}

        <section>
          <h2>{opt ? 8 : 7} · {t('Method, limitations and references')}</h2>
          <p>
            {t('Solar position: NOAA Global Monitoring Laboratory solar equations (validated against the NREL SPA reference example to 0.003° and against SunCalc to ≤0.03°). Shade: exact ray–geometry intersection from the centre of each ground cell toward the sun, for opaque buildings, horizontal roofs and vertical panels; overlapping shadows counted once. USI = 100 × Σ(A·w·s·Δt) / Σ(A·w·Δt) over daylight samples.')}
          </p>
          <p>
            {t('Not modelled: air or surface temperature, mean radiant temperature, UTCI or thermal comfort, diffuse and reflected radiation, wind, structural adequacy, permeable fabrics (all roofs treated as opaque), posts and fins, vegetation shade, building-code compliance, actual occupancy. Results apply to the representative geometry only.')}
          </p>
          <p className="small" dir="ltr">
            References: NOAA GML Solar Calculation Details (gml.noaa.gov/grad/solcalc/calcdetails.html); Reda &amp; Andreas, Solar Position Algorithm, NREL (midcdmz.nlr.gov/spa); SunCalc (github.com/mourner/suncalc); Ladybug Tools direct sun hours &amp; shade benefit documentation (docs.ladybug.tools); Abu Dhabi DMT Urban Spaces (pages.dmt.gov.ae/en/urban-space).
          </p>
        </section>
        <footer className="r-foot num">{t('THIL | ظل · Every shadow has a purpose · Tatweer Hackathon 2026 — Al Dhafra Students Track')} · {TEAM.map((m) => t(m.name)).join(t(', '))} · {t(SCHOOL)} · {t('prototype output')}</footer>
      </article>
    </div>
  );
}

function StructTable({ sc, onlyNew, empty }: { sc: Scenario; onlyNew?: boolean; empty: string }) {
  const list = onlyNew ? sc.structures.filter((s) => !s.existing) : sc.structures;
  const t = useT();
  if (!list.length) return <p>{empty}</p>;
  return (
    <table className="r-table">
      <thead><tr><th>{t('Structure')}</th><th>{t('Type')}</th><th>{t('Size')}</th><th>{t('Height')}</th><th>{t('Rotation')}</th><th>{t('Centre (x, z)')}</th><th>{t('Est. cost')}</th></tr></thead>
      <tbody>
        {list.map((s) => (
          <tr key={s.id}>
            <td>{s.label ? t.l(s.label) : s.id}{s.existing ? ` (${t('existing')})` : ''}</td>
            <td>{t(s.type)}</td>
            <td className="num">{s.type === 'screen' ? t('{w} m long', { w: s.width }) : `${s.width} × ${s.length} m (${(s.width * s.length).toFixed(0)} m²)`}</td>
            <td className="num" dir="ltr">{s.type === 'screen' ? `${s.base ?? 0}–${s.height} m` : `${s.height} m`}</td>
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
  const t = useT();
  const f = (v: number | null) => (v === null ? t('n/a') : v.toFixed(1));
  return (
    <table className="r-table">
      <thead><tr><th>{t('Metric')}</th><th>{t('Baseline')}</th><th>{t('Proposal')}</th></tr></thead>
      <tbody>
        <tr><td><b>{t('Useful Shade Index (USI)')}</b></td><td className="num">{f(rb.overall.usi)}</td><td className="num"><b>{rp ? f(rp.overall.usi) : '—'}</b></td></tr>
        <tr><td>{t('Overall shade coverage (unweighted)')}</td><td className="num">{(rb.overall.coverage * 100).toFixed(1)}%</td><td className="num">{rp ? `${(rp.overall.coverage * 100).toFixed(1)}%` : '—'}</td></tr>
        <tr><td>{t('Average shaded area')}</td><td className="num">{rb.overall.shadedAreaAvg.toFixed(0)} m²</td><td className="num">{rp ? `${rp.overall.shadedAreaAvg.toFixed(0)} m²` : '—'}</td></tr>
        <tr><td>{t('Direct sun on study area')}</td><td className="num">{rb.overall.exposureM2h.toFixed(0)} m²·h</td><td className="num">{rp ? `${rp.overall.exposureM2h.toFixed(0)} m²·h` : '—'}</td></tr>
        {rb.zones.map((z, i) => (
          <tr key={z.id}>
            <td>{t('Zone USI — {z} (w {w}) · mean direct sun {h} h', { z: t.l(z.name), w: z.priority, h: z.directSunHours.toFixed(2) })}</td>
            <td className="num">{f(z.usi)}</td>
            <td className="num">{rp ? `${f(rp.zones[i].usi)} · ${rp.zones[i].directSunHours.toFixed(2)} h` : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
