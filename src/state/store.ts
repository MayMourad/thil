import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { defaultScenario } from '../engine/scene';
import { defaultOptimizeConfig, type OptimizeConfig, type OptimizeResult } from '../engine/optimize';
import { engine } from '../engine/client';
import { validateStructure, placementIssue, STRUCTURE_LIMITS, localToWorld, type PlacementIssue } from '../engine/geometry';
import type { AnalysisResult } from '../engine/analysis';
import type { ActivityZone, Scenario, Structure, StructureType } from '../engine/types';

export type Mode = 'architectural' | 'solar' | 'analysis' | 'activity';
export type ViewPreset = 'perspective' | 'top' | 'east' | 'west' | 'eye' | 'detail';

type Snapshot = Pick<Scenario, 'structures' | 'zones' | 'name'>;

export interface SavedScenario {
  id: string;
  name: string;
  kind: 'baseline' | 'proposal';
  scenario: Scenario;
  savedAt: string;
}

interface State {
  scenario: Scenario;
  time: number;
  playing: boolean;
  mode: Mode;
  overlay: 'instant' | 'period';
  selectedId: string | null;
  dragging: boolean;
  view: ViewPreset;
  viewNonce: number;
  saved: SavedScenario[];
  analysis: { status: 'idle' | 'running' | 'done' | 'error'; result: AnalysisResult | null; error?: string; key?: string };
  opt: { status: 'idle' | 'running' | 'done' | 'error'; progress: number; result: OptimizeResult | null; config: OptimizeConfig; error?: string };
  /** id of the structure that just changed — drives the transformation animation */
  pulseId: string | null;
  /** undo / redo stacks of design snapshots (structures, zones, name) */
  past: Snapshot[];
  future: Snapshot[];
  showSunPath: boolean;
  explode: boolean;
  panels: { left: boolean; right: boolean };
  /** last rejected placement, for visual feedback */
  blocked: { id: string; issue: PlacementIssue; at: number } | null;

  setTime: (t: number) => void;
  setPlaying: (p: boolean) => void;
  setMode: (m: Mode) => void;
  setOverlay: (o: 'instant' | 'period') => void;
  setView: (v: ViewPreset) => void;
  select: (id: string | null) => void;
  setDragging: (d: boolean) => void;
  patchScenario: (p: Partial<Scenario>) => void;
  patchAnalysis: (p: Partial<Scenario['analysis']>) => void;
  patchLocation: (p: Partial<Scenario['location']>) => void;
  addStructure: (type: StructureType) => void;
  updateStructure: (id: string, p: Partial<Structure>) => void;
  removeStructure: (id: string) => void;
  updateZone: (id: string, p: Partial<ActivityZone>) => void;
  resetScene: () => void;
  loadScenario: (sc: Scenario) => void;
  runAnalysis: () => Promise<void>;
  setOptConfig: (p: Partial<OptimizeConfig>) => void;
  runOptimization: () => Promise<OptimizeResult | null>;
  applyRecommendation: () => void;
  saveScenario: (kind: SavedScenario['kind'], name?: string, override?: Scenario) => SavedScenario;
  /** save baseline (scene without recommended structures, if none saved yet) and the current scene as a proposal */
  saveComparison: () => void;
  deleteSaved: (id: string) => void;
  undo: () => void;
  redo: () => void;
  /** record the current design before a gesture (drag, edit); coalesced per key */
  checkpoint: (key: string, hold?: boolean) => void;
  duplicateStructure: (id: string) => void;
  /** move/resize/rotate with placement constraints; returns the issue if rejected */
  tryUpdateStructure: (id: string, p: Partial<Structure>) => PlacementIssue | null;
  setShowSunPath: (v: boolean) => void;
  /** place one evaluated optimiser candidate into the scene (placement-checked) */
  placeCandidate: (st: Structure) => void;
  setExplode: (v: boolean) => void;
  togglePanel: (side: 'left' | 'right', v?: boolean) => void;
}

const HISTORY = 80;
const snap = (sc: Scenario): Snapshot => structuredClone({ structures: sc.structures, zones: sc.zones, name: sc.name });
let lastCp = { key: '', at: 0, hold: false };

