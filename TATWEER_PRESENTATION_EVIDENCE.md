# Tatweer presentation evidence pack

Material to support the 10-slide Tatweer template. The slides themselves are **not** built yet. Every figure below was produced by THIL’s engine on the reproducible demo scenario and can be regenerated with `npm run evidence` or by following the steps in §11.

> Wording rules for the deck: the courtyard is a *representative hypothetical* environment; costs are *illustrative*; the optimiser finds the *best design found within the searched space*; USI is a *THIL-defined design indicator*, not a thermal-comfort or health measure. Do not state that THIL is shortlisted, approved or adopted.

---

## Slide 1 — Title
- **THIL | ظل** — Climate-Responsive Public Spaces
- *The Architecture of Shade.* *Every shadow has a purpose.*
- Tatweer Hackathon 2026 · Al Dhafra Students Track · Environment · ADNOC Schools, Madinat Zayed
- Visual: `evidence/screenshots/01-landing-hero.png`
- Live demo link: https://thil-dhafra.vercel.app

## Slide 2 — Problem
- Outdoor school and public spaces in Al Dhafra are used during hours of intense sun; at 23.65°N the noon sun is almost overhead in June (THIL engine: 89.8°) and still only 42.9° at the winter solstice.
- Shade is often judged by how much area it covers, not by whether it covers **the places people use, at the times they use them**.
- Demo finding (hypothetical courtyard, 15 May, 07:00–14:45): **13.7 %** of the ground is shaded on average, but the **Useful Shade Index is 7.1** — the existing canopy shades a planting bed nobody uses.
- Context (cite sources): Al Dhafra now has 79 parks and > 2 million m² of outdoor space (Aletihad, Nov 2023); DMT has revitalised 100+ urban spaces with canopies for thermal comfort May–October. These show investment, **not** deficiency.
- Visuals: `04-activity-weighted-analysis.png`, `01c-landing-intelligence.png`

## Slide 3 — Solution
A browser-based design studio that **designs, simulates and compares shade weighted by human activity**, then searches for the best intervention within a budget.
- Visuals: `02-studio-baseline.png`, `05-optimisation-applied.png`

## Slide 4 — How it works
1. **Sun** — NOAA solar equations for any place, date and UAE time (validated to 0.003° against NREL SPA).
2. **Shade** — exact ray–geometry intersection on a 1 m grid every 5 minutes; one sun vector for picture and numbers.
3. **Usefulness** — USI = 100 × Σ(A·w·s·Δt) / Σ(A·w·Δt): zone area × priority × schedule.
4. **Search** — deterministic, bounded candidate search within a budget; infeasible options rejected with reasons; result verified.
- Visuals: `03-solar-mode.png`, `08b-live-validation.png`, formula from `/method`.

## Slide 5 — Beneficiaries
- Primary: school facility teams and student councils planning outdoor areas.
- Secondary: municipal and community planners designing parks, walkways and seating.
- End users: students, staff and families who use those spaces.
- (No interviews or surveys were conducted — present these as intended users, not validated personas.)

## Slide 6 — Impact (demo scenario, hypothetical)

| Metric | Baseline | Proposal | Change |
|---|---|---|---|
| Useful Shade Index | 7.1 | 50.6 | **+43.6 pts** |
| Overall shade coverage | 13.7 % | 24.8 % | +11.1 pts |
| Average shaded area | 165 m² | 298 m² | +133 m² |
| Direct sun on study area | 8.02k m²·h | 6.99k m²·h | −12.9 % |
| Estimated intervention cost (illustrative) | AED 0 | AED 58,200 | — |
| Cost per USI point | — | AED 1,336 | — |

Proposal: one 16 × 10 m canopy, 3.5 m high, rotated 90°, centred at (−13.5, 5.5) m over the play/PE court edge and assembly approach. Search: 36,592 candidates generated, 8,444 feasible and evaluated, < 1 s in the browser.

Key message: **coverage rose 1.8×, useful shade rose 7×** — because the design targets the right place and time.

- Visuals: `06-before-after-comparison.png`, `06b-comparison-full.png`, `05b-proposal-architectural.png`
- Data: `evidence/exports/baseline-*.{json,csv}`, `evidence/exports/proposal-*.{json,csv}`

## Slide 7 — Cost
- **Software prototype:** built with free, open-source tools; static hosting (no backend, no paid AI, no accounts).
- **Pilot:** configuring THIL for one real site (survey of geometry, real schedules, review with facility staff) — scope with a partner; no figure claimed.
- **Physical intervention:** illustrative model — AED 250/m² canopy, AED 550/m² pergola, AED 400/m² screen, AED 5,000 fixed per structure, AED 1,500 per post, +6 % per metre above 3 m. All editable; replace with local quotations.
- Visual: cost section of `07b-assessment-full.png`

## Slide 8 — Needs
- A real pilot site and permission to survey it (geometry, schedules, priorities).
- Local supplier quotations to replace placeholder rates.
- Expert review: thermal comfort (to pair USI with UTCI/MRT tools), structural and wind engineering for any built design.
- Hosting/domain for a public demo.

## Slide 9 — Team
*To be completed by the team. No names, roles or contacts are filled in here.*

## Slide 10 — Next steps
1. Pilot with one school courtyard: measured geometry and real timetable.
2. Add fabric transmittance, trees and terrain.
3. Couple with an established thermal-comfort model (e.g. Ladybug/Honeybee UTCI) for comfort-aware design.
4. Multi-site comparison for municipal parks and walkways.
5. Arabic interface.

---

## 11. Reproducing the demo scenario

1. Open `/studio` (or press *Reset* to restore the default scene).
2. Defaults: Madinat Zayed (23.6522°N, 53.6536°E, UTC+4), 15 May 2027, 07:00–14:45, 5-min step, 1 m grid, budget AED 60,000.
3. Optimise tab → canopy + pergola, weighted zones, max 2 structures, 2 m grid → *Run candidate search*.
4. *Apply to studio* → *Save for comparison* → open *Compare* and *Report*.

Or press **Guided demo** (≈ 100 s) which performs these steps live.

## 12. Evidence files

| File | Shows |
|---|---|
| `screenshots/01-landing-hero.png` | Landing hero |
| `screenshots/01b…01f` | Narrative stages, coverage-vs-useful insight, regional context |
| `screenshots/02-studio-baseline.png` | Design Studio |
| `screenshots/03-solar-mode.png` | Solar mode |
| `screenshots/04-activity-weighted-analysis.png`, `04b-activity-zones.png` | Activity-weighted analysis |
| `screenshots/05-optimisation-applied.png`, `05b-proposal-architectural.png` | Optimisation result applied |
| `screenshots/06-before-after-comparison.png`, `06b-comparison-full.png` | Before/after comparison |
| `screenshots/07-assessment-report.png`, `07b-assessment-full.png` | Final assessment |
| `screenshots/08-methodology.png`, `08b-live-validation.png` | Methodology and live validation |
| `screenshots/09-*` | Mobile and laptop layouts |
| `screenshots/10-webgl-fallback.png` | No-WebGL fallback |
| `exports/baseline-scenario.json`, `baseline-results.csv` | Baseline data |
| `exports/proposal-scenario.json`, `proposal-results.csv`, `proposal-scene.png` | Proposal data |
| `exports/thil-preliminary-assessment.pdf` | Printable assessment |
| `validation-results.json` | Unit-test validation numbers |
| `e2e-results.json` | Playwright results |
