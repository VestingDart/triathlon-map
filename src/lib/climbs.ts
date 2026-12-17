// Automatic climb detection & categorisation (length × average grade, the score used by
// popular cycling platforms: Cat 4 ≥ 8 000, Cat 3 ≥ 16 000, Cat 2 ≥ 32 000, Cat 1 ≥ 64 000, HC ≥ 80 000).

export interface Climb {
  startKm: number;
  endKm: number;
  lengthKm: number;
  gain: number;
  avgGrade: number; // %
  maxGrade: number; // %
  startEle: number;
  topEle: number;
  category: 'HC' | '1' | '2' | '3' | '4' | null;
  score: number;
}

export function categorize(lengthM: number, gradePct: number): Climb['category'] {
  const s = lengthM * gradePct;
  if (s >= 80_000) return 'HC';
  if (s >= 64_000) return '1';
  if (s >= 32_000) return '2';
  if (s >= 16_000) return '3';
  if (s >= 8_000) return '4';
  return null;
}

export function detectClimbs(distKm: number[], ele: number[], minGradePct = 3, minLengthKm = 0.5): Climb[] {
  const n = ele.length;
  if (n < 3) return [];
  const climbs: Climb[] = [];
  let i = 0;
  while (i < n - 1) {
    // find local minimum start
    if (ele[i + 1] <= ele[i]) {
      i++;
      continue;
    }
    const start = i;
    let top = i;
    let j = i;
    // extend while we do not drop more than 15 m below the running maximum
    while (j < n - 1) {
      j++;
      if (ele[j] > ele[top]) top = j;
      if (ele[top] - ele[j] > 15 || distKm[j] - distKm[top] > 1.2) break;
    }
    const lengthKm = distKm[top] - distKm[start];
    const gain = ele[top] - ele[start];
    const avg = lengthKm > 0 ? (gain / (lengthKm * 1000)) * 100 : 0;
    if (lengthKm >= minLengthKm && avg >= minGradePct) {
      let maxG = 0;
      for (let k = start + 1; k <= top; k++) {
        // grade over ~400 m windows – shorter ones mostly measure DEM noise next to steep slopes
        let m = k;
        while (m > start && distKm[k] - distKm[m] < 0.4) m--;
        const dk = (distKm[k] - distKm[m]) * 1000;
        if (dk >= 300) maxG = Math.max(maxG, ((ele[k] - ele[m]) / dk) * 100);
      }
      const category = categorize(lengthKm * 1000, avg);
      climbs.push({
        startKm: distKm[start],
        endKm: distKm[top],
        lengthKm,
        gain,
        avgGrade: avg,
        maxGrade: Math.max(avg, maxG),
        startEle: ele[start],
        topEle: ele[top],
        category,
        score: lengthKm * 1000 * avg,
      });
      i = top;
    } else {
      i = Math.max(i + 1, top);
    }
  }
  return climbs;
}

export const CAT_COLORS: Record<string, string> = {
  HC: '#c026d3',
  '1': '#f43f5e',
  '2': '#fb923c',
  '3': '#facc15',
  '4': '#b4ff39',
};
