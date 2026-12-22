# Asset attribution register

No paid assets or services were used. All 3D geometry (buildings, arcades, palms, figures, structures, gizmo, sun dome), the procedural canvas textures in `src/three/textures.ts` (mashrabiya lattice, palm fronds, court lines), icons, charts and the favicon were created for THIL. The nine reference images the team attached are **not** included in the repository or the site.

## Images

| File | Title / author | Source | Licence | Changes | Where shown |
|---|---|---|---|---|---|
| `public/images/liwa-dune.jpg` | “Liwa Desert Dune” — JSPhotography2016 | https://commons.wikimedia.org/wiki/File:Liwa_Desert_Dune.jpg | CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/) | None (served as downloaded; CSS applies slight saturation/contrast filter at display) | Landing “Why Al Dhafra”, credited in the caption and the footer |

CC BY-SA 4.0 requires attribution and that adaptations are shared under the same licence. The photo is displayed unmodified; the credit appears next to the image.

## Textures (`public/textures/`)

All four come from Poly Haven, released under **CC0 1.0** (public domain dedication: https://polyhaven.com/license). No attribution is required; it is recorded here for traceability. Each set was downloaded on 22 Dec 2026 at 1k resolution and converted from JPG to WebP (about 520 KB in total). Only the colour and normal maps are used. Colours are tinted in the materials; most surfaces rely on the normal map alone.

| Files | Poly Haven asset | Source | Used for |
|---|---|---|---|
| `plaster_col.webp`, `plaster_nor.webp` | beige_wall_001 | https://polyhaven.com/a/beige_wall_001 | Plastered wall relief |
| `sand_col.webp`, `sand_nor.webp` | aerial_sand | https://polyhaven.com/a/aerial_sand | Desert plinth around the site |
| `limestone_col.webp`, `limestone_nor.webp` | large_sandstone_blocks_01 | https://polyhaven.com/a/large_sandstone_blocks_01 | Coping, plinth sides, paving relief |
| `timber_col.webp`, `timber_nor.webp` | brown_planks_05 | https://polyhaven.com/a/brown_planks_05 | Pergola decks, benches, seating deck |

## Fonts (self-hosted via Fontsource npm packages)

| Font | Licence |
|---|---|
| Instrument Serif | SIL Open Font License 1.1 |
| Manrope | SIL Open Font License 1.1 |
| IBM Plex Mono | SIL Open Font License 1.1 |
| Noto Naskh Arabic | SIL Open Font License 1.1 |

## Software libraries (runtime)

| Package | Licence |
|---|---|
| react, react-dom | MIT |
| react-router-dom | MIT |
| three | MIT |
| @react-three/fiber | MIT |
| @react-three/drei | MIT |
| zustand | MIT |
| @fontsource/* | MIT (packaging); fonts OFL as above |

## Development and test tools

| Package | Licence |
|---|---|
| vite, @vitejs/plugin-react | MIT |
| typescript | Apache-2.0 |
| vitest | MIT |
| @playwright/test | Apache-2.0 |
| suncalc (test reference only) | BSD-2-Clause |
| oxlint | MIT |

## Data

- Solar equations: NOAA GML (public-domain US government work) and Meeus (algorithms, reimplemented).
- Regional facts: cited in RESEARCH_AND_SOURCES.md; no text or images reproduced from those sources.
