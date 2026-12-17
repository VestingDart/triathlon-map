import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CalendarDays, CalendarPlus, CheckCircle2, Download, FlagTriangleRight, Info, MapPinned, Medal, Plus, StickyNote, Trash2 } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, cx } from '@/components/ui/primitives';
import { DurationField, Segmented, TextArea } from '@/components/ui/inputs';
import { useApp } from '@/store/app';
import { confirmDialog, exportFile, toast } from '@/store/ui';
import type { Priority, SeasonEntry, SeasonStatus } from '@/types';
import { FEATURED_IDS, getRace, raceDate, shortName, useSeasonRaces } from '@/data/raceUtils';
import { CAT_HEX, CAT_META, predictRace } from '@/lib/predict';
import { countryName, fmtDate, fmtDuration, fmtNum, MONTHS_SHORT } from '@/lib/format';
import { DAY_MS, addDays, toISODate, todayLocal } from '@/lib/dates';
import { toIcs } from '@/lib/files';
import { navigate, useElementSize } from '@/lib/hooks';
import { PHASES, periodize, phaseAt, seasonHints, type PhaseId, type PhaseSegment } from './periodize';

const STATUS: { value: SeasonStatus; label: string; color: string }[] = [
  { value: 'geplant', label: 'Geplant', color: '#9aa7c2' },
  { value: 'angemeldet', label: 'Angemeldet', color: '#2ee6ff' },
  { value: 'gefinisht', label: 'Gefinisht', color: '#b4ff39' },
  { value: 'abgesagt', label: 'Abgesagt', color: '#f87171' },
];

type Item = ReturnType<typeof useSeasonRaces>[number];

