# Scientific methodology

THIL calculates **where and when ground is in direct-beam geometric shade**, and **how well that shade coincides with prioritised human activity**. It does not calculate temperature, thermal comfort, health, structural or wind performance (see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)).

All calculations run in the browser (`src/engine/`), in a Web Worker where available, with a main-thread fallback.

---

## 1. Coordinate system

| Axis | Direction |
|---|---|
| +x | east |
| +y | up |
| +z | south (so north is −z) |

Azimuth *A* is measured clockwise from true north; altitude *h* above the horizon. The unit vector pointing **toward** the sun:

```
s = ( sin A · cos h,  sin h,  −cos A · cos h )
```

The same vector positions the three.js directional light and drives the analysis rays (`sunVector()` in `solar.ts`).

## 2. Solar position (`src/engine/solar.ts`)

Implements the NOAA Global Monitoring Laboratory solar equations (after Meeus, *Astronomical Algorithms*):

1. Local date + minutes → UTC using a fixed offset (UAE: UTC+4, no DST) → Julian Day → Julian century *T*.
2. Geometric mean longitude *L₀*, mean anomaly *M*, eccentricity *e*.
3. Equation of centre → true longitude → apparent longitude (nutation/aberration term).
4. Mean obliquity and corrected obliquity → declination δ.
5. Equation of time (minutes).
6. True solar time → hour angle → zenith and azimuth.
7. NOAA piecewise atmospheric-refraction correction → apparent altitude.

A time sample is *daylight* only if the apparent altitude is > 0°. Sunrise/sunset are found by bisection on altitude.

**Input validation:** latitude must be in [−90, 90], longitude in [−180, 180], UTC offset in [−12, 14], ISO date must exist (e.g. 2027-02-30 is rejected). Errors raise `SolarInputError`; the UI reports them and keeps the last valid scene.

## 3. Geometry (`src/engine/geometry.ts`)

| Element | Occluder | Ray test |
|---|---|---|
| Canopy (shade sail, opaque in model) | horizontal plate at height *H*, rotated rectangle | intersect plane *y = H*, test point in rotated rectangle |
| Solid-roof pergola | horizontal plate | as above |
| Vertical screen | vertical panel between base and top, rotated | intersect panel plane, test within width and height |
| Building, wall | axis-aligned box | slab method |

Structure limits (enforced in UI, optimiser and analysis): canopy 2–20 m, height 2.7–7 m; pergola 2–16 m, height 2.7–5 m; screen length 1–16 m, height 1.5–5 m. Invalid structures are excluded from analysis with a warning, never silently scored.

### Rendered model vs analysed model

The render and the engine use the same sun vector. To keep the picture honest:

- **Buildings.** Each rendered building fits exactly inside its analytical box. Arcades, windows and recesses are carved inward, and the roof sits at the box height. Merlons, roof plant and façade fins do not cast shadows.
- **Structures.** For canopies and pergolas, the top of the rendered roof plate is at the analysed height *H*. Posts, beams, rafters and fascia are drawn but cast no analysed shade. The exploded assembly view moves them apart for explanation only.
- **Palms.** Date palms stand outside the courtyard and do cast rendered shadows. `tests/decor.test.ts` sweeps the sun over altitudes 2–88° (3° steps) and all azimuths (4° steps) for ground points every 2 m. It asserts that any ray through a palm crown's bounding ellipsoid is also blocked by a building, so a palm never darkens a cell that the engine counts as sunlit. The result is 0 violations.
- **Scale figures** are shown only in zones in use at the current time. Their small rendered shadows are not counted.

### Display aids that are not analysis

- The shade map interpolates smoothly between cell centres and draws 25/50/75 % contours for readability. The cell values themselves are unchanged.
- A soft contact-occlusion skirt darkens the ground by at most 30 % within about 1.5 m of walls. It is a rendering cue for blocked sky light, not direct-beam shade, and is not analysed.

### Direct manipulation

Every edit goes through `placementIssue()`, the same feasibility test the optimiser uses: dragging, edge resizing, the rotation ring, the height arrow, keyboard nudges, duplication and gallery placement. A refused edit leaves the scene unchanged and shows the reason. Snapping is 0.25 m for position and size (0.05 m with Shift), 5° for rotation (1° with Shift) and 0.1 m for height. Values are clamped to the structure limits above.

Placement feasibility (optimiser and UI warning): outside the courtyard boundary, overlapping a building footprint, or overlapping another structure footprint (separating-axis test on rotated rectangles).

## 4. Shade analysis (`src/engine/analysis.ts`)

- Study area divided into square cells (default 1 m; 2, 0.5, 0.25 m selectable). Each cell is assigned to at most one activity zone by its centre.
- Time samples every Δt minutes (default 5) between start and end, evaluated at interval midpoints; night samples are skipped and reported.
- For each daylight sample, a ray from each cell centre at ground level toward the sun is tested against every occluder. A cell is shaded if **any** occluder blocks it: overlapping shadows are counted once (union).

Outputs: overall average shaded fraction (coverage); average shaded area per zone (m²); direct-sun hours per zone; exposure (m²·h unshaded); hourly profile; per-cell shade frequency map.

## 5. Useful Shade Index

```
            Σ_z Σ_t  A_z · w_z,t · s_z,t · Δt
USI = 100 · ─────────────────────────────────
            Σ_z Σ_t  A_z · w_z,t · Δt
```

