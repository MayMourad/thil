/**
 * THIL solar geometry engine.
 *
 * Implements the NOAA Global Monitoring Laboratory solar calculation
 * (Meeus-based, as published in the NOAA "Solar Calculation Details"
 * spreadsheet: https://gml.noaa.gov/grad/solcalc/calcdetails.html).
 *
 * Conventions used everywhere in THIL:
 *  - azimuthDeg: degrees clockwise from true north (0 = N, 90 = E, 180 = S, 270 = W)
 *  - altitudeDeg: apparent elevation above the horizon, corrected for
 *    standard atmospheric refraction (NOAA approximation)
 *  - geometricAltitudeDeg: elevation without refraction
 *  - local civil time is converted to UTC with a fixed offset in hours
 *    (UAE: UTC+4, no daylight saving)
 */

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export interface SolarPosition {
  altitudeDeg: number;
  geometricAltitudeDeg: number;
  azimuthDeg: number;
  zenithDeg: number;
  declinationDeg: number;
  equationOfTimeMin: number;
  hourAngleDeg: number;
  isDay: boolean;
}

export interface GeoLocation {
  latitude: number;
  longitude: number;
  /** offset of local civil time from UTC in hours (UAE = +4) */
  utcOffsetHours: number;
}

export class SolarInputError extends Error {}

export function validateLocation(loc: GeoLocation): void {
  if (!Number.isFinite(loc.latitude) || loc.latitude < -90 || loc.latitude > 90)
    throw new SolarInputError('Latitude must be between -90 and 90 degrees');
  if (!Number.isFinite(loc.longitude) || loc.longitude < -180 || loc.longitude > 180)
    throw new SolarInputError('Longitude must be between -180 and 180 degrees');
  if (!Number.isFinite(loc.utcOffsetHours) || loc.utcOffsetHours < -12 || loc.utcOffsetHours > 14)
    throw new SolarInputError('UTC offset must be between -12 and +14 hours');
}

/** Parse "YYYY-MM-DD" strictly. Returns null for invalid calendar dates. */
export function parseISODate(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const y = +match[1], m = +match[2], d = +match[3];
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return { y, m, d };
}

/** Convert a local civil date + minutes-after-midnight to a UTC Date. */
export function localToUTC(isoDate: string, minutesLocal: number, utcOffsetHours: number): Date {
  const p = parseISODate(isoDate);
  if (!p) throw new SolarInputError(`Invalid date: ${isoDate}`);
  if (!Number.isFinite(minutesLocal)) throw new SolarInputError('Invalid time');
  const ms = Date.UTC(p.y, p.m - 1, p.d) + (minutesLocal - utcOffsetHours * 60) * 60000;
  return new Date(ms);
}

function refractionDeg(elevDeg: number): number {
  // NOAA approximation of atmospheric refraction (arc-seconds -> degrees)
  if (elevDeg > 85) return 0;
  const te = Math.tan(elevDeg * RAD);
  let arcsec: number;
  if (elevDeg > 5) arcsec = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (elevDeg > -0.575)
    arcsec = 1735 + elevDeg * (-518.2 + elevDeg * (103.4 + elevDeg * (-12.79 + elevDeg * 0.711)));
  else arcsec = -20.772 / te;
  return arcsec / 3600;
}

/** Solar position for an absolute UTC instant. */
export function solarPositionUTC(date: Date, latitude: number, longitude: number): SolarPosition {
  const ms = date.getTime();
  if (!Number.isFinite(ms)) throw new SolarInputError('Invalid date/time');
  const jd = ms / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;

  const L0 = (((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360) + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * RAD) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));

  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot =
    4 *
    DEG *
    (y * Math.sin(2 * L0 * RAD) -
      2 * e * Math.sin(M * RAD) +
      4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) -
      0.5 * y * y * Math.sin(4 * L0 * RAD) -
      1.25 * e * e * Math.sin(2 * M * RAD));

  const utcMinutes = (((ms % 86400000) + 86400000) % 86400000) / 60000;
  const tst = (((utcMinutes + eot + 4 * longitude) % 1440) + 1440) % 1440;
  let ha = tst / 4 - 180;
  if (ha < -180) ha += 360;

  const lat = latitude * RAD;
  const cosZ = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha * RAD);
  const zen = Math.acos(Math.min(1, Math.max(-1, cosZ))) * DEG;
  const geomElev = 90 - zen;
  const appElev = geomElev + refractionDeg(geomElev);

  // Azimuth clockwise from north
  const H = ha * RAD;
  let az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) * DEG + 180;
  az = ((az % 360) + 360) % 360;

  return {
    altitudeDeg: appElev,
    geometricAltitudeDeg: geomElev,
    azimuthDeg: az,
    zenithDeg: 90 - appElev,
    declinationDeg: decl * DEG,
    equationOfTimeMin: eot,
    hourAngleDeg: ha,
    isDay: appElev > 0,
  };
}

/** Solar position for a local civil date and time (minutes after local midnight). */
export function solarPosition(loc: GeoLocation, isoDate: string, minutesLocal: number): SolarPosition {
  validateLocation(loc);
  return solarPositionUTC(localToUTC(isoDate, minutesLocal, loc.utcOffsetHours), loc.latitude, loc.longitude);
}

/**
 * Unit vector pointing FROM the ground TOWARD the sun, in THIL world coordinates:
 *   +x = east, +y = up, +z = south   (so north = -z, matching Three.js with north at -Z)
 */
export function sunVector(altitudeDeg: number, azimuthDeg: number): [number, number, number] {
  const h = altitudeDeg * RAD;
  const a = azimuthDeg * RAD;
  return [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
}

/** Local solar noon in minutes after local midnight (approximate, via NOAA EoT). */
export function solarNoonMinutes(loc: GeoLocation, isoDate: string): number {
  // iterate twice for EoT at noon
  let t = 720;
  for (let i = 0; i < 3; i++) {
    const p = solarPosition(loc, isoDate, t);
    t = 720 - 4 * loc.longitude - p.equationOfTimeMin + loc.utcOffsetHours * 60;
  }
  return t;
}

/** Sunrise/sunset (apparent altitude crosses 0) by bisection, minutes after local midnight. */
export function sunriseSunset(loc: GeoLocation, isoDate: string): { sunrise: number | null; sunset: number | null } {
  const noon = solarNoonMinutes(loc, isoDate);
  const alt = (t: number) => solarPosition(loc, isoDate, t).altitudeDeg;
  const find = (a: number, b: number): number | null => {
    let fa = alt(a);
    const fb = alt(b);
    if (fa * fb > 0) return null;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      const fm = alt(m);
      if (fa * fm <= 0) b = m;
      else { a = m; fa = fm; }
    }
    return (a + b) / 2;
  };
  return { sunrise: find(noon - 720, noon), sunset: find(noon, noon + 720) };
}

export const fmtMinutes = (m: number): string => {
  const mm = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
};

export const parseHHMM = (s: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
};
