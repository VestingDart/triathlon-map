import { CalendarCheck, Mountain, Star } from 'lucide-react';
import type { Race } from '@/types';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { fmtDate, fmtNum, countryName } from '@/lib/format';
import { daysUntil } from '@/lib/dates';
import { raceDate } from '@/data/raceUtils';
import { Sparkline } from '@/components/charts/ElevationChart';
import { cx } from '@/components/ui/primitives';

export function RaceCard({
  race,
  profile,
  active,
  favorite,
  inSeason,
  onClick,
  onHover,
  className,
  distanceKm,
}: {
  race: Race;
  profile?: [number, number][];
  active?: boolean;
  favorite?: boolean;
  inSeason?: boolean;
  onClick?: () => void;
  onHover?: (h: boolean) => void;
  className?: string;
  distanceKm?: number | null;
}) {
  const date = raceDate(race);
  const days = daysUntil(date);
  const color = CAT_HEX[race.cat];
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      onFocus={() => onHover?.(true)}
      onBlur={() => onHover?.(false)}
      className={cx(
        'group relative w-full overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300',
        active ? 'border-white/25 bg-white/[0.09]' : 'border-white/[0.06] bg-white/[0.025] hover:border-white/15 hover:bg-white/[0.05]',
        className,
      )}
    >
      <span className="absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      <div className="flex items-start justify-between gap-2 pl-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-ink-400 uppercase">
            <span>{CAT_META[race.cat].label}</span>
            <span className="text-ink-600">•</span>
            <span className="truncate">{race.series}</span>
          </div>
          <div className="mt-0.5 truncate text-[15px] leading-snug font-bold text-white">{race.name}</div>
          <div className="truncate text-[12.5px] text-ink-400">
            {race.city} · {countryName(race.country)}
            {distanceKm != null && <span className="text-ink-500"> · {fmtNum(distanceKm)} km entfernt</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <div className="text-right">
            <div className="text-[13px] font-bold text-white tabular">{fmtDate(date, 'daymonth')}</div>
            <div className="text-[11px] text-ink-400">{days >= 0 ? `in ${fmtNum(days)} T.` : 'vorbei'}</div>
          </div>
          <div className="flex items-center gap-1 text-ink-400">
            {race.courseId && <Mountain size={13} aria-label="3D-Strecke" />}
            {inSeason && <CalendarCheck size={13} className="text-bike" aria-label="In deiner Saison" />}
            {favorite && <Star size={13} className="fill-warn text-warn" aria-label="Favorit" />}
          </div>
        </div>
      </div>
      {profile && (
        <div className="mt-2 pl-1.5 opacity-80 transition-opacity group-hover:opacity-100">
          <Sparkline profile={profile} color={color} height={30} />
        </div>
      )}
    </button>
  );
}
