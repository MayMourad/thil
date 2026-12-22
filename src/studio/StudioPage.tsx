import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore, scenarioKey, type Mode, type ViewPreset } from '../state/store';
import { ActivityPanel, DesignPanel, MetricsPanel, OptimisePanel, SitePanel } from './Panels';
import Timeline from './Timeline';
import ShadeMap from '../components/ShadeMap';
import { instantShade } from '../engine/analysis';
import { download, resultsToCSV, scenarioFromJSON, scenarioToJSON, ImportError } from '../engine/serialize';
import { hasWebGL } from '../components/webgl';

const StudioCanvas = lazy(() => import('../three/StudioCanvas'));

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'architectural', label: 'Architectural', hint: 'Materials, forms and rendered shadows' },
  { id: 'solar', label: 'Solar', hint: 'Sun path, altitude, azimuth and analytical shadow outlines' },
  { id: 'analysis', label: 'Analysis', hint: 'Calculated shade per sampling cell' },
  { id: 'activity', label: 'Activity', hint: 'Zones, priorities and who is outside now' },
];
const VIEWS: { id: ViewPreset; label: string }[] = [
  { id: 'perspective', label: 'Perspective' },
  { id: 'top', label: 'Plan' },
  { id: 'east', label: 'East' },
  { id: 'west', label: 'South-west' },
  { id: 'eye', label: 'Eye level' },
];

type Tab = 'design' | 'activity' | 'optimise';

