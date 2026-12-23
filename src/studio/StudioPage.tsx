import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore, scenarioKey, type Mode, type ViewPreset } from '../state/store';
import { ActivityPanel, DesignPanel, MetricsPanel, OptimisePanel, SitePanel } from './Panels';
import Timeline from './Timeline';
import ShadeMap from '../components/ShadeMap';
import { instantShade } from '../engine/analysis';
import { download, resultsToCSV, scenarioFromJSON, scenarioToJSON, ImportError } from '../engine/serialize';
import { hasWebGL } from '../components/webgl';
import { t0, useT } from '../i18n';

const StudioCanvas = lazy(() => import('../three/StudioCanvas'));

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'architectural', label: 'Architectural', hint: 'Materials, forms and rendered shadows' },
  { id: 'solar', label: 'Solar', hint: 'Sun path, altitude, azimuth and analytical shadow outlines' },
  { id: 'analysis', label: 'Analysis', hint: 'Calculated shade per sampling cell' },
  { id: 'activity', label: 'Activity', hint: 'Zones, priorities and who is outside now' },
];
const VIEWS: { id: ViewPreset; label: string; hint: string }[] = [
  { id: 'perspective', label: 'Model', hint: 'Architectural perspective of the whole courtyard' },
  { id: 'top', label: 'Plan', hint: 'Orthographic site plan for placement and measurement' },
  { id: 'east', label: 'East', hint: 'Looking west across the courtyard' },
  { id: 'west', label: 'South-west', hint: 'Looking north-east across the courtyard' },
  { id: 'eye', label: 'Eye level', hint: 'Pedestrian view from the south-east corner, 1.65 m' },
  { id: 'detail', label: 'Detail', hint: 'Close-up of the selected structure' },
];

function Icon({ d, title }: { d: string; title?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true}>
      <path d={d} />
    </svg>
  );
}
const I = {
  undo: 'M5 3 L2 6 L5 9 M2 6 H10 A4 4 0 0 1 10 14 H7',
  redo: 'M11 3 L14 6 L11 9 M14 6 H6 A4 4 0 0 0 6 14 H9',
  dup: 'M5 5 H13 V13 H5 Z M3 11 V3 H11',
  del: 'M3 4 H13 M6 4 V2.5 H10 V4 M4.5 4 L5.3 14 H10.7 L11.5 4',
  focus: 'M2 6 V2 H6 M10 2 H14 V6 M14 10 V14 H10 M6 14 H2 V10 M8 6.5 A1.5 1.5 0 1 0 8 9.5 A1.5 1.5 0 1 0 8 6.5',
  explode: 'M3 4 H13 M3 8 H13 M5 12 V14 M11 12 V14 M8 2 V1',
  sun: 'M8 5 A3 3 0 1 0 8 11 A3 3 0 1 0 8 5 M8 1 V2.5 M8 13.5 V15 M1 8 H2.5 M13.5 8 H15 M3 3 L4 4 M12 12 L13 13 M3 13 L4 12 M12 4 L13 3',
  left: 'M2 2 H14 V14 H2 Z M6 2 V14',
  right: 'M2 2 H14 V14 H2 Z M10 2 V14',
};

type Tab = 'design' | 'activity' | 'optimise';

