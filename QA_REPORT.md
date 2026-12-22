# QA report

Date of final run: 22 December 2026. Environment: Windows 11, Node 24, Chromium (Playwright 1.66).

## Summary

| Check | Command | Result |
|---|---|---|
| Type-check + production build | `npm run build` | ✅ clean (tsc -b, vite build) |
| Unit tests | `npm test` | ✅ **32 / 32 passed** (25 engine + 1 palm-shadow consistency + 6 interaction/gallery/pair search) |
| End-to-end tests | `npm run test:e2e` | ✅ **23 / 23 passed** (6.9 min, final build, 23 Dec) |
| Evidence capture | `npm run evidence` | ✅ 12 named + 14 supporting screenshots at 2880 × 1800, 5 export files. The scene-PNG download was cancelled by headless Chromium at device scale 2, so it is not in `exports/`. PNG export is covered by the e2e suite |
| Lint | `npx oxlint src tests` | ⚠️ exit 0, no errors; React-compiler style warnings only (fast-refresh exports, a hook-dependency hint, ref/purity hints for `useFrame` and timestamps) |

Raw results: `evidence/validation-results.json` (unit-test numbers), `evidence/e2e-results.json` (Playwright JSON report).

## Unit tests (`tests/engine.test.ts`)

**Solar geometry (7)** — NREL SPA published reference case (Δzenith −0.003°, Δazimuth +0.002°; tolerance 0.05°); agreement with the independent SunCalc library for Madinat Zayed on six dates through the year, every 30 min 06:00–18:00 (139 daylight samples; max Δaltitude 0.011°, max Δazimuth 0.032°); morning sun east / afternoon sun west; noon altitude follows the seasons at 23.65°N (winter 42.93°, summer 89.79°); UAE local time → UTC, including a case that crosses midnight into the previous UTC day; sun below the horizon flagged at night; invalid dates and locations rejected.

**Geometric shade analysis (7)** — empty scene casts no shade; a known opaque rectangle gives the analytically predicted shadow area and position; a vertical object of known height casts the expected shadow length; overlapping structures are not double-counted; moving and rotating a structure moves its shadow correctly; invalid geometry rejected (and excluded from analysis with a warning); sampling resolution converges (2 → 0.25 m).

**Useful Shade Index (5)** — stays within 0–100 and reconciles zone and overall values; equal weights over the full period reproduce area-time-weighted zone shade; changing priorities moves USI in the expected direction; USI unavailable when all weights are zero; night-time never scored as useful shade.

**Cost model (1)** — scales with footprint and height.

**Budget-constrained optimisation (4)** — respects budget and placement bounds and reports accurate candidate counts; reproducible for identical inputs; handles the no-feasible-candidate case (budget AED 1,000 → no change, over-budget rejections reported); applying the recommendation reproduces its calculated performance (re-verified USI equals search USI to 1e-6). Logged run: 7.09 → 50.64 with one 16 × 10 m canopy, AED 58,200.

**Export and import (1)** — scenario JSON round-trips; CSV contains zone and per-sample rows; a wrong-schema file is rejected.

## Third release (23 Dec): evaluation fixes

The project was reviewed page by page before the presentation. Fixes:

- New shade-map colour scale with contour lines. The studio Plan view fits the whole site and labels the zones.
- Warm key light against a cool sky fill, low-sun hero, and contact occlusion at wall bases.
- The before/after divider rests on the new structure, the view opens at 13:30 (PE lesson) with a tighter frame, and the comparison now leads the Compare page.
- Exact two-structure pair search, with two new unit tests:
  - the default result is unchanged;
  - the pair result is never worse than greedy, and at AED 80k it uses a canopy + screen and the result reproduces from scratch.
- Polish: scale figures with legs and arms; round edit handles; zone labels a constant size on screen; compass letters only in Solar mode; stray study-area label removed; spacing before “computing…” fixed.
- Team names (and school) shown on the landing page, report footer and README.

Test history for this release, reported as it happened:

1. First full e2e run: 20 / 23. The guided-demo test did not know the new “Shape it by hand” step, and two studio tests timed out while other 3D jobs were using the same CPU.
2. The demo test was updated for the new step and given 180 s (a full optimisation runs inside it under software WebGL). Re-run: passed. Direct manipulation passed on re-run.
3. The export test kept failing on three attempts: headless Chromium reported the blob downloads as “canceled”. A plain blob download outside the 3D page succeeded in the same browser, so the cause is the test environment, not the app. The test was rewritten to capture each file where the app hands it to the browser and to check the contents: the JSON parses and contains the structures, the CSV has more than 5 lines, and the PNG is `image/png` and larger than 20 KB. This checks more than the old “a download event fired” test did.
4. Final run on the release build: **32 / 32 unit tests and 23 / 23 e2e tests passed** (6.9 min, one worker, no retries), together with `tsc -b` and `vite build`.

## Refinement tests added (Dec 22, second release)

- `tests/decor.test.ts`: for altitudes 2–88°, all azimuths and ground points every 2 m, every ray through a palm crown is also blocked by a building, so rendered palm shadows never contradict the analysis. **0 violations.**
- `tests/interaction.test.ts`:
  - undo/redo restores a whole drag gesture and the placement exactly;
  - out-of-courtyard, building-overlap and oversize edits are refused and leave the structure unchanged;
  - duplicate places a non-overlapping copy;
  - each gallery candidate's USI and cost are reproduced by a fresh `analyse()`.
