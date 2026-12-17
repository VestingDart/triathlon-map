import { useEffect, useId, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { cx } from './primitives';
import { fmtDuration, fmtPace, parseDuration } from '@/lib/format';

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
  right,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
  right?: ReactNode;
}) {
  // with htmlFor the label names one control; without it the field is a named group (segmented controls, chips …)
  const labelId = useId();
  const group = !htmlFor && !!label;
  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', className)} role={group ? 'group' : undefined} aria-labelledby={group ? labelId : undefined}>
      {(label || right) && (
        <div className="flex items-center justify-between gap-2">
          {label &&
            (htmlFor ? (
              <label className="label" htmlFor={htmlFor}>
                {label}
              </label>
            ) : (
              <span className="label" id={labelId}>
                {label}
              </span>
            ))}
          {right}
        </div>
      )}
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  className,
  type = 'text',
  autoFocus,
}: {
  label?: ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
  type?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} className={className} htmlFor={id}>
      <input id={id} className="field" type={type} value={value} autoFocus={autoFocus} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Numeric input with unit and +/- steppers. Commits on blur / enter. */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  step = 1,
  min,
  max,
  digits = 0,
  hint,
  className,
  compact,
  ariaLabel,
  autoFocus,
}: {
  label?: ReactNode;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  digits?: number;
  hint?: ReactNode;
  className?: string;
  compact?: boolean;
  /** accessible name when there is no visible label */
  ariaLabel?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const show = (v: number) => (Number.isFinite(v) ? v.toFixed(digits).replace('.', ',') : '');
  const [txt, setTxt] = useState(show(value));
  useEffect(() => setTxt(show(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const clampV = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const commit = (t: string) => {
    const n = Number(t.replace(',', '.'));
    if (Number.isFinite(n)) onChange(clampV(Number(n.toFixed(digits))));
    else setTxt(show(value));
  };
  const bump = (d: number) => onChange(clampV(Number((value + d).toFixed(digits))));
  return (
    <Field label={label} hint={hint} className={className} htmlFor={id}>
      <div className="relative flex items-center">
        {!compact && (
          <button
            type="button"
            aria-label="Verringern"
            onClick={() => bump(-step)}
            className="absolute left-1 grid h-9 w-9 place-items-center rounded-lg text-ink-300 hover:bg-white/10 hover:text-white"
          >
            <Minus size={15} strokeWidth={2.4} />
          </button>
        )}
        <input
          id={id}
          aria-label={label ? undefined : ariaLabel}
          autoFocus={autoFocus}
          inputMode="decimal"
          className={cx('field tabular font-semibold', compact ? 'text-left' : 'px-11 text-center', unit && (compact ? 'pr-10' : 'pr-14'))}
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              bump(step);
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              bump(-step);
            }
          }}
        />
        {unit && <span className={cx('pointer-events-none absolute text-[12px] font-semibold text-ink-400', compact ? 'right-3' : 'right-11')}>{unit}</span>}
        {!compact && (
          <button
            type="button"
            aria-label="Erhöhen"
            onClick={() => bump(step)}
            className="absolute right-1 grid h-9 w-9 place-items-center rounded-lg text-ink-300 hover:bg-white/10 hover:text-white"
          >
            <Plus size={15} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </Field>
  );
}

/** Duration input (h:mm:ss / mm:ss). `mode="pace"` shows m:ss. */
export function DurationField({
  label,
  value,
  onChange,
  hint,
  className,
  mode = 'duration',
  suffix,
  placeholder,
}: {
  label?: ReactNode;
  value: number;
  onChange: (sec: number) => void;
  hint?: ReactNode;
  className?: string;
  mode?: 'duration' | 'pace';
  suffix?: string;
  placeholder?: string;
}) {
  const id = useId();
  const show = (v: number) => (Number.isFinite(v) && v > 0 ? (mode === 'pace' ? fmtPace(v) : fmtDuration(v)) : '');
  const [txt, setTxt] = useState(show(value));
  const [bad, setBad] = useState(false);
  useEffect(() => setTxt(show(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (t: string) => {
    const s = parseDuration(t, mode === 'pace' ? 'min' : 'min');
    if (Number.isFinite(s) && s > 0) {
      setBad(false);
      onChange(Math.round(s));
    } else {
      setBad(true);
      setTxt(show(value));
      window.setTimeout(() => setBad(false), 900);
    }
  };
  return (
    <Field label={label} hint={hint} className={className} htmlFor={id}>
      <div className="relative">
        <input
          id={id}
          className={cx('field tabular font-semibold', suffix && 'pr-20', bad && 'border-rose-400/70')}
          value={txt}
          inputMode="numeric"
          placeholder={placeholder ?? (mode === 'pace' ? 'm:ss' : 'h:mm:ss')}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[12px] font-semibold text-ink-400">{suffix}</span>}
      </div>
    </Field>
  );
}

export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  color = 'var(--color-swim)',
  format,
  className,
  hint,
}: {
  label?: ReactNode;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  color?: string;
  format?: (v: number) => ReactNode;
  className?: string;
  hint?: ReactNode;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <Field label={label} hint={hint} className={className} htmlFor={id} right={<span className="text-[13px] font-bold text-white tabular">{format ? format(value) : value}</span>}>
      <input
        id={id}
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--pct' as string]: `${pct}%`, ['--c' as string]: color }}
      />
    </Field>
  );
}

export function DualSlider({
  min,
  max,
  value,
  onChange,
  format,
  label,
}: {
  min: number;
  max: number;
  value: [number, number];
  onChange: (v: [number, number]) => void;
  format?: (v: number) => ReactNode;
  label?: ReactNode;
}) {
  const [a, b] = value;
  const pa = ((a - min) / (max - min)) * 100;
  const pb = ((b - min) / (max - min)) * 100;
  return (
    <Field
      label={label}
      right={
        <span className="text-[13px] font-bold text-white">
          {format ? format(a) : a} – {format ? format(b) : b}
        </span>
      }
    >
      <div className="dual-range">
        <div className="absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full" style={{ left: `${pa}%`, right: `${100 - pb}%`, background: 'var(--tri-gradient)' }} />
        <input type="range" min={min} max={max} value={a} aria-label="Von" onChange={(e) => onChange([Math.min(Number(e.target.value), b), b])} />
        <input type="range" min={min} max={max} value={b} aria-label="Bis" onChange={(e) => onChange([a, Math.max(Number(e.target.value), a)])} />
      </div>
    </Field>
  );
}

export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
  hint,
}: {
  label?: ReactNode;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <Field label={label} className={className} htmlFor={id} hint={hint}>
      <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('flex cursor-pointer items-center justify-between gap-4 py-1', className)}>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-[14px] font-semibold text-ink-100">{label}</span>}
          {description && <span className="block text-[12.5px] text-ink-400">{description}</span>}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-300',
          checked ? 'border-transparent bg-[linear-gradient(90deg,var(--color-swim),var(--color-bike))]' : 'border-white/12 bg-white/[0.08]',
        )}
      >
        <motion.span
          className="absolute top-0.5 left-0.5 h-[22px] w-[22px] rounded-full bg-white shadow-md"
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 35 }}
        />
      </button>
    </label>
  );
}

let segSeq = 0;
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
  full,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; color?: string }[];
  className?: string;
  size?: 'sm' | 'md';
  full?: boolean;
}) {
  const [layoutId] = useState(() => `seg-${segSeq++}`);
  return (
    <div role="tablist" className={cx('relative inline-flex rounded-2xl border border-white/[0.08] bg-white/[0.035] p-1', full && 'flex w-full', className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-9 px-4 text-[13.5px]',
              full && 'flex-1',
              active ? 'text-ink-900' : 'text-ink-300 hover:text-white',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 -z-10 rounded-xl"
                style={{ background: o.color ?? '#fff', boxShadow: `0 6px 20px -8px ${o.color ?? '#fff'}` }}
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  placeholder,
  className,
  rows = 3,
}: {
  label?: ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
}) {
  const id = useId();
  return (
    <Field label={label} className={className} htmlFor={id}>
      <textarea id={id} className="field" rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
