import { useMemo, useState } from 'react';
import {
  Bike,
  Box,
  CalendarCheck,
  CalendarPlus,
  ExternalLink,
  Footprints,
  Link,
  Mountain,
  Plane,
  Share2,
  Star,
  Thermometer,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import type { CourseDetail, Priority, Race } from '@/types';
import { useApp } from '@/store/app';
import { toast, exportFile } from '@/store/ui';
import { CAT_HEX, CAT_META, wetsuitLikely } from '@/lib/predict';
import { fmtDate, fmtDuration, fmtKm, fmtNum, fmtPace, fmtSpeed, countryName } from '@/lib/format';
import { daysUntil } from '@/lib/dates';
import { detectClimbs } from '@/lib/climbs';
import { toIcs, copyText } from '@/lib/files';
import { usePrediction } from '@/lib/usePrediction';
import {
  DIFFICULTY_LABEL,
  HUMIDITY_LABEL,
  PROFILE_LABEL,
  VENUE_LABEL,
  WIND_LABEL,
  raceDate,
  useRaces,
} from '@/data/raceUtils';
import { Badge, Button, IconButton, cx } from '@/components/ui/primitives';
import { Slider, Switch } from '@/components/ui/inputs';
import { ElevationChart } from '@/components/charts/ElevationChart';
import { SplitBar } from '@/components/charts/SplitBar';
import { hrefFor } from '@/lib/hooks';

const IRONMAN_GENERIC = 'https://www.ironman.com/races';

function DisciplineStat({
  icon: Icon,
  color,
  label,
  value,
  lines,
}: {
  icon: typeof Waves;
  color: string;
  label: string;
  value: string;
  lines: string[];
}) {
  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-3">
      <span className="absolute inset-x-0 top-0 h-[2px]" style={{ background: color }} />
      <div className="text-[11px] font-bold tracking-wide text-ink-400 uppercase">{label}</div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <Icon size={16} style={{ color }} />
        <span className="font-display text-[23px] leading-none font-bold whitespace-nowrap text-white">{value}</span>
      </div>
      <div className="mt-2 space-y-0.5 text-[11.5px] leading-snug text-ink-300">
        {lines.map((l, i) => (
          <div key={i} className={cx('truncate', i > 0 && 'text-ink-400')} title={l}>
            {l}
          </div>
        ))}
      </div>
    </div>
  );
}

function DifficultyMeter({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className="h-2 w-5 rounded-full"
            style={{ background: i <= value ? `color-mix(in oklab, #ff6a3d ${40 + i * 12}%, #facc15)` : 'rgb(255 255 255 / 0.08)' }}
          />
        ))}
      </div>
      <span className="text-[13px] font-semibold text-ink-200">
        {value}/5 · {DIFFICULTY_LABEL[value]}
      </span>
    </div>
  );
}

