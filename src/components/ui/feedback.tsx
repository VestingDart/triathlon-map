import { useEffect, useRef, useState, type ReactNode, useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Copy, Download, Info, X, XCircle } from 'lucide-react';
import { Button, IconButton, cx } from './primitives';
import { useUi, type ToastKind } from '@/store/ui';
import { copyText, downloadText } from '@/lib/files';
import { isEmbedded } from '@/lib/misc';
import { countdownTo } from '@/lib/dates';
import { useNow } from '@/lib/hooks';

// ---------------------------------------------------------------------------
//  Modal (centered on desktop, bottom-sheet on mobile)
// ---------------------------------------------------------------------------
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  className,
  bare,
  label,
}: {
  open: boolean;
  onClose: () => void;
  /** accessible name for dialogs without a visible title (bare) */
  label?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  className?: string;
  bare?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const named = !bare && !!title;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.activeElement as HTMLElement | null;
    window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return; // e.g. React autoFocus already placed focus
      const f = panel.querySelector<HTMLElement>('[data-autofocus]');
      (f ?? panel).focus({ preventScroll: true });
    }, 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const widths = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl', full: 'sm:max-w-[min(1400px,96vw)]' };
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-md" onClick={onClose} />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={named ? titleId : undefined}
            aria-label={named ? undefined : label}
            tabIndex={-1}
            className={cx('glass-strong relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] outline-none sm:rounded-[28px]', widths[size], className)}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            {!bare && (title || subtitle) && (
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
                <div className="min-w-0">
                  {title && (
                    <h2 id={titleId} className="font-display text-[26px] leading-tight font-bold text-white italic uppercase">
                      {title}
                    </h2>
                  )}
                  {subtitle && <p className="mt-1 text-[13.5px] text-ink-400">{subtitle}</p>}
                </div>
                <IconButton icon={X} label="Schließen" onClick={onClose} size="sm" data-close />
              </div>
            )}
            {bare && (
              <div className="absolute top-3 right-3 z-20">
                <IconButton icon={X} label="Schließen" onClick={onClose} size="sm" data-close />
              </div>
            )}
            <div className={cx('min-h-0 flex-1 overflow-y-auto', !bare && 'px-5 py-5 sm:px-7')}>{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] px-5 py-4 sm:px-7">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
//  Toasts
// ---------------------------------------------------------------------------
const TOAST_ICON: Record<ToastKind, { icon: typeof Info; color: string }> = {
  ok: { icon: CheckCircle2, color: '#4ade80' },
  info: { icon: Info, color: '#2ee6ff' },
  warn: { icon: AlertTriangle, color: '#fbbf24' },
  error: { icon: XCircle, color: '#f87171' },
};

