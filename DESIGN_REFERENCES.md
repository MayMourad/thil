# Design references and visual direction

## Direction: “The Architecture of Shade”

The architecture is the interface. The 3D courtyard fills the studio; panels float over it and can be collapsed. Warm paper grounds, precise ink lines, a serif voice for ideas and a mono voice for measurements. Ochre means sun, eucalyptus means shade.

### Palette (from the brief)

| Token | Hex | Use |
|---|---|---|
| Limestone | `#F3EFE6` | page ground |
| Porcelain | `#FCFAF5` | floating panels, labels |
| Dune | `#CDBCA2` | sand, plinth, secondary ground |
| Solar Ochre | `#C28B43` | sun, sun path, active state, demo spotlight |
| Eucalyptus | `#526D63` | shade, proposal, “useful” |
| Ink | `#242B29` | text, rules, gizmo, primary buttons |
| Mineral Blue | `#60798B` | analysis overlays, courts |
| Warm Slate | `#777268` | secondary text |

### Typography

Instrument Serif for display, Manrope for interface, IBM Plex Mono for numbers and annotations, and Noto Naskh Arabic for ظل.

### Avoided (per brief)

Generic dashboards, card grids, purple gradients, glassmorphism, neon and decorative particles. Corners are square and dividers are hairline rules. Shadows are kept for the 3D scene, the floating panels and the demo card.

## The nine attached visual references

The attachments were used as mood and technique references only. None of them is used, traced or redistributed in the app.

| # | Reference (as attached) | Reinterpreted in THIL as |
|---|---|---|
| 1 | Limestone, travertine and timber material boards | Limestone plaster walls, sandstone coping, timber pergola decks, all CC0 normal-mapped textures with clean tints |
| 2 | Tensile fabric, desert terrain, natural shadows | Ivory “fabric canopy” type (analysed as an opaque plate) and a sand-textured plinth around the site |
| 3 | Cinematic archviz sites | Model-on-a-plinth framing, low-sun keyframes and ACES tone mapping on the landing page and in the studio |
| 4 | Ladybug-style sun-hours and solar-ray analysis | Period shade % overlay, analytical shadow outlines and the 3D sun-path dome with hour marks |
| 5 | Pergola configurator and exploded grid-shell diagram | Catalogue cards with plan glyphs, the on-object gizmo, and the “Explode” assembly view (labelled illustrative) |
| 6 | Solar path model and archviz site | The draggable sun constrained to its computed trajectory, with hour labels and alt/az readout |
| 7 | Architectural scale model and dark 3D building editor with spatial highlighting | White scale figures, plinth model base, selection brackets, dimension strings and contextual tag |
| 8 | Abu Dhabi sculptural timber shade structure | The direction for timber materials. Complex canopy forms were **not** implemented, because the engine cannot analyse them |
| 9 | Desert school / Arabian courtyard architecture | Two-storey arcaded wings with pointed two-centred arches, mashrabiya-pattern windows, stepped merlons and date palms |

## Personal projects inspected (the user's, 22 Dec 2026, read-only)

Each site was opened in headless Chromium and screenshotted for reference. No code, text, imagery or layout was copied.

| Project | Observed | Applied in THIL |
|---|---|---|
| Portfolio (portfolio-three-mu-gsl4zfgp6x.vercel.app) | Warm paper ground; editorial serif with mono small-caps metadata; collage of “stamps” | The same paper/ink/mono restraint; no collage |
| The Family That Doesn’t Exist | Very large editorial serif display; numbered chapter navigation | The hero’s large serif statement and the numbered story rail |
| WASL (/ and /demo) | Persistent synthetic-data notice; numbered eight-step demo rail; “Simulated” disclosure | The persistent “Prototype · hypothetical courtyard” notice; the demo progress rail and restore-on-exit |
| ATHAR | WebGL diorama on a plinth with view toggles (Orbit / Wireframe / Top / Night) and data callouts | Model-on-plinth base and named architectural views (Model, Plan, East, South-west, Eye level, Detail) |
| SIKKA (local) | **Not located** in the home, Desktop or Documents folders, so it was not inspected | — |

## Skills located and consulted

Locations checked: `%USERPROFILE%\.claude\skills` and `%USERPROFILE%\.agents\skills` (the same skill set), and `%USERPROFILE%\.codex\skills` (only `hatch-pet` and `onboard-new-user`, neither relevant).

| Skill | Guidance applied |
|---|---|
| impeccable (SKILL.md, reference/craft-floor) | No section eyebrows on panels; authored SVG icons, not unicode glyphs; one authored motion moment per view (the comparison divider reveal); contrast and focus-visible checks |
| design-taste-frontend | Viewport-dominant layout; avoid templated card grids; audit before redesign (baseline screenshots in `evidence/before/`) |
| threejs (stub SKILL.md) | Shadow-map sizing, instancing for figures and merlons, merged geometry for palm crowns |
| emil-design-eng | Interruptible transitions, gestures that follow the pointer 1:1, constant-size handles |
| snapdom (headers only) | Not used; Playwright screenshots were enough |
| high-end-visual-design, minimalist-ui (v1) | Typographic hierarchy and restraint |

## External resources

No marketplace components, templates or paid assets were used. Spline, Framer, Codrops, Skiper and Magic UI were **not** used as sources: the gizmo, comparison divider and sun dome are original code.

Textures come from **Poly Haven (CC0)**; see ASSET_ATTRIBUTIONS.md.

## Interaction approaches adopted

1. **Direct manipulation.** You can drag a structure on the ground, resize it with edge handles (the opposite edge stays fixed), turn the ring knob and raise the height arrow. Each change snaps (Shift for fine steps), goes through one placement check, and is refused with a toast if it breaches the boundary or overlaps something. Undo/redo coalesces one gesture into one step, and keyboard equivalents are provided.
2. **The sun as an object.** The sun can be dragged only along its computed path; play/pause, moments (assembly, breaks, PE), solar noon and season presets are available.
3. **Synchronised comparison.** One camera, one sun and one courtyard are rendered twice by scissor: baseline left, proposal right. The divider can be dragged or keyed.
4. **Every number is live.** The tag, panels, gallery and comparison all read engine results.
5. **Reduced motion.** It stops time animation and the divider reveal, and the guided demo steps through discrete states.