export default function StudioPage() {
  const sc = useStore((s) => s.scenario);
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const overlay = useStore((s) => s.overlay);
  const setOverlay = useStore((s) => s.setOverlay);
  const runAnalysis = useStore((s) => s.runAnalysis);
  const result = useStore((s) => s.analysis.result);
  const time = useStore((s) => s.time);
  const [tab, setTab] = useState<Tab>('design');
  const [heading, setHeading] = useState(0);
  const [webgl] = useState(hasWebGL);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const compassRef = useRef<HTMLDivElement>(null);
  const key = scenarioKey(sc);

  // re-run the period analysis (debounced) whenever the scene changes
  useEffect(() => {
    const t = setTimeout(() => runAnalysis(), 180);
    return () => clearTimeout(t);
  }, [key, runAnalysis]);

  useEffect(() => {
    const h = (e: Event) => setTab((e as CustomEvent<Tab>).detail);
    window.addEventListener('thil:tab', h);
    return () => window.removeEventListener('thil:tab', h);
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  const onHeading = (deg: number) => {
    if (compassRef.current) compassRef.current.style.transform = `rotate(${-deg}deg)`;
    if (Math.abs(deg - heading) > 8) setHeading(deg);
  };

  const screenshot = () => {
    const c = document.querySelector('.stage canvas') as HTMLCanvasElement | null;
    if (!c) return setMsg('No 3D view available to capture.');
    c.toBlob((b) => (b ? download(`thil-${mode}-${Date.now()}.png`, b) : setMsg('Capture failed.')), 'image/png');
  };

  const onImport = async (f: File) => {
    try {
      const sc2 = scenarioFromJSON(await f.text());
      useStore.getState().loadScenario(sc2);
      setMsg(`Loaded “${sc2.name}”.`);
    } catch (e) {
      setMsg(e instanceof ImportError ? e.message : 'Could not read that file.');
    }
  };

  return (
    <div className="studio">
      <aside className="rail left" aria-label="Site and sun settings">
        <div className="railhead">
          <span className="eyebrow">Design Studio</span>
          <h2 className="serif">{sc.name}</h2>
          <p className="note">Representative hypothetical courtyard · {sc.location.label}</p>
        </div>
        <SitePanel />
        <section className="psec">
          <header><span className="eyebrow">Files</span><h3>Scenario &amp; evidence</h3></header>
          <div className="btncol">
            <button className="btn sm ghost" onClick={() => download(`thil-scenario-${sc.analysis.date}.json`, scenarioToJSON(sc, result ?? undefined), 'application/json')}>Download scenario JSON</button>
            <button className="btn sm ghost" disabled={!result} onClick={() => result && download(`thil-results-${sc.analysis.date}.csv`, resultsToCSV(sc, result), 'text/csv')}>Download results CSV</button>
            <button className="btn sm ghost" onClick={() => fileRef.current?.click()}>Import scenario JSON</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
            <button className="btn sm ghost" onClick={screenshot} disabled={!webgl}>Export scene PNG</button>
            <Link className="btn sm primary" to="/report">Open assessment</Link>
          </div>
        </section>
      </aside>

      <main className="stage-wrap">
        <div className="stage" data-mode={mode}>
          {webgl ? (
            <Suspense fallback={<div className="stage-loading eyebrow">Loading 3D courtyard…</div>}>
              <StudioCanvas onHeading={onHeading} />
            </Suspense>
          ) : (
            <FallbackPlan />
          )}
          <div className="hud tl">
            <div className="seg" role="group" aria-label="Visualisation mode">
              {MODES.map((m) => (
                <button key={m.id} aria-pressed={mode === m.id} title={m.hint} onClick={() => setMode(m.id)} data-testid={`mode-${m.id}`}>
                  {m.label}
                </button>
              ))}
            </div>
            {mode === 'analysis' && (
              <div className="seg sub" role="group" aria-label="Overlay type">
                <button aria-pressed={overlay === 'period'} onClick={() => setOverlay('period')}>Period shade %</button>
                <button aria-pressed={overlay === 'instant'} onClick={() => setOverlay('instant')}>Instant</button>
              </div>
            )}
            <ModeLegend mode={mode} overlay={overlay} />
          </div>
          <div className="hud br">
            <div className="seg views" role="group" aria-label="Camera view">
              {VIEWS.map((v) => (
                <button key={v.id} aria-pressed={view === v.id} onClick={() => setView(v.id)} data-testid={`view-${v.id}`}>
                  {v.label}
                </button>
              ))}
              <button onClick={() => setView(view)} title="Reset camera to the selected view">Reset</button>
            </div>
            <div className="compass" aria-label="North indicator"><span className="nlabel">N</span>
              <div ref={compassRef} className="needle">
                <svg viewBox="0 0 40 40" width="44" height="44"><path d="M20 3 L25 20 L20 17 L15 20 Z" fill="#242b29" /><path d="M20 37 L25 20 L20 23 L15 20 Z" fill="none" stroke="#242b29" /></svg>
              </div>
            </div>
            <span className="eyebrow">study area 40 × 30 m</span>
          </div>
          <div className="hud bl">
            <span className="eyebrow">{webgl ? 'Drag to orbit · scroll to zoom · drag a structure to move it' : 'WebGL unavailable — plan view fallback'}</span>
          </div>
          {msg && <div className="toast" role="status">{msg}</div>}
        </div>
        <Timeline />
        <InstantBar time={time} />
      </main>

      <aside className="rail right" aria-label="Design, activity and optimisation">
        <MetricsPanel />
        <div className="tabs" role="tablist">
          {(['design', 'activity', 'optimise'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} data-testid={`tab-${t}`}>
              {t === 'design' ? 'Design' : t === 'activity' ? 'Activity' : 'Optimise'}
            </button>
          ))}
        </div>
        {tab === 'design' && <DesignPanel />}
        {tab === 'activity' && <ActivityPanel />}
        {tab === 'optimise' && <OptimisePanel />}
      </aside>
    </div>
  );
}

function ModeLegend({ mode, overlay }: { mode: Mode; overlay: string }) {
  if (mode === 'analysis')
    return (
      <div className="legend">
        <span className="ramp" />
        <span className="num">{overlay === 'period' ? 'direct sun all period' : 'sunlit'}</span>
        <span className="num">{overlay === 'period' ? 'shaded all period' : 'shaded'}</span>
      </div>
    );
  if (mode === 'solar') return <div className="legend plain">Dashed outlines = analytically projected structure shadows</div>;
  if (mode === 'activity') return <div className="legend plain">Bold = zone in use now · weight w = your priority</div>;
  return null;
}

function InstantBar({ time }: { time: number }) {
  const sc = useStore((s) => s.scenario);
  const inst = instantShade(sc, time);
  return (
    <div className="instant num" aria-live="polite">
      <span className="eyebrow">Now</span>
      {inst.coverage === null ? (
        <span>Sun below horizon — no direct sun to shade (not counted as useful shade)</span>
      ) : (
        <>
          <span>coverage {(inst.coverage * 100).toFixed(0)}%</span>
          {sc.zones.map((z, i) => (
            <span key={z.id} className={inst.zones[i].weight > 0 ? 'on' : ''}>
              <i style={{ background: z.color }} />
              {z.name} {inst.zones[i].shade === null ? '—' : `${Math.round(inst.zones[i].shade! * 100)}%`}
            </span>
          ))}
        </>
      )}
    </div>
  );
}

function FallbackPlan() {
  const sc = useStore((s) => s.scenario);
  const r = useStore((s) => s.analysis.result);
  const time = useStore((s) => s.time);
  const mode = useStore((s) => s.mode);
  const inst = instantShade(sc, time);
  const vals = mode === 'analysis' && r ? r.cellShade : Float32Array.from(inst.mask);
  return (
    <div className="fallback">
      <ShadeMap scenario={sc} values={vals} grid={inst.grid} width={640} label={mode === 'analysis' ? 'Period shade fraction (plan view)' : 'Instantaneous shade (plan view)'} />
      <p className="note">Your browser could not start WebGL, so THIL shows the same engine results as a plan. All analysis, editing via the panels, optimisation and exports still work.</p>
    </div>
  );
}
