import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { fmtMinutes, solarNoonMinutes, solarPosition, sunriseSunset } from '../engine/solar';
import { analyse } from '../engine/analysis';
import { DEFAULT_COST } from '../engine/cost';
import { MADINAT_ZAYED, defaultScenario } from '../engine/scene';
import type { Scenario } from '../engine/types';
import { useT } from '../i18n';

/** Checks recomputed in the visitor's browser each time this page loads. */
function useLiveChecks() {
  return useMemo(() => {
    const rows: { name: string; ref: string; got: string; pass: boolean }[] = [];
    const t0 = performance.now();

    const spa = solarPosition({ latitude: 39.742476, longitude: -105.1786, utcOffsetHours: -7 }, '2003-10-17', 12 * 60 + 30.5);
    const dz = spa.zenithDeg - 50.11162, da = spa.azimuthDeg - 194.34024;
    rows.push({ name: 'NREL SPA reference case (Golden, CO, 17 Oct 2003 12:30:30)', ref: 'zenith 50.11162°, azimuth 194.34024°', got: `Δzenith ${dz.toFixed(4)}°, Δazimuth ${da.toFixed(4)}°`, pass: Math.abs(dz) < 0.05 && Math.abs(da) < 0.05 });

    const loc = MADINAT_ZAYED;
    const am = solarPosition(loc, '2027-05-15', 9 * 60), pm = solarPosition(loc, '2027-05-15', 16 * 60);
    rows.push({ name: 'Morning sun in the east, afternoon sun in the west', ref: 'az(09:00) < 180° < az(16:00)', got: `${am.azimuthDeg.toFixed(1)}° / ${pm.azimuthDeg.toFixed(1)}°`, pass: am.azimuthDeg < 180 && pm.azimuthDeg > 180 });

    const w = solarPosition(loc, '2026-12-21', solarNoonMinutes(loc, '2026-12-21'));
    const s = solarPosition(loc, '2027-06-21', solarNoonMinutes(loc, '2027-06-21'));
    const wExp = 90 - (loc.latitude + 23.44);
    rows.push({ name: 'Winter-solstice noon altitude at 23.65°N', ref: `≈ 90 − (φ + 23.44) = ${wExp.toFixed(1)}° (+ refraction)`, got: `${w.altitudeDeg.toFixed(2)}°`, pass: Math.abs(w.altitudeDeg - wExp) < 0.6 });
    rows.push({ name: 'Summer-solstice noon altitude', ref: '≈ 90° (sun near zenith)', got: `${s.altitudeDeg.toFixed(2)}°`, pass: s.altitudeDeg > 89 });

    const night = solarPosition(loc, '2027-05-15', 23 * 60);
    rows.push({ name: 'Below-horizon handling', ref: '23:00 → isDay = false', got: `alt ${night.altitudeDeg.toFixed(1)}°, isDay ${night.isDay}`, pass: !night.isDay });

    // Known rectangle: 6 × 6 m roof, sun near-vertical → shaded area ≈ 36 m²
    const base = defaultScenario();
    const empty: Scenario = {
      ...base,
      site: { ...base.site, buildings: [] },
      structures: [{ id: 'k', type: 'canopy', cx: 0, cz: 0, width: 6, length: 6, height: 3, rotationDeg: 0 }],
      analysis: { date: '2027-06-21', startMin: solarNoonMinutes(loc, '2027-06-21') - 1, endMin: solarNoonMinutes(loc, '2027-06-21') + 1, stepMin: 2, cell: 0.5 },
    };
    const r = analyse(empty);
    rows.push({ name: 'Known rectangle: 6 × 6 m roof, sun overhead', ref: '36 m² shaded', got: `${r.overall.shadedAreaAvg.toFixed(1)} m²`, pass: Math.abs(r.overall.shadedAreaAvg - 36) < 2 });

    // Grid convergence on the default scene
    const conv = [1, 0.5].map((c) => analyse({ ...base, analysis: { ...base.analysis, cell: c, stepMin: 10 } }).overall.usi ?? 0);
    rows.push({ name: 'Grid convergence (default scene, 1 m vs 0.5 m)', ref: '|ΔUSI| < 1.5', got: `${conv[0].toFixed(2)} → ${conv[1].toFixed(2)}`, pass: Math.abs(conv[0] - conv[1]) < 1.5 });

    // Zero-weight case → USI unavailable
    const zero = analyse({ ...base, zones: base.zones.map((z) => ({ ...z, priority: 0 })) });
    rows.push({ name: 'All priorities zero', ref: 'USI unavailable (not 0, not 100)', got: zero.overall.usi === null ? 'unavailable' : String(zero.overall.usi), pass: zero.overall.usi === null });

    return { rows, ms: performance.now() - t0 };
  }, []);
}

