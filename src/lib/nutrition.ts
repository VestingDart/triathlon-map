// Race nutrition planner – rule-based (sports-nutrition guideline ranges), no AI.

export interface NutritionInput {
  bikeSec: number;
  runSec: number;
  carbsPerHour: number; // g
  fluidPerHour: number; // ml
  sodiumPerLiter: number; // mg
  gelCarbs: number; // g per gel
  bottleCarbs: number; // g per bottle (drink mix)
  bottleMl: number;
  caffeine: boolean;
}

export interface FuelEvent {
  at: number; // seconds since bike start
  leg: 'bike' | 'run';
  item: 'gel' | 'flasche' | 'wasser' | 'riegel' | 'cola' | 'salz' | 'koffein-gel';
  carbs: number;
  fluid: number;
  label: string;
}

export interface NutritionPlan {
  totalCarbs: number;
  totalFluid: number;
  totalSodium: number;
  gels: number;
  bottles: number;
  bars: number;
  events: FuelEvent[];
  perHourBike: { carbs: number; fluid: number };
  perHourRun: { carbs: number; fluid: number };
}

/** Guideline target for carbohydrate intake (g/h) by event duration */
export function recommendedCarbs(totalHours: number): { min: number; max: number; note: string } {
  if (totalHours < 1) return { min: 0, max: 30, note: 'Unter 1 h reicht meist eine Mundspülung oder wenig Zucker.' };
  if (totalHours < 2.5) return { min: 30, max: 60, note: '1–2,5 h: 30–60 g Kohlenhydrate pro Stunde.' };
  return {
    min: 60,
    max: 90,
    note: 'Über 2,5 h: 60–90 g/h aus Glukose + Fruktose; trainierte Mägen schaffen bis 120 g/h.',
  };
}

export function buildPlan(inp: NutritionInput): NutritionPlan {
  const events: FuelEvent[] = [];
  const bikeH = inp.bikeSec / 3600;
  const runH = inp.runSec / 3600;
  // Athletes usually take in more on the bike (~110 %) and less on the run (~75 %)
  const bikeCarbsH = inp.carbsPerHour * (runH > 0.5 ? 1.1 : 1);
  const runCarbsH = inp.carbsPerHour * 0.75;
  const bikeFluidH = inp.fluidPerHour;
  const runFluidH = inp.fluidPerHour * 0.8;

  // --- Bike: bottle every ~ bottleMl / fluidPerHour hours, gels fill the remaining carbs
  let carbsFromBottles = 0;
  let bottles = 0;
  const bottleEvery = Math.max(20 * 60, (inp.bottleMl / Math.max(200, bikeFluidH)) * 3600);
  for (let t = 15 * 60; t < inp.bikeSec - 10 * 60; t += bottleEvery) {
    bottles++;
    carbsFromBottles += inp.bottleCarbs;
    events.push({ at: t, leg: 'bike', item: 'flasche', carbs: inp.bottleCarbs, fluid: inp.bottleMl, label: `Flasche Iso (${inp.bottleCarbs} g KH)` });
  }
  const bikeCarbTarget = bikeCarbsH * bikeH;
  const missing = Math.max(0, bikeCarbTarget - carbsFromBottles);
  let gels = 0;
  let bars = 0;
  const gelCount = Math.round(missing / inp.gelCarbs);
  if (gelCount > 0) {
    const span = inp.bikeSec - 30 * 60;
    for (let i = 0; i < gelCount; i++) {
      const at = 25 * 60 + (span * (i + 0.5)) / gelCount;
      // in the first half on long rides, swap every third gel for a bar (solid food early)
      const isBar = bikeH > 4 && at < inp.bikeSec / 2 && i % 3 === 1;
      if (isBar) {
        bars++;
        events.push({ at, leg: 'bike', item: 'riegel', carbs: 40, fluid: 0, label: 'Riegel / feste Nahrung' });
      } else {
        gels++;
        const caf = inp.caffeine && at > inp.bikeSec * 0.7;
        events.push({ at, leg: 'bike', item: caf ? 'koffein-gel' : 'gel', carbs: inp.gelCarbs, fluid: 0, label: caf ? 'Koffein-Gel' : 'Gel' });
      }
    }
  }
  // --- Run: aid stations roughly every 2–2.5 km → every ~12–15 min
  const runCarbTarget = runCarbsH * runH;
  const runGelCount = Math.round((runCarbTarget * 0.6) / inp.gelCarbs);
  for (let i = 0; i < runGelCount; i++) {
    const at = inp.bikeSec + 15 * 60 + ((inp.runSec - 25 * 60) * (i + 0.5)) / Math.max(1, runGelCount);
    gels++;
    const caf = inp.caffeine && i >= runGelCount - 2;
    events.push({ at, leg: 'run', item: caf ? 'koffein-gel' : 'gel', carbs: inp.gelCarbs, fluid: 0, label: caf ? 'Koffein-Gel' : 'Gel' });
  }
  const stationEvery = 14 * 60;
  for (let t = inp.bikeSec + 8 * 60; t < inp.bikeSec + inp.runSec - 5 * 60; t += stationEvery) {
    const late = t > inp.bikeSec + inp.runSec * 0.55;
    events.push({
      at: t,
      leg: 'run',
      item: late ? 'cola' : 'wasser',
      carbs: late ? 10 : 0,
      fluid: 150,
      label: late ? 'Verpflegung: Wasser + Cola' : 'Verpflegung: Wasser / Iso',
    });
  }
  events.sort((a, b) => a.at - b.at);

  const totalCarbs = events.reduce((s, e) => s + e.carbs, 0);
  const totalFluid = bikeFluidH * bikeH + runFluidH * runH;
  return {
    totalCarbs,
    totalFluid,
    totalSodium: (totalFluid / 1000) * inp.sodiumPerLiter,
    gels,
    bottles,
    bars,
    events,
    perHourBike: { carbs: bikeCarbsH, fluid: bikeFluidH },
    perHourRun: { carbs: runCarbsH, fluid: runFluidH },
  };
}

/** Sweat rate in L/h from body mass change, intake and urine */
export function sweatRate(preKg: number, postKg: number, drankMl: number, urineMl: number, minutes: number) {
  const lossL = preKg - postKg + drankMl / 1000 - urineMl / 1000;
  const perH = lossL / (minutes / 60);
  const dehydrationPct = ((preKg - postKg) / preKg) * 100;
  return { lossL, perH, dehydrationPct };
}
