import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { defaultScenario } from '../engine/scene';
import { engine } from '../engine/client';
import { defaultOptimizeConfig, type OptimizeResult } from '../engine/optimize';
import { fmtAED } from '../engine/cost';
import { fmtMinutes, solarPosition } from '../engine/solar';
import type { AnalysisResult } from '../engine/analysis';
import { hasWebGL, prefersReducedMotion } from '../components/webgl';
import ShadeMap from '../components/ShadeMap';
import { TEAM, SCHOOL } from '../content/team';
import { stageOf, type StoryState } from './story';
import { useT } from '../i18n';

const HeroScene = lazy(() => import('./HeroScene'));

const STAGES = [
  null,
  { n: '01', k: 'The challenge', h: 'An exposed courtyard.', b: 'A representative Al Dhafra school courtyard at noon in May. Two-storey wings shade their own edges; the spaces where students gather stand in direct sun.' },
  { n: '02', k: 'The observation', h: 'Shade is a moving thing.', b: 'From 06:40 to 17:40 the sun sweeps from east-north-east to west-north-west, nearly overhead at noon. Every shadow you see here is computed from the NOAA solar equations for 23.65°N.' },
  { n: '03', k: 'The intervention', h: 'Place shade with intent.', b: 'Canopies, solid-roof pergolas and screens are parametric objects: position, size, height and rotation are editable, and every edit is re-analysed.' },
  { n: '04', k: 'The intelligence', h: 'Useful, not just shaded.', b: 'Each ground cell is ray-cast toward the sun every five minutes. THIL then weights the result by who is outside, where, and when — the Useful Shade Index.' },
  { n: '05', k: 'The outcome', h: 'Compare before you build.', b: '' },
  { n: '06', k: 'The invitation', h: 'Design better shade.', b: 'Open the studio, change the date, move a canopy, re-weight a zone, or let the optimiser search thousands of feasible designs within your budget.' },
];