export default function StudioPage() {
  const t = useT();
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
  const panels = useStore((s) => s.panels);
  const togglePanel = useStore((s) => s.togglePanel);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const selectedId = useStore((s) => s.selectedId);
  const explode = useStore((s) => s.explode);
  const showSunPath = useStore((s) => s.showSunPath);
  const blocked = useStore((s) => s.blocked);
  const sel = sc.structures.find((x) => x.id === selectedId) ?? null;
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

  // keyboard: undo/redo, delete, duplicate, nudge, rotate, deselect, panels
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.querySelector('[data-testid="demo"]')) return;
      const S = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const st = S.scenario.structures.find((x) => x.id === S.selectedId);
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) S.redo(); else S.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); S.redo(); return; }
      if (e.key === '[') { S.togglePanel('left'); return; }
      if (e.key === ']') { S.togglePanel('right'); return; }
      if (!st) return;
      if (e.key === 'Escape') { S.select(null); S.setExplode(false); return; }
      if (st.existing) return;
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); S.duplicateStructure(st.id); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); S.removeStructure(st.id); return; }
      const step = e.shiftKey ? 1 : 0.25;
      const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (nudge[e.key]) {
        e.preventDefault();
        S.tryUpdateStructure(st.id, { cx: +(st.cx + nudge[e.key][0]).toFixed(3), cz: +(st.cz + nudge[e.key][1]).toFixed(3) });
        return;
      }
      if (e.key.toLowerCase() === 'r') S.tryUpdateStructure(st.id, { rotationDeg: (st.rotationDeg + (e.shiftKey ? -15 : 15) + 180) % 180 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (blocked) setMsg(t0('Placement refused: {r}.', { r: t0(blocked.issue.replace(/-/g, ' ')) }));
  }, [blocked]);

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
    if (!c) return setMsg(t('No 3D view available to capture.'));
    c.toBlob((b) => (b ? download(`thil-${mode}-${Date.now()}.png`, b) : setMsg(t('Capture failed.'))), 'image/png');
  };

  const onImport = async (f: File) => {
    try {
      const sc2 = scenarioFromJSON(await f.text());
      useStore.getState().loadScenario(sc2);
      setMsg(t('Loaded “{n}”.', { n: t.l(sc2.name) }));
    } catch (e) {
      setMsg(e instanceof ImportError ? e.message : t('Could not read that file.'));
    }
  };

  return (
    <div className="studio wb" data-left={panels.left ? 1 : 0} data-right={panels.right ? 1 : 0}>
      <h1 className="sr">{t('Design Studio')}</h1>
      <aside className="rail left" aria-label={t('Site and sun settings')} aria-hidden={!panels.left || undefined}>
        <div className="railhead">
          <h2 className="serif">{t.l(sc.name)}</h2>
          <p className="note">{t('Representative hypothetical courtyard')} · {t(sc.location.label)}</p>
        </div>
        <SitePanel />
        <section className="psec">
          <header><span className="eyebrow">{t('Files')}</span><h3>{t('Scenario & evidence')}</h3></header>
          <div className="btncol">
            <button className="btn sm ghost" onClick={() => download(`thil-scenario-${sc.analysis.date}.json`, scenarioToJSON(sc, result ?? undefined), 'application/json')}>{t('Download scenario JSON')}</button>
            <button className="btn sm ghost" disabled={!result} onClick={() => result && download(`thil-results-${sc.analysis.date}.csv`, resultsToCSV(sc, result), 'text/csv')}>{t('Download results CSV')}</button>
            <button className="btn sm ghost" onClick={() => fileRef.current?.click()}>{t('Import scenario JSON')}</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
            <button className="btn sm ghost" onClick={screenshot} disabled={!webgl}>{t('Export scene PNG')}</button>
            <Link className="btn sm primary" to="/report">{t('Open assessment')}</Link>
          </div>
        </section>
      </aside>

      <main className="stage-wrap">
        <div className="stage" data-mode={mode}>
          {webgl ? (
            <Suspense fallback={<div className="stage-loading eyebrow">{t('Loading 3D courtyard…')}</div>}>
              <StudioCanvas onHeading={onHeading} />
            </Suspense>
          ) : (
            <FallbackPlan />
          )}
          <div className="hud tl">
            <div className="toolbar" role="toolbar" aria-label={t('Design tools')}>
              <button onClick={() => togglePanel('left')} aria-pressed={panels.left} title={t('Site, sun and files panel ( [ )')}><Icon d={I.left} /><span>{t('Site')}</span></button>
              <span className="sep" />
              <button onClick={() => useStore.getState().undo()} disabled={!past} title={t('Undo (Ctrl+Z)')} data-testid="undo"><Icon d={I.undo} /><span className="sr">{t('Undo')}</span></button>
              <button onClick={() => useStore.getState().redo()} disabled={!future} title={t('Redo (Ctrl+Shift+Z)')} data-testid="redo"><Icon d={I.redo} /><span className="sr">{t('Redo')}</span></button>
              <span className="sep" />
              <button onClick={() => sel && useStore.getState().duplicateStructure(sel.id)} disabled={!sel || sel.existing} title={t('Duplicate selected (Ctrl+D)')}><Icon d={I.dup} /><span className="sr">{t('Duplicate')}</span></button>
              <button onClick={() => sel && useStore.getState().removeStructure(sel.id)} disabled={!sel} title={t('Delete selected (Del)')}><Icon d={I.del} /><span className="sr">{t('Delete')}</span></button>
              <button onClick={() => setView('detail')} disabled={!sel} title={t('Focus camera on the selected structure')}><Icon d={I.focus} /><span className="sr">{t('Focus')}</span></button>
              <button onClick={() => useStore.getState().setExplode(!explode)} disabled={!sel || sel.type === 'screen'} aria-pressed={explode} title={t('Exploded assembly view (illustrative)')} data-testid="explode"><Icon d={I.explode} /><span className="sr">{t('Explode')}</span></button>
              <span className="sep" />
              <button onClick={() => useStore.getState().setShowSunPath(!showSunPath)} aria-pressed={showSunPath} title={t('Show the computed sun path — drag the sun to change the time')} data-testid="sunpath"><Icon d={I.sun} /><span>{t('Sun path')}</span></button>
              <span className="sep" />
              <button onClick={() => togglePanel('right')} aria-pressed={panels.right} title={t('Results and design panel ( ] )')}><Icon d={I.right} /><span>{t('Panel')}</span></button>
            </div>
            <div className="seg" role="group" aria-label={t('Visualisation mode')}>
              {MODES.map((m) => (
                <button key={m.id} aria-pressed={mode === m.id} title={t(m.hint)} onClick={() => setMode(m.id)} data-testid={`mode-${m.id}`}>
                  {t(m.label)}
                </button>
              ))}
            </div>
            {mode === 'analysis' && (
              <div className="seg sub" role="group" aria-label={t('Overlay type')}>
                <button aria-pressed={overlay === 'period'} onClick={() => setOverlay('period')}>{t('Period shade %')}</button>
                <button aria-pressed={overlay === 'instant'} onClick={() => setOverlay('instant')}>{t('Instant')}</button>
              </div>
            )}
            <ModeLegend mode={mode} overlay={overlay} />
          </div>
          <div className="hud br">
            <div className="seg views" role="group" aria-label={t('Camera view')}>
              {VIEWS.map((v) => (
                <button key={v.id} aria-pressed={view === v.id} onClick={() => setView(v.id)} data-testid={`view-${v.id}`} title={t(v.hint)} disabled={v.id === 'detail' && !sel}>
                  {t(v.label)}
                </button>
              ))}
              <button onClick={() => setView(view)} title={t('Reset camera to the selected view')}>{t('Reset')}</button>
            </div>
            <div className="compass" aria-label={t('North indicator')} dir="ltr"><span className="nlabel">N</span>
              <div ref={compassRef} className="needle">
                <svg viewBox="0 0 40 40" width="44" height="44"><path d="M20 3 L25 20 L20 17 L15 20 Z" fill="#242b29" /><path d="M20 37 L25 20 L20 23 L15 20 Z" fill="none" stroke="#242b29" /></svg>
              </div>
            </div>
          </div>
          <div className="hud bl">
            <span className="hint">{webgl ? t('Drag to orbit · scroll to zoom · click a structure, then drag it or its handles · drag the sun to change the time') : t('WebGL unavailable — plan view fallback')}</span>
          </div>
          {msg && <div className="toast" role="status">{msg}</div>}
        </div>
        <div className="dock">
          <Timeline />
          <InstantBar time={time} />
        </div>
      </main>

      <aside className="rail right" aria-label={t('Design, activity and optimisation')} aria-hidden={!panels.right || undefined}>
        <MetricsPanel />
        <div className="tabs" role="tablist">
          {(['design', 'activity', 'optimise'] as Tab[]).map((tb) => (
            <button key={tb} role="tab" aria-selected={tab === tb} onClick={() => setTab(tb)} data-testid={`tab-${tb}`}>
              {t('design' === tb ? 'Design' : tb === 'activity' ? 'Activity' : 'Optimise')}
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
  const t = useT();
  if (mode === 'analysis')
    return (
      <div className="legend">
        <span className="ramp" />
        <span className="num">{t(overlay === 'period' ? 'direct sun all period' : 'sunlit')}</span>
        <span className="num">{t(overlay === 'period' ? 'shaded all period' : 'shaded')}</span>
      </div>
    );
  if (mode === 'solar') return <div className="legend plain">{t('Dashed outlines = analytically projected structure shadows')}</div>;
  if (mode === 'activity') return <div className="legend plain">{t('Bold = zone in use now · weight w = your priority')}</div>;
  return null;
}

function InstantBar({ time }: { time: number }) {
  const sc = useStore((s) => s.scenario);
  const t = useT();
  const inst = instantShade(sc, time);
  return (
    <div className="instant num" aria-live="polite">
      <span className="eyebrow">{t('Now')}</span>
      {inst.coverage === null ? (
        <span>{t('Sun below horizon — no direct sun to shade (not counted as useful shade)')}</span>
      ) : (
        <>
          <span>{t('coverage {p}%', { p: (inst.coverage * 100).toFixed(0) })}</span>
          {sc.zones.map((z, i) => (
            <span key={z.id} className={inst.zones[i].weight > 0 ? 'on' : ''}>
              <i style={{ background: z.color }} />
              {t.l(z.name)} {inst.zones[i].shade === null ? '—' : `${Math.round(inst.zones[i].shade! * 100)}%`}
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
  const t = useT();
  const inst = instantShade(sc, time);
  const vals = mode === 'analysis' && r ? r.cellShade : Float32Array.from(inst.mask);
  return (
    <div className="fallback">
      <ShadeMap scenario={sc} values={vals} grid={inst.grid} width={640} label={t(mode === 'analysis' ? 'Period shade fraction (plan view)' : 'Instantaneous shade (plan view)')} />
      <p className="note">{t('Your browser could not start WebGL, so THIL shows the same engine results as a plan. All analysis, editing via the panels, optimisation and exports still work.')}</p>
    </div>
  );
}
