import { useEffect, useMemo, useState } from 'react';
import { useStore, baselineOf, scenarioKey } from '../state/store';
import { engine } from '../engine/client';
import { DATE_PRESETS } from '../engine/scene';
import type { AnalysisResult } from '../engine/analysis';
import type { Scenario } from '../engine/types';

export interface Option { id: string; name: string; scenario: Scenario }

/** Baseline vs a chosen proposal, both analysed by the engine (plus a seasonal sweep). */
export function useComparison(proposalId: string | null) {
  const saved = useStore((s) => s.saved);
  const current = useStore((s) => s.scenario);
  const baseline = useMemo(() => baselineOf({ saved, scenario: current }), [saved, current]);

  const options: Option[] = useMemo(() => {
    const o: Option[] = saved.filter((x) => x.kind === 'proposal').map((x) => ({ id: x.id, name: x.name, scenario: x.scenario }));
    const ck = scenarioKey(current);
    if (ck !== scenarioKey(baseline) && !o.some((x) => scenarioKey(x.scenario) === ck)) o.push({ id: 'current', name: 'Current studio scene', scenario: current });
    return o;
  }, [saved, current, baseline]);

  const chosen = options.find((o) => o.id === proposalId) ?? options[options.length - 1] ?? null;
  const [state, setState] = useState<{
    key: string;
    base: AnalysisResult | null;
    prop: AnalysisResult | null;
    seasonal: { label: string; date: string; base: number | null; prop: number | null }[];
    status: 'idle' | 'running' | 'done';
  }>({ key: '', base: null, prop: null, seasonal: [], status: 'idle' });

  const key = scenarioKey(baseline) + '|' + (chosen ? scenarioKey(chosen.scenario) : 'none');
  useEffect(() => {
    let alive = true;
    (async () => {
      setState((s) => ({ ...s, status: 'running' }));
      const base = await engine.analyse(baseline);
      const prop = chosen ? await engine.analyse(chosen.scenario) : null;
      if (!alive) return;
      setState({ key, base, prop, seasonal: [], status: 'running' });
      const seasonal = [];
      for (const p of DATE_PRESETS) {
        const b = await engine.analyse({ ...baseline, analysis: { ...baseline.analysis, date: p.date } });
        const q = chosen ? await engine.analyse({ ...chosen.scenario, analysis: { ...chosen.scenario.analysis, date: p.date } }) : null;
        seasonal.push({ label: p.label, date: p.date, base: b.overall.usi, prop: q?.overall.usi ?? null });
        if (!alive) return;
      }
      setState({ key, base, prop, seasonal, status: 'done' });
    })();
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return { baseline, options, chosen, ...state };
}