export function RaceDetail({
  race,
  course,
  courseLoading,
  onClose,
  onFlyover,
  onOpen3D,
}: {
  race: Race;
  course: CourseDetail | null;
  courseLoading: boolean;
  onClose: () => void;
  onFlyover?: () => void;
  onOpen3D?: () => void;
}) {
  const season = useApp((s) => s.season);
  const favorites = useApp((s) => s.favorites);
  const addToSeason = useApp((s) => s.addToSeason);
  const removeFromSeason = useApp((s) => s.removeFromSeason);
  const updateSeason = useApp((s) => s.updateSeason);
  const toggleFavorite = useApp((s) => s.toggleFavorite);
  const profile = useApp((s) => s.profile);
  const allRaces = useRaces();

  const entry = season.find((e) => e.raceId === race.id);
  const fav = favorites.includes(race.id);
  const date = raceDate(race);
  const days = daysUntil(date);
  const color = CAT_HEX[race.cat];

  const [intensity, setIntensity] = useState<number | null>(null);
  const [neo, setNeo] = useState<boolean | null>(null);
  const defaultIf = CAT_META[race.cat].if;
  const wetsuitDefault = race.swim.temp <= 24.5;
  const pred = usePrediction(race, course, { intensity: intensity ?? undefined, wetsuit: neo ?? undefined });

  const climbs = useMemo(() => (course ? detectClimbs(course.dist, course.ele, 3, 0.8).filter((c) => c.category) : []), [course]);
  const topClimbs = useMemo(() => [...climbs].sort((a, b) => b.score - a.score).slice(0, 5).sort((a, b) => a.startKm - b.startKm), [climbs]);

  const similar = useMemo(
    () =>
      allRaces
        .filter((r) => r.id !== race.id && r.cat === race.cat && Math.abs(r.difficulty - race.difficulty) <= 1)
        .slice(0, 3),
    [allRaces, race],
  );

  const website = race.website ?? IRONMAN_GENERIC;
  const isGeneric = !race.website || race.website === IRONMAN_GENERIC;

  const addSeason = (p?: Priority) => {
    addToSeason(race.id, p);
    toast({ kind: 'ok', title: 'Zur Saison hinzugefügt', text: race.name, action: { label: 'Saison öffnen', run: () => (window.location.hash = hrefFor('saison')) } });
  };

  const exportIcs = () => {
    const ics = toIcs(
      [
        {
          uid: race.id,
          date,
          title: `${race.name} (${CAT_META[race.cat].label})`,
          location: `${race.city}, ${countryName(race.country)}`,
          description: `${fmtKm(race.swim.km)} Schwimmen · ${fmtKm(race.bike.km)} Rad · ${fmtKm(race.run.km)} Laufen.${race.dateEstimated ? ' Termin geschätzt – bitte beim Veranstalter prüfen.' : ''}`,
          url: race.website,
        },
      ],
      race.name,
    );
    exportFile({ title: 'Kalendereintrag', filename: `${race.id}.ics`, mime: 'text/calendar', content: ics, hint: 'Öffne die Datei mit deinem Kalender (Google, Apple, Outlook).' });
  };

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}#rennen-${race.id}`;
    const ok = await copyText(url);
    toast({ kind: ok ? 'ok' : 'warn', title: ok ? 'Link kopiert' : 'Kopieren nicht möglich', text: ok ? undefined : url });
  };

  const wl = wetsuitLikely(race.swim.temp);

  return (
    <div className="flex h-full flex-col">
      {/* header */}
      <div className="relative shrink-0 overflow-hidden border-b border-white/[0.06] px-5 pt-5 pb-4 sm:px-6">
        <div className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full opacity-40 blur-3xl" style={{ background: color }} />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge color={color}>{CAT_META[race.cat].label}</Badge>
              <Badge>{race.series}</Badge>
              {race.alsoCats?.map((c) => (
                <Badge key={c} color={CAT_HEX[c]}>
                  + {CAT_META[c].label}
                </Badge>
              ))}
            </div>
            <h2 className="mt-2.5 font-display text-[34px] leading-[0.95] font-extrabold text-white italic uppercase">{race.name}</h2>
            <div className="mt-2 text-[13.5px] text-ink-300">
              {race.city}
              {race.region ? `, ${race.region}` : ''} · {countryName(race.country)}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px]">
              <span className="font-semibold text-white">{fmtDate(date, 'long')}</span>
              {race.dateEstimated && (
                <span className="rounded-md border border-warn/30 bg-warn/10 px-1.5 text-[11px] font-bold text-warn" title="Termin aus früheren Austragungen geschätzt – bitte beim Veranstalter prüfen">
                  geschätzt
                </span>
              )}
              <span className="text-ink-400">{days >= 0 ? `in ${fmtNum(days)} Tagen` : 'vorbei'}</span>
            </div>
          </div>
          <IconButton icon={X} label="Schließen" onClick={onClose} size="sm" />
        </div>

        <div className="relative mt-4 flex flex-wrap gap-2">
          {entry ? (
            <Button size="sm" variant="bike" icon={CalendarCheck} onClick={() => removeFromSeason(race.id)} title="Aus Saison entfernen">
              In Saison · {entry.priority}
            </Button>
          ) : (
            <Button size="sm" variant="tri" icon={CalendarPlus} onClick={() => addSeason()}>
              Zur Saison
            </Button>
          )}
          <Button size="sm" variant={fav ? 'secondary' : 'outline'} icon={Star} onClick={() => toggleFavorite(race.id)} className={fav ? 'text-warn [&_svg]:fill-warn' : undefined}>
            {fav ? 'Favorit' : 'Merken'}
          </Button>
          {race.courseId && (
            <>
              <Button size="sm" variant="outline" icon={Box} onClick={onOpen3D} disabled={!course}>
                3D-Gelände
              </Button>
              {onFlyover && (
                <Button size="sm" variant="outline" icon={Plane} onClick={onFlyover} disabled={!course}>
                  Flyover
                </Button>
              )}
            </>
          )}
          <IconButton icon={CalendarPlus} label="Kalendereintrag (.ics)" onClick={exportIcs} size="sm" />
          <IconButton icon={Share2} label="Link kopieren" onClick={share} size="sm" />
        </div>
        {entry && (
          <div className="relative mt-3 flex items-center gap-2 text-[12.5px] text-ink-300">
            Priorität:
            {(['A', 'B', 'C'] as Priority[]).map((p) => (
              <button
                key={p}
                onClick={() => updateSeason(race.id, { priority: p })}
                className={cx('h-7 w-8 rounded-lg border text-[12px] font-bold', entry.priority === p ? 'border-white/40 bg-white text-ink-900' : 'border-white/10 text-ink-300 hover:border-white/25')}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* body */}
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
        <div className="grid grid-cols-3 gap-2">
          <DisciplineStat
            icon={Waves}
            color="#2ee6ff"
            label="Schwimmen"
            value={fmtKm(race.swim.km)}
            lines={[VENUE_LABEL[race.swim.venue], `~${fmtNum(race.swim.temp)} °C Wasser`, `Neo: ${wl}`]}
          />
          <DisciplineStat
            icon={Bike}
            color="#b4ff39"
            label="Rad"
            value={fmtKm(race.bike.km)}
            lines={[`${fmtNum(race.bike.elev)} Hm`, PROFILE_LABEL[race.bike.profile], race.bike.laps ? `${race.bike.laps} Runden` : 'eine Runde']}
          />
          <DisciplineStat
            icon={Footprints}
            color="#ff6a3d"
            label="Laufen"
            value={fmtKm(race.run.km)}
            lines={[`${fmtNum(race.run.elev)} Hm`, PROFILE_LABEL[race.run.profile], race.run.laps ? `${race.run.laps} Runden` : 'eine Runde']}
          />
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[12.5px]">
          <div className="flex items-center gap-2 text-ink-300">
            <Waves size={15} className="text-swim" />
            <span className="truncate" title={race.swim.water}>
              {race.swim.water}
            </span>
          </div>
          <div className="flex items-center gap-2 text-ink-300">
            <Thermometer size={15} className="text-run" />
            Luft ~{fmtNum(race.climate.air)} °C · {HUMIDITY_LABEL[race.climate.humidity]}
          </div>
          <div className="flex items-center gap-2 text-ink-300">
            <Wind size={15} className="text-ink-200" />
            Wind {WIND_LABEL[race.climate.wind]}
          </div>
          <div className="col-span-2 flex items-center gap-2 border-t border-white/[0.05] pt-2.5 text-ink-300">
            <Mountain size={15} className="text-ink-200" />
            <span className="mr-1">Härte</span>
            <DifficultyMeter value={race.difficulty} />
          </div>
        </div>

        <section>
          <p className="text-[14.5px] leading-relaxed text-ink-200">{race.description}</p>
          <ul className="mt-3 space-y-1.5">
            {race.highlights.map((h) => (
              <li key={h} className="flex gap-2.5 text-[13.5px] text-ink-200">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                {h}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {race.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        </section>

        {race.courseId && (
          <section>
            <div className="mb-2 flex items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-[20px] font-bold text-white italic uppercase">Radstrecke</h3>
                <p className="text-[12px] text-ink-400">Schematischer Verlauf, berechnet aus Geländedaten</p>
              </div>
              {course && (
                <div className="text-right text-[12px] text-ink-400 tabular">
                  Modell: {fmtNum(course.length, 0)} km · +{fmtNum(course.gain)} m
                </div>
              )}
            </div>
            {courseLoading && <div className="skeleton h-[220px] rounded-2xl" />}
            {course && <ElevationChart dist={course.dist} ele={course.ele} height={210} climbs={climbs} />}
            {topClimbs.length > 0 && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-white/[0.06]">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="bg-white/[0.03] text-[11px] tracking-wide text-ink-400 uppercase">
                    <tr>
                      <th className="px-3 py-2 font-bold">Anstieg</th>
                      <th className="px-3 py-2 text-right font-bold">Länge</th>
                      <th className="px-3 py-2 text-right font-bold">Höhe</th>
                      <th className="px-3 py-2 text-right font-bold">Ø / max</th>
                      <th className="px-3 py-2 text-right font-bold">Kat.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topClimbs.map((c) => (
                      <tr key={c.startKm} className="border-t border-white/[0.05] text-ink-200">
                        <td className="px-3 py-2 tabular">km {fmtNum(c.startKm, 1)}</td>
                        <td className="px-3 py-2 text-right tabular">{fmtNum(c.lengthKm, 1)} km</td>
                        <td className="px-3 py-2 text-right tabular">+{fmtNum(c.gain)} m</td>
                        <td className="px-3 py-2 text-right tabular">
                          {fmtNum(c.avgGrade, 1)} / {fmtNum(c.maxGrade, 0)} %
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-white">{c.category}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {pred && (
          <section className="card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-[20px] font-bold text-white italic uppercase">Deine Prognose</h3>
                <p className="text-[12px] leading-snug text-ink-400">
                  FTP {profile.ftp} W · Laufschwelle {fmtPace(profile.runThreshold)}/km · CSS {fmtPace(profile.css)}/100 m
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-display text-[34px] leading-none font-extrabold text-white">{fmtDuration(pred.total)}</div>
                <div className="text-[11px] text-ink-400">± ca. 5 %</div>
              </div>
            </div>
            <SplitBar
              className="mt-4"
              parts={[
                { id: 'swim', label: 'Schwimmen', value: pred.swim },
                { id: 't1', label: 'T1', value: pred.t1 },
                { id: 'bike', label: 'Rad', value: pred.bike },
                { id: 't2', label: 'T2', value: pred.t2 },
                { id: 'run', label: 'Laufen', value: pred.run },
              ]}
            />
            <table className="mt-4 w-full text-[13px]">
              <tbody className="text-ink-200">
                <tr className="border-b border-white/[0.05]">
                  <td className="py-1.5">Schwimmen</td>
                  <td className="py-1.5 text-right text-ink-400 tabular">{fmtPace(pred.swimPace)}/100 m</td>
                  <td className="py-1.5 text-right font-semibold text-white tabular">{fmtDuration(pred.swim)}</td>
                </tr>
                <tr className="border-b border-white/[0.05]">
                  <td className="py-1.5">Wechsel</td>
                  <td className="py-1.5 text-right text-ink-400 tabular">T1 + T2</td>
                  <td className="py-1.5 text-right font-semibold text-white tabular">{fmtDuration(pred.t1 + pred.t2)}</td>
                </tr>
                <tr className="border-b border-white/[0.05]">
                  <td className="py-1.5">Rad</td>
                  <td className="py-1.5 text-right text-ink-400 tabular">
                    {fmtSpeed(pred.bikeSpeed)} · {fmtNum(pred.bikePower)} W
                  </td>
                  <td className="py-1.5 text-right font-semibold text-white tabular">{fmtDuration(pred.bike)}</td>
                </tr>
                <tr>
                  <td className="py-1.5">Laufen</td>
                  <td className="py-1.5 text-right text-ink-400 tabular">{fmtPace(pred.runPace)}/km</td>
                  <td className="py-1.5 text-right font-semibold text-white tabular">{fmtDuration(pred.run)}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-4 grid gap-3">
              <Slider
                label="Rad-Intensität (IF)"
                min={0.55}
                max={1}
                step={0.01}
                value={intensity ?? defaultIf}
                onChange={setIntensity}
                color="#b4ff39"
                format={(v) => `${fmtNum(v * 100)} % FTP`}
              />
              <Switch checked={neo ?? wetsuitDefault} onChange={setNeo} label="Mit Neoprenanzug" description={`Erwartet: ${wl}`} />
            </div>
            {pred.notes.length > 0 && <p className="hint mt-3">{pred.notes.join(' · ')}</p>}
            <a href={hrefFor('profil')} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-swim hover:underline">
              Leistungswerte anpassen
            </a>
          </section>
        )}

        <section className="flex flex-wrap items-center gap-3 text-[13px]">
          <a href={website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 font-semibold text-ink-200 hover:text-white">
            <ExternalLink size={15} />
            {isGeneric ? 'Offizieller Rennkalender' : 'Veranstalter-Website'}
          </a>
          <span className="text-ink-500">·</span>
          <span className="inline-flex items-center gap-1.5 text-ink-400">
            <Link size={14} /> Angaben ohne Gewähr
          </span>
        </section>

        {similar.length > 0 && (
          <section>
            <h3 className="mb-2 font-display text-[18px] font-bold text-white italic uppercase">Ähnliche Rennen</h3>
            <div className="grid gap-2">
              {similar.map((r) => (
                <a key={r.id} href={hrefFor('karte', r.id)} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 hover:border-white/15">
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-white">{r.name}</span>
                    <span className="block text-[12px] text-ink-400">
                      {r.city} · {fmtDate(raceDate(r), 'medium')}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-[12px] text-ink-400">
                    {r.courseId && <Mountain size={13} />}
                    {DIFFICULTY_LABEL[r.difficulty]}
                  </span>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
