import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore, type SavedScenario } from '../state/store';
import { prefersReducedMotion } from '../components/webgl';
import type { Scenario } from '../engine/types';
import { useT } from '../i18n';

/**
 * Guided demo: drives the real studio, optimiser, comparison and report — nothing is pre-recorded.
 * Each step has an entry action (may be async) and an optional per-frame driver.
 */
interface Step {
  title: string;
  body: string;
  route: string;
  dur: number; // seconds
  target?: string; // css selector to spotlight
  enter?: () => void | Promise<unknown>;
  drive?: (f: number) => void; // f: 0..1 progress within the step
}

const tab = (t: string) => setTimeout(() => window.dispatchEvent(new CustomEvent('thil:tab', { detail: t })), 250);
const st = () => useStore.getState();

function buildSteps(reduced: boolean): Step[] {
  return [
    {
      title: 'A representative courtyard',
      body: 'A hypothetical school courtyard modelled for Madinat Zayed, 15 May, school hours. Two-storey wings, an admin block, and one existing canopy over decorative planting. Not a survey of any real school.',
      route: '/studio',
      dur: 9,
      enter: () => {
        st().resetScene();
        st().setMode('architectural');
        st().setView('perspective');
        st().setTime(7 * 60 + 20);
        tab('design');
      },
    },
    {
      title: 'The sun, computed',
      body: 'NOAA solar equations place the sun for this exact latitude, date and UAE time. Watch the shadows move from 06:30 to 17:30 — the same sun vector drives the light and the analysis.',
      route: '/studio',
      dur: 13,
      target: '.timeline',
      enter: () => { st().setMode('solar'); st().setShowSunPath(true); st().setView('west'); },
      drive: (f) => st().setTime(reduced ? [7 * 60, 12 * 60, 16 * 60][Math.min(2, Math.floor(f * 3))] : 6 * 60 + 30 + f * 11 * 60),
    },
    {
      title: 'Who is outside, and when',
      body: 'Each activity zone has a schedule and a priority: morning assembly (weight 5) at 07:15, seating at breaks, PE at 13:00. The planting bed has weight 0 — nobody uses it.',
      route: '/studio',
      dur: 11,
      enter: () => { st().setMode('activity'); st().setView('top'); st().setTime(7 * 60 + 30); tab('activity'); },
    },
    {
      title: 'Coverage is not usefulness',
      body: 'Over the school day about 14% of the ground is shaded — but the Useful Shade Index is only about 7. The existing canopy shades the wrong place at the wrong time.',
      route: '/studio',
      dur: 12,
      target: '[data-testid="usi"]',
      enter: () => { st().setMode('analysis'); st().setOverlay('period'); st().setView('top'); },
    },
    {
      title: 'Search within a budget',
      body: 'With an illustrative AED 60,000 budget, THIL generates tens of thousands of canopy and pergola candidates, rejects the infeasible ones with reasons, and scores the rest with the same ray engine.',
      route: '/studio',
      dur: 12,
      target: '[data-testid="run-opt"]',
      enter: async () => {
        tab('optimise');
        st().patchScenario({ budget: 60000 });
        await new Promise((r) => setTimeout(r, 900));
        return st().runOptimization();
      },
    },
    {
      title: 'Apply the recommendation',
      body: 'The best design found is placed in the studio and re-analysed from scratch. It remains editable — move it, resize it, or reject it.',
      route: '/studio',
      dur: 11,
      target: '[data-testid="opt-result"]',
      enter: () => {
        st().applyRecommendation();
        st().setMode('analysis');
        st().setView('perspective');
        st().setTime(7 * 60 + 25);
      },
    },
    {
      title: 'Shape it by hand',
      body: 'Select any proposed structure and work on it directly in the model: drag it, pull its edge handles, turn the ring knob, raise the arrow. Each change is checked against the courtyard boundary and re-analysed. The assembly view is illustrative, not an engineering design.',
      route: '/studio',
      dur: 12,
      enter: () => {
        const s = st();
        const rec = s.scenario.structures.find((x) => x.label?.startsWith('Recommended'));
        if (rec) s.select(rec.id);
        s.setMode('architectural');
        s.setExplode(false);
        setTimeout(() => st().setView('detail'), 60);
      },
      drive: (f) => {
        const s = st();
        const rec = s.scenario.structures.find((x) => x.id === s.selectedId);
        if (!rec || reduced) return;
        const base = 90;
        const want = f < 0.25 ? base : f < 0.45 ? base - 15 * ((f - 0.25) / 0.2) : f < 0.6 ? base - 15 + 15 * ((f - 0.45) / 0.15) : base;
        const r = Math.round(want / 5) * 5;
        if (r !== rec.rotationDeg) s.tryUpdateStructure(rec.id, { rotationDeg: r });
        const ex = f > 0.68 && f < 0.95;
        if (ex !== s.explode) s.setExplode(ex);
      },
    },
    {
      title: 'Before and after',
      body: 'Baseline and proposal are saved and compared side by side: USI, coverage, hourly profile, zone-by-zone shade and the same design tested across the seasons.',
      route: '/results',
      dur: 14,
      enter: () => {
        const s = st();
        s.setExplode(false);
        const rec = s.scenario.structures.find((x) => x.label?.startsWith('Recommended'));
        if (rec && rec.rotationDeg !== 90) s.tryUpdateStructure(rec.id, { rotationDeg: 90 });
        s.saveComparison();
      },
    },
    {
      title: 'A printable assessment',
      body: 'Everything a reviewer needs — location, period, geometry, priorities, results, cost assumptions, resolution and limitations — in one printable report, with JSON and CSV exports.',
      route: '/report',
      dur: 11,
    },
    {
      title: 'Now it is your turn',
      body: 'Move the canopy, change the date to December, raise a priority, or set a smaller budget. Every number updates from the engine.',
      route: '/studio',
      dur: 0,
      enter: () => { st().setMode('architectural'); st().setView('perspective'); tab('design'); },
    },
  ];
}