let n = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${(n++).toString(36)}`;

export const scenarioKey = (sc: Scenario) => JSON.stringify([sc.location, sc.site, sc.zones, sc.structures, sc.analysis]);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      scenario: defaultScenario(),
      time: 7 * 60 + 30,
      playing: false,
      mode: 'architectural',
      overlay: 'period',
      selectedId: null,
      dragging: false,
      view: 'perspective',
      viewNonce: 0,
      saved: [],
      analysis: { status: 'idle', result: null },
      opt: { status: 'idle', progress: 0, result: null, config: defaultOptimizeConfig(defaultScenario()) },
      pulseId: null,
      past: [],
      future: [],
      showSunPath: true,
      explode: false,
      panels: { left: false, right: true },
      blocked: null,

      checkpoint: (key, hold = false) => {
        const now = Date.now();
        if (key && key === lastCp.key && (lastCp.hold || now - lastCp.at < 900)) {
          lastCp = { key, at: now, hold };
          return;
        }
        lastCp = { key, at: now, hold };
        set((s) => ({ past: [...s.past.slice(-HISTORY + 1), snap(s.scenario)], future: [] }));
      },
      undo: () => {
        const { past, scenario } = get();
        if (!past.length) return;
        const prev = past[past.length - 1];
        lastCp = { key: '', at: 0, hold: false };
        set((s) => ({
          past: s.past.slice(0, -1),
          future: [snap(scenario), ...s.future].slice(0, HISTORY),
          scenario: { ...s.scenario, ...structuredClone(prev) },
          selectedId: prev.structures.some((x) => x.id === s.selectedId) ? s.selectedId : null,
        }));
      },
      redo: () => {
        const { future, scenario } = get();
        if (!future.length) return;
        const next = future[0];
        lastCp = { key: '', at: 0, hold: false };
        set((s) => ({
          future: s.future.slice(1),
          past: [...s.past, snap(scenario)].slice(-HISTORY),
          scenario: { ...s.scenario, ...structuredClone(next) },
          selectedId: next.structures.some((x) => x.id === s.selectedId) ? s.selectedId : null,
        }));
      },
      duplicateStructure: (id) => {
        const { scenario } = get();
        const src = scenario.structures.find((x) => x.id === id);
        if (!src) return;
        const bounds = { minX: scenario.site.minX, maxX: scenario.site.maxX, minZ: scenario.site.minZ, maxZ: scenario.site.maxZ };
        // try offsets along the structure's own axes until a valid spot is found
        const span = src.type === 'screen' ? 1.5 : Math.max(src.width, src.length) + 1;
        for (const [u, v] of [[span, 0], [-span, 0], [0, span], [0, -span], [span, span], [-span, -span]]) {
          const [dx, dz] = localToWorld(u, v, src.rotationDeg);
          const st: Structure = { ...src, id: newId(src.type), existing: false, cx: Math.round((src.cx + dx) * 4) / 4, cz: Math.round((src.cz + dz) * 4) / 4, label: `${src.label ?? src.type} copy` };
          if (!placementIssue(st, bounds, scenario.site, scenario.structures)) {
            get().checkpoint('');
            set((s) => ({ scenario: { ...s.scenario, structures: [...s.scenario.structures, st] }, selectedId: st.id, pulseId: st.id }));
            return;
          }
        }
        set({ blocked: { id, issue: 'overlaps-structure', at: Date.now() } });
      },
      tryUpdateStructure: (id, p) => {
        const { scenario } = get();
        const cur = scenario.structures.find((x) => x.id === id);
        if (!cur) return null;
        const next = { ...cur, ...p };
        const bounds = { minX: scenario.site.minX, maxX: scenario.site.maxX, minZ: scenario.site.minZ, maxZ: scenario.site.maxZ };
        const issue = placementIssue(next, bounds, scenario.site, scenario.structures);
        if (issue) {
          set({ blocked: { id, issue, at: Date.now() } });
          return issue;
        }
        get().updateStructure(id, p);
        return null;
      },
      setShowSunPath: (v) => set({ showSunPath: v }),
      placeCandidate: (cand) => {
        const { scenario } = get();
        const st: Structure = { ...cand, id: newId('cand'), existing: false, label: `Candidate ${cand.type}` };
        const bounds = { minX: scenario.site.minX, maxX: scenario.site.maxX, minZ: scenario.site.minZ, maxZ: scenario.site.maxZ };
        const issue = placementIssue(st, bounds, scenario.site, scenario.structures);
        if (issue) { set({ blocked: { id: cand.id, issue, at: Date.now() } }); return; }
        get().checkpoint('');
        set((s) => ({ scenario: { ...s.scenario, structures: [...s.scenario.structures, st] }, selectedId: st.id, pulseId: st.id }));
      },
      setExplode: (v) => set({ explode: v }),
      togglePanel: (side, v) => set((s) => ({ panels: { ...s.panels, [side]: v ?? !s.panels[side] } })),

      setTime: (t) => set({ time: Math.max(0, Math.min(24 * 60 - 1, t)) }),
      setPlaying: (p) => set({ playing: p }),
      setMode: (m) => set({ mode: m }),
      setOverlay: (o) => set({ overlay: o }),
      setView: (v) => set((s) => ({ view: v, viewNonce: s.viewNonce + 1 })),
      select: (id) => set({ selectedId: id }),
      setDragging: (d) => set({ dragging: d }),
      patchScenario: (p) => set((s) => ({ scenario: { ...s.scenario, ...p } })),
      patchAnalysis: (p) => set((s) => ({ scenario: { ...s.scenario, analysis: { ...s.scenario.analysis, ...p } } })),
      patchLocation: (p) => set((s) => ({ scenario: { ...s.scenario, location: { ...s.scenario.location, ...p } } })),
      addStructure: (type) => {
        const lim = STRUCTURE_LIMITS[type];
        const st: Structure = {
          id: newId(type),
          type,
          cx: 0,
          cz: 3,
          width: type === 'screen' ? 6 : 8,
          length: type === 'screen' ? 0.2 : 6,
          height: type === 'screen' ? 3 : type === 'pergola' ? 3.2 : 4,
          base: type === 'screen' ? 0.3 : undefined,
          rotationDeg: 0,
          label: `${type[0].toUpperCase()}${type.slice(1)} ${get().scenario.structures.filter((s) => s.type === type).length + 1}`,
        };
        if (st.height < lim.minH) st.height = lim.minH;
        // first free spot near the courtyard centre
        const sc0 = get().scenario;
        const bounds = { minX: sc0.site.minX, maxX: sc0.site.maxX, minZ: sc0.site.minZ, maxZ: sc0.site.maxZ };
        outer: for (let r = 0; r <= 12; r += 2)
          for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
            const c = { ...st, cx: dx, cz: 3 + dz };
            if (!placementIssue(c, bounds, sc0.site, sc0.structures)) { st.cx = c.cx; st.cz = c.cz; break outer; }
          }
        get().checkpoint('');
        set((s) => ({ scenario: { ...s.scenario, structures: [...s.scenario.structures, st] }, selectedId: st.id, pulseId: st.id }));
      },
      updateStructure: (id, p) => {
        get().checkpoint(`s:${id}`);
        set((s) => ({
          scenario: { ...s.scenario, structures: s.scenario.structures.map((st) => (st.id === id ? { ...st, ...p } : st)) },
        }));
      },
      removeStructure: (id) => {
        get().checkpoint('');
        set((s) => ({
          scenario: { ...s.scenario, structures: s.scenario.structures.filter((st) => st.id !== id) },
          selectedId: s.selectedId === id ? null : s.selectedId,
        }));
      },
      updateZone: (id, p) => {
        get().checkpoint(`z:${id}`);
        set((s) => ({ scenario: { ...s.scenario, zones: s.scenario.zones.map((z) => (z.id === id ? { ...z, ...p } : z)) } }));
      },
      resetScene: () => {
        const sc = defaultScenario();
        get().checkpoint('');
        set({ scenario: sc, selectedId: null, opt: { status: 'idle', progress: 0, result: null, config: defaultOptimizeConfig(sc) } });
      },
      loadScenario: (sc) =>
        set({ scenario: structuredClone(sc), selectedId: null, past: [], future: [], opt: { ...get().opt, status: 'idle', result: null, config: { ...defaultOptimizeConfig(sc), ...pick(get().opt.config) } } }),

      runAnalysis: async () => {
        const sc = get().scenario;
        const key = scenarioKey(sc);
        set((s) => ({ analysis: { ...s.analysis, status: 'running' } }));
        try {
          const result = await engine.analyse(sc);
          if (scenarioKey(get().scenario) !== key) return; // stale
          set({ analysis: { status: 'done', result, key } });
        } catch (e) {
          set({ analysis: { status: 'error', result: null, error: (e as Error).message } });
        }
      },

      setOptConfig: (p) => set((s) => ({ opt: { ...s.opt, config: { ...s.opt.config, ...p } } })),
      runOptimization: async () => {
        const { scenario, opt } = get();
        // only the user's own existing/fixed structures stay; previously proposed ones remain as fixed context
        set({ opt: { ...opt, status: 'running', progress: 0, error: undefined } });
        try {
          const cfg = { ...opt.config, budget: scenario.budget };
          const result = await engine.optimize(scenario, cfg, (p) => set((s) => ({ opt: { ...s.opt, progress: p } })));
          set((s) => ({ opt: { ...s.opt, status: 'done', progress: 1, result, config: cfg } }));
          return result;
        } catch (e) {
          set((s) => ({ opt: { ...s.opt, status: 'error', error: (e as Error).message } }));
          return null;
        }
      },
      applyRecommendation: () => {
        const r = get().opt.result;
        if (!r || !r.added.length) return;
        const added = r.added.map((st, i) => ({ ...st, id: newId('proposed'), label: `Recommended ${st.type} ${i + 1}` }));
        added.forEach((a) => {
          if (validateStructure(a).length) throw new Error('Recommendation geometry invalid');
        });
        get().checkpoint('');
        set((s) => ({
          scenario: { ...s.scenario, structures: [...s.scenario.structures, ...added], name: 'Proposal — optimised intervention' },
          selectedId: added[0].id,
          pulseId: added[0].id,
        }));
      },
      saveScenario: (kind, name, override) => {
        const sc = structuredClone(override ?? get().scenario);
        const item: SavedScenario = {
          id: newId('saved'),
          kind,
          name: name ?? (kind === 'baseline' ? 'Baseline' : `Proposal ${get().saved.filter((x) => x.kind === 'proposal').length + 1}`),
          scenario: { ...sc, name: name ?? sc.name },
          savedAt: new Date().toISOString(),
        };
        set((s) => ({ saved: [...s.saved.filter((x) => !(kind === 'baseline' && x.kind === 'baseline')), item] }));
        return item;
      },
      saveComparison: () => {
        const st = get();
        if (!st.saved.some((x) => x.kind === 'baseline'))
          st.saveScenario('baseline', 'Baseline', { ...st.scenario, structures: st.scenario.structures.filter((s) => !s.label?.startsWith('Recommended')) });
        get().saveScenario('proposal');
      },
      deleteSaved: (id) => set((s) => ({ saved: s.saved.filter((x) => x.id !== id) })),
    }),
    {
      name: 'thil-studio-v1',
      partialize: (s) => ({ scenario: s.scenario, saved: s.saved, time: s.time, mode: s.mode, showSunPath: s.showSunPath, panels: s.panels, opt: { ...s.opt, status: s.opt.status === 'running' ? 'idle' : s.opt.status, progress: 0 } }),
    },
  ),
);

function pick(c: OptimizeConfig): Partial<OptimizeConfig> {
  return { types: c.types, maxStructures: c.maxStructures, coarseStep: c.coarseStep, minGain: c.minGain };
}

/** The baseline for comparison: a saved baseline, otherwise the current scene with only existing structures. */
export function baselineOf(state: Pick<State, 'saved' | 'scenario'>): Scenario {
  const b = state.saved.find((x) => x.kind === 'baseline');
  if (b) return b.scenario;
  return { ...state.scenario, name: 'Baseline (existing structures only)', structures: state.scenario.structures.filter((s) => s.existing) };
}