export default function MethodPage() {
  const live = useLiveChecks();
  const loc = MADINAT_ZAYED;
  const ss = sunriseSunset(loc, '2027-05-15');
  const t = useT();
  const ar = t.lang === 'ar';

  return (
    <div className="method">
      <header className="m-head">
        <span className="eyebrow">{t('Methodology & sources')}</span>
        <h1 className="serif">{t('How THIL calculates — and what it does not.')}</h1>
        <p>
          {t('THIL is a design-decision prototype. It calculates where and when ground is in direct-beam geometric shade, and how well that shade coincides with prioritised human activity. Every number on this site is produced by the engine described below, running in your browser.')}
        </p>
        <nav className="toc">
          {[['solar', 'Solar position'], ['shade', 'Shade analysis'], ['usi', 'Useful Shade Index'], ['opt', 'Optimisation'], ['cost', 'Cost model'], ['valid', 'Live validation'], ['limits', 'Limitations'], ['sources', 'Sources']].map(([id, label], i) => (
            <a key={id} href={`#${id}`}><span className="num">{String(i + 1).padStart(2, '0')}</span>{t(label)}</a>
          ))}
        </nav>
      </header>

      <section id="solar" className="m-sec">
        <h2><span className="num">01</span> {t('Solar position')}</h2>
        <div className="m-cols">
          <div>
            <p>{t('THIL implements the NOAA Global Monitoring Laboratory solar equations (after Meeus, Astronomical Algorithms): Julian century → geometric mean longitude and anomaly → equation of centre → apparent longitude → obliquity → declination and equation of time → true solar time → hour angle → zenith and azimuth. NOAA’s piecewise atmospheric-refraction correction is applied to the reported altitude.')}</p>
            <p>{t('Local time is converted to UTC with the scenario’s fixed offset (UAE: UTC+4, no daylight saving). Azimuth is measured clockwise from true north. A sample is “day” only when the apparent altitude is above 0°.')}</p>
          </div>
          <dl className="kv">
            <div><dt>{t('Default location')}</dt><dd className="num">{loc.latitude}°N, {loc.longitude}°E {t('(approx.)')}</dd></div>
            <div><dt>{t('Time zone')}</dt><dd className="num">UTC+4</dd></div>
            <div><dt>{t('Sunrise / sunset, 15 May 2027')}</dt><dd className="num">{ss.sunrise != null ? fmtMinutes(ss.sunrise) : '—'} / {ss.sunset != null ? fmtMinutes(ss.sunset) : '—'}</dd></div>
            <div><dt>{t('World axes')}</dt><dd className="num">{t('+x east, +y up, +z south')}</dd></div>
            <div><dt>{t('Sun vector')}</dt><dd className="num">(sin A cos h, sin h, −cos A cos h)</dd></div>
          </dl>
        </div>
        <p className="note">{t('The same sun vector drives the rendered directional light and the analysis rays, so the shadow you see and the shadow that is scored agree.')}</p>
      </section>

      <section id="shade" className="m-sec">
        <h2><span className="num">02</span> {t('Shade analysis')}</h2>
        <div className="m-cols">
          <div>
            <p>{t('The study area is divided into square cells (1 m default; 2, 0.5 and 0.25 m available). Each cell is assigned to at most one activity zone by its centre point. For each daylight time sample (5-minute default, sampled at interval midpoints), a ray is cast from the cell centre at ground level toward the sun.')}</p>
            <p>{t('The ray is tested analytically — not with GPU shadow maps — against three occluder kinds: horizontal plates (canopy and solid pergola roofs, rotated rectangles), vertical panels (screens) and axis-aligned boxes (buildings, walls). A cell is shaded if any occluder blocks the ray, so overlapping shadows are never counted twice.')}</p>
          </div>
          <div className="m-out">
            <b>{t('Outputs')}</b>
            <ul>
              {['average shaded ground fraction (overall coverage)', 'average shaded area per zone, m²', 'direct-sun hours per zone during the period', 'exposure, m²·h of unshaded ground', 'hourly profile, per-cell shade frequency map'].map((x) => <li key={x}>{t(x)}</li>)}
            </ul>
          </div>
        </div>
        <p className="note">{t('Shade here means geometric shadow from direct-beam sun. Diffuse sky light, reflected radiation, partial transparency of fabrics and ground heating are not modelled.')}</p>
      </section>

      <section id="usi" className="m-sec">
        <h2><span className="num">03</span> {t('Useful Shade Index')}</h2>
        <div className="formula big" aria-label={t('USI formula')} dir="ltr">
          <span className="lhs">USI</span><span className="eq">=</span>
          <span className="frac"><span>100 · Σ<sub>z,t</sub> A<sub>z</sub> · w<sub>z,t</sub> · s<sub>z,t</sub> · Δt</span><span>Σ<sub>z,t</sub> A<sub>z</sub> · w<sub>z,t</sub> · Δt</span></span>
        </div>
        <div className="m-cols">
          <div>
            {ar ? <p>{t('USI_DEF')}</p> : <p><b>A<sub>z</sub></b> zone area; <b>w<sub>z,t</sub></b> the user’s priority for the zone when sample <i>t</i> falls inside one of its scheduled windows, otherwise 0; <b>s<sub>z,t</sub></b> the shaded fraction of the zone; <b>Δt</b> the sample duration. Only daylight samples are counted. If every weight is zero during the period, USI is reported as <i>unavailable</i>, not as 0 or 100.</p>}
            <p>{t('USI reads as “the percentage of prioritised, occupied, sunlit person-space-time that is in shade”. A canopy over an unused corner raises coverage but not USI; the same canopy over the assembly area at 07:20 does.')}</p>
          </div>
          <div className="m-out caution">
            <b>{t('What USI is not')}</b>
            <p>{t('USI is a THIL-defined design-performance indicator. It is not a standard metric, not a thermal-comfort index (such as UTCI or PET), and not a health or heat-safety measure. Priorities are user judgements, not measured data.')}</p>
          </div>
        </div>
      </section>

      <section id="opt" className="m-sec">
        <h2><span className="num">04</span> {t('Optimisation')}</h2>
        <ol className="steps">
          <li><b>{t('Enumerate')}</b> {t('a fixed grid of candidates: type (canopy / pergola / screen) × size × height × orientation (0°, 45°, 90°, 135°) × position on a 2 m grid (default).')}</li>
          <li><b>{t('Reject')}</b> {t('infeasible candidates with a recorded reason: outside the courtyard, overlapping a building, overlapping another structure, invalid geometry, or over the remaining budget.')}</li>
          <li><b>{t('Score')}</b> {t('every feasible candidate with the same ray-casting engine, using a per-time spatial index to skip occluders that cannot reach a cell. The baseline (do nothing) is always a candidate.')}</li>
          <li><b>{t('Refine')}</b> {t('the best eight design families with ±1 m, ±0.5 m and ±15° local moves.')}</li>
          <li><b>{t('Select')}</b> {t('deterministically — highest USI, then lowest cost, then generation order — and repeat greedily up to the structure limit, budget or a minimum gain of 0.1 USI points.')}</li>
          <li><b>{t('Check pairs')}</b> {t('— greedy picks can miss complementary designs (a roof for midday PE plus a vertical screen for the low morning sun) when the first pick uses most of the budget. Every feasible, non-overlapping, within-budget pair among up to 60 strong candidates per type is scored exactly; the better of the pair and the greedy result is kept.')}</li>
          <li><b>{t('Verify')}</b> {t('the final scene from scratch with the full analysis; the recomputed USI is shown next to the search value.')}</li>
        </ol>
        <p className="note">{t('The result is the best design found within the searched space. It is not a proven global optimum. If no candidate is feasible or none improves the baseline, THIL says so and recommends no change.')}</p>
      </section>

      <section id="cost" className="m-sec">
        <h2><span className="num">05</span> {t('Illustrative cost model')}</h2>
        <div className="m-cols">
          <div>
            <p className="num formula-line" dir="ltr">cost = area × rate × (1 + {DEFAULT_COST.heightFactorPerM} × max(0, h − 3)) + fixed + posts × per-post</p>
            <table className="mini">
              <tbody>
                <tr><td>{t('Shade-sail canopy')}</td><td className="num">AED {DEFAULT_COST.ratePerM2.canopy}/m²</td></tr>
                <tr><td>{t('Solid-roof pergola')}</td><td className="num">AED {DEFAULT_COST.ratePerM2.pergola}/m²</td></tr>
                <tr><td>{t('Vertical screen (face area)')}</td><td className="num">AED {DEFAULT_COST.ratePerM2.screen}/m²</td></tr>
                <tr><td>{t('Fixed per structure (design, foundations, installation)')}</td><td className="num">AED {DEFAULT_COST.fixedPerStructure.toLocaleString()}</td></tr>
                <tr><td>{t('Per post')}</td><td className="num">AED {DEFAULT_COST.perPost.toLocaleString()}</td></tr>
              </tbody>
            </table>
          </div>
          <div className="m-out caution">
            <b>{t('Three different costs')}</b>
            <p><b>{t('Software prototype:')}</b> {t('built with free and open-source tools; hosting as a static site can be free-tier.')} <b>{t('Pilot:')}</b> {t('the effort to configure THIL for one real site (survey, schedules, review) — to be scoped with a partner.')} <b>{t('Physical intervention:')}</b> {t('the structures themselves, estimated here with editable placeholder rates that are not supplier quotations and must be replaced with local quotes.')}</p>
          </div>
        </div>
      </section>

      <section id="valid" className="m-sec">
        <h2><span className="num">06</span> {t('Live validation')}</h2>
        <p>{t('Recomputed in your browser just now ({ms} ms). The full automated suite (32 unit tests, including a 139-sample comparison against the SunCalc library) is in the repository.', { ms: live.ms.toFixed(0) })}</p>
        <table className="valid" data-testid="validation">
          <thead><tr><th>{t('Check')}</th><th>{t('Reference')}</th><th>THIL</th><th /></tr></thead>
          <tbody>
            {live.rows.map((r) => (
              <tr key={r.name}>
                <td>{t(r.name)}</td>
                <td className="num" dir="ltr">{r.ref}</td>
                <td className="num" dir="ltr">{r.got}</td>
                <td className={r.pass ? 'ok' : 'bad'}>{t(r.pass ? 'pass' : 'check')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section id="limits" className="m-sec">
        <h2><span className="num">07</span> {t('Limitations')}</h2>
        <div className="limits">
          <div>
            <b>{t('THIL calculates')}</b>
            <ul>{['sun position', 'geometric direct-beam shadow', 'shaded area & direct-sun hours', 'activity-weighted useful shade', 'preliminary, illustrative cost'].map((x) => <li key={x}>{t(x)}</li>)}</ul>
          </div>
          <div>
            <b>{t('THIL does not calculate')}</b>
            <ul>{['air, surface or radiant temperature', 'thermal comfort (UTCI, PET, MRT) or heat-stress risk', 'health outcomes', 'structural, wind or fire safety', 'building-code or authority compliance', 'usage or participation changes'].map((x) => <li key={x}>{t(x)}</li>)}</ul>
          </div>
          <div>
            <b>{t('Model assumptions')}</b>
            <ul>{['courtyard geometry, schedules and priorities are hypothetical', 'flat ground, opaque roofs, no trees or terrain', 'clear-sky direct beam; clouds and dust are ignored', 'fixed UTC offset; no daylight saving', 'post and beam self-shadow ignored in analysis'].map((x) => <li key={x}>{t(x)}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="sources" className="m-sec">
        <h2><span className="num">08</span> {t('Sources')}</h2>
        {ar && <p className="note">{t('Sources are listed in their original language.')}</p>}
        <ol className="refs" dir="ltr">
          <li>NOAA Global Monitoring Laboratory. <i>Solar Calculation Details</i> and NOAA Solar Calculator spreadsheets. gml.noaa.gov/grad/solcalc/</li>
          <li>Meeus, J. (1998). <i>Astronomical Algorithms</i>, 2nd ed. Willmann-Bell.</li>
          <li>Reda, I. & Andreas, A. (2004). Solar position algorithm for solar radiation applications. <i>Solar Energy</i> 76(5), 577–589. NREL/TP-560-34302 (reference example used for validation).</li>
          <li>Agafonkin, V. <i>SunCalc</i> JavaScript library (BSD-2-Clause) — used only as an independent test reference, not at runtime.</li>
          <li>Abu Dhabi Department of Municipalities and Transport. <i>Urban Spaces</i> programme pages and news release “DMT Transforms Urban Spaces in Abu Dhabi” (20 Apr 2021).</li>
          <li>Aletihad (22 Nov 2023). Report on 41 new parks in Al Dhafra (79 parks total, over 2 million m² of outdoor space).</li>
          <li>Wikipedia. <i>Madinat Zayed</i> — coordinates 23°39′08″N 53°39′13″E; administrative centre of Al Dhafra Region.</li>
          <li>Ladybug Tools. <i>Ladybug</i> sunpath and shade-benefit components (open source) — positioning reference.</li>
          <li>Photograph: “Liwa Desert Dune”, JSPhotography2016, Wikimedia Commons, CC BY-SA 4.0.</li>
        </ol>
        <p className="note">{t('Full research register, design references and asset licences are in the repository documentation.')} <Link to="/studio">{t('Open the studio →')}</Link></p>
      </section>
    </div>
  );
}
