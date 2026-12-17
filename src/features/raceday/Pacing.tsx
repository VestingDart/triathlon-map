import { useMemo } from 'react';
import { Mountain } from 'lucide-react';
import type { AthleteProfile, CourseDetail, Race } from '@/types';
import { CAT_META, DISCIPLINE_HEX, bikeParamsFor, wetsuitLikely, type Prediction } from '@/lib/predict';
import { hrZonesLthr } from '@/lib/zones';
import { speedForPower } from '@/lib/physics';
import { CAT_COLORS, detectClimbs } from '@/lib/climbs';
import { scaleProfileToGain } from '@/data/courses';
import { fmtDuration, fmtKm, fmtNum, fmtPace } from '@/lib/format';
import { Badge, DisciplineIcon, ScrollX } from '@/components/ui/primitives';

function capZone(cat: Race['cat']) {
  // which heart-rate zone is the ceiling for a well paced race
  return cat === 'long' || cat === 'extreme' ? 1 : cat === 'middle' ? 2 : 3;
}

function Target({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11.5px] font-semibold text-ink-400">{label}</div>
      <div className="flex items-baseline gap-1">
        <span className="font-display text-[26px] leading-tight font-bold text-white tabular">{value}</span>
        {unit && <span className="text-[12px] font-semibold text-ink-400">{unit}</span>}
      </div>
      {sub && <div className="text-[11.5px] text-ink-500">{sub}</div>}
    </div>
  );
}

