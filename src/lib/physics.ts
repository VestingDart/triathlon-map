// Cycling power model (Martin et al. 1998, simplified).
// P = (F_gravity + F_rolling + F_aero) · v / η

export const G = 9.80665;

export interface BikeParams {
  /** total system mass (rider + bike + kit) kg */
  mass: number;
  /** drag area m² */
  cda: number;
  /** rolling resistance coefficient */
  crr: number;
  /** air density kg/m³ */
  rho: number;
  /** drivetrain efficiency 0..1 */
  eta: number;
  /** headwind component m/s (positive = headwind) */
  wind: number;
}

export const DEFAULT_BIKE: BikeParams = { mass: 84, cda: 0.26, crr: 0.0040, rho: 1.2, eta: 0.975, wind: 0 };

/** Air density from altitude (m) and temperature (°C) – ISA barometric formula */
export function airDensity(altitude: number, tempC: number): number {
  const p = 101_325 * Math.pow(1 - 2.25577e-5 * altitude, 5.25588);
  return p / (287.058 * (tempC + 273.15));
}

/** Required power (W) at speed v (m/s) on a grade (fraction, 0.05 = 5 %) */
export function powerForSpeed(v: number, grade: number, p: BikeParams): number {
  const th = Math.atan(grade);
  const fg = p.mass * G * Math.sin(th);
  const fr = p.crr * p.mass * G * Math.cos(th);
  const va = v + p.wind;
  const fa = 0.5 * p.rho * p.cda * va * Math.abs(va);
  return ((fg + fr + fa) * v) / p.eta;
}

/** Steady-state speed (m/s) for a given power (W) on a grade. Solved by bisection. */
export function speedForPower(power: number, grade: number, p: BikeParams, vMax = 25): number {
  const f = (v: number) => powerForSpeed(v, grade, p) - power;
  let lo = 0.3;
  let hi = vMax;
  if (f(lo) > 0) return lo; // too steep: crawling
  if (f(hi) < 0) return hi;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export interface SegmentResult {
  km: number;
  speed: number; // km/h
  power: number;
  time: number; // s cumulative
}

export interface CourseTimeResult {
  time: number; // seconds
  avgSpeed: number; // km/h
  normalized: number; // simple NP estimate
  segments: SegmentResult[];
}

/**
 * Ride time over an elevation profile.
 * Riders ease off on descents: power scales linearly to 0 at -5 % and speed is capped at vMaxKmh.
 * On climbs riders typically push a little more (climbBoost) – configurable, default 5 %.
 */
export function rideTime(
  distKm: number[],
  eleM: number[],
  targetPower: number,
  params: BikeParams,
  opts: { vMaxKmh?: number; climbBoost?: number; stepKm?: number } = {},
): CourseTimeResult {
  const vMax = (opts.vMaxKmh ?? 68) / 3.6;
  const boost = opts.climbBoost ?? 0.05;
  const step = opts.stepKm ?? 0.1;
  const total = distKm[distKm.length - 1] ?? 0;
  const segments: SegmentResult[] = [];
  if (total <= 0) return { time: 0, avgSpeed: 0, normalized: 0, segments };

  let t = 0;
  let idx = 0;
  let p4sum = 0;
  let wsum = 0;
  const eleAt = (km: number) => {
    while (idx < distKm.length - 2 && distKm[idx + 1] < km) idx++;
    const a = distKm[idx];
    const b = distKm[idx + 1] ?? a;
    const tt = b > a ? (km - a) / (b - a) : 0;
    return eleM[idx] + ((eleM[idx + 1] ?? eleM[idx]) - eleM[idx]) * Math.min(1, Math.max(0, tt));
  };
  let km = 0;
  let prevEle = eleAt(0);
  while (km < total - 1e-9) {
    const d = Math.min(step, total - km);
    const e = eleAt(km + d);
    const grade = (e - prevEle) / (d * 1000);
    let pw = targetPower;
    if (grade > 0.02) pw = targetPower * (1 + Math.min(boost, boost * ((grade - 0.02) / 0.04)));
    if (grade < 0) pw = targetPower * Math.max(0, 1 + grade / 0.05);
    let v = speedForPower(Math.max(pw, 1), grade, params, 30);
    if (pw <= 1) {
      // coasting: solve with zero power ⇒ terminal speed where forces balance
      v = speedForPower(0.5, grade, params, 30);
    }
    v = Math.min(v, vMax);
    const dt = (d * 1000) / v;
    t += dt;
    p4sum += Math.pow(pw, 4) * dt;
    wsum += dt;
    km += d;
    prevEle = e;
    segments.push({ km, speed: v * 3.6, power: pw, time: t });
  }
  return {
    time: t,
    avgSpeed: (total / t) * 3600,
    normalized: Math.pow(p4sum / Math.max(1, wsum), 0.25),
    segments,
  };
}

/**
 * Synthetic rolling profile when no course geometry exists: the total climbing is spread over
 * climbs of `avgGrade`, each followed by a matching descent.
 */
export function syntheticProfile(lengthKm: number, gainM: number, avgGrade = 0.04): { dist: number[]; ele: number[] } {
  const dist: number[] = [0];
  const ele: number[] = [0];
  if (gainM < 5) return { dist: [0, lengthKm], ele: [0, 0] };
  const climbKmTotal = gainM / (avgGrade * 1000);
  const climbs = Math.max(1, Math.round(gainM / 120));
  const climbLen = climbKmTotal / climbs;
  const descLen = climbLen * 0.9;
  const flat = Math.max(0, lengthKm - climbs * (climbLen + descLen));
  const flatEach = flat / (climbs + 1);
  let km = 0;
  let e = 0;
  const push = (dk: number, de: number) => {
    km += dk;
    e += de;
    dist.push(km);
    ele.push(e);
  };
  for (let i = 0; i < climbs; i++) {
    push(flatEach, 0);
    push(climbLen, gainM / climbs);
    push(descLen, -gainM / climbs);
  }
  push(flatEach, 0);
  // normalise to exact length
  const scale = lengthKm / km;
  return { dist: dist.map((d) => d * scale), ele };
}

/** km/h on flat ground for given power */
export function flatSpeedKmh(power: number, params: BikeParams): number {
  return speedForPower(power, 0, params) * 3.6;
}
