import { useEffect, useId, useMemo, useState } from 'react';
import { Link2, Link2Off, Search, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/feedback';
import { Button, IconButton, cx } from '@/components/ui/primitives';
import { DurationField, Field, NumberField, Select, TextArea, TextField } from '@/components/ui/inputs';
import { useApp } from '@/store/app';
import { confirmDialog, toast } from '@/store/ui';
import { parseLocalDate, toISODate, todayLocal } from '@/lib/dates';
import { flag, fmtDuration, norm, uid } from '@/lib/format';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { getRace, raceDate, searchText, useRaces } from '@/data/raceUtils';
import type { DistanceCat, Race, RaceResult } from '@/types';
import { CAT_ORDER, badgeStates, bestsByCat } from './results';

function blank(race?: Race): RaceResult {
  return {
    id: uid('res'),
    raceId: race?.id,
    name: race?.name ?? '',
    date: race ? lastEdition(race) : toISODate(todayLocal()),
    cat: race?.cat ?? 'olympic',
    total: 0,
  };
}

/** Date of the latest edition that already took place (the season's date when the race is planned there) */
function lastEdition(r: Race) {
  const today = todayLocal();
  const override = useApp.getState().season.find((e) => e.raceId === r.id)?.dateOverride;
  const d = override ? parseLocalDate(override) : raceDate(r, today);
  if (d.getTime() <= today.getTime()) return toISODate(d);
  return toISODate(new Date(d.getFullYear() - 1, d.getMonth(), d.getDate()));
}

const SPLITS: { key: 'swim' | 't1' | 'bike' | 't2' | 'run'; label: string }[] = [
  { key: 'swim', label: 'Schwimmen' },
  { key: 't1', label: 'Wechsel 1' },
  { key: 'bike', label: 'Rad' },
  { key: 't2', label: 'Wechsel 2' },
  { key: 'run', label: 'Laufen' },
];

export function ResultEditor({ open, result, raceId, onClose }: { open: boolean; result: RaceResult | null; raceId?: string | null; onClose: () => void }) {
  const [draft, setDraft] = useState<RaceResult>(() => result ?? blank(getRace(raceId)));
  const dateId = useId();
  useEffect(() => {
    if (open) setDraft(result ? structuredClone(result) : blank(getRace(raceId)));
  }, [open, result, raceId]);
  const set = (p: Partial<RaceResult>) => setDraft((d) => ({ ...d, ...p }));
  const race = getRace(draft.raceId);

  const splitsComplete = !!(draft.swim && draft.bike && draft.run);
  const splitSum = SPLITS.reduce((a, s) => a + (draft[s.key] ?? 0), 0);
  const total = splitsComplete ? splitSum : draft.total;

  const pick = (r: Race) =>
    setDraft((d) => ({
      ...d,
      raceId: r.id,
      name: !d.name.trim() || d.name === getRace(d.raceId)?.name ? r.name : d.name,
      cat: r.cat,
      date: result ? d.date : lastEdition(r),
    }));

  const save = () => {
    const name = draft.name.trim();
    if (!name) return toast({ kind: 'error', title: 'Name fehlt', text: 'Wie hieß das Rennen?' });
    if (!draft.date || Number.isNaN(parseLocalDate(draft.date).getTime())) return toast({ kind: 'error', title: 'Datum fehlt' });
    if (!(total > 0)) return toast({ kind: 'error', title: 'Zeit fehlt', text: 'Trage die Gesamtzeit oder die Splits ein.' });
    const clean: RaceResult = {
      ...draft,
      name,
      total,
      ak: draft.ak?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
      placeAk: draft.placeAk && draft.placeAk > 0 ? Math.round(draft.placeAk) : undefined,
      placeOverall: draft.placeOverall && draft.placeOverall > 0 ? Math.round(draft.placeOverall) : undefined,
      example: undefined,
    };
    for (const s of SPLITS) if (!clean[s.key]) delete clean[s.key];

    const before = useApp.getState().results;
    const others = before.filter((r) => r.id !== clean.id);
    const prevBest = bestsByCat(others)[clean.cat].total?.value;
    const doneBefore = new Set(
      badgeStates(before)
        .filter((b) => b.done)
        .map((b) => b.def.id),
    );
    useApp.getState().upsertResult(clean);
    const after = useApp.getState().results;
    const newBadges = badgeStates(after).filter((b) => b.done && !doneBefore.has(b.def.id));

    if (prevBest != null && clean.total < prevBest) {
      toast({ kind: 'ok', title: `Neue Bestzeit: ${CAT_META[clean.cat].label}`, text: `${fmtDuration(clean.total)} – ${fmtDuration(prevBest - clean.total)} schneller` });
    } else {
      toast({ kind: 'ok', title: result ? 'Ergebnis gespeichert' : 'Ergebnis eingetragen', text: `${name} · ${fmtDuration(clean.total)}` });
    }
    if (newBadges.length) {
      window.setTimeout(
        () =>
          toast({
            kind: 'info',
            title: newBadges.length === 1 ? `Abzeichen freigeschaltet: ${newBadges[0].def.title}` : `${newBadges.length} Abzeichen freigeschaltet`,
            text: newBadges.length === 1 ? newBadges[0].def.text : newBadges.map((b) => b.def.title).join(' · '),
          }),
        500,
      );
    }
    onClose();
  };

  const remove = async () => {
    if (!result) return;
    const ok = await confirmDialog({ title: `„${result.name}“ löschen?`, text: 'Das Ergebnis und seine Medaille werden entfernt.', confirmLabel: 'Löschen', danger: true });
    if (!ok) return;
    useApp.getState().removeResult(result.id);
    toast({ kind: 'info', title: 'Ergebnis gelöscht', text: result.name, action: { label: 'Rückgängig', run: () => useApp.getState().upsertResult(result) } });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={result ? 'Ergebnis bearbeiten' : 'Ergebnis eintragen'}
      subtitle={result ? result.name : 'Zeiten, Platzierung und Notizen – jede Zielankunft bekommt ihre Medaille.'}
      size="lg"
      footer={
        <>
          {result && (
            <Button variant="danger" icon={Trash2} onClick={remove} className="mr-auto">
              Löschen
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" onClick={save}>
            {result ? 'Speichern' : 'Eintragen'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {race ? (
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
            <Link2 size={16} className="shrink-0 text-ink-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold text-white">{race.name}</div>
              <div className="truncate text-[12px] text-ink-400">
                {flag(race.country)} {race.city} · {CAT_META[race.cat].label} · verknüpft mit der Karte
              </div>
            </div>
            <IconButton icon={Link2Off} label="Verknüpfung lösen" size="sm" onClick={() => set({ raceId: undefined })} />
          </div>
        ) : (
          <RaceSearch onPick={pick} />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name des Rennens" value={draft.name} onChange={(v) => set({ name: v })} placeholder="z. B. Stadt-Triathlon" autoFocus={!result && !race} />
          <Field label="Datum" htmlFor={dateId}>
            <input id={dateId} type="date" className="field" value={draft.date} max={toISODate(todayLocal())} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Select label="Distanz" value={draft.cat} onChange={(v: DistanceCat) => set({ cat: v })} options={CAT_ORDER.map((c) => ({ value: c, label: CAT_META[c].label }))} />
          <TextField label="Altersklasse" value={draft.ak ?? ''} onChange={(v) => set({ ak: v })} placeholder="z. B. M35 oder W40" />
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="label">Splits</h3>
            <span className="hint">h:mm:ss oder Minuten, z. B. 28:40</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SPLITS.map((s) => (
              <DurationField
                key={s.key}
                label={s.label}
                value={draft[s.key] ?? 0}
                onChange={(v) => set({ [s.key]: v } as Partial<RaceResult>)}
                placeholder={s.key.startsWith('t') ? 'm:ss' : 'h:mm:ss'}
              />
            ))}
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-3">
          {splitsComplete ? (
            <Field label="Gesamtzeit">
              <div className="flex h-11 items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5">
                <span className="font-display text-[22px] font-bold text-white tabular">{fmtDuration(total)}</span>
                <span className="text-[11.5px] text-ink-400">aus Splits</span>
              </div>
            </Field>
          ) : (
            <DurationField label="Gesamtzeit" value={draft.total} onChange={(v) => set({ total: v })} hint="Oder Splits eintragen – dann wird summiert." />
          )}
          <NumberField label="Platz AK" value={draft.placeAk ?? 0} onChange={(v) => set({ placeAk: v || undefined })} min={0} max={9999} hint="0 = keine Angabe" />
          <NumberField label="Platz gesamt" value={draft.placeOverall ?? 0} onChange={(v) => set({ placeOverall: v || undefined })} min={0} max={99999} hint="0 = keine Angabe" />
        </div>

        <TextArea label="Notizen" value={draft.notes ?? ''} onChange={(v) => set({ notes: v })} placeholder="Wetter, Verpflegung, was lief gut, was nächstes Mal anders …" />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
//  Race search: link a result to a race from the database
// ---------------------------------------------------------------------------
function RaceSearch({ onPick }: { onPick: (r: Race) => void }) {
  const races = useRaces();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const id = useId();
  const hits = useMemo(() => {
    const t = norm(q.trim());
    if (t.length < 2) return [];
    const words = t.split(/\s+/);
    return races.filter((r) => words.every((w) => searchText(r).includes(w))).slice(0, 8);
  }, [q, races]);
  useEffect(() => setActive(0), [q]);

  const choose = (r: Race) => {
    onPick(r);
    setQ('');
    setOpen(false);
  };

  return (
    <Field label="Rennen aus der Datenbank (optional)" htmlFor={id} hint="Verknüpfte Ergebnisse nutzen die echten Distanzen und zählen für Länder- und Berg-Abzeichen.">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400" />
        <input
          id={id}
          className="field pl-10"
          value={q}
          placeholder="Rennen oder Ort suchen, z. B. Roth"
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(hits.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter' && open && hits[active]) {
              e.preventDefault();
              choose(hits[active]);
            } else if (e.key === 'Escape' && open && q) {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        />
        {open && hits.length > 0 && (
          <ul id={`${id}-list`} role="listbox" className="glass-strong absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto rounded-2xl p-1.5 shadow-2xl">
            {hits.map((r, i) => (
              <li key={r.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(r)}
                  onMouseEnter={() => setActive(i)}
                  className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left', i === active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]')}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CAT_HEX[r.cat] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-white">{r.name}</span>
                    <span className="block truncate text-[12px] text-ink-400">
                      {flag(r.country)} {r.city} · {CAT_META[r.cat].label}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