export function ToastHost() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+12px)] z-[95] flex flex-col items-center gap-2 px-3 sm:top-auto sm:right-5 sm:bottom-5 sm:left-auto sm:items-end">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const I = TOAST_ICON[t.kind];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="glass-strong pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-3.5 pr-2.5"
              role="status"
            >
              <I.icon size={20} style={{ color: I.color }} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold text-white">{t.title}</div>
                {t.text && <div className="mt-0.5 text-[13px] text-ink-300">{t.text}</div>}
                {t.action && (
                  <button
                    className="mt-2 text-[13px] font-bold text-swim hover:underline"
                    onClick={() => {
                      t.action!.run();
                      dismiss(t.id);
                    }}
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button aria-label="Schließen" className="grid h-7 w-7 place-items-center rounded-lg text-ink-400 hover:bg-white/10 hover:text-white" onClick={() => dismiss(t.id)}>
                <X size={15} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
//  Confirm + Export dialogs (native dialogs/downloads may be blocked in frames)
// ---------------------------------------------------------------------------
export function ConfirmHost() {
  const req = useUi((s) => s.confirm);
  return (
    <Modal
      open={!!req}
      onClose={() => req?.resolve(false)}
      title={req?.title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => req?.resolve(false)}>
            Abbrechen
          </Button>
          <Button variant={req?.danger ? 'danger' : 'primary'} onClick={() => req?.resolve(true)} autoFocus>
            {req?.confirmLabel ?? 'Bestätigen'}
          </Button>
        </>
      }
    >
      <p className="text-[14.5px] text-ink-200">{req?.text}</p>
    </Modal>
  );
}

export function ExportHost() {
  const req = useUi((s) => s.exportReq);
  const close = () => useUi.getState().setExport(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [req]);
  return (
    <Modal open={!!req} onClose={close} title={req?.title} subtitle={req?.filename} size="lg">
      {req && (
        <div className="space-y-4">
          {req.hint && <p className="text-[14px] text-ink-300">{req.hint}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Download} onClick={() => downloadText(req.filename, req.content, req.mime)}>
              Datei herunterladen
            </Button>
            <Button
              icon={copied ? CheckCircle2 : Copy}
              onClick={async () => {
                const ok = await copyText(req.content);
                setCopied(ok);
              }}
            >
              {copied ? 'Kopiert' : 'Inhalt kopieren'}
            </Button>
          </div>
          {isEmbedded && (
            <p className="hint">
              In eingebetteten Vorschauen sind Downloads oft gesperrt – nutze dann „Inhalt kopieren“ und speichere den Text als <b>{req.filename}</b>.
            </p>
          )}
          <pre className="max-h-[42vh] overflow-auto rounded-2xl border border-white/[0.07] bg-ink-950/70 p-4 font-mono text-[11.5px] leading-relaxed text-ink-300">
            {req.content.length > 12000 ? req.content.slice(0, 12000) + '\n…' : req.content}
          </pre>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
//  Progress ring
// ---------------------------------------------------------------------------
export function ProgressRing({
  value,
  size = 64,
  stroke = 6,
  color = 'var(--color-bike)',
  track = 'rgb(255 255 255 / 0.08)',
  children,
  gradient,
}: {
  value: number; // 0..1
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
  gradient?: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const [gid] = useState(() => `pr-${Math.random().toString(36).slice(2, 8)}`);
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {gradient && (
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2ee6ff" />
              <stop offset="55%" stopColor="#b4ff39" />
              <stop offset="100%" stopColor="#ff6a3d" />
            </linearGradient>
          </defs>
        )}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={gradient ? `url(#${gid})` : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 1s var(--ease-out-expo)' }}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Animated number
// ---------------------------------------------------------------------------
export function AnimatedNumber({ value, format = (v) => String(Math.round(v)), duration = 900 }: { value: number; format?: (v: number) => string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = value;
    if (a === b) return;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 4);
      setShown(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = b;
    };
  }, [value, duration]);
  return <>{format(shown)}</>;
}

// ---------------------------------------------------------------------------
//  Countdown with rolling digits
// ---------------------------------------------------------------------------
function RollDigit({ d }: { d: string }) {
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] overflow-hidden align-top">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={d}
          className="absolute inset-0 text-center"
          initial={{ y: '-100%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        >
          {d}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Unit({ value, label, pad = 2 }: { value: number; label: string; pad?: number }) {
  const s = String(value).padStart(pad, '0');
  return (
    <div className="flex flex-col items-center">
      <div className="font-display leading-none font-extrabold text-white tabular">
        {s.split('').map((d, i) => (
          <RollDigit key={i + '-' + s.length} d={d} />
        ))}
      </div>
      <div className="mt-1.5 text-[10.5px] font-bold tracking-[0.08em] text-ink-400 uppercase">{label}</div>
    </div>
  );
}

export function Countdown({ date, className, startHour = 7 }: { date: Date; className?: string; startHour?: number }) {
  const now = useNow(1000);
  const c = countdownTo(date, now, startHour);
  if (c.past && c.totalMs < -24 * 3600 * 1000) {
    return <div className={cx('font-display text-[28px] font-bold text-ink-300 italic', className)}>Rennen vorbei</div>;
  }
  return (
    <div className={cx('flex items-start gap-3 text-[44px] sm:gap-4 sm:text-[56px]', className)}>
      <Unit value={c.days} label="Tage" pad={c.days >= 100 ? 3 : 2} />
      <span className="font-display leading-[0.9] font-bold text-ink-500">:</span>
      <Unit value={c.hours} label="Std" />
      <span className="font-display leading-[0.9] font-bold text-ink-500">:</span>
      <Unit value={c.minutes} label="Min" />
      <span className="font-display leading-[0.9] font-bold text-ink-500">:</span>
      <Unit value={c.seconds} label="Sek" />
    </div>
  );
}
