export interface StoryState { p: number; stage: number }

/** scroll-progress boundaries of the narrative stages (hero + 6 stages) */
export const BOUNDS = [0, 0.12, 0.28, 0.46, 0.6, 0.74, 0.88, 1];
export const stageOf = (p: number) => {
  let i = 0;
  while (i < BOUNDS.length - 2 && p >= BOUNDS[i + 1]) i++;
  return i;
};
