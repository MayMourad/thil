# QA report

Date of final run: 22 December 2026. Environment: Windows 11, Node 24, Chromium (Playwright 1.66).

## Summary

| Check | Command | Result |
|---|---|---|
| Type-check + production build | `npm run build` | ✅ clean (tsc -b, vite build) |
| Engine unit tests | `npm test` | ✅ **25 / 25 passed** |
| End-to-end tests | `npm run test:e2e` | ✅ **21 / 21 passed**, 0 flaky (4.8 min, software WebGL) |
| Evidence capture | `npm run evidence` | ✅ 25 screenshots, 6 export files |
| Lint | `npx oxlint src tests` | ⚠️ exit 0, no errors; React-compiler style warnings only (fast-refresh exports, a hook-dependency hint, ref/purity hints for `useFrame` and timestamps) |

Raw results: `evidence/validation-results.json` (unit-test numbers), `evidence/e2e-results.json` (Playwright JSON report).

## Unit tests (`tests/engine.test.ts`)

**Solar geometry (7)** — NREL SPA published reference case (Δzenith −0.003°, Δazimuth +0.002°; tolerance 0.05°); agreement with the independent SunCalc library for Madinat Zayed on six dates through the year, every 30 min 06:00–18:00 (139 daylight samples; max Δaltitude 0.011°, max Δazimuth 0.032°); morning sun east / afternoon sun west; noon altitude follows the seasons at 23.65°N (winter 42.93°, summer 89.79°); UAE local time → UTC, including a case that crosses midnight into the previous UTC day; sun below the horizon flagged at night; invalid dates and locations rejected.

**Geometric shade analysis (7)** — empty scene casts no shade; a known opaque rectangle gives the analytically predicted shadow area and position; a vertical object of known height casts the expected shadow length; overlapping structures are not double-counted; moving and rotating a structure moves its shadow correctly; invalid geometry rejected (and excluded from analysis with a warning); sampling resolution converges (2 → 0.25 m).

**Useful Shade Index (5)** — stays within 0–100 and reconciles zone and overall values; equal weights over the full period reproduce area-time-weighted zone shade; changing priorities moves USI in the expected direction; USI unavailable when all weights are zero; night-time never scored as useful shade.

**Cost model (1)** — scales with footprint and height.

**Budget-constrained optimisation (4)** — respects budget and placement bounds and reports accurate candidate counts; reproducible for identical inputs; handles the no-feasible-candidate case (budget AED 1,000 → no change, over-budget rejections reported); applying the recommendation reproduces its calculated performance (re-verified USI equals search USI to 1e-6). Logged run: 7.09 → 50.64 with one 16 × 10 m canopy, AED 58,200.

**Export and import (1)** — scenario JSON round-trips; CSV contains zone and per-sample rows; a wrong-schema file is rejected.

## End-to-end tests (`tests/e2e/app.spec.ts`, Chromium 1440 × 900)

| Area | Tests |
|---|---|
| Navigation | direct routes `/`, `/studio`, `/results`, `/report`, `/method`; 404 route; primary nav links; hypothetical-model notice present on every page |
| Landing | H1, tagline, 3D canvas, live “coverage vs USI” figures, Liwa photo + CC BY-SA credit, *Enter the Studio* CTA; scroll narrative reaches the outcome stage with live optimiser numbers |
| Studio | canvas renders; baseline USI in expected band (5–10); all four modes and three camera views switch; adding a canopy changes USI and removing it restores USI exactly |
| Optimisation | run search → result shows candidate counts and rejection reasons → apply → USI rises by > 10 pts → save → comparison page renders metric strip |
| Exports | scenario JSON, results CSV and scene PNG download |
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
- Headless Chromium occasionally cancels back-to-back blob downloads; the export test and capture script retry up to three times. This was not observed in the interactive browser.
