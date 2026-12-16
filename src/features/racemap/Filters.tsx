import { RotateCcw } from 'lucide-react';
import { useMapUi } from './mapStore';
import { CATS, PROFILES, PROFILE_LABEL, REGION_LABEL, SERIES, activeFilterCount, type Region } from '@/data/raceUtils';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { MONTHS_SHORT } from '@/lib/format';
import { Button, Chip } from '@/components/ui/primitives';
import { DualSlider, Slider, Switch } from '@/components/ui/inputs';
import { useApp } from '@/store/app';

const REGIONS: Region[] = ['dach', 'europa', 'nordamerika', 'suedamerika', 'afrika', 'ozeanien', 'asien'];

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function FilterPanel({ resultCount }: { resultCount: number }) {
  const f = useMapUi((s) => s.filter);
  const set = useMapUi((s) => s.setFilter);
  const reset = useMapUi((s) => s.resetFilter);
  const home = useApp((s) => s.profile.home);
  const n = activeFilterCount(f);
  return (
    <div className="space-y-5">
      <section>
        <div className="label mb-2">Distanz</div>
        <div className="flex flex-wrap gap-2">
          {CATS.map((c) => (
            <Chip key={c} color={CAT_HEX[c]} active={f.cats.includes(c)} onClick={() => set({ cats: toggle(f.cats, c) })}>
              {CAT_META[c].label}
            </Chip>
          ))}
        </div>
      </section>

      <DualSlider label="Zeitraum" min={0} max={11} value={f.months} onChange={(v) => set({ months: v })} format={(v) => MONTHS_SHORT[v]} />

      <section>
        <div className="label mb-2">Region</div>
        <div className="flex flex-wrap gap-2">
          {REGIONS.map((r) => (
            <Chip key={r} active={f.regions.includes(r)} onClick={() => set({ regions: toggle(f.regions, r) })}>
              {REGION_LABEL[r]}
            </Chip>
          ))}
        </div>
      </section>

      <section>
        <div className="label mb-2">Radprofil</div>
        <div className="flex flex-wrap gap-2">
          {PROFILES.map((p) => (
            <Chip key={p} active={f.profiles.includes(p)} onClick={() => set({ profiles: toggle(f.profiles, p) })}>
              {PROFILE_LABEL[p]}
            </Chip>
          ))}
        </div>
      </section>

      <DualSlider label="Schwierigkeit" min={1} max={5} value={f.difficulty} onChange={(v) => set({ difficulty: v })} />

      <section>
        <div className="label mb-2">Serie</div>
        <div className="flex flex-wrap gap-2">
          {SERIES.map((s) => (
            <Chip key={s} active={f.series.includes(s)} onClick={() => set({ series: toggle(f.series, s) })}>
              {s}
            </Chip>
          ))}
        </div>
      </section>

      <div className="space-y-1.5">
        <Switch checked={f.onlyFavorites} onChange={(v) => set({ onlyFavorites: v })} label="Nur Favoriten" />
        <Switch checked={f.onlySeason} onChange={(v) => set({ onlySeason: v })} label="Nur meine Saison" />
        <Switch checked={f.wetsuit} onChange={(v) => set({ wetsuit: v })} label="Neo wahrscheinlich erlaubt" description="Typische Wassertemperatur ≤ 24,5 °C" />
        <Switch checked={f.withCourse} onChange={(v) => set({ withCourse: v })} label="Mit 3D-Radstrecke" />
      </div>

      {home ? (
        <Slider
          label={`Max. Entfernung von ${home.name}`}
          min={100}
          max={3000}
          step={50}
          value={f.maxDistanceKm ?? 3000}
          onChange={(v) => set({ maxDistanceKm: v >= 3000 ? null : v })}
          format={(v) => (v >= 3000 ? 'beliebig' : `${v} km`)}
        />
      ) : (
        <p className="hint">Tipp: Lege im Profil einen Heimatort fest, um nach Entfernung zu filtern.</p>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <span className="text-[13px] text-ink-300">
          <b className="text-white">{resultCount}</b> Rennen
        </span>
        <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset} disabled={!n}>
          Zurücksetzen
        </Button>
      </div>
    </div>
  );
}
