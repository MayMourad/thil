# Research and sources

Register of sources used, what each supports, and how it is used in THIL. Accessed December 2026 unless stated.

## Scientific and technical

| # | Source | Used for |
|---|---|---|
| S1 | NOAA Global Monitoring Laboratory — *Solar Calculation Details* and NOAA Solar Calculator spreadsheets (gml.noaa.gov/grad/solcalc/) | Solar-position equations and refraction correction implemented in `solar.ts` |
| S2 | Meeus, J. (1998). *Astronomical Algorithms*, 2nd ed., Willmann-Bell | Underlying algorithms of S1 |
| S3 | Reda, I. & Andreas, A. (2004). Solar position algorithm for solar radiation applications. *Solar Energy* 76(5), 577–589; NREL/TP-560-34302 | Published reference case (17 Oct 2003, Golden CO) used as a validation test |
| S4 | SunCalc v2.1.4 (V. Agafonkin, BSD-2-Clause), npm | Independent reference in the unit tests only (139-sample comparison). Not used at runtime |
| S5 | Ladybug Tools — Ladybug sunpath and shade-benefit components (open source) | Positioning: established expert workflow THIL complements; not reused |

## Regional context

| # | Source | Facts used | Where |
|---|---|---|---|
| R1 | Abu Dhabi Department of Municipalities and Transport (DMT), *Urban Spaces* programme pages | More than 100 urban spaces revitalised; canopies designed to improve thermal comfort from May to October; Madinat Zayed Spring Gate listed among projects | Landing “Why Al Dhafra” |
| R2 | DMT news release, “DMT Transforms Urban Spaces in Abu Dhabi”, 20 Apr 2021 | Context for R1 | Methodology sources |
| R3 | Aletihad, 22 Nov 2023 (report on Al Dhafra parks) | 41 new parks bringing Al Dhafra to 79; outdoor spaces > 2 million m²; 54 playgrounds; 46 walkways; Madinat Zayed park of 6,000 m² with a 350 m path; Liwa park with family seating shaded by umbrellas | Landing “Why Al Dhafra” |
| R4 | Wikipedia, *Madinat Zayed* | Coordinates 23°39′08″N 53°39′13″E (used as 23.6522, 53.6536); administrative centre of Al Dhafra Region | Default location |

**How regional sources are used.** They show growing public investment in outdoor space in Al Dhafra and Abu Dhabi. THIL does **not** use them to suggest that existing facilities are deficient or inefficient, and does not claim any connection to these programmes.

## Hackathon material (provided by the team)

- Tatweer presentation template V1 (10-slide structure: title, problem, solution, how it works, beneficiaries, impact, cost, needs, team, next steps) — structure for [TATWEER_PRESENTATION_EVIDENCE.md](TATWEER_PRESENTATION_EVIDENCE.md).
- Filled example, Innovators Showcase guide, education-track guide, student introduction deck (13 Dec 2026) and partners deck (28 Oct 2026) — read for context only; no content reproduced.

## Not used / not claimed

- No primary data: no surveys, interviews, site measurements or user tests were carried out.
- No temperature, comfort or health literature is used to make quantitative claims.
- No institutional endorsement, shortlisting or adoption is claimed.

## Facts to re-check before presenting

- R3 figures are from a 2023 news report; newer totals may exist.
- R1 programme pages can change; capture a dated screenshot for the presentation.
- Population of Madinat Zayed is not used because available figures are old or unsourced.
