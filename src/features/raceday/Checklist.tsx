import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { Check, Eye, Plus, RotateCcw, X } from 'lucide-react';
import { useApp, type ChecklistTemplate } from '@/store/app';
import { confirmDialog, toast } from '@/store/ui';
import { CHECK_CATEGORIES, CHECK_ITEMS, TEMPLATE_LABEL, type CheckCategory } from '@/data/checklist';
import { Button, cx } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';
import { ProgressRing } from '@/components/ui/feedback';
import { fmtNum } from '@/lib/format';

interface Row {
  id: string;
  label: string;
  note?: string;
  cat: CheckCategory;
  custom?: boolean;
}

export function useChecklistRows() {
  const cl = useApp((s) => s.checklist);
  return useMemo(() => {
    const rows: Row[] = [
      ...CHECK_ITEMS.filter((i) => i.tpl.includes(cl.template) && !cl.hidden.includes(i.id)).map((i) => ({ id: i.id, label: i.label, note: i.note, cat: i.cat })),
      ...cl.custom.map((c) => ({ id: c.id, label: c.label, cat: c.cat as CheckCategory, custom: true })),
    ];
    const done = rows.filter((r) => cl.checked[r.id]).length;
    return { rows, done, total: rows.length };
  }, [cl]);
}

function CheckRow({ row, checked, onToggle, onRemove, color }: { row: Row; checked: boolean; onToggle: () => void; onRemove: () => void; color: string }) {
  return (
    <motion.li layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="group relative">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={onToggle}
        className={cx('flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]', checked && 'opacity-60')}
      >
        <span
          className={cx('mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] border-2 transition-all duration-200', checked ? 'border-transparent' : 'border-white/20')}
          style={checked ? { background: color, boxShadow: `0 0 14px -3px ${color}` } : undefined}
        >
          <AnimatePresence>
            {checked && (
              <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
                <Check size={14} strokeWidth={3.4} className="text-ink-900" />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className="min-w-0 pr-7">
          <span className={cx('block text-[14px] font-medium text-ink-100 transition-all', checked && 'line-through decoration-white/40')}>{row.label}</span>
          {row.note && <span className="block text-[12px] text-ink-500">{row.note}</span>}
        </span>
      </button>
      <button
        type="button"
        aria-label={row.custom ? `${row.label} löschen` : `${row.label} ausblenden`}
        title={row.custom ? 'Löschen' : 'Ausblenden'}
        onClick={onRemove}
        className="absolute top-2 right-1.5 grid h-7 w-7 place-items-center rounded-lg text-ink-500 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-60"
      >
        <X size={14} />
      </button>
    </motion.li>
  );
}

export function Checklist() {
  const cl = useApp((s) => s.checklist);
  const toggle = useApp((s) => s.toggleCheck);
  const setTpl = useApp((s) => s.setChecklistTemplate);
  const reset = useApp((s) => s.resetChecklist);
  const add = useApp((s) => s.addCustomCheck);
  const remove = useApp((s) => s.removeCheck);
  const restore = useApp((s) => s.restoreChecks);
  const { rows, done, total } = useChecklistRows();
  const [label, setLabel] = useState('');
  const [cat, setCat] = useState<CheckCategory>('orga');
  const pct = total ? done / total : 0;

  // confetti exactly when the list becomes complete
  const prev = useRef(pct);
  useEffect(() => {
    if (pct === 1 && prev.current < 1 && total > 0) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduce) {
        confetti({ particleCount: 140, spread: 80, origin: { y: 0.3 }, colors: ['#2ee6ff', '#b4ff39', '#ff6a3d', '#ffffff'] });
        window.setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0, y: 0.6 }, colors: ['#2ee6ff', '#b4ff39', '#ff6a3d'] }), 250);
        window.setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 1, y: 0.6 }, colors: ['#2ee6ff', '#b4ff39', '#ff6a3d'] }), 400);
      }
      toast({ kind: 'ok', title: 'Alles gepackt!', text: 'Deine Checkliste ist komplett. Jetzt nur noch: ausschlafen.' });
    }
    prev.current = pct;
  }, [pct, total]);

  const submit = () => {
    const l = label.trim();
    if (!l) return;
    add(cat, l);
    setLabel('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <ProgressRing value={pct} size={76} stroke={7} gradient>
            <span className="font-display text-[20px] font-bold text-white tabular">{fmtNum(pct * 100)}%</span>
          </ProgressRing>
          <div>
            <div className="text-[18px] font-bold text-white">
              {done} von {total} erledigt
            </div>
            <div className="text-[13px] text-ink-400">Vorlage {TEMPLATE_LABEL[cl.template]} · wird auf diesem Gerät gespeichert</div>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Segmented<ChecklistTemplate>
            size="sm"
            value={cl.template}
            onChange={setTpl}
            options={(['sprint', 'olympic', 'middle', 'long'] as ChecklistTemplate[]).map((t) => ({ value: t, label: TEMPLATE_LABEL[t].replace('distanz', '.') }))}
          />
          <div className="flex gap-2">
            {cl.hidden.length > 0 && (
              <Button size="xs" variant="ghost" icon={Eye} onClick={restore}>
                {cl.hidden.length} ausgeblendet
              </Button>
            )}
            <Button
              size="xs"
              variant="ghost"
              icon={RotateCcw}
              disabled={!done}
              onClick={async () => {
                if (await confirmDialog({ title: 'Checkliste zurücksetzen?', text: 'Alle Haken werden entfernt. Eigene Einträge bleiben erhalten.', confirmLabel: 'Zurücksetzen' })) reset();
              }}
            >
              Zurücksetzen
            </Button>
          </div>
        </div>
      </div>

      <div className="columns-1 gap-4 md:columns-2 2xl:columns-3 [&>*]:mb-4">
        {CHECK_CATEGORIES.map((c) => {
          const items = rows.filter((r) => r.cat === c.id);
          if (!items.length) return null;
          const d = items.filter((r) => cl.checked[r.id]).length;
          return (
            <section key={c.id} className="card break-inside-avoid p-4">
              <header className="mb-1 flex items-center justify-between gap-2 px-2.5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-white">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                  {c.label}
                </h3>
                <span className={cx('text-[12px] font-semibold tabular', d === items.length ? 'text-bike' : 'text-ink-400')}>
                  {d}/{items.length}
                </span>
              </header>
              <div className="mx-2.5 mb-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(d / items.length) * 100}%`, background: c.color }} />
              </div>
              <ul>
                <AnimatePresence initial={false}>
                  {items.map((r) => (
                    <CheckRow key={r.id} row={r} color={c.color} checked={!!cl.checked[r.id]} onToggle={() => toggle(r.id)} onRemove={() => remove(r.id)} />
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          );
        })}
      </div>

      <form
        className="card flex flex-col gap-2 p-4 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input className="field flex-1" placeholder="Eigenen Eintrag hinzufügen, z. B. „Ersatz-Kontaktlinsen“" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Neuer Eintrag" />
        <select className="field sm:w-48" value={cat} onChange={(e) => setCat(e.target.value as CheckCategory)} aria-label="Kategorie">
          {CHECK_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="primary" icon={Plus} disabled={!label.trim()}>
          Hinzufügen
        </Button>
      </form>
    </div>
  );
}