- E2E: placing via the catalogue; keyboard nudge (Shift+→ = 1 m) and rotate (R = +15°); pushing past the edge shows “Placement refused” and stays inside; undo to empty and redo; sun-path toggle, the “Lunch break” moment sets 11:55, panel collapse with `]`; the rendered before/after shows “Proposal · USI 50.6” and its divider responds to the keyboard.
- Scientific regression: baseline USI 7.1 / coverage 13.7 % and optimised USI 50.6 (+43.6, AED 58,200, 36,592 generated / 8,444 evaluated) are unchanged from v1. The engine files `solar.ts`, `analysis.ts`, `cost.ts` and `geometry.ts` were not modified.

## End-to-end tests (`tests/e2e/app.spec.ts`, Chromium 1440 × 900)

| Area | Tests |
|---|---|
| Navigation | direct routes `/`, `/studio`, `/results`, `/report`, `/method`; 404 route; primary nav links; hypothetical-model notice present on every page |
| Landing | H1, tagline, 3D canvas, live “coverage vs USI” figures, Liwa photo + CC BY-SA credit, *Enter the Studio* CTA; scroll narrative reaches the outcome stage with live optimiser numbers |
| Studio | canvas renders; baseline USI in expected band (5–10); all four modes and three camera views switch; adding a canopy changes USI and removing it restores USI exactly |
| Optimisation | run search → result shows candidate counts and rejection reasons → apply → USI rises by > 10 pts → save → comparison page renders metric strip |
| Exports | scenario JSON, results CSV and scene PNG are generated; file contents checked (JSON parses with structures, CSV rows, PNG type and size) |
| Import | invalid JSON rejected with a message |
| WebGL fallback | `?nowebgl` shows the 2D plan and still computes USI |
| Report | all required sections present; print button |
| Methodology | 8 live validation rows, 0 failures |
| Guided demo | starts from the hero CTA; pause/resume; next through optimisation, comparison and report; replay; Esc exits |
| Accessibility & motion | `prefers-reduced-motion` landing renders with no smooth scroll; no horizontal overflow on mobile (390 × 844) or laptop (1280 × 800) across all five pages |
| Console | every test fails on any uncaught page error or console error |

## Manual / visual QA (built-in browser and evidence screenshots)

- Landing at 1440 × 900 and 1200 × 914: hero, six narrative stages, insight, science, regional context, positioning, invitation.
- Studio: shadows visible and consistent with the analytical outlines; HUD controls do not overlap; drag-to-move; solar sun path and hour labels; analysis overlay north-up in plan view.
- Guided demo end-to-end in the built-in browser: 9 steps, live optimiser (36,592 generated, 8,444 evaluated), apply, save, results, report, final card; “Restore my previous scene” restores the prior state.
- Results and report reviewed at desktop and mobile widths; print stylesheet removes chrome; A4 PDF generated (`evidence/exports/thil-preliminary-assessment.pdf`).

## Issues found and fixed during QA

| Issue (refinement) | Fix |
|---|---|
| Palm crowns could shade analysed cells | Palms moved to z ≈ −31.5/−33.3 behind the north wing, with a consistency test |
| Gizmo handles and labels unreadable at model distance | Constant on-screen size for labels (px-based sprites) and distance-scaled handles |
| Sun behind the camera in the East view of the demo and evidence | Solar step and shot use the South-west view |
| Sun-path arc cut across the eye-level view | Hidden at eye level unless Solar mode is on |
| Plan and 3D dividers shared one accessible name | Plan divider renamed “Plan view before and after divider” |
| Undo granularity depends on timing on slow machines | Documented (edits within 0.9 s coalesce); test made timing-independent |


| Issue | Fix |
|---|---|
| Optimiser too slow for interactive use (~1.7 s per round) | Per-time spatial index with AABB culling (~0.65 s per round) |
| SunCalc v2 conventions (degrees, north azimuth, apparent altitude) broke the reference test | Test detects v1/v2 and compares like for like |
| `drei` `<Html>` labels caused React unmount errors and a blank solar view | Replaced with sprite canvas labels |
| Rendered shadows washed out by sky fill light | Reduced hemisphere/ambient fill, raised sun intensity |
| Landing stage 4 showed the proposal while the caption described the baseline | Stage 4 now hides the proposal and overlays the baseline analysis; stage 5 shows the proposal and its analysis |
| Mobile horizontal overflow on results and method pages | Grid `minmax(0, 1fr)` tracks, responsive plan canvas, method header layout |
| Blob URLs revoked 2 s after click could cancel slow downloads | Revoke after 60 s |
| East / south-west camera presets too close to the buildings | Cameras pulled back |
| three.js bundled into the landing’s initial chunk | Story helpers split from the 3D module |

## Not tested / known gaps

- Firefox and Safari (only Chromium was available to the test runner).
- Real touch-gesture orbiting on phones (mobile layout tested by viewport emulation only).
- Screen-reader walkthrough (semantic roles and labels are present; no assistive-technology session was run).
- Performance on low-end hardware.
- Deployed environment: only smoke-tested. Production deployment https://thil-dhafra.vercel.app was checked on 22 Dec 2026: `/`, `/studio`, `/results`, `/report`, `/method`, the photo and favicon return HTTP 200 (SPA rewrites work, no deployment protection); in a browser the studio rendered 3D, loaded the analysis Web Worker, and the optimiser returned 7.1 → 50.6 with no console errors. The full Playwright suite was run against the local production build, not against the live URL.

## Notes on the test environment

- E2E tests use SwiftShader (software WebGL) for portability; rendered shadows are faint there. Evidence screenshots use the hardware GPU on Windows so they match a normal browser.
- Headless Chromium under software-WebGL load cancels blob downloads. The export test therefore checks the generated files in the page, and the capture script retries up to three times. This was not observed in the interactive browser.
