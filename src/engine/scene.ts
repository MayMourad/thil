import { DEFAULT_COST } from './cost';
import type { ActivityZone, Scenario, Site, Structure } from './types';

/**
 * Approximate centre of Madinat Zayed, Al Dhafra Region, Abu Dhabi.
 * 23.6522°N, 53.6536°E — Wikipedia (23°39′8″N 53°39′13″E) (see RESEARCH_AND_SOURCES.md).
 * UAE Standard Time = UTC+4, no daylight saving.
 */
export const MADINAT_ZAYED = { label: 'Madinat Zayed, Al Dhafra (approx.)', latitude: 23.6522, longitude: 53.6536, utcOffsetHours: 4 };

export const LOCATION_PRESETS = [
  MADINAT_ZAYED,
  { label: 'Ruwais, Al Dhafra (approx.)', latitude: 24.11, longitude: 52.73, utcOffsetHours: 4 },
  { label: 'Liwa (Mezair’a), Al Dhafra (approx.)', latitude: 23.14, longitude: 53.79, utcOffsetHours: 4 },
  { label: 'Abu Dhabi city (approx.)', latitude: 24.45, longitude: 54.38, utcOffsetHours: 4 },
];

export const DATE_PRESETS = [
  { id: 'term-hot', label: 'Hot term day', date: '2027-05-15', note: 'Late spring term — high sun, school in session' },
  { id: 'term-start', label: 'Term start', date: '2027-09-01', note: 'Start of the academic year — still hot season' },
  { id: 'summer', label: 'Summer solstice', date: '2027-06-21', note: 'Sun nearly overhead at noon (lat ≈ Tropic of Cancer)' },
  { id: 'equinox', label: 'Equinox', date: '2027-03-20', note: 'Mid-season reference' },
  { id: 'winter', label: 'Winter solstice', date: '2026-12-21', note: 'Lowest noon sun — longest shadows' },
];

/**
 * REPRESENTATIVE HYPOTHETICAL SCHOOL COURTYARD.
 * Not a survey of ADNOC Schools or any named institution.
 * Study area: 40 m (E–W) × 30 m (N–S), origin at courtyard centre, +x east, +z south.
 */
export const DEFAULT_SITE: Site = {
  name: 'Representative school courtyard (hypothetical)',
  minX: -20,
  maxX: 20,
  minZ: -15,
  maxZ: 15,
  buildings: [
    { id: 'b-north', label: 'North classroom wing (2 storeys)', minX: -26, maxX: 26, minZ: -23, maxZ: -15, height: 8 },
    { id: 'b-west', label: 'West wing (2 storeys)', minX: -26, maxX: -20, minZ: -15, maxZ: 15, height: 8 },
    { id: 'b-east', label: 'East admin block (1 storey)', minX: 20, maxX: 25, minZ: -15, maxZ: 9, height: 4.5 },
    { id: 'b-gate', label: 'East gate pier', minX: 20, maxX: 21, minZ: 12, maxZ: 15, height: 3 },
    { id: 'b-south', label: 'South boundary wall', minX: -26, maxX: 25, minZ: 15, maxZ: 15.4, height: 2.5 },
  ],
};

const hm = (h: number, m = 0) => h * 60 + m;

/** Illustrative activity schedules — editable, not observed occupancy data. */
export const DEFAULT_ZONES: ActivityZone[] = [
  {
    id: 'assembly', name: 'Morning assembly', kind: 'assembly',
    minX: -8, maxX: 8, minZ: -2, maxZ: 8, priority: 5, color: '#C28B43',
    schedule: [{ start: hm(7, 15), end: hm(7, 45), label: 'Assembly' }],
  },
  {
    id: 'seating', name: 'Outdoor seating', kind: 'seating',
    minX: 10, maxX: 18, minZ: -12, maxZ: -4, priority: 4, color: '#526D63',
    schedule: [
      { start: hm(9, 40), end: hm(10, 0), label: 'Break 1' },
      { start: hm(11, 40), end: hm(12, 10), label: 'Lunch break' },
    ],
  },
  {
    id: 'play', name: 'Play & PE court', kind: 'play',
    minX: -18, maxX: -10, minZ: -2, maxZ: 13, priority: 3, color: '#60798B',
    schedule: [
      { start: hm(9, 40), end: hm(10, 0), label: 'Break 1' },
      { start: hm(11, 40), end: hm(12, 10), label: 'Lunch break' },
      { start: hm(13, 0), end: hm(14, 0), label: 'Outdoor PE' },
    ],
  },
  {
    id: 'circulation', name: 'Walkway', kind: 'circulation',
    minX: -18, maxX: 18, minZ: -15, maxZ: -13, priority: 2, color: '#777268',
    schedule: [
      { start: hm(7, 0), end: hm(7, 15), label: 'Arrival' },
      { start: hm(9, 35), end: hm(9, 45), label: 'Transition' },
      { start: hm(11, 35), end: hm(11, 45), label: 'Transition' },
      { start: hm(14, 15), end: hm(14, 45), label: 'Dismissal' },
    ],
  },
  {
    id: 'landscape', name: 'Decorative planting', kind: 'landscape',
    minX: 10, maxX: 18, minZ: 2, maxZ: 12, priority: 0, color: '#8C9A6B',
    schedule: [],
  },
];

/** The existing structure sits over the decorative bed — shade where nobody stands. */
export const DEFAULT_STRUCTURES: Structure[] = [
  { id: 'existing-1', type: 'canopy', cx: 14, cz: 7, width: 6, length: 6, height: 3.5, rotationDeg: 0, existing: true, label: 'Existing canopy' },
];

export function defaultScenario(): Scenario {
  return {
    id: 'baseline',
    name: 'Baseline — representative courtyard',
    location: { ...MADINAT_ZAYED },
    site: structuredClone(DEFAULT_SITE),
    zones: structuredClone(DEFAULT_ZONES),
    structures: structuredClone(DEFAULT_STRUCTURES),
    analysis: { date: '2027-05-15', startMin: hm(7, 0), endMin: hm(14, 45), stepMin: 5, cell: 1 },
    cost: structuredClone(DEFAULT_COST),
    budget: 60000,
    createdAt: new Date(0).toISOString(),
  };
}
