// Jack Daniels' VDOT model (Daniels & Gilbert, 1979). Pure math.

/** Oxygen cost (ml/kg/min) of running at v metres per minute */
export function vo2AtSpeed(vMpm: number): number {
  return -4.6 + 0.182258 * vMpm + 0.000104 * vMpm * vMpm;
}

/** Fraction of VO2max sustainable for t minutes */
export function fractionForTime(tMin: number): number {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * tMin) + 0.2989558 * Math.exp(-0.1932605 * tMin);
}

export function vdotFromRace(distanceM: number, timeSec: number): number {
  const t = timeSec / 60;
  const v = distanceM / t;
  return vo2AtSpeed(v) / fractionForTime(t);
}

/** Predict race time (s) for a distance given VDOT – bisection on time */
export function timeForVdot(vdot: number, distanceM: number): number {
  let lo = distanceM / 600; // very fast: 600 m/min
  let hi = distanceM / 80; // very slow: 80 m/min
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const v = vdotFromRace(distanceM, mid * 60);
    if (v > vdot) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 60;
}

/** Speed (m/min) where oxygen cost equals `fraction` of VDOT */
function speedAtFraction(vdot: number, fraction: number): number {
  const target = vdot * fraction;
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.6 + target);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

/** Training paces (s/km) */
export function trainingPaces(vdot: number) {
  const pace = (f: number) => 1000 / (speedAtFraction(vdot, f) / 60);
  const marathon = timeForVdot(vdot, 42195) / 42.195;
  return {
    easy: [pace(0.74), pace(0.62)] as [number, number],
    marathon,
    threshold: pace(0.88),
    interval: pace(0.975),
    repetition: pace(1.07),
  };
}

export const RACE_DISTANCES = [
  { id: '1500', label: '1.500 m', m: 1500 },
  { id: 'mile', label: '1 Meile', m: 1609.34 },
  { id: '3k', label: '3 km', m: 3000 },
  { id: '5k', label: '5 km', m: 5000 },
  { id: '10k', label: '10 km', m: 10000 },
  { id: '15k', label: '15 km', m: 15000 },
  { id: 'hm', label: 'Halbmarathon', m: 21097.5 },
  { id: 'm', label: 'Marathon', m: 42195 },
];

/** Riegel's endurance formula */
export function riegel(t1: number, d1: number, d2: number, k = 1.06): number {
  return t1 * Math.pow(d2 / d1, k);
}
