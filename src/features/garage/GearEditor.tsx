import { useEffect, useId, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Modal } from '@/components/ui/feedback';
import { Button, IconButton, cx } from '@/components/ui/primitives';
import { Field, NumberField, Select, TextArea, TextField } from '@/components/ui/inputs';
import { useApp } from '@/store/app';
import { confirmDialog, toast } from '@/store/ui';
import { toISODate, todayLocal } from '@/lib/dates';
import { fmtNum, uid } from '@/lib/format';
import type { GearItem, GearKind } from '@/types';
import { GEAR_KIND, GEAR_KIND_ORDER, MAINTENANCE_SUGGESTIONS } from './gear';

type Maint = NonNullable<GearItem['maintenance']>[number];

function blank(kind: GearKind): GearItem {
  return {
    id: uid('gear'),
    name: '',
    kind,
    since: toISODate(todayLocal()),
    km: 0,
    maxKm: GEAR_KIND[kind].lifeKm,
    maintenance:
      kind === 'rad' || kind === 'laufrad'
        ? MAINTENANCE_SUGGESTIONS[kind].slice(0, kind === 'rad' ? 3 : 1).map((m) => ({ id: uid('m'), label: m.label, everyKm: m.everyKm, lastKm: 0 }))
        : undefined,
  };
}

