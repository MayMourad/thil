import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { defaultScenario } from '../engine/scene';
import { defaultOptimizeConfig, type OptimizeConfig, type OptimizeResult } from '../engine/optimize';
import { engine } from '../engine/client';
import { validateStructure, STRUCTURE_LIMITS } from '../engine/geometry';
import type { AnalysisResult } from '../engine/analysis';
import type { ActivityZone, Scenario, Structure, StructureType } from '../engine/types';

export type Mode = 'architectural' | 'solar' | 'analysis' | 'activity';
export type ViewPreset = 'perspective' | 'top' | 'east' | 'west' | 'eye';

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
}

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
        set((s) => ({ scenario: { ...s.scenario, structures: [...s.scenario.structures, st] }, selectedId: st.id, pulseId: st.id }));
      },
      updateStructure: (id, p) =>
        set((s) => ({
          scenario: { ...s.scenario, structures: s.scenario.structures.map((st) => (st.id === id ? { ...st, ...p } : st)) },
        })),
      removeStructure: (id) =>
        set((s) => ({
          scenario: { ...s.scenario, structures: s.scenario.structures.filter((st) => st.id !== id) },
          selectedId: s.selectedId === id ? null : s.selectedId,
        })),
      updateZone: (id, p) =>
        set((s) => ({ scenario: { ...s.scenario, zones: s.scenario.zones.map((z) => (z.id === id ? { ...z, ...p } : z)) } })),
      resetScene: () => {
        const sc = defaultScenario();
        set({ scenario: sc, selectedId: null, opt: { status: 'idle', progress: 0, result: null, config: defaultOptimizeConfig(sc) } });
      },
      loadScenario: (sc) =>
        set({ scenario: structuredClone(sc), selectedId: null, opt: { ...get().opt, status: 'idle', result: null, config: { ...defaultOptimizeConfig(sc), ...pick(get().opt.config) } } }),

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
      partialize: (s) => ({ scenario: s.scenario, saved: s.saved, time: s.time, mode: s.mode, opt: { ...s.opt, status: s.opt.status === 'running' ? 'idle' : s.opt.status, progress: 0 } }),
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
