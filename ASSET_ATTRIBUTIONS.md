# Asset attribution register

No paid assets or services were used. All 3D geometry, textures (procedural canvas textures in `src/three/textures.ts`), icons, charts and the favicon were created for THIL.

## Images

| File | Title / author | Source | Licence | Changes | Where shown |
|---|---|---|---|---|---|
| `public/images/liwa-dune.jpg` | “Liwa Desert Dune” — JSPhotography2016 | https://commons.wikimedia.org/wiki/File:Liwa_Desert_Dune.jpg | CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/) | None (served as downloaded; CSS applies slight saturation/contrast filter at display) | Landing “Why Al Dhafra”, credited in the caption and the footer |

CC BY-SA 4.0 requires attribution and that adaptations are shared under the same licence. The photo is displayed unmodified; the credit appears next to the image.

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
