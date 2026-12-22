/**
 * Decorative context that is rendered but NOT part of the analytical model.
 *
 * Every decorative object that casts a rendered shadow is placed so that, for ANY sun
 * direction, a ray from a ground point inside the analysed study area that would pass
 * through the object is already blocked by a modelled building. This keeps rendered
 * shadows and computed shade consistent; tests/unit/decor.test.ts verifies it.
 */
export interface Palm {
  x: number;
  z: number;
  /** trunk height to the crown centre (m) */
  h: number;
  /** crown radius (m) */
  r: number;
  lean: number;
  seed: number;
}

/** Model base (the "plinth" the courtyard model sits on), metres. */
export const MODEL_BASE = { minX: -44, maxX: 40, minZ: -38, maxZ: 34 };

/** Palms behind the north wing (z < −23) and west of the west wing (x < −26). */
export const PALMS: Palm[] = [
  ...[-21, -13.5, -5, 3, 11, 19].map((x, i) => ({ x, z: -31.5 - (i % 2) * 1.8, h: 8.2 + (i % 3) * 0.6, r: 2.6, lean: (i % 2 ? 1 : -1) * 0.12, seed: 11 + i })),
  ...[-12, -1.5, 9].map((z, i) => ({ x: -34.5 - (i % 2) * 1.5, z, h: 6.8 + (i % 2) * 0.4, r: 2.3, lean: 0.1, seed: 31 + i })),
];

/** Bounding ellipsoid of a palm crown (horizontal radius r, vertical semi-axis ry), for the consistency test. */
export function palmCrown(p: Palm): { x: number; y: number; z: number; r: number; ry: number } {
  return { x: p.x + Math.sin(p.lean) * p.h, y: p.h + 0.1, z: p.z, r: p.r + 0.35, ry: 1.3 };
}
