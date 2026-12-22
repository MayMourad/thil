import { describe, expect, it } from 'vitest';
import { PALMS, palmCrown } from '../src/engine/decor';
import { DEFAULT_SITE } from '../src/engine/scene';
import { buildingOccluder, hits } from '../src/engine/geometry';

/**
 * Rendered-only decoration must never add shade inside the analysed study area:
 * any ray from the study-area ground that passes through a palm crown must already
 * be blocked by a modelled building, for every sun direction above the horizon.
 */
describe('decorative context does not alter analysed shade', () => {
  it('palm crowns are always behind a modelled building', () => {
    const site = DEFAULT_SITE;
    const occ = site.buildings.map(buildingOccluder);
    const crowns = PALMS.map(palmCrown);
    let checked = 0, violations = 0;
    for (let alt = 2; alt <= 88; alt += 3)
      for (let az = 0; az < 360; az += 4) {
        const a = (alt * Math.PI) / 180, z = (az * Math.PI) / 180;
        const d = [Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a)];
        for (let px = site.minX + 0.5; px < site.maxX; px += 2)
          for (let pz = site.minZ + 0.5; pz < site.maxZ; pz += 2) {
            const throughCrown = crowns.some((c) => {
              const k = c.r / c.ry; const ox = c.x - px, oy = c.y * k, oz = c.z - pz; const n = Math.hypot(d[0], d[1] * k, d[2]); const e = [d[0] / n, (d[1] * k) / n, d[2] / n];
              const t = ox * e[0] + oy * e[1] + oz * e[2];
              if (t <= 0) return false;
              const qx = ox - t * e[0], qy = oy - t * e[1], qz = oz - t * e[2];
              return qx * qx + qy * qy + qz * qz <= c.r * c.r;
            });
            if (!throughCrown) continue;
            checked++;
            if (!occ.some((o) => hits(o, px, 0, pz, d[0], d[1], d[2]))) violations++;
          }
      }
    expect(checked).toBeGreaterThan(0);
    expect(violations).toBe(0);
  });
});
