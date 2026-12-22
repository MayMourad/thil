# Design references and visual direction

## Direction: “The Architecture of Shade”

An editorial, architectural-drawing language: warm paper grounds, precise ink lines, a serif voice for ideas and a mono voice for measurements. The 3D courtyard is the hero; interface chrome stays quiet so light and shadow carry the story.

### Palette (from the brief)

| Token | Hex | Use |
|---|---|---|
| Limestone | `#F3EFE6` | page ground |
| Porcelain | `#FCFAF5` | panels, cards |
| Dune | `#CDBCA2` | sand, secondary ground |
| Solar Ochre | `#C28B43` | sun, accents, active state, demo spotlight |
| Eucalyptus | `#526D63` | shade, proposal, “useful” |
| Architectural Ink | `#242B29` | text, rules, primary buttons |
| Mineral Blue | `#60798B` | analysis overlays, data |
| Warm Slate | `#777268` | secondary text |

Rule: **ochre = sun, eucalyptus = shade.** Baseline data is hatched; proposal data is solid eucalyptus.

### Typography

- **Instrument Serif** — display and section headings (editorial voice)
- **Manrope** — interface and body (precise sans)
- **IBM Plex Mono** — numbers, coordinates, eyebrows, annotations
- **Noto Naskh Arabic** — ظل in the bilingual wordmark

### Avoided (per brief)

AI-style gradients, glassmorphism, repeated bento grids, neon, pill-shaped everything, decorative particles. Corners are square; dividers are hairline rules; shadows are reserved for the 3D scene and the demo card.

## Reference projects inspected (structure and craft, not copied)

| Reference | What was learned | What THIL does differently |
|---|---|---|
| Team’s earlier WASL project | Persistent synthetic-data notice bar; serif display with mono annotations; a live engine on the landing page | THIL’s notice reads “hypothetical courtyard · computed live”; the live engine runs the real optimiser in the narrative |
| Team’s portfolio site | Warm off-white ground, small-caps mono labels | Applied to an architectural-drawing vocabulary (north arrow, scale bar, section numbers) |
| The Family That Doesn’t Exist | Paper/editorial tone; “Guided demo (≈ 90 s)” as a primary CTA | THIL’s demo drives the real studio rather than a recording |
| ATHAR | WebGL view toggles | THIL uses architectural view names (plan, east, south-west, eye level) |

No code, text, imagery or layouts were copied from these projects.

## Local design-guidance skills consulted

design-taste-frontend, impeccable, high-end-visual-design, minimalist-ui, threejs (stub). Used as checklists: typographic hierarchy, restraint, reduced-motion handling, no template look.

## Interaction principles

1. **Every number is live.** No hard-coded results on any page; landing figures come from the engine and optimiser running in the visitor’s browser.
2. **Coverage vs usefulness is always visible.** The metrics panel, results strip and report put overall coverage and USI side by side.
3. **Honest labels.** Hypothetical courtyard, illustrative cost and “best found, not global optimum” appear where the numbers appear, not only in footnotes.
4. **Real photo vs model.** The single photograph (Liwa) carries a “Photograph · real location” tag and full credit; the 3D courtyard is labelled hypothetical.
5. **Reduced motion.** `prefers-reduced-motion` stops the time animation in the hero and removes CSS transitions; the guided demo steps through discrete times instead of sweeping.