// ---------------------------------------------------------------------------
//  Timeline
// ---------------------------------------------------------------------------
function Timeline({ items, segments, start, end }: { items: Item[]; segments: PhaseSegment[]; start: Date; end: Date }) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const scroller = useRef<HTMLDivElement>(null);
  const span = end.getTime() - start.getTime();
  // on narrow screens the timeline scrolls: start with "today" near the left edge
  const didScroll = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !width || didScroll.current) return;
    didScroll.current = true;
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const tx = ((todayLocal().getTime() - start.getTime()) / span) * width;
    el.scrollLeft = Math.max(0, tx - 28);
  }, [width, start, span]);
  const x = (d: Date) => ((d.getTime() - start.getTime()) / span) * 100;
  const months = useMemo(() => {
    const out: { d: Date; left: number; width: number }[] = [];
    let d = new Date(start.getFullYear(), start.getMonth(), 1);
    while (d < end) {
      const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const a = Math.max(start.getTime(), d.getTime());
      const b = Math.min(end.getTime(), n.getTime());
      out.push({ d, left: ((a - start.getTime()) / span) * 100, width: ((b - a) / span) * 100 });
      d = n;
    }
    return out;
  }, [start, end, span]);
  const today = todayLocal();
  const [hover, setHover] = useState<string | null>(null);

  // greedy row packing for the race labels (measured in px)
  const placed = useMemo(() => {
    const w = width || 1000;
    const rowsEnd: number[] = [];
    return items
      .filter((i) => i.date >= start && i.date <= end)
      .map((it) => {
        const cx = ((it.date.getTime() - start.getTime()) / span) * w;
        const lw = Math.min(w < 760 ? 118 : 170, shortName(it.race.name).length * 6.9 + 14);
        const left = cx - lw / 2;
        let row = rowsEnd.findIndex((r) => r < left - 8);
        if (row === -1) {
          row = rowsEnd.length;
          rowsEnd.push(0);
        }
        rowsEnd[row] = cx + lw / 2;
        return { it, row, lw };
      });
  }, [items, start, end, span, width]);
  const rows = Math.max(1, ...placed.map((p) => p.row + 1));
  const ROW_H = 24;

  const fitLabel = (meta: (typeof PHASES)[PhaseId], px: number) => {
    const need = (t: string) => t.length * 6.7 + 14;
    if (px >= need(meta.label)) return meta.label;
    if (meta.mid && px >= need(meta.mid)) return meta.mid;
    if (px >= need(meta.short)) return meta.short;
    return '';
  };

  return (
    <div
      ref={scroller}
      className="no-scrollbar -mx-5 overflow-x-auto px-5 max-sm:[mask-image:linear-gradient(90deg,transparent,#000_18px,#000_calc(100%-36px),transparent)] sm:mx-0 sm:px-0"
    >
      <div ref={ref} className="relative min-w-[560px] select-none">
        {/* race markers */}
        <div className="relative" style={{ height: 46 + rows * ROW_H }}>
          {placed.map(({ it, row, lw }) => {
            const color = CAT_HEX[it.race.cat];
            const big = it.entry.priority === 'A';
            const on = hover === it.race.id;
            return (
              <a
                key={it.race.id}
                href={`#rennen-${it.race.id}`}
                onMouseEnter={() => setHover(it.race.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(it.race.id)}
                onBlur={() => setHover(null)}
                aria-label={`${it.race.name}, ${fmtDate(it.date)}, ${it.entry.priority}-Rennen`}
                className="group absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${x(it.date)}%`, zIndex: on ? 5 : 1 }}
              >
                <span
                  className={cx('truncate rounded-md px-1.5 py-px text-[11.5px] font-bold whitespace-nowrap transition-colors', on ? 'bg-white text-ink-900' : 'text-ink-200')}
                  style={{ maxWidth: lw }}
                >
                  {shortName(it.race.name)}
                </span>
                <span className="w-px bg-white/25" style={{ height: 4 + row * ROW_H }} />
                <span
                  className={cx(
                    'grid place-items-center rounded-full border-2 border-ink-900 font-display font-extrabold text-ink-900 transition-transform group-hover:scale-110',
                    big ? 'h-8 w-8 text-[15px]' : 'h-6 w-6 text-[12px]',
                  )}
                  style={{ background: it.entry.status === 'abgesagt' ? '#475569' : color, boxShadow: `0 0 18px -2px ${color}` }}
                >
                  {it.entry.priority}
                </span>
                <span className="h-2.5 w-px bg-white/30" />
              </a>
            );
          })}
        </div>

        {/* phase band */}
        <div className="relative h-10 overflow-hidden rounded-xl bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.045)_0_6px,transparent_6px_12px)] ring-1 ring-white/[0.05] ring-inset">
          {segments.map((s, i) => {
            const meta = PHASES[s.phase];
            const left = x(s.start);
            const w = x(s.end) - left;
            if (w <= 0) return null;
            return (
              <div
                key={i}
                title={`${meta.label}: ${fmtDate(s.start, 'daymonth')} – ${fmtDate(addDays(s.end, -1), 'daymonth')} · ${meta.desc}`}
                className="absolute inset-y-0 flex items-center justify-center overflow-hidden border-r-2 border-ink-850 text-[11px] font-bold whitespace-nowrap"
                style={{ left: `${left}%`, width: `${w}%`, background: meta.color, color: meta.text }}
              >
                {s.phase === 'rennen' ? '' : fitLabel(meta, (w / 100) * (width || 1000))}
              </div>
            );
          })}
        </div>

        {/* month axis */}
        <div className="relative mt-2 h-5">
          {months.map((m) => (
            <div
              key={m.d.toISOString()}
              className="absolute top-0 border-l border-white/[0.08] pl-1.5 text-[11px] font-semibold whitespace-nowrap text-ink-400"
              style={{ left: `${m.left}%`, width: `${m.width}%` }}
            >
              {MONTHS_SHORT[m.d.getMonth()]}
              {(() => {
                const px = (m.width / 100) * (width || 1000);
                if (m.d.getMonth() !== 0 && (m !== months[0] || px < 72)) return null;
                return <span className="ml-1 text-ink-500">{px > 66 ? m.d.getFullYear() : `’${String(m.d.getFullYear()).slice(2)}`}</span>;
              })()}
            </div>
          ))}
        </div>

        {/* today */}
        {today >= start && today <= end && (
          <div className="pointer-events-none absolute bottom-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${x(today)}%`, top: 46 + rows * ROW_H - 10 }}>
            <span className="w-[2px] flex-1 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.7)]" />
            <span className="mt-0.5 rounded-md bg-white px-1.5 py-px text-[10px] font-extrabold tracking-wide text-ink-900">HEUTE</span>
          </div>
        )}
        <div className="h-6" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Season entry card
// ---------------------------------------------------------------------------
function SeasonCard({ it, index }: { it: Item; index: number }) {
  const update = useApp((s) => s.updateSeason);
  const remove = useApp((s) => s.removeFromSeason);
  const removeUndo = useApp((s) => s.addToSeason);
  const profile = useApp((s) => s.profile);
  const setRaceDay = useApp((s) => s.setRaceDay);
  const result = useApp((s) => s.results.find((x) => x.raceId === it.race.id));
  const [notesOpen, setNotesOpen] = useState(!!it.entry.notes);
  const r = it.race;
  const color = CAT_HEX[r.cat];
  const pred = useMemo(() => predictRace(r, profile), [r, profile]);
  const past = it.days < 0;
  const set = (p: Partial<SeasonEntry>) => update(r.id, p);
  const cancelled = it.entry.status === 'abgesagt';

  const onRemove = async () => {
    const ok = await confirmDialog({ title: 'Aus der Saison entfernen?', text: `${r.name} wird aus deiner Saison entfernt.`, confirmLabel: 'Entfernen', danger: true });
    if (!ok) return;
    const backup = it.entry;
    remove(r.id);
    toast({
      kind: 'info',
      title: 'Rennen entfernt',
      text: r.name,
      action: {
        label: 'Rückgängig',
        run: () => {
          removeUndo(r.id, backup.priority);
          update(r.id, backup);
        },
      },
    });
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.45, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] }}
      className={cx('card relative overflow-hidden p-5', cancelled && 'opacity-60')}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge color={color}>{CAT_META[r.cat].label}</Badge>
            {r.dateEstimated && !it.entry.dateOverride && <Badge color="#fbbf24">geschätzt</Badge>}
            {past && <Badge>vorbei</Badge>}
          </div>
          <a href={`#rennen-${r.id}`} className="mt-2 block truncate text-[19px] font-bold text-white hover:underline">
            {r.name}
          </a>
          <div className="text-[13px] text-ink-400">
            {r.city}, {countryName(r.country)}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-display text-[34px] leading-none font-bold text-white tabular">{past ? '–' : it.days}</div>
          <div className="text-[11px] font-semibold text-ink-400">{past ? 'vorbei' : it.days === 1 ? 'Tag' : 'Tage'}</div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="label">Datum</span>
          <input
            type="date"
            className="field tabular"
            value={toISODate(it.date)}
            onChange={(e) => e.target.value && set({ dateOverride: e.target.value === toISODate(raceDate(r)) ? undefined : e.target.value })}
          />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="label">Priorität</span>
          <Segmented<Priority>
            full
            value={it.entry.priority}
            onChange={(p) => set({ priority: p })}
            options={[
              { value: 'A', label: 'A · Ziel', color: '#ffffff' },
              { value: 'B', label: 'B · Test', color: '#c7d1e4' },
              { value: 'C', label: 'C · Training', color: '#9aa7c2' },
            ]}
            size="sm"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Status">
        {STATUS.map((s) => {
          const on = it.entry.status === s.value;
          return (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ status: s.value })}
              className={cx(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition-colors',
                on ? 'border-white/30 bg-white/[0.1] text-white' : 'border-white/[0.08] text-ink-400 hover:text-ink-200',
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_auto]">
        <DurationField label="Zielzeit" value={it.entry.goalTime ?? 0} onChange={(v) => set({ goalTime: v })} placeholder="z. B. 10:30:00" />
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2">
          <div className="text-[11px] font-semibold text-ink-400">Prognose aus Profil</div>
          <div className="font-display text-[22px] leading-tight font-bold text-white tabular">{fmtDuration(pred.total, { noSeconds: true })}</div>
        </div>
      </div>
      {it.entry.goalTime ? (
        <p className="hint mt-2">
          {it.entry.goalTime < pred.total
            ? `Ambitioniert: ${fmtDuration(pred.total - it.entry.goalTime, { noSeconds: true })} schneller als deine aktuelle Prognose.`
            : `Gut machbar: ${fmtDuration(it.entry.goalTime - pred.total, { noSeconds: true })} Puffer zur Prognose.`}
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        {notesOpen && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <TextArea
              className="mt-3"
              label="Notizen"
              value={it.entry.notes ?? ''}
              onChange={(v) => set({ notes: v })}
              placeholder="Anreise, Unterkunft, Startnummer, Ziele …"
              rows={2}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
        <Button size="xs" variant="outline" icon={MapPinned} onClick={() => navigate('karte', r.id)}>
          Karte
        </Button>
        <Button
          size="xs"
          variant="outline"
          icon={FlagTriangleRight}
          onClick={() => {
            setRaceDay({ raceId: r.id });
            navigate('raceday');
          }}
        >
          Race Day
        </Button>
        <Button size="xs" variant={notesOpen ? 'secondary' : 'ghost'} icon={StickyNote} onClick={() => setNotesOpen((o) => !o)}>
          Notizen
        </Button>
        {result ? (
          <Button size="xs" variant="secondary" icon={Medal} onClick={() => navigate('erfolge', result.id)}>
            Ergebnis {fmtDuration(result.total)}
          </Button>
        ) : (
          (past || it.entry.status === 'gefinisht') &&
          !cancelled && (
            <Button size="xs" variant="primary" icon={Medal} onClick={() => navigate('erfolge', `neu-${r.id}`)}>
              Ergebnis eintragen
            </Button>
          )
        )}
        <IconButton icon={Trash2} label="Entfernen" size="sm" onClick={onRemove} className="ml-auto hover:!border-bad/40 hover:!text-bad" />
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
export default function SeasonPage(_props: { param: string | null }) {
  const items = useSeasonRaces();
  const addToSeason = useApp((s) => s.addToSeason);
  const results = useApp((s) => s.results);
  const today = todayLocal();

  const { start, end } = useMemo(() => {
    const s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastRace = items.length ? items[items.length - 1].date : today;
    let e = new Date(Math.max(addDays(today, 330).getTime(), addDays(lastRace, 45).getTime()));
    e = new Date(e.getFullYear(), e.getMonth() + 1, 1);
    return { start: s, end: e };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, today.getTime()]);

  const planned = useMemo(
    () => items.filter((i) => i.entry.status !== 'abgesagt').map((i) => ({ id: i.race.id, date: i.date, cat: i.race.cat, priority: i.entry.priority })),
    [items],
  );
  const segments = useMemo(() => periodize(planned, start, end), [planned, start, end]);
  const current = phaseAt(segments, today);
  const currentRace = current ? items.find((i) => i.race.id === current.raceId) : null;

  const hints = useMemo(
    () =>
      seasonHints(
        items
          .filter((i) => i.entry.status !== 'abgesagt')
          .map((i) => ({
            id: i.race.id,
            date: i.date,
            cat: i.race.cat,
            priority: i.entry.priority,
            name: i.race.name,
            estimated: i.race.dateEstimated && !i.entry.dateOverride,
            past: i.days < 0,
            finished: i.entry.status === 'gefinisht' || results.some((res) => res.raceId === i.race.id),
          })),
      ),
    [items, results],
  );

  const upcoming = items.filter((i) => i.days >= 0);
  const exportIcs = () => {
    const ics = toIcs(
      items.map((i) => ({
        uid: i.race.id,
        date: i.date,
        title: `${i.race.name} (${i.entry.priority}-Rennen)`,
        location: `${i.race.city}, ${countryName(i.race.country)}`,
        description: `${CAT_META[i.race.cat].label}${i.entry.goalTime ? ` · Zielzeit ${fmtDuration(i.entry.goalTime)}` : ''}${i.entry.notes ? `\n${i.entry.notes}` : ''}`,
        url: i.race.website,
      })),
      'TriAtlas Saison',
    );
    exportFile({
      title: 'Saison als Kalender',
      filename: 'triatlas-saison.ics',
      mime: 'text/calendar',
      content: ics,
      hint: 'Importiere die Datei in Google Kalender, Apple Kalender oder Outlook – inklusive Erinnerung eine Woche vorher.',
    });
  };

  const suggestions = FEATURED_IDS.filter((id) => !items.some((i) => i.race.id === id))
    .map((id) => getRace(id))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .slice(0, 6);

  const phaseWeeks = current ? Math.max(1, Math.round((current.end.getTime() - current.start.getTime()) / (7 * DAY_MS))) : 0;
  const phaseWeek = current ? Math.min(phaseWeeks, Math.floor((today.getTime() - current.start.getTime()) / (7 * DAY_MS)) + 1) : 0;

  return (
    <Page wide>
      <PageHeader
        eyebrow={
          <>
            <CalendarDays size={15} /> Saisonplanung
          </>
        }
        title={`Saison ${end.getFullYear() > today.getFullYear() ? `${today.getFullYear()}/${String(end.getFullYear()).slice(2)}` : today.getFullYear()}`}
        subtitle="A-Rennen sind deine Saisonhöhepunkte. Daraus entsteht automatisch eine Periodisierung von Grundlage bis Tapering."
        actions={
          <>
            <Button variant="outline" icon={Download} onClick={exportIcs} disabled={!items.length}>
              Kalender (.ics)
            </Button>
            <Button variant="tri" icon={Plus} onClick={() => navigate('karte')}>
              Rennen hinzufügen
            </Button>
          </>
        }
      />

      {items.length === 0 ? (
        <Card className="overflow-hidden p-0">
          <EmptyState
            level={2}
            icon={CalendarPlus}
            title="Deine Saison ist noch leer"
            text="Füge Rennen über die Rennkarte hinzu oder starte mit einem Klassiker. Countdown, Periodisierung und Race-Day-Planung entstehen automatisch."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {suggestions.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      addToSeason(r.id, 'A');
                      toast({ kind: 'ok', title: 'Zur Saison hinzugefügt', text: r.name });
                    }}
                    className="chip"
                    data-active="false"
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: CAT_HEX[r.cat] }} />
                    {r.name}
                    <Plus size={13} />
                  </button>
                ))}
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-4">
                {current ? (
                  <>
                    <span
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[13px] font-extrabold"
                      style={{ background: PHASES[current.phase].color, color: PHASES[current.phase].text }}
                    >
                      {PHASES[current.phase].short}
                    </span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink-400">Aktuelle Phase{currentRace ? ` · Ziel: ${currentRace.race.name}` : ''}</div>
                      <div className="text-[18px] font-bold text-white">
                        {PHASES[current.phase].label}{' '}
                        <span className="text-ink-400">
                          · Woche {phaseWeek} von {phaseWeeks}
                        </span>
                      </div>
                      <div className="text-[13px] text-ink-400">{PHASES[current.phase].desc}</div>
                    </div>
                  </>
                ) : (
                  <div>
                    <div className="text-[12px] font-semibold text-ink-400">Aktuelle Phase</div>
                    <div className="text-[18px] font-bold text-white">Freie Vorbereitung</div>
                    <div className="text-[13px] text-ink-400">Die strukturierte Vorbereitung beginnt rund 30 Wochen vor deinem A-Rennen.</div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {(Object.keys(PHASES) as PhaseId[])
                  .filter((p) => p !== 'rennen')
                  .map((p) => (
                    <span key={p} className="inline-flex items-center gap-1.5 text-[12px] text-ink-300" title={PHASES[p].desc}>
                      <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: PHASES[p].color }} />
                      {PHASES[p].label}
                    </span>
                  ))}
              </div>
            </div>
            <Timeline items={items} segments={segments} start={start} end={end} />
          </Card>

          {hints.length > 0 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {hints.map((h, i) => {
                const Icon = h.kind === 'warn' ? AlertTriangle : h.kind === 'ok' ? CheckCircle2 : Info;
                const c = h.kind === 'warn' ? '#fbbf24' : h.kind === 'ok' ? '#4ade80' : '#2ee6ff';
                return (
                  <div key={i} className="card flex gap-3 p-4">
                    <Icon size={18} style={{ color: c }} className="mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-white">{h.title}</div>
                      <p className="mt-0.5 text-[13px] leading-snug text-ink-400">{h.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-10 mb-4 flex items-end justify-between">
            <h2 className="font-display text-[28px] font-extrabold text-white italic uppercase">Rennen</h2>
            <span className="text-[13px] text-ink-400">
              {upcoming.length} anstehend · {items.length - upcoming.length} vorbei · {fmtNum(items.filter((i) => i.entry.status === 'angemeldet').length)} angemeldet
            </span>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <AnimatePresence>
              {items.map((it, i) => (
                <SeasonCard key={it.race.id} it={it} index={i} />
              ))}
            </AnimatePresence>
          </div>
        </>
      )}
      <p className="hint mt-8 text-center">Die Periodisierung ist ein regelbasiertes Modell (Rückwärtsplanung ab A-Rennen) und ersetzt keinen Trainer.</p>
    </Page>
  );
}
