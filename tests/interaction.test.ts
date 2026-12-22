import { describe, expect, it, beforeEach } from 'vitest';
import { useStore } from '../src/state/store';
import { defaultScenario } from '../src/engine/scene';
import { analyse } from '../src/engine/analysis';
import { optimize, defaultOptimizeConfig } from '../src/engine/optimize';
import { structureCost } from '../src/engine/cost';

const S = () => useStore.getState();

describe('direct manipulation state', () => {
  beforeEach(() => {
    S().loadScenario(defaultScenario());
  });

  it('undo / redo restores structure edits exactly', () => {
    const n0 = S().scenario.structures.length;
    S().addStructure('canopy');
    const id = S().selectedId!;
    expect(S().scenario.structures.length).toBe(n0 + 1);
    S().checkpoint(`s:${id}`, true);
    S().tryUpdateStructure(id, { cx: 2, cz: 4 });
    S().tryUpdateStructure(id, { cx: 3, cz: 4 });
    S().checkpoint(`s:${id}`, false);
    expect(S().scenario.structures.find((s) => s.id === id)!.cx).toBe(3);
    S().undo(); // undo the whole drag gesture
    const st = S().scenario.structures.find((s) => s.id === id)!;
    expect(st.cx).not.toBe(3);
    S().undo(); // undo the placement
    expect(S().scenario.structures.length).toBe(n0);
    S().redo();
    S().redo();
    expect(S().scenario.structures.find((s) => s.id === id)!.cx).toBe(3);
  });

  it('refuses placements that leave the courtyard or overlap a building', () => {
    S().addStructure('canopy');
    const id = S().selectedId!;
    const before = { ...S().scenario.structures.find((s) => s.id === id)! };
    expect(S().tryUpdateStructure(id, { cx: -22, cz: 0 })).not.toBeNull(); // west wing
    expect(S().tryUpdateStructure(id, { cx: 0, cz: 30 })).toBe('outside-boundary');
    expect(S().tryUpdateStructure(id, { width: 40 })).toBe('invalid-geometry');
    const after = S().scenario.structures.find((s) => s.id === id)!;
    expect(after).toEqual(before);
  });

  it('duplicate places a non-overlapping copy', () => {
    S().addStructure('pergola');
    const id = S().selectedId!;
    S().duplicateStructure(id);
    const sts = S().scenario.structures.filter((s) => s.type === 'pergola');
    expect(sts.length).toBe(2);
    expect(sts[0].cx !== sts[1].cx || sts[0].cz !== sts[1].cz).toBe(true);
  });
});

describe('optimiser gallery', () => {
  it('each gallery candidate reproduces its reported USI and cost when analysed from scratch', () => {
    const sc = defaultScenario();
    const r = optimize(sc, defaultOptimizeConfig(sc));
    expect(r.gallery.length).toBeGreaterThan(2);
    expect(r.gallery[0].usi).toBeCloseTo(r.rounds[0].bestUsi, 9);
    for (const c of r.gallery) {
      expect(c.cost).toBeLessThanOrEqual(sc.budget);
      expect(structureCost(c.st, sc.cost).total).toBeCloseTo(c.cost, 6);
      const usi = analyse({ ...sc, structures: [...sc.structures, c.st] }).overall.usi!;
      expect(usi).toBeCloseTo(c.usi, 6);
    }
  });

  it('pair search never does worse than greedy and finds the canopy + screen combination at AED 80k', () => {
    const sc = { ...defaultScenario(), budget: 80000 };
    const r = optimize(sc, { ...defaultOptimizeConfig(sc), types: ['canopy', 'pergola', 'screen'] });
    expect(r.pairSearch).not.toBeNull();
    expect(r.proposedUsi!).toBeGreaterThanOrEqual(r.pairSearch!.greedyUsi! - 1e-9);
    expect(r.verifiedUsi!).toBeCloseTo(r.proposedUsi!, 6);
    expect(r.totalCost).toBeLessThanOrEqual(80000);
    expect(r.added.map((s) => s.type).sort()).toEqual(['canopy', 'screen']);
  }, 60000);

  it('default AED 60k result is unchanged: one 16 × 10 m canopy, USI 50.6', () => {
    const sc = defaultScenario();
    const r = optimize(sc, defaultOptimizeConfig(sc));
    expect(r.verifiedUsi!).toBeCloseTo(50.641, 2);
    expect(r.totalCost).toBe(58200);
    expect(r.pairSearch!.improvedOnGreedy).toBe(false);
  });
});
