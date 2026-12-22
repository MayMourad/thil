# Known limitations

THIL is a design-decision prototype. Its outputs support comparison between design options; they are not engineering, health or compliance assessments.

## Scope — what THIL does not calculate

- Air, surface or mean radiant temperature
- Thermal comfort or heat stress (UTCI, PET, WBGT, MRT)
- Health outcomes or heat-illness risk
- Structural, wind, fire or seismic safety
- Building-code, authority or accessibility compliance
- Changes in usage, participation or behaviour

## Model assumptions

- **Hypothetical site.** The courtyard geometry, buildings, zones, schedules and priorities are representative and illustrative. They are not a survey of ADNOC Schools, Madinat Zayed or any institution.
- **Direct-beam geometric shadow only.** Diffuse sky radiation, reflected radiation, inter-reflection and shade “quality” are not modelled.
- **Opaque roofs.** Shade-sail fabrics with partial transmittance are treated as opaque. Perforated screens are treated as solid.
- **Clear sky.** Cloud, dust and haze are ignored.
- **Flat ground.** The study area is flat. Terrain, trees, movable furniture and people are not analysed.
- **Rendered model vs analysed model.** Building silhouettes in the render match their analytical boxes exactly: arcades and recesses are carved inside the envelope. Merlons, roof plant, façade fins, shrubs, benches and lattice do not cast shadows. Date palms do cast rendered shadows, but they stand outside the site, and a unit test (`tests/decor.test.ts`) proves that every sun ray through a palm crown is already blocked by a building for every analysed ground point. Scale figures cast small rendered shadows that are **not** counted.
- **Structure detail.** Only the roof plate (or screen panel) is analysed. Posts, base plates, beams, rafters and fascias are drawn but are not occluders. The “Explode” assembly view is illustrative, not a structural design.
- **Display aids.** The smooth shade map and the contact-occlusion skirt along wall bases are visual aids only. The analysed values are the per-cell numbers.
- **Pergola roofs** are solid timber decks. Open-slat pergolas are not modelled.
- **Cell-centre sampling.** Each cell is fully shaded or fully sunlit at a sample; accuracy depends on cell size (see the convergence test in SCIENTIFIC_METHODOLOGY.md).
- **Fixed UTC offset.** No daylight-saving rules (correct for the UAE).
- **Approximate coordinates.** Madinat Zayed uses its published town-centre coordinates.

## Optimiser

- Greedy, grid-based and bounded: it finds the best design **within the searched space**, not a proven global optimum.
- Only rectangular canopies, pergolas and straight screens; no sails with tilt, no curved forms.
- Objective is USI only; cost is a constraint and tie-breaker, not a weighted objective.
- Rotations limited to 0°, 45°, 90°, 135° (±15° during refinement).
- The pair search covers two-structure combinations drawn from a shortlist (≤ 60 per type). Triples and candidates outside the shortlist are not checked. Including screens makes the search take about 6–8 s in the browser, so the default search uses canopies and pergolas; screens can be added in the Optimise tab.
- The candidate gallery shows the best result of each size/height/orientation family from the first round, exactly as scored. It is a sample of what was evaluated, not a ranking of all possible designs.

## Cost

- Rates are illustrative placeholders, not supplier quotations. Foundations, utilities, permits, maintenance and design fees are only represented by the fixed per-structure amount.

## Software

- 3D needs WebGL; without it the studio falls back to a 2D plan with the full engine (tested with `?nowebgl`).
- Scenarios are stored in the browser’s localStorage only; there is no account system or cloud save.
- PNG export captures the current 3D view only.
- Direct 3D manipulation needs a pointer. Touch dragging works in Chromium's emulation but was not tested on physical tablets. Keyboard and inspector sliders give the same control.
- In the rendered comparison both halves use the baseline's location and date. A warning is shown if the proposal differs.
- Very fine grids (0.25 m) with long periods can take several seconds on low-end devices.
- Browser support is tested in Chromium (Playwright). Firefox and Safari were not tested in this workspace.
- The landing page’s 3D scroll narrative is heavy on low-power mobile GPUs; with `prefers-reduced-motion` the camera moves without time animation.

## Evidence

- No surveys, interviews, user studies or field measurements were conducted. No results in this repository come from real-world observation.
- THIL has not been shortlisted, approved or adopted by any organisation.