- *A_z* zone area (m²); *w_z,t* user priority for zone *z* if sample *t* falls in one of its scheduled windows, otherwise 0; *s_z,t* shaded fraction of the zone (0–1); *Δt* sample duration.
- Only daylight samples are included.
- If the denominator is zero (all weights zero, or no scheduled daylight use), USI is **unavailable** — not 0, not 100.
- USI is a THIL-defined design-performance indicator. It is **not** a standardised metric and **not** a thermal-comfort, heat-stress or health measure.

### Default zones (hypothetical)

| Zone | Weight | Schedule (local time) |
|---|---|---|
| Morning assembly | 5 | 07:15–07:45 |
| Outdoor seating | 4 | 09:40–10:00, 11:40–12:10 |
| Play & PE court | 3 | breaks, 13:00–14:00 |
| Walkway / circulation | 2 | arrival, transitions, dismissal |
| Decorative planting | 0 | — |

## 6. Optimisation (`src/engine/optimize.ts`)

Greedy, deterministic, bounded search:

1. **Generate** candidates: selected types × sizes × heights × orientations (0°, 45°, 90°, 135°) × positions on a coarse grid (default 2 m) inside the courtyard inset 0.5 m.
2. **Reject** with reasons: `outside-boundary`, `overlaps-building`, `overlaps-structure`, `invalid-geometry`, `over-budget`. Counts are reported.
3. **Score** every feasible candidate with the same ray tests, using a per-time spatial index (AABB culling) — identical arithmetic to `hits()`.
4. **Refine** the eight best design families with ±1 m, ±0.5 m and ±15° moves.
5. **Select** by highest USI, then lowest cost, then generation index. The *do-nothing* baseline is always a candidate: if nothing improves USI by ≥ `minGain` (0.1 pts), THIL recommends no change.
6. **Repeat** until the structure limit (default 2), budget, or gain threshold stops it.
7. **Check pairs.** Greedy rounds can miss complementary designs when the first pick uses most of the budget. In round 1 a shortlist is kept: per type, up to 60 strong candidates with at most 4 positions per design family. For each one, the exact set of (cell, time) pairs it shades is stored. Every feasible, non-overlapping, within-budget pair is then scored exactly as the union of those sets, and the better of the best pair and the greedy result is kept.
8. **Verify** the final scene with `analyse()` from scratch; the UI shows both values.

The result is the best design found within the searched space — **not** a proven global optimum.

**Findings from the pair search (unit-tested):**

- At the default AED 60,000 with canopies and pergolas, 5 pairs fit the budget and none beats the single 16 × 10 m canopy.
- With screens also allowed, 3,855 pairs fit the budget and none beats the single 16 × 10 m canopy either. The headline result (USI 50.6, AED 58,200) is unchanged.
- At AED 80,000 with screens, the pair search finds a 14 × 10 m canopy plus a 10 m east-facing screen: USI 60.65 for AED 78,734. Greedy reached 60.09 at the same budget. Morning assembly rises from 7.4 to 53.5.
- A screens-only search lifts morning assembly from 7.4 to 91.3 (overall USI 30.6, AED 51,368). At 07:15–07:45 the sun is 19–26° above the horizon (22.6° at 07:30), so a roof at 3.5 m casts its shadow 7–10 m away. Vertical screening on the east is what shades the assembly.

**Candidate gallery.** In the first round, the best-scoring candidate of each design family (type, size, height and orientation mod 180°) is kept. The top six are shown with their USI, gain and cost exactly as scored. A unit test re-analyses each one from scratch and reproduces its USI and cost.

## 7. Cost model (`src/engine/cost.ts`)

```
cost = area × rate × (1 + 0.06 × max(0, h − 3)) + fixed + posts × per_post
```

| Item | Default (editable) |
|---|---|
| Canopy | AED 250 / m² |
| Solid-roof pergola | AED 550 / m² |
| Vertical screen (face area) | AED 400 / m² |
| Fixed per structure | AED 5,000 |
| Per post | AED 1,500 |

These are **illustrative placeholders**, not supplier quotations. Existing structures are excluded from intervention cost.

Three costs are kept separate: *software prototype* (open-source tools, static hosting), *pilot* (configuring THIL for a real site — to be scoped with a partner), *physical intervention* (structures; requires local quotations).

## 8. Validation

Automated (`tests/engine.test.ts`, results in `evidence/validation-results.json`):

| Check | Result |
|---|---|
| NREL SPA reference case (Reda & Andreas 2004) | Δzenith −0.0030°, Δazimuth +0.0023° |
| SunCalc v2.1.4 independent reference, 139 samples | max Δaltitude 0.011°, max Δazimuth 0.032° |
| Morning east / afternoon west | pass |
| Winter-solstice noon altitude, 23.65°N | 42.93° vs 90 − (φ + 23.44) ≈ 42.9° |
| Summer-solstice noon altitude | 89.79° |
| Timezone conversion and night handling | pass |
| Invalid inputs rejected | pass |
| Vertical post shadow length *L = H / tan h* | pass |
| Known rectangle shaded area | pass |
| No double counting of overlapping shade | pass |
| Move / rotate changes shadow consistently | pass |
| Grid convergence: default scene + a 12 × 8 m canopy at 30°, USI at 2 / 1 / 0.5 / 0.25 m | 12.06 / 13.07 / 13.35 / 13.42 |
| USI unavailable when weights are zero; 0–100 bounds | pass |
| Optimiser within budget, deterministic, baseline kept, no-feasible case | pass |
| Export round-trip, invalid import rejected | pass |

The `/method` page recomputes eight of these checks live in the visitor’s browser.