function Phases({ items, color }: { items: { range: string; text: string }[]; color: string }) {
  return (
    <ol className="mt-4 flex flex-col gap-2">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3 text-[13px]">
          <span className="mt-[3px] grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10.5px] font-extrabold text-ink-900" style={{ background: color }}>
            {i + 1}
          </span>
          <span className="min-w-0">
            <b className="text-white">{it.range}</b> <span className="text-ink-400">– {it.text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Pacing({ race, pred, course, profile }: { race: Race; pred: Prediction; course: CourseDetail | null; profile: AthleteProfile }) {
  const z = capZone(race.cat);
  const bikeHr = hrZonesLthr(profile.lthr, 'bike')[z];
  const runHr = hrZonesLthr(profile.lthr, 'run')[z];
  const P = pred.bikePower;
  const climbCap = Math.min(P * (race.cat === 'long' || race.cat === 'extreme' ? 1.12 : 1.15), profile.ftp * 0.98);
  const ws = wetsuitLikely(race.swim.temp);

  const climbs = useMemo(() => {
    if (!course || course.raceId !== race.id) return [];
    const ele = scaleProfileToGain(course.ele, course.gain, race.bike.elev);
    const params = bikeParamsFor(profile, 300, race.climate.air);
    return detectClimbs(course.dist, ele, 3, 0.8)
      .filter((c) => c.category)
      .map((c) => ({ ...c, time: (c.lengthKm * 1000) / speedForPower(climbCap, c.avgGrade / 100, params) }));
  }, [course, race, profile, climbCap]);

  const runKm = race.run.km;
  const halfBike = race.bike.km / 2;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {/* swim */}
        <section className="card relative overflow-hidden p-5">
          <span className="absolute inset-x-0 top-0 h-1" style={{ background: DISCIPLINE_HEX.swim }} />
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2.5 text-[15px] font-bold text-white">
              <DisciplineIcon d="swim" boxed /> Schwimmen
            </span>
            <Badge color={ws === 'nein' ? '#f87171' : ws === 'grenzwertig' ? '#fbbf24' : '#4ade80'}>Neo: {ws}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Target label="Zieltempo" value={fmtPace(pred.swimPace)} unit="/100 m" sub={`${fmtPace(pred.swimPace - 2)}–${fmtPace(pred.swimPace + 2)}`} />
            <Target label="Erwartet" value={fmtDuration(pred.swim)} sub={`${fmtKm(race.swim.km)} · ${fmtNum(race.swim.temp, 0)} °C Wasser`} />
          </div>
          <Phases
            color={DISCIPLINE_HEX.swim}
            items={[
              { range: 'Start bis 200 m', text: 'kontrolliert schnell, freies Wasser suchen' },
              {
                range: 'Hauptteil',
                text:
                  race.swim.venue === 'meer'
                    ? 'Rhythmus finden, alle 6 Züge orientieren (Wellen!)'
                    : race.swim.venue === 'fluss'
                      ? 'Strömung und Wasserschatten nutzen'
                      : 'Wasserschatten nutzen, alle 8–10 Züge orientieren',
              },
              { range: 'Letzte 200 m', text: 'Beine aktivieren, Kreislauf auf das Rad vorbereiten' },
            ]}
          />
        </section>

        {/* bike */}
        <section className="card relative overflow-hidden p-5">
          <span className="absolute inset-x-0 top-0 h-1" style={{ background: DISCIPLINE_HEX.bike }} />
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2.5 text-[15px] font-bold text-white">
              <DisciplineIcon d="bike" boxed /> Rad
            </span>
            <Badge>IF {fmtNum(P / profile.ftp, 2)}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Target label="Zielleistung" value={fmtNum(P)} unit="W" sub={`${fmtNum(P * 0.97)}–${fmtNum(P * 1.03)} W`} />
            <Target label="Puls-Deckel" value={`≤ ${bikeHr.hi}`} unit="bpm" sub={`Zone ${bikeHr.id} (${bikeHr.name})`} />
            <Target label="Erwartet" value={fmtDuration(pred.bike, { noSeconds: true })} unit="h" sub={`${fmtNum(pred.bikeSpeed, 1)} km/h`} />
            <Target label="Anstiege max." value={fmtNum(climbCap)} unit="W" sub="nicht über die Schwelle" />
          </div>
          <Phases
            color={DISCIPLINE_HEX.bike}
            items={[
              { range: 'Erste 20 min', text: `bewusst unter ${fmtNum(P * 0.95)} W – Puls beruhigen, trinken` },
              { range: `bis km ${fmtNum(halfBike)}`, text: 'Zielleistung stabil halten, alle 15–20 min essen' },
              { range: `ab km ${fmtNum(halfBike)}`, text: 'gleichmäßig weiter, letzte 10 km lockerer für die Laufbeine' },
            ]}
          />
        </section>

        {/* run */}
        <section className="card relative overflow-hidden p-5">
          <span className="absolute inset-x-0 top-0 h-1" style={{ background: DISCIPLINE_HEX.run }} />
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2.5 text-[15px] font-bold text-white">
              <DisciplineIcon d="run" boxed /> Laufen
            </span>
            <Badge>{CAT_META[race.cat].short}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Target label="Zieltempo" value={fmtPace(pred.runPace)} unit="/km" sub={`${fmtPace(pred.runPace - 5)}–${fmtPace(pred.runPace + 5)}`} />
            <Target label="Puls-Deckel" value={`≤ ${runHr.hi}`} unit="bpm" sub={`Zone ${runHr.id}`} />
            <Target label="Erwartet" value={fmtDuration(pred.run, { noSeconds: pred.run >= 3600 })} unit={pred.run >= 3600 ? 'h' : 'min'} sub={fmtKm(runKm)} />
            <Target label="Ziel" value={fmtDuration(pred.total, { noSeconds: true })} unit="h" sub="Gesamtzeit" />
          </div>
          <Phases
            color={DISCIPLINE_HEX.run}
            items={[
              { range: `km 0–${fmtNum(Math.max(1, runKm * 0.15))}`, text: `+10 s/km langsamer (${fmtPace(pred.runPace + 10)}) – die Beine kommen` },
              { range: `bis km ${fmtNum(runKm * 0.75)}`, text: 'Zieltempo, an jeder Verpflegung trinken' },
              { range: 'Schluss', text: 'wenn noch Reserven: schrittweise steigern – sonst Tempo halten' },
            ]}
          />
        </section>
      </div>

      {climbs.length > 0 && (
        <section className="card p-5 sm:p-6">
          <h3 className="mb-1 flex items-center gap-2 text-[15px] font-bold text-white">
            <Mountain size={16} className="text-ink-300" /> Anstiege der Radstrecke
          </h3>
          <p className="mb-4 text-[12.5px] text-ink-400">Mit Leistungsdeckel {fmtNum(climbCap)} W – aus dem Streckenprofil erkannt</p>
          <ScrollX label="Anstiege der Radstrecke" className="-mx-2">
            <table className="w-full min-w-[520px] text-[13.5px]">
              <thead className="text-left text-[11.5px] font-semibold text-ink-400">
                <tr>
                  <th className="px-2 py-2">Kat.</th>
                  <th className="px-2 py-2">Bei km</th>
                  <th className="px-2 py-2 text-right">Länge</th>
                  <th className="px-2 py-2 text-right">Ø / max.</th>
                  <th className="px-2 py-2 text-right">Höhenmeter</th>
                  <th className="px-2 py-2 text-right">Dauer bei {fmtNum(climbCap)} W</th>
                </tr>
              </thead>
              <tbody>
                {climbs.map((c, i) => (
                  <tr key={i} className="border-t border-white/[0.05]">
                    <td className="px-2 py-2">
                      <Badge color={CAT_COLORS[c.category ?? '4']}>{c.category === 'HC' ? 'HC' : `Kat. ${c.category}`}</Badge>
                    </td>
                    <td className="px-2 py-2 text-white tabular">
                      {fmtNum(c.startKm, 1)}–{fmtNum(c.endKm, 1)}
                    </td>
                    <td className="px-2 py-2 text-right tabular">{fmtKm(c.lengthKm)}</td>
                    <td className="px-2 py-2 text-right tabular">
                      {fmtNum(c.avgGrade, 1)} % / {fmtNum(c.maxGrade, 0)} %
                    </td>
                    <td className="px-2 py-2 text-right tabular">{fmtNum(c.gain)} m</td>
                    <td className="px-2 py-2 text-right font-semibold text-white tabular">{fmtDuration(c.time)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollX>
        </section>
      )}
    </div>
  );
}