export default function GuidedDemo() {
  const nav = useNavigate();
  const t = useT();
  const [active, setActive] = useState(false);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [steps] = useState<Step[]>(() => buildSteps(prefersReducedMotion()));
  const snapshot = useRef<{ scenario: Scenario; saved: SavedScenario[]; time: number } | null>(null);
  const token = useRef(0);

  const enterStep = useCallback(
    async (k: number) => {
      const s = steps[k];
      const my = ++token.current;
      setI(k);
      setElapsed(0);
      nav(s.route);
      if (s.enter) {
        setBusy(true);
        await new Promise((r) => setTimeout(r, 60)); // let the route mount
        try { await s.enter(); } catch { /* the step still shows; the studio reports its own errors */ }
        if (token.current === my) setBusy(false);
      }
    },
    [nav, steps],
  );

  const start = useCallback(() => {
    const s = st();
    snapshot.current = { scenario: structuredClone(s.scenario), saved: structuredClone(s.saved), time: s.time };
    setActive(true);
    setPaused(false);
    enterStep(0);
  }, [enterStep]);

  const close = useCallback((restore: boolean) => {
    token.current++;
    setActive(false);
    setBusy(false);
    st().setExplode(false);
    if (restore && snapshot.current) {
      const { scenario, saved, time } = snapshot.current;
      useStore.setState({ saved, time });
      st().loadScenario(scenario);
    }
    snapshot.current = null;
  }, []);

  useEffect(() => {
    const h = () => start();
    window.addEventListener('thil:demo', h);
    return () => window.removeEventListener('thil:demo', h);
  }, [start]);

  // clock
  useEffect(() => {
    if (!active) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const s = steps[i];
      if (!paused && !busy && s.dur > 0) {
        setElapsed((e) => {
          const ne = Math.min(s.dur, e + dt);
          s.drive?.(ne / s.dur);
          return ne;
        });
      }
      const el = s.target ? document.querySelector(s.target) : null;
      setRect(el ? el.getBoundingClientRect() : null);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, i, paused, busy, steps]);

  // advance
  useEffect(() => {
    if (!active) return;
    const s = steps[i];
    if (s.dur > 0 && elapsed >= s.dur && !busy && i < steps.length - 1) enterStep(i + 1);
  }, [active, elapsed, busy, i, enterStep, steps]);

  // keyboard
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      if (e.key === 'Escape') close(true);
      else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
      else if (e.key === 'ArrowRight' && i < steps.length - 1) enterStep(i + 1);
      else if (e.key === 'ArrowLeft' && i > 0) enterStep(i - 1);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [active, i, close, enterStep, steps]);

  if (!active) return null;
  const s = steps[i];
  const last = i === steps.length - 1;
  const total = steps.reduce((a, b) => a + b.dur, 0);
  const done = steps.slice(0, i).reduce((a, b) => a + b.dur, 0) + elapsed;

  return (
    <div className="demo" role="dialog" aria-label={t('Guided demo')} data-testid="demo">
      {rect && <div className="demo-spot" style={{ left: rect.left - 6, top: rect.top - 6, width: rect.width + 12, height: rect.height + 12 }} />}
      <div className="demo-card">
        <div className="demo-top">
          <span className="eyebrow">{t('Guided demo · live engine')} · {String(i + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</span>
          <button className="demo-x" onClick={() => close(true)} aria-label={t('Exit demo and restore previous scene')} data-testid="demo-exit">×</button>
        </div>
        <h3 className="serif">{t(s.title)}</h3>
        <p>{t(s.body)}</p>
        {busy && <p className="demo-busy num">{t('Running the engine…')}</p>}
        <div className="demo-bar" aria-hidden="true">
          {steps.map((x, k) => (
            <i key={k} style={{ flex: Math.max(4, x.dur) }}>
              <b style={{ width: k < i ? '100%' : k === i ? `${x.dur ? (elapsed / x.dur) * 100 : 100}%` : 0 }} />
            </i>
          ))}
        </div>
        <div className="demo-ctl">
          {!last ? (
            <>
              <button className="btn sm ghost" onClick={() => enterStep(i - 1)} disabled={i === 0}>{t('← Back')}</button>
              <button className="btn sm ghost" onClick={() => setPaused((p) => !p)} data-testid="demo-pause">{t(paused ? 'Resume' : 'Pause')}</button>
              <button className="btn sm primary" onClick={() => enterStep(i + 1)} disabled={busy} data-testid="demo-next">{t('Next →')}</button>
              <span className="num muted demo-t">{Math.floor(done)} / {total} s</span>
            </>
          ) : (
            <>
              <button className="btn sm primary" onClick={() => close(false)} data-testid="demo-keep">{t('Explore this scene')}</button>
              <button className="btn sm ghost" onClick={() => enterStep(0)} data-testid="demo-replay">{t('Replay')}</button>
              <button className="btn sm ghost" onClick={() => close(true)}>{t('Restore my previous scene')}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
