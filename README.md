# THIL | ظل — Climate-Responsive Public Spaces

**The Architecture of Shade. Every shadow has a purpose.**

THIL is a browser-based design studio that helps schools, municipalities and community planners design, simulate and compare outdoor shade — and place it where, and when, people actually are.

Prototype for the **Tatweer Hackathon 2026 — Al Dhafra Students Track (Environment)**.

**Live:** https://thil-dhafra.vercel.app

> The courtyard in THIL is a **representative hypothetical environment**. It is not a survey of ADNOC Schools, Madinat Zayed or any named institution. Schedules, priorities and costs are illustrative and editable.

---

## What it does

| | |
|---|---|
| **Solar engine** | NOAA/Meeus solar position for any latitude, longitude, date and UAE local time (UTC+4). Validated against the NREL SPA reference case (Δ ≈ 0.003°) and the SunCalc library (≤ 0.03° over 139 samples). |
| **Exact shade analysis** | Ground cells are ray-cast toward the sun and intersected analytically with buildings, canopy and pergola roofs and vertical screens — not GPU shadow maps. The 3D light and the analysis share one sun vector. |
| **Useful Shade Index (USI)** | `USI = 100 × Σ(A·w·s·Δt) / Σ(A·w·Δt)` — shade weighted by zone area, user priority and activity schedule, daylight only. Distinguishes *overall coverage* from *useful shade*. |
| **Budget-constrained optimisation** | Deterministic, bounded grid search over type × size × height × orientation × position; infeasible candidates are rejected with reasons; result is verified from scratch. Not a global-optimum claim. |
| **Architectural studio** | A detailed model of a hypothetical courtyard: arcaded limestone wings, mashrabiya-pattern windows, date palms and scale figures, on a plinth. Structures are edited directly in 3D: drag to move, pull edge handles to resize, turn the ring to rotate, raise the arrow for height. Placement checks, undo/redo, duplicate, keyboard nudges, six camera views, and an illustrative exploded assembly view. |
| **Interactive sun** | 3D sun path with hour marks. Drag the sun along its computed trajectory, play the day, jump to school moments or solar noon, and switch between term, summer and winter. |
| **Comparison & reporting** | Rendered before/after with a draggable divider (one camera, one sun), a gallery of the best distinct candidates evaluated, baseline vs proposal, hourly profile, zone bars, seasonal sweep, candidate scatter with Pareto front; printable A4 assessment; JSON, CSV and PNG exports. |
| **English and Arabic** | One switch in the top bar turns every page — studio, 3D labels, charts, report, method and guided demo — into right-to-left Arabic and back. The choice is remembered; `?lang=ar` or `?lang=en` in a link sets it. Results are identical in both languages; JSON/CSV exports stay in English. |
| **Guided demo** | ≈ 105 s walkthrough that drives the real studio, optimiser, comparison and report (pause, back, next, replay, exit restores your scene). |

## Pages

| Route | Purpose |
|---|---|
| `/` | Immersive landing: scroll-driven 3D narrative (challenge → observation → intervention → intelligence → outcome → invitation), live engine results, science, regional context, positioning |
| `/studio` | Design Studio: viewport-dominant 3D courtyard with floating, collapsible panels; Architectural / Solar / Analysis / Activity modes; model, plan, east, south-west, eye-level and detail views; direct 3D editing; date, time and seasonal presets; add, move, resize, rotate and remove canopies, pergolas and screens; activity zones and schedules; optimiser; exports |
| `/results` | Scenario comparison and results |
| `/report` | Printable preliminary assessment |
| `/method` | Methodology, live validation, limitations, sources |

## Run locally

Requires Node 20+.

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # 30 unit tests (Vitest): engine, decor consistency, interaction state
npm run build        # type-check + production build → dist/
npm run preview      # serve dist/ on http://localhost:4179
npm run test:e2e     # Playwright end-to-end tests (builds must exist; starts preview)
npm run evidence     # re-captures screenshots and exports into evidence/
```

Playwright needs a Chromium build: `npx playwright install chromium`.

## Deploy (static)

The app is a static SPA with no backend, accounts or paid services. `vercel.json` sets the Vite build and an SPA rewrite so direct links such as `/studio` work.

```bash
npx vercel --prod     # or import the repository in the Vercel dashboard
```

**Deployment status (22 Dec 2026):** live at **https://thil-dhafra.vercel.app** (Vercel production, deployed with the Vercel CLI). Source: https://github.com/MayMourad/thil (public). The Vercel project is not linked to the GitHub repository, so pushes do not redeploy automatically; run `npx vercel deploy --prod` after changes, or connect the repository in the Vercel dashboard.

## Project structure

```
src/
  engine/     solar.ts · geometry.ts · analysis.ts · optimize.ts · cost.ts · scene.ts · serialize.ts · worker.ts · client.ts
  state/      store.ts (Zustand, persisted to localStorage)
  three/      Architecture.tsx · Courtyard.tsx · Manipulator.tsx · Solar.tsx · StudioCanvas.tsx · CompareCanvas.tsx · Label.tsx · textures.ts
  engine/decor.ts  palm placements (outside the site; shadow-consistency tested)
  studio/     StudioPage.tsx · Panels.tsx · Timeline.tsx
  landing/    LandingPage.tsx · HeroScene.tsx · story.ts
  results/    ResultsPage.tsx · useComparison.ts
  report/     ReportPage.tsx
  method/     MethodPage.tsx
  demo/       GuidedDemo.tsx
  charts/     Charts.tsx
tests/        engine · decor · interaction (Vitest) · e2e/app.spec.ts (Playwright) · evidence/capture.spec.ts
evidence/     screenshots/ (12 named, 2880×1800) · before/ (v1) · exports/ · validation-results.json · e2e-results.json
public/textures/  CC0 Poly Haven texture maps (WebP)
```

## Documentation

- [SCIENTIFIC_METHODOLOGY.md](SCIENTIFIC_METHODOLOGY.md)
- [RESEARCH_AND_SOURCES.md](RESEARCH_AND_SOURCES.md)
- [DESIGN_REFERENCES.md](DESIGN_REFERENCES.md)
- [ASSET_ATTRIBUTIONS.md](ASSET_ATTRIBUTIONS.md)
- [QA_REPORT.md](QA_REPORT.md)
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
- [TATWEER_PRESENTATION_EVIDENCE.md](TATWEER_PRESENTATION_EVIDENCE.md)

## Stack

React 19 · TypeScript · Vite 8 · three.js r188 · React Three Fiber 9 · Drei 10 · Zustand 5 · React Router 7 · Vitest · Playwright. Fonts: Instrument Serif, Manrope, IBM Plex Mono, IBM Plex Sans Arabic, Noto Naskh Arabic (all SIL OFL, self-hosted via Fontsource).

## Team

| Name | Grade |
|---|---|
| May Ahmed Mourad | 12 |
| Shamsa Faris Khalaf Al Mazrouei | 12 |
| Fatima Mohamed Rashed Al Mazrouei | 11 |

Individual roles and contact details are not listed here.

**How THIL was built.** The team set the concept, the problem framing, the design direction and the decisions: shade weighted by activity, the courtyard scenario, the visual references and what to fix. The code, tests and documents were written with AI assistance (Claude, Anthropic) following the team's briefs, and the team reviewed the results.

School: ADNOC Schools, Madinat Zayed (as entered in the hackathon brief). THIL has not been shortlisted, approved or adopted by any organisation.