export default function LandingPage() {
  const t = useT();
  const sc = useMemo(() => defaultScenario(), []);
  const story = useRef<StoryState>({ p: 0, stage: 0 });
  const track = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);
  const [reduced] = useState(prefersReducedMotion);
  const [webgl] = useState(hasWebGL);
  const [base, setBase] = useState<AnalysisResult | null>(null);
  const [opt, setOpt] = useState<OptimizeResult | null>(null);
  const [prop, setProp] = useState<AnalysisResult | null>(null);

  // live engine run: baseline analysis → optimisation → proposal analysis
  useEffect(() => {
    let alive = true;
    (async () => {
      const b = await engine.analyse(sc);
      if (!alive) return;
      setBase(b);
      const o = await engine.optimize(sc, defaultOptimizeConfig(sc));
      if (!alive) return;
      setOpt(o);
      const p = await engine.analyse({ ...sc, structures: [...sc.structures, ...o.added] });
      if (alive) setProp(p);
    })().catch(() => undefined);
    return () => { alive = false; };
  }, [sc]);

  useEffect(() => {
    const onScroll = () => {
      const el = track.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = Math.max(0, Math.min(1, -r.top / Math.max(1, total)));
      const st = stageOf(p);
      story.current = { p, stage: st };
      setStage((s) => (s === st ? s : st));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);

  const noon = solarPosition(sc.location, sc.analysis.date, 12 * 60);
  const stg = STAGES[stage];
  const demo = () => window.dispatchEvent(new CustomEvent('thil:demo'));

  return (
    <div className="landing">
      <div className="story" ref={track}>
        <div className="sticky">
          <div className="scene">
            {webgl ? (
              <Suspense fallback={<div className="scene-fallback" />}>
                <HeroScene story={story} stage={stage} sc={sc} proposal={opt?.added ?? []} baseResult={base} propResult={prop} reduced={reduced} />
              </Suspense>
            ) : (
              <div className="scene-fallback">{base && <ShadeMap scenario={sc} values={base.cellShade} grid={base.grid} width={560} />}</div>
            )}
            <div className="scene-veil" style={{ opacity: stage === 0 ? 1 : 0.25 }} />
          </div>

          <div className={`hero ${stage === 0 ? 'on' : ''}`} aria-hidden={stage !== 0}>
            <span className="eyebrow">{t('Tatweer Hackathon 2026 · Al Dhafra Students Track · Environment')}</span>
            <h1 className="serif">
              {t('The Architecture')}
              <br />
              <em>{t('of Shade.')}</em>
            </h1>
            <div className="hero-mark">
              <span className="serif">THIL</span>
              <i />
              <span className="ar" lang="ar">ظل</span>
              <span className="tag">{t('Every shadow has a purpose.')}</span>
            </div>
            <p className="hero-lede">
              {t('A browser-based studio for schools, municipalities and community planners to design, simulate and compare outdoor shade — and to put it where, and when, people actually are.')}
            </p>
            <div className="hero-cta">
              <Link to="/studio" className="btn primary">{t('Enter the Studio')} <span className="arrow">→</span></Link>
              <button className="btn ghost" onClick={demo}>{t('Experience the Guided Demo')} <span className="muted">{t('≈ 105 s')}</span></button>
            </div>
          </div>

          <div className="hero-readout num" aria-hidden="true">
            <span>{sc.location.latitude.toFixed(2)}°N {sc.location.longitude.toFixed(2)}°E</span>
            <span>{t('{d} · noon sun {a}°', { d: sc.analysis.date, a: noon.altitudeDeg.toFixed(1) })}</span>
            <span className="muted">{t('hypothetical courtyard · live engine')}</span>
            <span className="scrollcue">{stage === 0 ? t('Scroll — the story ↓') : `${stg?.n} / 06`}</span>
          </div>

          {stage > 0 && stg && (
            <div className="caption" key={stage}>
              <span className="eyebrow">{stg.n} · {t(stg.k)}</span>
              <h2 className="serif">{t(stg.h)}</h2>
              {stage === 5 ? (
                <Outcome base={base} prop={prop} opt={opt} />
              ) : stage === 4 ? (
                <>
                  <p>{t(stg.b)}</p>
                  {base && (
                    <div className="contrast num">
                      <div><b>{(base.overall.coverage * 100).toFixed(1)}%</b><span>{t('baseline ground shaded')}</span></div>
                      <div><b className="em">{base.overall.usi?.toFixed(1)}</b><span>{t('baseline Useful Shade Index')}</span></div>
                    </div>
                  )}
                  <p className="small">{t('The existing canopy shades decorative planting — weight 0 — so its shade adds coverage but no useful shade.')}</p>
                </>
              ) : (
                <p>{t(stg.b)}</p>
              )}
              {stage === 6 && (
                <div className="hero-cta">
                  <Link to="/studio" className="btn primary">{t('Enter the Studio')} <span className="arrow">→</span></Link>
                  <button className="btn ghost" onClick={demo}>{t('Guided demo')}</button>
                </div>
              )}
            </div>
          )}

          <ol className={`stepper ${stage === 0 ? "off" : ""}`} aria-label={t('Story progress')}>
            {STAGES.slice(1).map((s, i) => (
              <li key={i} className={stage === i + 1 ? 'on' : stage > i + 1 ? 'done' : ''}>
                <span className="num">{s!.n}</span>
                <span className="lbl">{t(s!.k)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <Insight base={base} />
      <Science />
      <Region />
      <Difference />
      <section className="invite">
        <span className="eyebrow">THIL | ظل</span>
        <h2 className="serif">{t('Not a tool for visualising the sun.')}<br /><em>{t('A tool for designing better shade.')}</em></h2>
        <div className="hero-cta">
          <Link to="/studio" className="btn primary">{t('Enter the Studio')} <span className="arrow">→</span></Link>
          <Link to="/method" className="btn ghost">{t('Read the methodology')}</Link>
        </div>
        <div className="team" aria-label={t('Team')}>
          <span className="eyebrow">{t('The team · {s}', { s: t(SCHOOL) })}</span>
          <ul>
            {TEAM.map((m) => (
              <li key={m.name}><b>{t(m.name)}</b><span className="num">{t(m.grade)}</span></li>
            ))}
          </ul>
        </div>
      </section>
      <footer className="foot">
        <span>{t('THIL | ظل — Climate-Responsive Public Spaces · by {names} ({s})', { names: TEAM.map((m) => t(m.name)).join(t(', ')), s: t(SCHOOL) })}</span>
        <span>{t('Prototype for the Tatweer Hackathon 2026, Al Dhafra Students Track. Courtyard geometry, schedules and costs are hypothetical and illustrative.')}</span>
        <span>{t('Photo: “Liwa Desert Dune”, JSPhotography2016, CC BY-SA 4.0, via Wikimedia Commons.')}</span>
      </footer>
    </div>
  );
}

function Outcome({ base, prop, opt }: { base: AnalysisResult | null; prop: AnalysisResult | null; opt: OptimizeResult | null }) {
  const t = useT();
  if (!base || !prop || !opt) return <p className="pulse">{t('The optimiser is running in your browser…')}</p>;
  const s = opt.added[0];
  return (
    <>
      <p>
        {s
          ? t('Live result: within an AED {k}k illustrative budget, THIL scored {n} feasible candidates and recommends a {w} × {l} m {type} at {h} m.', { k: Math.round(opt.config.budget / 1000), n: opt.evaluated.toLocaleString('en-US'), w: s.width, l: s.length, type: t(s.type), h: s.height })
          : t('Live result: within an AED {k}k illustrative budget, THIL scored {n} feasible candidates and recommends no change.', { k: Math.round(opt.config.budget / 1000), n: opt.evaluated.toLocaleString('en-US') })}
      </p>
      <div className="contrast num">
        <div><b>{base.overall.usi?.toFixed(1)}</b><span>{t('USI before')}</span></div>
        <div><b className="em">{prop.overall.usi?.toFixed(1)}</b><span>{t('USI after')}</span></div>
        <div><b>{fmtAED(opt.totalCost)}</b><span>{t('estimated cost')}</span></div>
      </div>
      <p className="small">{t('Hypothetical courtyard and illustrative costs. Not a construction quotation.')}</p>
    </>
  );
}

function Insight({ base }: { base: AnalysisResult | null }) {
  const t = useT();
  return (
    <section className="insight">
      <div className="ins-left">
        <span className="eyebrow">{t('The core idea')}</span>
        <h2 className="serif">{t('Overall shade tells you how much.')} <em>{t('Useful shade tells you whether it matters.')}</em></h2>
        <p>
          {t('Shading an empty planting bed is not the same as shading the assembly area at 07:20. THIL distinguishes the two in every view, every chart and every report.')}
        </p>
      </div>
      <div className="ins-right">
        <div className="formula" aria-label={t('Useful Shade Index formula')} dir="ltr">
          <span className="lhs">USI</span>
          <span className="eq">=</span>
          <span className="frac">
            <span>100 · Σ A · w · s · Δt</span>
            <span>Σ A · w · Δt</span>
          </span>
        </div>
        <dl className="defs">
          <div><dt>A</dt><dd>{t('area of the activity zone')}</dd></div>
          <div><dt>w</dt><dd>{t('your priority for that zone while it is in use (0 otherwise)')}</dd></div>
          <div><dt>s</dt><dd>{t('fraction of the zone in geometric shade, 0–1')}</dd></div>
          <div><dt>Δt</dt><dd>{t('duration of the daylight sample')}</dd></div>
        </dl>
        {base && (
          <p className="small num">
            {t('Baseline, {a}–{b} on {d}: {c}% of the ground is shaded on average, but the Useful Shade Index is only {u}.', { a: fmtMinutes(base.settings.startMin), b: fmtMinutes(base.settings.endMin), d: base.settings.date, c: (base.overall.coverage * 100).toFixed(1), u: base.overall.usi?.toFixed(1) ?? '—' })}
          </p>
        )}
        <p className="small">{t('USI is a proposed THIL design-performance metric — not a standardised thermal-comfort or health measure.')}</p>
      </div>
    </section>
  );
}

function Science() {
  const t = useT();
  const items = [
    { n: 'I', h: 'Geographic solar modelling', b: 'NOAA solar equations convert local UAE time (UTC+4) to sun altitude and azimuth for any date and coordinate. Validated against the NREL SPA reference case (0.003°) and the SunCalc library (≤ 0.03°).' },
    { n: 'II', h: 'Exact geometric shade', b: 'Rays from every ground cell to the sun are intersected analytically with buildings, roofs and screens. The rendered light and the analysis share the same sun vector; overlapping shadows are counted once.' },
    { n: 'III', h: 'Activity-weighted performance', b: 'Zone schedules and priority weights turn shade into useful shade. Night-time and zero-weight periods are excluded — never scored as success.' },
    { n: 'IV', h: 'Budget-aware optimisation', b: 'A deterministic, bounded grid search generates thousands of candidates, rejects infeasible ones with reasons, and keeps the best design found within your budget. Not a global-optimum claim.' },
  ];
  return (
    <section className="science">
      <header>
        <span className="eyebrow">{t('How it works')}</span>
        <h2 className="serif">{t('Four honest layers.')}</h2>
      </header>
      <ol>
        {items.map((i) => (
          <li key={i.n}>
            <span className="roman serif">{i.n}</span>
            <h3>{t(i.h)}</h3>
            <p>{t(i.b)}</p>
          </li>
        ))}
      </ol>
      <aside className="bounds">
        <b>{t('Boundaries.')}</b> {t('THIL calculates sun position, geometric shadow, shaded area, direct-sun exposure, activity-weighted shade and preliminary cost. It does not calculate air or surface temperature, thermal comfort (UTCI/MRT), structural or wind safety, or code compliance.')} <Link to="/method">{t('Full methodology →')}</Link>
      </aside>
    </section>
  );
}

function Region() {
  const t = useT();
  return (
    <section className="region">
      <figure className="photo">
        <img src="/images/liwa-dune.jpg" alt={t('Road beside high sand dunes in Liwa, Al Dhafra, with long shadows from electricity poles')} loading="lazy" width={1920} height={1280} />
        <figcaption>
          <span className="tag-real">{t('Photograph · real location')}</span> {t('Liwa, Al Dhafra Region. “Liwa Desert Dune” by JSPhotography2016, CC BY-SA 4.0, Wikimedia Commons.')}
        </figcaption>
      </figure>
      <div className="region-text">
        <span className="eyebrow">{t('Why Al Dhafra')}</span>
        <h2 className="serif">{t('Public space is being built. Shade decides whether it is used.')}</h2>
        <ul className="facts">
          <li><b className="num">79</b><span>{t('parks across Al Dhafra after 41 new parks, with outdoor spaces over 2 million m², including 54 playgrounds and 46 walkways — Aletihad, 22 Nov 2023.')}</span></li>
          <li><b className="num">100+</b><span>{t('urban spaces revitalised in Abu Dhabi by DMT, where canopies are designed to improve thermal comfort from May to October — including Madinat Zayed Spring Gate. DMT Urban Spaces.')}</span></li>
          <li><b className="num">≈ 90°</b><span>{t('noon sun at the June solstice in Madinat Zayed (23.65°N, almost on the Tropic of Cancer): shadows collapse to the footprint, so placement and timing matter more than size alone. THIL engine.')}</span></li>
        </ul>
        <p className="small">{t('These initiatives show growing investment in outdoor space; THIL does not suggest existing facilities are deficient. The 3D courtyard is a hypothetical model, not a photograph or survey of any school.')}</p>
      </div>
    </section>
  );
}

function Difference() {
  const t = useT();
  const rows: [string, string, string, string][] = [
    ['Sun-path & shadow viewers (e.g. SunCalc-based maps)', 'Where is the sun?', '—', '—'],
    ['Ladybug Tools (Grasshopper / Rhino)', 'Sun hours, shade benefit — expert desktop CAD', 'Manual', '—'],
    ['THIL', 'Where, when and for whom shade helps — in a browser', 'Activity-weighted (USI)', 'Budget-constrained search'],
  ];
  return (
    <section className="diff">
      <header>
        <span className="eyebrow">{t('Positioning')}</span>
        <h2 className="serif">{t('Not the first solar tool. The first question it asks is different.')}</h2>
      </header>
      <table>
        <thead><tr><th>{t('Tool')}</th><th>{t('Question answered')}</th><th>{t('Activity aware')}</th><th>{t('Optimises to budget')}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className={r[0] === 'THIL' ? 'us' : ''}>
              {r.map((c, i) => <td key={i}>{t(c)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">{t('Ladybug’s shade-benefit component evaluates how much each part of a shade helps against a temperature-based need — an expert workflow THIL simplifies and complements; it is not replaced.')}</p>
    </section>
  );
}
