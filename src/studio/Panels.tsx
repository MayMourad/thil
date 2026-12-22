import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import { DATE_PRESETS, LOCATION_PRESETS } from '../engine/scene';
import { fmtMinutes, parseHHMM, parseISODate } from '../engine/solar';
import { STRUCTURE_LIMITS, footprint, placementIssue, validateStructure } from '../engine/geometry';
import { fmtAED, interventionCost, structureCost } from '../engine/cost';
import type { Scenario, Structure, StructureType } from '../engine/types';

const TYPE_LABEL: Record<StructureType, string> = { canopy: 'Flat canopy', pergola: 'Solid-roof pergola', screen: 'Vertical screen' };

export function Section({ title, kicker, children, id }: { title: string; kicker?: string; children: ReactNode; id?: string }) {
  return (
    <section className="psec" id={id}>
      <header>
        {kicker && <span className="eyebrow">{kicker}</span>}
        <h3>{title}</h3>
      </header>
      {children}
    </section>
  );
}

function Num({ label, value, onChange, step = 0.5, min, max, unit }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string }) {
  return (
    <label className="field">
      <span className="lab">
        {label}
        <span className="num">{unit}</span>
      </span>
      <input type="number" value={Number.isFinite(value) ? value : ''} step={step} min={min} max={max} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

function Slider({ label, value, onChange, min, max, step, unit }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; unit: string }) {
  return (
    <label className="field slider">
      <span className="lab">
        {label}
        <span className="num ink">
          {value.toFixed(step < 1 ? 2 : 0)} {unit}
        </span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} aria-label={`${label} (${unit})`} />
    </label>
  );
}

