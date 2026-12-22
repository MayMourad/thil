import { costArea, postCount } from './geometry';
import type { CostAssumptions, Structure } from './types';

/**
 * ILLUSTRATIVE planning assumptions (AED). These are NOT contractor quotations.
 * They are editable in the Studio and exported with every assessment.
 */
export const DEFAULT_COST: CostAssumptions = {
  currency: 'AED',
  ratePerM2: { canopy: 250, pergola: 550, screen: 400 },
  fixedPerStructure: 5000,
  perPost: 1500,
  heightFactorPerM: 0.06,
};

export interface CostBreakdown {
  area: number;
  areaCost: number;
  fixed: number;
  posts: number;
  postCost: number;
  heightMultiplier: number;
  total: number;
}

export function structureCost(st: Structure, c: CostAssumptions): CostBreakdown {
  const area = costArea(st);
  const heightMultiplier = 1 + c.heightFactorPerM * Math.max(0, st.height - 3);
  const areaCost = area * c.ratePerM2[st.type] * heightMultiplier;
  const posts = postCount(st);
  const postCost = posts * c.perPost;
  const total = Math.round(areaCost + c.fixedPerStructure + postCost);
  return { area, areaCost, fixed: c.fixedPerStructure, posts, postCost, heightMultiplier, total };
}

/** Cost of proposed (non-existing) structures only. Existing structures cost nothing to keep. */
export function interventionCost(structures: Structure[], c: CostAssumptions): number {
  return structures.filter((s) => !s.existing).reduce((sum, s) => sum + structureCost(s, c).total, 0);
}

export const fmtAED = (n: number) => `AED ${Math.round(n).toLocaleString('en-US')}`;
