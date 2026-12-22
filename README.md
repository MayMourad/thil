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
| **Comparison & reporting** | Baseline vs proposal, hourly profile, zone bars, seasonal sweep, candidate scatter with Pareto front; printable A4 assessment; JSON, CSV and PNG exports. |
| **Guided demo** | ≈ 100 s walkthrough that drives the real studio, optimiser, comparison and report (pause, back, next, replay, exit restores your scene). |

## Pages

| Route | Purpose |
|---|---|
| `/` | Immersive landing: scroll-driven 3D narrative (challenge → observation → intervention → intelligence → outcome → invitation), live engine results, science, regional context, positioning |
| `/studio` | Design Studio: 3D courtyard; Architectural / Solar / Analysis / Activity modes; perspective, plan, east, south-west and eye-level views; date, time and seasonal presets; add, move, resize, rotate and remove canopies, pergolas and screens; activity zones and schedules; optimiser; exports |
| `/results` | Scenario comparison and results |
| `/report` | Printable preliminary assessment |
| `/method` | Methodology, live validation, limitations, sources |

## Run locally

Requires Node 20+.

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # 25 engine unit tests (Vitest)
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
  three/      Courtyard.tsx · Solar.tsx · StudioCanvas.tsx · Label.tsx · textures.ts
  studio/     StudioPage.tsx · Panels.tsx · Timeline.tsx
  landing/    LandingPage.tsx · HeroScene.tsx · story.ts
  results/    ResultsPage.tsx · useComparison.ts
  report/     ReportPage.tsx
  method/     MethodPage.tsx
  demo/       GuidedDemo.tsx
  charts/     Charts.tsx
tests/        engine.test.ts (Vitest) · e2e/app.spec.ts (Playwright) · evidence/capture.spec.ts
evidence/     screenshots/ · exports/ · validation-results.json · e2e-results.json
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

React 19 · TypeScript · Vite 8 · three.js r188 · React Three Fiber 9 · Drei 10 · Zustand 5 · React Router 7 · Vitest · Playwright. Fonts: Instrument Serif, Manrope, IBM Plex Mono, Noto Naskh Arabic (all SIL OFL, self-hosted via Fontsource).

## Team

*To be completed by the team — names, roles and contact details are intentionally not filled in.*

School: ADNOC Schools, Madinat Zayed (as entered in the hackathon brief). THIL has not been shortlisted, approved or adopted by any organisation.