/* ------------------------------------------------------------------ site & sun */
export function SitePanel() {
  const sc = useStore((s) => s.scenario);
  const patchLocation = useStore((s) => s.patchLocation);
  const patchAnalysis = useStore((s) => s.patchAnalysis);
  const patchScenario = useStore((s) => s.patchScenario);
  const [dateDraft, setDateDraft] = useState(sc.analysis.date);
  const dateOk = parseISODate(dateDraft) !== null;
  const loc = sc.location;
  const locErr = !(loc.latitude >= -90 && loc.latitude <= 90) || !(loc.longitude >= -180 && loc.longitude <= 180);

  return (
    <>
      <Section title="Location">
        <label className="field">
          <span className="lab">Preset</span>
          <select
            value={LOCATION_PRESETS.find((p) => p.latitude === loc.latitude && p.longitude === loc.longitude)?.label ?? 'custom'}
            onChange={(e) => {
              const p = LOCATION_PRESETS.find((x) => x.label === e.target.value);
              if (p) patchLocation({ ...p });
            }}
          >
            {LOCATION_PRESETS.map((p) => (
              <option key={p.label}>{p.label}</option>
            ))}
            <option value="custom">Custom coordinates</option>
          </select>
        </label>
        <div className="row3">
          <Num label="Lat" unit="°N" step={0.01} value={loc.latitude} onChange={(v) => patchLocation({ latitude: v, label: 'Custom coordinates' })} />
          <Num label="Lon" unit="°E" step={0.01} value={loc.longitude} onChange={(v) => patchLocation({ longitude: v, label: 'Custom coordinates' })} />
          <Num label="UTC" unit="h" step={0.5} value={loc.utcOffsetHours} onChange={(v) => patchLocation({ utcOffsetHours: v })} />
        </div>
        {locErr && <p className="err">Latitude must be −90…90 and longitude −180…180.</p>}
        <p className="note">Courtyard geometry is a representative hypothetical model, not a survey of any named school.</p>
      </Section>

      <Section title="Date & period">
        <div className="chips" role="group" aria-label="Seasonal presets">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.id}
              className={`chip ${sc.analysis.date === p.date ? 'on' : ''}`}
              title={p.note}
              onClick={() => {
                setDateDraft(p.date);
                patchAnalysis({ date: p.date });
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="field">
          <span className="lab">Analysis date</span>
          <input
            type="date"
            value={dateDraft}
            onChange={(e) => {
              setDateDraft(e.target.value);
              if (parseISODate(e.target.value)) patchAnalysis({ date: e.target.value });
            }}
          />
        </label>
        {!dateOk && <p className="err">Enter a valid calendar date.</p>}
        <div className="row2">
          <label className="field">
            <span className="lab">From</span>
            <input type="time" value={fmtMinutes(sc.analysis.startMin)} onChange={(e) => { const m = parseHHMM(e.target.value); if (m !== null && m < sc.analysis.endMin) patchAnalysis({ startMin: m }); }} />
          </label>
          <label className="field">
            <span className="lab">To</span>
            <input type="time" value={fmtMinutes(sc.analysis.endMin)} onChange={(e) => { const m = parseHHMM(e.target.value); if (m !== null && m > sc.analysis.startMin) patchAnalysis({ endMin: m }); }} />
          </label>
        </div>
        <div className="row2">
          <label className="field">
            <span className="lab">Time step</span>
            <select value={sc.analysis.stepMin} onChange={(e) => patchAnalysis({ stepMin: +e.target.value })}>
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
              <option value={15}>15 min</option>
            </select>
          </label>
          <label className="field">
            <span className="lab">Grid resolution</span>
            <select value={sc.analysis.cell} onChange={(e) => patchAnalysis({ cell: +e.target.value })}>
              <option value={1}>1.0 m (standard)</option>
              <option value={0.5}>0.5 m (high)</option>
              <option value={0.25}>0.25 m (very high)</option>
            </select>
          </label>
        </div>
      </Section>

      <Section title="Budget">
        <Slider label="Intervention budget" unit="AED" min={0} max={200000} step={5000} value={sc.budget} onChange={(v) => patchScenario({ budget: v })} />
        <CostAssumptionsEditor />
      </Section>
    </>
  );
}

function CostAssumptionsEditor() {
  const sc = useStore((s) => s.scenario);
  const patch = useStore((s) => s.patchScenario);
  const [open, setOpen] = useState(false);
  const c = sc.cost;
  return (
    <div className="disclose">
      <button className="linkbtn" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '−' : '+'} Cost assumptions (illustrative, editable)
      </button>
      {open && (
        <div className="grid2">
          <Num label="Canopy" unit="AED/m²" step={10} value={c.ratePerM2.canopy} onChange={(v) => patch({ cost: { ...c, ratePerM2: { ...c.ratePerM2, canopy: v } } })} />
          <Num label="Pergola" unit="AED/m²" step={10} value={c.ratePerM2.pergola} onChange={(v) => patch({ cost: { ...c, ratePerM2: { ...c.ratePerM2, pergola: v } } })} />
          <Num label="Screen" unit="AED/m² face" step={10} value={c.ratePerM2.screen} onChange={(v) => patch({ cost: { ...c, ratePerM2: { ...c.ratePerM2, screen: v } } })} />
          <Num label="Fixed / structure" unit="AED" step={500} value={c.fixedPerStructure} onChange={(v) => patch({ cost: { ...c, fixedPerStructure: v } })} />
          <Num label="Per post" unit="AED" step={100} value={c.perPost} onChange={(v) => patch({ cost: { ...c, perPost: v } })} />
          <Num label="Height factor" unit="/m >3 m" step={0.01} value={c.heightFactorPerM} onChange={(v) => patch({ cost: { ...c, heightFactorPerM: v } })} />
          <p className="note span2">Planning assumptions for comparing options — not contractor quotations.</p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ design */
const CATALOGUE: { type: StructureType; name: string; note: string; dims: string; proto: Structure }[] = [
  {
    type: 'canopy', name: 'Fabric canopy', dims: '8 × 6 m · h 4.0 m',
    note: 'Ivory membrane on a slim steel frame. Analysed as a flat opaque roof.',
    proto: { id: 'proto-c', type: 'canopy', cx: 0, cz: 0, width: 8, length: 6, height: 4, rotationDeg: 0 },
  },
  {
    type: 'pergola', name: 'Timber pergola', dims: '8 × 6 m · h 3.2 m',
    note: 'Solid timber roof deck on timber posts. Open-slat versions are not modelled.',
    proto: { id: 'proto-p', type: 'pergola', cx: 0, cz: 0, width: 8, length: 6, height: 3.2, rotationDeg: 0 },
  },
  {
    type: 'screen', name: 'Vertical screen', dims: '6 m long · 0.3–3.0 m',
    note: 'Opaque upright panel against low morning or afternoon sun.',
    proto: { id: 'proto-s', type: 'screen', cx: 0, cz: 0, width: 6, length: 0.2, height: 3, base: 0.3, rotationDeg: 0 },
  },
];

/** Line-drawn axonometric of each supported structure (what the engine analyses is shaded). */
function TypeGlyph({ type }: { type: StructureType }) {
  const ink = '#242b29';
  if (type === 'screen')
    return (
      <svg viewBox="0 0 96 64" aria-hidden="true">
        <path d="M14 50 L60 36 L84 44 L38 58 Z" fill="none" stroke={ink} strokeOpacity=".25" />
        <path d="M24 46 L24 18 L70 4 L70 32 Z" fill="#b98458" fillOpacity=".55" stroke={ink} />
        <path d="M24 46 L70 32" stroke={ink} />
        {[30, 42, 54, 64].map((x, i) => <path key={i} d={`M${x} ${44 - i * 3.6} L${x} ${50 - i * 3.6}`} stroke={ink} />)}
      </svg>
    );
  const roof = type === 'pergola' ? '#c08a58' : '#f1eadc';
  return (
    <svg viewBox="0 0 96 64" aria-hidden="true">
      <path d="M10 48 L50 36 L86 46 L46 58 Z" fill="#526d63" fillOpacity=".14" stroke={ink} strokeOpacity=".25" />
      {[[18, 46], [50, 37], [78, 45], [46, 56]].map(([x, y], i) => <path key={i} d={`M${x} ${y} L${x} ${y - 26}`} stroke={ink} strokeWidth="1.4" />)}
      <path d="M12 20 L50 9 L84 19 L46 31 Z" fill={roof} stroke={ink} strokeWidth="1.2" />
      {type === 'pergola' && [0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${19 + i * 7} ${18 + i * 2.2} L${53 + i * 7} ${8 + i * 2.2}`} stroke={ink} strokeOpacity=".45" />)}
    </svg>
  );
}

function Catalogue({ onPlace }: { onPlace: (t: StructureType) => void }) {
  const cost = useStore((s) => s.scenario.cost);
  return (
    <div className="catalogue" role="list" aria-label="Intervention catalogue">
      {CATALOGUE.map((c) => (
        <div className="cat" role="listitem" key={c.type}>
          <TypeGlyph type={c.type} />
          <div className="cat-body">
            <b>{c.name}</b>
            <span className="num muted">{c.dims} · ≈ {fmtAED(structureCost(c.proto, cost).total)}</span>
            <p>{c.note}</p>
          </div>
          <button className="btn sm ghost" onClick={() => onPlace(c.type)} data-testid={`add-${c.type}`} aria-label={`Place ${c.name.toLowerCase()}`}>
            Place
          </button>
        </div>
      ))}
    </div>
  );
}

export function DesignPanel() {
  const sc = useStore((s) => s.scenario);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const add = useStore((s) => s.addStructure);
  const reset = useStore((s) => s.resetScene);
  const total = interventionCost(sc.structures, sc.cost);
  const sel = sc.structures.find((s) => s.id === selectedId) ?? null;

  return (
    <>
      <Section title="Shading interventions">
        <Catalogue onPlace={add} />
        <ul className="slist">
          {sc.structures.map((st) => (
            <li key={st.id}>
              <button className={`sitem ${st.id === selectedId ? 'on' : ''}`} onClick={() => select(st.id)}>
                <span>
                  {st.label ?? st.id}
                  {st.existing && <em> existing</em>}
                </span>
                <span className="num muted">
                  {st.width}×{st.type === 'screen' ? `${st.height}h` : st.length} m
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="costline">
          <span>Proposed intervention cost</span>
          <b className="num">{fmtAED(total)}</b>
        </div>
        <div className={`budgetbar ${total > sc.budget ? 'over' : ''}`} aria-label={`Budget used ${Math.round((total / Math.max(1, sc.budget)) * 100)} percent`}>
          <i style={{ width: `${Math.min(100, (total / Math.max(1, sc.budget)) * 100)}%` }} />
        </div>
        <p className="note">
          {total > sc.budget ? 'Over budget. ' : ''}Budget {fmtAED(sc.budget)} · existing structures are not costed.
        </p>
        <button className="linkbtn" onClick={reset}>Reset scene to the representative baseline</button>
      </Section>
      {sel && <Inspector st={sel} />}
    </>
  );
}

function Inspector({ st }: { st: Structure }) {
  const update = useStore((s) => s.updateStructure);
  const remove = useStore((s) => s.removeStructure);
  const sc = useStore((s) => s.scenario);
  const lim = STRUCTURE_LIMITS[st.type];
  const errs = validateStructure(st);
  const bounds = { minX: sc.site.minX, maxX: sc.site.maxX, minZ: sc.site.minZ, maxZ: sc.site.maxZ };
  const issue = placementIssue(st, bounds, sc.site, sc.structures);
  const cost = structureCost(st, sc.cost);
  const p = (k: keyof Structure) => (v: number) => update(st.id, { [k]: v } as Partial<Structure>);
  const fp = footprint(st);
  return (
    <Section title={st.label ?? 'Structure'} kicker={`Inspector · ${TYPE_LABEL[st.type]}`}>
      <div className="grid2">
        <Slider label="East ↔ West  x" unit="m" min={sc.site.minX} max={sc.site.maxX} step={0.25} value={st.cx} onChange={p('cx')} />
        <Slider label="North ↔ South  z" unit="m" min={sc.site.minZ} max={sc.site.maxZ} step={0.25} value={st.cz} onChange={p('cz')} />
        <Slider label={st.type === 'screen' ? 'Length' : 'Width'} unit="m" min={lim.minW} max={lim.maxW} step={0.5} value={st.width} onChange={p('width')} />
        {st.type !== 'screen' ? (
          <Slider label="Depth" unit="m" min={lim.minL} max={lim.maxL} step={0.5} value={st.length} onChange={p('length')} />
        ) : (
          <Slider label="Base clearance" unit="m" min={0} max={Math.max(0, st.height - 0.5)} step={0.1} value={st.base ?? 0} onChange={p('base')} />
        )}
        <Slider label={st.type === 'screen' ? 'Top height' : 'Roof height'} unit="m" min={lim.minH} max={lim.maxH} step={0.1} value={st.height} onChange={p('height')} />
        <Slider label="Rotation" unit="°" min={0} max={179} step={1} value={st.rotationDeg} onChange={p('rotationDeg')} />
      </div>
      <dl className="specs num">
        <div><dt>Footprint</dt><dd>{st.type === 'screen' ? `${st.width.toFixed(1)} m × ${(st.height - (st.base ?? 0)).toFixed(1)} m face` : `${(st.width * st.length).toFixed(1)} m²`}</dd></div>
        <div><dt>Posts</dt><dd>{cost.posts}</dd></div>
        <div><dt>Est. cost</dt><dd>{st.existing ? 'existing — not costed' : fmtAED(cost.total)}</dd></div>
        <div><dt>Corners</dt><dd title={fp.map(([x, z]) => `(${x.toFixed(1)}, ${z.toFixed(1)})`).join(' ')}>{fp.length} · hover</dd></div>
      </dl>
      {errs.length > 0 && <p className="err">{errs.join(' · ')} — excluded from analysis until fixed.</p>}
      {!errs.length && issue && <p className="warn">Placement check: {issue.replace(/-/g, ' ')}.</p>}
      <p className="note">In the scene: drag the structure to move it, the white handles to resize, the ring knob to rotate and the arrow to set height. Shift gives finer steps; placements that leave the courtyard or overlap a building or structure are refused. Posts are drawn for realism; the analysis models the opaque roof or panel only.</p>
      <div className="addrow">
        <button className="btn sm ghost" onClick={() => useStore.getState().duplicateStructure(st.id)} disabled={st.existing}>Duplicate</button>
        <button className="btn sm ghost danger" onClick={() => remove(st.id)}>Remove structure</button>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ activity */
export function ActivityPanel() {
  const sc = useStore((s) => s.scenario);
  const updateZone = useStore((s) => s.updateZone);
  return (
    <Section title="Activity priorities" kicker="Who uses which space, when">
      <p className="note">
        Weights express <b>your</b> priorities for each zone while it is in use. Schedules are illustrative and editable — not observed occupancy.
      </p>
      {sc.zones.map((z) => (
        <div key={z.id} className="zone">
          <div className="zhead">
            <i style={{ background: z.color }} />
            <b>{z.name}</b>
            <span className="num muted">{(z.maxX - z.minX) * (z.maxZ - z.minZ)} m²</span>
          </div>
          <Slider label="Priority weight" unit="" min={0} max={5} step={1} value={z.priority} onChange={(v) => updateZone(z.id, { priority: v })} />
          <div className="sched">
            {z.schedule.map((w, k) => (
              <div key={k} className="win">
                <input type="time" aria-label={`${z.name} window ${k + 1} start`} value={fmtMinutes(w.start)} onChange={(e) => { const m = parseHHMM(e.target.value); if (m !== null && m < w.end) updateZone(z.id, { schedule: z.schedule.map((x, i) => (i === k ? { ...x, start: m } : x)) }); }} />
                <span>–</span>
                <input type="time" aria-label={`${z.name} window ${k + 1} end`} value={fmtMinutes(w.end)} onChange={(e) => { const m = parseHHMM(e.target.value); if (m !== null && m > w.start) updateZone(z.id, { schedule: z.schedule.map((x, i) => (i === k ? { ...x, end: m } : x)) }); }} />
                <span className="muted wl">{w.label}</span>
                <button className="x" aria-label="Remove window" onClick={() => updateZone(z.id, { schedule: z.schedule.filter((_, i) => i !== k) })}>×</button>
              </div>
            ))}
            <button className="linkbtn" onClick={() => updateZone(z.id, { schedule: [...z.schedule, { start: 10 * 60, end: 10 * 60 + 30, label: 'Custom' }] })}>
              + add use window
            </button>
          </div>
        </div>
      ))}
    </Section>
  );
}

/* ------------------------------------------------------------------ optimise */
export function OptimisePanel() {
  const sc = useStore((s) => s.scenario);
  const opt = useStore((s) => s.opt);
  const setCfg = useStore((s) => s.setOptConfig);
  const run = useStore((s) => s.runOptimization);
  const apply = useStore((s) => s.applyRecommendation);
  const saveComparison = useStore((s) => s.saveComparison);
  const patchScenario = useStore((s) => s.patchScenario);
  const cfg = opt.config;
  const r = opt.result;
  const weighted = sc.zones.filter((z) => z.priority > 0);
  const applied = r?.added.length ? sc.structures.some((s) => s.label?.startsWith('Recommended')) : false;

  return (
    <Section title="Find the best shade for the budget">
      <div className="grid2">
        <Slider label="Budget" unit="AED" min={0} max={200000} step={5000} value={sc.budget} onChange={(v) => patchScenario({ budget: v })} />
        <Slider label="Max new structures" unit="" min={1} max={3} step={1} value={cfg.maxStructures} onChange={(v) => setCfg({ maxStructures: v })} />
      </div>
      <fieldset className="checks">
        <legend className="eyebrow">Eligible types</legend>
        {(['canopy', 'pergola', 'screen'] as StructureType[]).map((t) => (
          <label key={t}>
            <input type="checkbox" checked={cfg.types.includes(t)} onChange={(e) => setCfg({ types: e.target.checked ? [...cfg.types, t] : cfg.types.filter((x) => x !== t) })} />
            {TYPE_LABEL[t]}
          </label>
        ))}
      </fieldset>
      <fieldset className="checks">
        <legend className="eyebrow">Zones in the objective</legend>
        {weighted.map((z) => (
          <label key={z.id}>
            <input type="checkbox" checked={cfg.zoneIds.includes(z.id)} onChange={(e) => setCfg({ zoneIds: e.target.checked ? [...cfg.zoneIds, z.id] : cfg.zoneIds.filter((x) => x !== z.id) })} />
            {z.name} <span className="muted">(w {z.priority})</span>
          </label>
        ))}
      </fieldset>
      <div className="row2">
        <label className="field">
          <span className="lab">Search grid</span>
          <select value={cfg.coarseStep} onChange={(e) => setCfg({ coarseStep: +e.target.value })}>
            <option value={3}>3 m (fast)</option>
            <option value={2}>2 m (standard)</option>
            <option value={1.5}>1.5 m (thorough)</option>
          </select>
        </label>
        <label className="field">
          <span className="lab">Placement boundary</span>
          <select value="courtyard" disabled>
            <option value="courtyard">Courtyard, 0.5 m from walls</option>
          </select>
        </label>
      </div>
      <button className="btn primary wide" disabled={opt.status === 'running' || !cfg.types.length || !cfg.zoneIds.length} onClick={() => run()} data-testid="run-opt">
        {opt.status === 'running' ? `Evaluating candidates… ${Math.round(opt.progress * 100)}%` : 'Run candidate search'}
        <span className="arrow">→</span>
      </button>
      {opt.status === 'running' && (
        <div className="progress"><i style={{ width: `${opt.progress * 100}%` }} /></div>
      )}
      {opt.status === 'error' && <p className="err">{opt.error}</p>}
      {r && opt.status !== 'running' && <OptResult />}
      {r && r.feasible && (
        <div className="row2 gap">
          <button className="btn ochre" onClick={apply} disabled={applied} data-testid="apply-opt">
            {applied ? 'Applied to studio' : 'Apply to studio'}
          </button>
          <button
            className="btn ghost"
            onClick={() => saveComparison()}
            disabled={!applied}
          >
            Save for comparison
          </button>
        </div>
      )}
      {r && opt.status !== 'running' && r.gallery?.length > 0 && <CandidateGallery />}
      {r && <Link to="/results" className="linkbtn">Open scenario comparison →</Link>}
    </Section>
  );
}

/** Plan thumbnail drawn from the real scene geometry (not an illustration). */
export function PlanThumb({ sc, st, w = 132 }: { sc: Scenario; st?: Structure | null; w?: number }) {
  const x0 = -27, x1 = 26, z0 = -24, z1 = 16;
  const k = w / (x1 - x0);
  const P = (pts: [number, number][]) => pts.map(([x, z]) => `${((x - x0) * k).toFixed(1)},${((z - z0) * k).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${(z1 - z0) * k}`} width={w} aria-hidden="true" className="planthumb">
      <rect x={(sc.site.minX - x0) * k} y={(sc.site.minZ - z0) * k} width={(sc.site.maxX - sc.site.minX) * k} height={(sc.site.maxZ - sc.site.minZ) * k} fill="#efe8da" />
      {sc.zones.filter((z) => z.priority > 0).map((z) => (
        <rect key={z.id} x={(z.minX - x0) * k} y={(z.minZ - z0) * k} width={(z.maxX - z.minX) * k} height={(z.maxZ - z.minZ) * k} fill={z.color} fillOpacity={0.22} />
      ))}
      {sc.site.buildings.map((b) => (
        <rect key={b.id} x={(b.minX - x0) * k} y={(b.minZ - z0) * k} width={(b.maxX - b.minX) * k} height={(b.maxZ - b.minZ) * k} fill="#cdbca2" stroke="#242b29" strokeWidth={0.4} />
      ))}
      {sc.structures.map((x) => (
        <polygon key={x.id} points={P(footprint(x))} fill="none" stroke="#242b29" strokeWidth={0.6} strokeDasharray="1.5 1" />
      ))}
      {st && <polygon points={P(footprint(st))} fill="#c28b43" fillOpacity={0.85} stroke="#242b29" strokeWidth={0.7} />}
    </svg>
  );
}

function CandidateGallery() {
  const r = useStore((s) => s.opt.result)!;
  const sc = useStore((s) => s.scenario);
  const budget = sc.budget;
  return (
    <div className="gallery">
      <h4>Best distinct candidates evaluated</h4>
      <p className="note">Top result of each size, height and orientation family in the first search round, exactly as scored by the engine. Place one to try it in the scene.</p>
      <ol className="gal">
        {r.gallery.map((c, i) => (
          <li key={c.st.id} className={i === 0 ? 'best' : ''}>
            <PlanThumb sc={sc} st={c.st} />
            <div className="gal-meta num">
              <b>USI {c.usi.toFixed(1)}</b>
              <span>+{c.gain.toFixed(1)} pts</span>
              <span>{fmtAED(c.cost)}{c.cost > budget ? ' · over budget' : ''}</span>
              <span className="muted">{c.st.width}×{c.st.length} m {c.st.type}</span>
              <span className="muted">h {c.st.height} m · {c.st.rotationDeg}°</span>
            </div>
            <button className="btn sm ghost" onClick={() => useStore.getState().placeCandidate(c.st)} aria-label={`Place candidate ${i + 1}`}>Place</button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function OptResult() {
  const r = useStore((s) => s.opt.result)!;
  const rejected = Object.entries(r.rejected).filter(([, n]) => n > 0);
  return (
    <div className="optres" data-testid="opt-result">
      <div className="delta">
        <div>
          <span className="eyebrow">Baseline USI</span>
          <b className="num">{r.baselineUsi?.toFixed(1) ?? '—'}</b>
        </div>
        <span className="arr">→</span>
        <div>
          <span className="eyebrow">Best found</span>
          <b className="num ochre">{r.proposedUsi?.toFixed(1) ?? '—'}</b>
        </div>
        <div>
          <span className="eyebrow">Gain</span>
          <b className="num">{r.baselineUsi !== null && r.proposedUsi !== null ? `+${(r.proposedUsi - r.baselineUsi).toFixed(1)} pts` : '—'}</b>
        </div>
      </div>
      <p className={r.feasible ? 'note' : 'warn'}>{r.message}</p>
      {r.added.map((s, i) => (
        <p key={i} className="note num">
          {i + 1}. {s.type} {s.width}×{s.length} m · h {s.height} m · rot {s.rotationDeg}° · at ({s.cx}, {s.cz}) · {fmtAED(r.rounds[i]?.bestCost ?? 0)}
        </p>
      ))}
      <dl className="specs num">
        <div><dt>Candidates generated</dt><dd>{r.generated.toLocaleString()}</dd></div>
        <div><dt>Feasible &amp; evaluated</dt><dd>{r.evaluated.toLocaleString()}</dd></div>
        {rejected.map(([k, n]) => (
          <div key={k}><dt>Rejected · {k.replace(/-/g, ' ')}</dt><dd>{n.toLocaleString()}</dd></div>
        ))}
        <div><dt>Estimated cost</dt><dd>{fmtAED(r.totalCost)}</dd></div>
        <div><dt>Re-verified USI</dt><dd>{r.verifiedUsi?.toFixed(3) ?? '—'}</dd></div>
        {r.pairSearch && (
          <div><dt>Pairs checked</dt><dd>{r.pairSearch.pairsEvaluated.toLocaleString()} · {r.pairSearch.improvedOnGreedy ? 'better pair used' : 'greedy confirmed'}</dd></div>
        )}
        <div><dt>Search time</dt><dd>{(r.durationMs / 1000).toFixed(1)} s</dd></div>
      </dl>
      <p className="note">Deterministic bounded greedy search, then an exact check of every feasible pair among the strongest candidates: best design found within the tested grid, not a guaranteed global optimum.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ metrics */
export function MetricsPanel() {
  const a = useStore((s) => s.analysis);
  const sc = useStore((s) => s.scenario);
  const r = a.result;
  const cost = interventionCost(sc.structures, sc.cost);
  const sorted = useMemo(() => (r ? r.zones : []), [r]);
  return (
    <div className="metrics" aria-live="polite">
      <div className="m-head">
        <span className="eyebrow">Period result · {fmtMinutes(sc.analysis.startMin)}–{fmtMinutes(sc.analysis.endMin)}</span>
        {a.status === 'running' && <span className="eyebrow pulse">computing…</span>}
      </div>
      <div className="m-pair">
        <div className="m-big">
          <span className="eyebrow">Useful Shade Index</span>
          <b className="num" data-testid="usi">{r ? (r.overall.usi === null ? 'n/a' : r.overall.usi.toFixed(1)) : '—'}</b>
          <span className="cap">activity-weighted</span>
        </div>
        <div className="m-big alt">
          <span className="eyebrow">Overall coverage</span>
          <b className="num">{r ? `${(r.overall.coverage * 100).toFixed(1)}%` : '—'}</b>
          <span className="cap">all ground, unweighted</span>
        </div>
      </div>
      {r && (
        <table className="ztable num">
          <thead>
            <tr><th>Zone</th><th>w</th><th>shade</th><th>USI</th></tr>
          </thead>
          <tbody>
            {sorted.map((z) => (
              <tr key={z.id}>
                <td>{z.name}</td>
                <td>{z.priority}</td>
                <td>{(z.shadeFraction * 100).toFixed(0)}%</td>
                <td>{z.usi === null ? '—' : z.usi.toFixed(0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="m-foot num">
        <span>{fmtAED(cost)}</span>
        <span>{r ? `${r.overall.shadedAreaAvg.toFixed(0)} m² avg shade` : ''}</span>
        <span>{r ? `${r.cell} m grid` : ''}</span>
      </div>
      {r?.warnings.map((w) => <p key={w} className="warn">{w}</p>)}
    </div>
  );
}
