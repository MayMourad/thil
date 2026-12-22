import type { GeoLocation } from './solar';

/** Supported analytical shade geometries. */
export type StructureType = 'canopy' | 'pergola' | 'screen';

/**
 * A shading intervention. World frame: +x east, +y up, +z south (metres).
 * Local frame: u along `width`, v along `length`; rotationDeg rotates the
 * local frame about +y exactly as Three.js `object.rotation.y` does.
 *
 *  - canopy / pergola: opaque horizontal plate, width x length, at `height` (top of roof).
 *  - screen: opaque vertical panel, `width` long, spanning from `base` to `height`.
 *    (`length` is ignored analytically; the panel is treated as zero thickness.)
 */
export interface Structure {
  id: string;
  type: StructureType;
  cx: number;
  cz: number;
  width: number;
  length: number;
  height: number;
  base?: number;
  rotationDeg: number;
  existing?: boolean;
  label?: string;
}

/** Axis-aligned building volume (opaque box from ground to height). */
export interface Building {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface TimeWindow {
  start: number; // minutes after local midnight, inclusive
  end: number; // exclusive
  label?: string;
}

export interface ActivityZone {
  id: string;
  name: string;
  kind: 'assembly' | 'seating' | 'play' | 'circulation' | 'landscape' | 'other';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** non-negative usage-priority weight applied during scheduled windows */
  priority: number;
  schedule: TimeWindow[];
  /** colour token for visualisation */
  color: string;
}

export interface Site {
  name: string;
  /** analysed ground (study area) bounds, metres */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  buildings: Building[];
}

export interface AnalysisSettings {
  date: string; // YYYY-MM-DD
  startMin: number;
  endMin: number;
  stepMin: number;
  /** sampling cell edge in metres */
  cell: number;
}

export interface CostAssumptions {
  currency: 'AED';
  ratePerM2: Record<StructureType, number>;
  fixedPerStructure: number;
  perPost: number;
  /** cost multiplier added per metre of height above 3 m */
  heightFactorPerM: number;
}

export interface Scenario {
  id: string;
  name: string;
  location: GeoLocation & { label: string };
  site: Site;
  zones: ActivityZone[];
  structures: Structure[];
  analysis: AnalysisSettings;
  cost: CostAssumptions;
  budget: number;
  createdAt: string;
  notes?: string;
}