/** Create or edit a piece of gear, including its service intervals */
export function GearEditor({ open, item, defaultKind, onClose }: { open: boolean; item: GearItem | null; defaultKind: GearKind; onClose: () => void }) {
  const [draft, setDraft] = useState<GearItem>(() => item ?? blank(defaultKind));
  const sinceId = useId();
  useEffect(() => {
    if (open) setDraft(item ? structuredClone(item) : blank(defaultKind));
  }, [open, item, defaultKind]);

  const set = (p: Partial<GearItem>) => setDraft((d) => ({ ...d, ...p }));
  const setKind = (kind: GearKind) =>
    setDraft((d) => {
      // switching the kind on a new item swaps in that kind's defaults
      if (item) return { ...d, kind };
      const b = blank(kind);
      return { ...d, kind, maxKm: b.maxKm, maintenance: b.maintenance };
    });
  const maint = draft.maintenance ?? [];
  const setMaint = (list: Maint[]) => set({ maintenance: list.length ? list : undefined });
  const serviceable = draft.kind === 'rad' || draft.kind === 'laufrad';
  const suggestions = serviceable ? MAINTENANCE_SUGGESTIONS[draft.kind as 'rad' | 'laufrad'].filter((s) => !maint.some((m) => m.label === s.label)) : [];
  const name = draft.name.trim();

  const save = () => {
    const clean: GearItem = {
      ...draft,
      name: name || GEAR_KIND[draft.kind].label,
      brand: draft.brand?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
      maxKm: draft.maxKm && draft.maxKm > 0 ? draft.maxKm : undefined,
      maintenance: draft.maintenance?.filter((m) => m.label.trim() && m.everyKm > 0).map((m) => ({ ...m, label: m.label.trim(), lastKm: Math.min(m.lastKm, draft.km) })),
      example: undefined,
    };
    useApp.getState().upsertGear(clean);
    toast({ kind: 'ok', title: item ? 'Gespeichert' : 'Hinzugefügt', text: clean.name });
    onClose();
  };

  const remove = async () => {
    if (!item) return;
    const ok = await confirmDialog({
      title: `„${item.name}“ löschen?`,
      text: 'Das Teil und seine Kilometer werden entfernt. Ausmustern behält es in der Liste.',
      confirmLabel: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    useApp.getState().removeGear(item.id);
    toast({ kind: 'info', title: 'Gelöscht', text: item.name, action: { label: 'Rückgängig', run: () => useApp.getState().upsertGear(item) } });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? 'Material bearbeiten' : 'Material hinzufügen'}
      subtitle={item ? item.name : 'Kilometer und Wartung zählt die Garage für dich.'}
      size="lg"
      footer={
        <>
          {item && (
            <Button variant="danger" icon={Trash2} onClick={remove} className="mr-auto">
              Löschen
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" onClick={save}>
            {item ? 'Speichern' : 'Hinzufügen'}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" value={draft.name} onChange={(v) => set({ name: v })} placeholder={`z. B. ${GEAR_KIND[draft.kind].label} Wettkampf`} autoFocus={!item} />
          <Select label="Art" value={draft.kind} onChange={setKind} options={GEAR_KIND_ORDER.map((k) => ({ value: k, label: GEAR_KIND[k].label }))} />
          <TextField label="Marke / Modell" value={draft.brand ?? ''} onChange={(v) => set({ brand: v })} placeholder="optional" />
          <Field label="In Gebrauch seit" htmlFor={sinceId}>
            <input id={sinceId} type="date" className="field" value={draft.since ?? ''} onChange={(e) => set({ since: e.target.value || undefined })} />
          </Field>
          <NumberField label="Kilometer bisher" value={draft.km} onChange={(v) => set({ km: v })} min={0} max={500000} step={10} digits={0} unit="km" />
          <NumberField
            label="Lebensdauer"
            value={draft.maxKm ?? 0}
            onChange={(v) => set({ maxKm: v > 0 ? v : undefined })}
            min={0}
            max={200000}
            step={50}
            unit="km"
            hint={GEAR_KIND[draft.kind].lifeKm ? `Richtwert ${fmtNum(GEAR_KIND[draft.kind].lifeKm!)} km · 0 = ohne` : '0 = ohne Lebensdauer'}
          />
        </div>

        {(serviceable || maint.length > 0) && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="label">Wartungsintervalle</h3>
              <span className="hint">„Zuletzt bei“ = Kilometerstand der letzten Wartung</span>
            </div>
            <div className="flex flex-col gap-2">
              {maint.map((m, i) => (
                <div
                  key={m.id}
                  className="grid grid-cols-[minmax(0,1fr)_110px_110px_auto] items-end gap-2 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:rounded-2xl max-sm:border max-sm:border-white/[0.06] max-sm:p-3"
                >
                  <TextField
                    label={i === 0 ? 'Aufgabe' : <span className="sm:sr-only">Aufgabe</span>}
                    value={m.label}
                    onChange={(v) => setMaint(maint.map((x) => (x.id === m.id ? { ...x, label: v } : x)))}
                  />
                  {/* Handy: beide Zahlenfelder in einer eigenen, gleich breiten Zeile – ab sm: Teil des Tabellenrasters */}
                  <div className="contents max-sm:order-3 max-sm:col-span-2 max-sm:grid max-sm:grid-cols-2 max-sm:items-end max-sm:gap-2">
                    <NumberField
                      label={i === 0 ? 'Alle' : <span className="sm:sr-only">Alle</span>}
                      value={m.everyKm}
                      onChange={(v) => setMaint(maint.map((x) => (x.id === m.id ? { ...x, everyKm: v } : x)))}
                      min={50}
                      max={100000}
                      step={250}
                      unit="km"
                      compact
                    />
                    <NumberField
                      label={i === 0 ? 'Zuletzt bei' : <span className="sm:sr-only">Zuletzt bei</span>}
                      value={m.lastKm}
                      onChange={(v) => setMaint(maint.map((x) => (x.id === m.id ? { ...x, lastKm: v } : x)))}
                      min={0}
                      max={500000}
                      step={100}
                      unit="km"
                      compact
                    />
                  </div>
                  <IconButton
                    className="mb-1 max-sm:order-2"
                    icon={X}
                    label={`${m.label || 'Intervall'} entfernen`}
                    size="sm"
                    onClick={() => setMaint(maint.filter((x) => x.id !== m.id))}
                  />
                </div>
              ))}
            </div>
            <div className={cx('flex flex-wrap gap-2', maint.length > 0 && 'mt-3')}>
              {suggestions.map((s) => (
                <Button
                  key={s.label}
                  size="xs"
                  variant="secondary"
                  icon={Plus}
                  onClick={() => setMaint([...maint, { id: uid('m'), label: s.label, everyKm: s.everyKm, lastKm: draft.km }])}
                >
                  {s.label} · {fmtNum(s.everyKm)} km
                </Button>
              ))}
              <Button size="xs" variant="ghost" icon={Plus} onClick={() => setMaint([...maint, { id: uid('m'), label: '', everyKm: 2000, lastKm: draft.km }])}>
                Eigenes Intervall
              </Button>
            </div>
          </section>
        )}

        <TextArea label="Notizen" value={draft.notes ?? ''} onChange={(v) => set({ notes: v })} placeholder="Reifendruck, Sattelhöhe, Größe …" />
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
