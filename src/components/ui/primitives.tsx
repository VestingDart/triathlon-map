import { createElement, forwardRef, useId, type ButtonHTMLAttributes, type ReactNode, type CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Bike, Footprints, Waves } from 'lucide-react';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
//  Button
// ---------------------------------------------------------------------------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'tri' | 'swim' | 'bike' | 'run' | 'outline';
type Size = 'xs' | 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-white text-ink-900 hover:bg-ink-50 shadow-[0_8px_24px_-8px_rgb(255_255_255/0.35)]',
  secondary: 'bg-white/[0.06] text-ink-50 border border-white/10 hover:bg-white/[0.1] hover:border-white/20',
  outline: 'bg-transparent text-ink-100 border border-white/15 hover:border-white/35 hover:bg-white/[0.04]',
  ghost: 'bg-transparent text-ink-200 hover:bg-white/[0.07] hover:text-white',
  danger: 'bg-rose-500/12 text-rose-300 border border-rose-400/25 hover:bg-rose-500/20 hover:text-rose-200',
  tri: 'text-ink-900 bg-[linear-gradient(100deg,var(--color-swim),var(--color-bike)_55%,var(--color-run))] bg-[length:160%_100%] bg-left hover:bg-right shadow-[0_10px_30px_-10px_rgb(180_255_57/0.5)]',
  swim: 'bg-swim text-ink-900 hover:brightness-110',
  bike: 'bg-bike text-ink-900 hover:brightness-110',
  run: 'bg-run text-ink-900 hover:brightness-110',
};
const SIZES: Record<Size, string> = {
  xs: 'h-8 px-3 text-[12.5px] gap-1.5 rounded-lg',
  sm: 'h-9 px-3.5 text-[13px] gap-1.5 rounded-xl',
  md: 'h-11 px-4.5 text-[14px] gap-2 rounded-xl',
  lg: 'h-13 px-6 text-[15px] gap-2.5 rounded-2xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconR, loading, className, children, disabled, ...rest },
  ref,
) {
  const iconSize = size === 'lg' ? 18 : size === 'xs' ? 14 : 16;
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'relative inline-flex select-none items-center justify-center font-semibold whitespace-nowrap transition-all duration-300 active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        Icon && <Icon size={iconSize} strokeWidth={2.2} className="shrink-0" />
      )}
      {children}
      {IconR && <IconR size={iconSize} strokeWidth={2.2} className="shrink-0" />}
    </button>
  );
});

export function IconButton({
  icon: Icon,
  label,
  active,
  className,
  size = 'md',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; active?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'h-9 w-9 rounded-xl' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-11 w-11 rounded-xl';
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        'inline-grid shrink-0 place-items-center border transition-all duration-200 active:scale-95',
        dim,
        active ? 'border-white/30 bg-white/[0.14] text-white' : 'border-white/[0.08] bg-white/[0.04] text-ink-200 hover:border-white/20 hover:bg-white/[0.09] hover:text-white',
        className,
      )}
      {...rest}
    >
      <Icon size={size === 'sm' ? 16 : 18} strokeWidth={2.1} />
    </button>
  );
}

// ---------------------------------------------------------------------------
//  Card & layout
// ---------------------------------------------------------------------------
export function Card({
  children,
  className,
  title,
  icon: Icon,
  action,
  subtitle,
  padded = true,
  hover,
  style,
  accent,
  level = 3,
}: {
  children?: ReactNode;
  className?: string;
  title?: ReactNode;
  /** heading level of the title: 2 when the card is a top-level section of its page */
  level?: 2 | 3;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  padded?: boolean;
  hover?: boolean;
  style?: CSSProperties;
  accent?: string;
}) {
  return (
    <section className={cx('card', hover && 'card-hover', padded && 'p-5 sm:p-6', className)} style={style}>
      {(title || action) && (
        <header className={cx('mb-4 flex items-start justify-between gap-3', !padded && 'px-5 pt-5 sm:px-6 sm:pt-6')}>
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.05]"
                style={accent ? { color: accent, boxShadow: `0 0 24px -6px ${accent}` } : undefined}
              >
                <Icon size={17} strokeWidth={2.2} />
              </span>
            )}
            <div className="min-w-0">
              {title && createElement(`h${level}`, { className: 'truncate text-[15px] font-semibold text-white' }, title)}
              {subtitle && <p className="truncate text-[12.5px] text-ink-400">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink-300">{eyebrow}</div>}
        <h1 className="font-display text-[40px] leading-[0.95] font-extrabold italic text-white uppercase sm:text-[52px]">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-[15px] text-ink-300">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="font-display text-[22px] font-bold italic tracking-wide text-white uppercase">{children}</h2>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Small atoms
// ---------------------------------------------------------------------------
/** Horizontally scrollable area for wide tables on phones; focusable so it can be scrolled with the keyboard */
export function ScrollX({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cx('overflow-x-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/40', className)}>
      {children}
    </div>
  );
}

export function Badge({ children, color, className, solid }: { children: ReactNode; color?: string; className?: string; solid?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex h-[22px] items-center gap-1.5 rounded-md px-2 text-[11.5px] font-bold whitespace-nowrap',
        !color && 'border border-white/10 bg-white/[0.06] text-ink-200',
        className,
      )}
      style={
        color
          ? solid
            ? { background: color, color: '#04070d' }
            : { color, background: `color-mix(in oklab, ${color} 14%, transparent)`, border: `1px solid color-mix(in oklab, ${color} 30%, transparent)` }
          : undefined
      }
    >
      {children}
    </span>
  );
}

export function Dot({ color, size = 8, glow }: { color: string; size?: number; glow?: boolean }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color, boxShadow: glow ? `0 0 10px ${color}` : undefined }} />;
}

export function Chip({
  active,
  onClick,
  children,
  color,
  className,
  icon: Icon,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  color?: string;
  className?: string;
  icon?: LucideIcon;
}) {
  return (
    <button type="button" className={cx('chip', className)} data-active={active ? 'true' : 'false'} onClick={onClick} aria-pressed={!!active}>
      {color && <Dot color={color} glow={active} />}
      {Icon && <Icon size={14} strokeWidth={2.3} />}
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function Stat({
  label,
  value,
  unit,
  icon: Icon,
  color,
  sub,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  icon?: LucideIcon;
  color?: string;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('min-w-0', className)}>
      <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-ink-400">
        {Icon && <Icon size={13} strokeWidth={2.4} style={{ color }} />}
        <span className="truncate">{label}</span>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="font-display text-[28px] leading-none font-bold text-white tabular">{value}</span>
        {unit && <span className="text-[13px] font-semibold text-ink-400">{unit}</span>}
      </div>
      {sub && <div className="mt-1 text-[12px] text-ink-400">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  className,
  level = 3,
}: {
  icon: LucideIcon;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** heading level of the title: 2 when the empty state stands directly under the page title */
  level?: 2 | 3;
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 -z-10 rounded-full bg-[radial-gradient(circle,rgb(46_230_255/0.25),transparent_70%)] blur-xl" />
        <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/[0.05] text-ink-200">
          <Icon size={28} strokeWidth={1.8} />
        </div>
      </div>
      {createElement(`h${level}`, { className: 'font-display text-[22px] font-bold text-white italic uppercase' }, title)}
      {text && <p className="mt-2 max-w-sm text-[14px] text-ink-400">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const DISCIPLINES = {
  swim: { label: 'Schwimmen', icon: Waves, color: 'var(--color-swim)', hex: '#2ee6ff' },
  bike: { label: 'Rad', icon: Bike, color: 'var(--color-bike)', hex: '#b4ff39' },
  run: { label: 'Laufen', icon: Footprints, color: 'var(--color-run)', hex: '#ff6a3d' },
} as const;

export function DisciplineIcon({ d, size = 16, boxed }: { d: keyof typeof DISCIPLINES; size?: number; boxed?: boolean }) {
  const D = DISCIPLINES[d];
  const Icon = D.icon;
  if (!boxed) return <Icon size={size} strokeWidth={2.2} style={{ color: D.color }} />;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-xl"
      style={{
        width: size * 2.1,
        height: size * 2.1,
        color: D.color,
        background: `color-mix(in oklab, ${D.hex} 12%, transparent)`,
        border: `1px solid color-mix(in oklab, ${D.hex} 28%, transparent)`,
      }}
    >
      <Icon size={size} strokeWidth={2.2} />
    </span>
  );
}

/** TriAtlas mark: a tilted sphere in three discipline bands */
export function LogoMark({ size = 32, animated }: { size?: number; animated?: boolean }) {
  // unique ids: several logos can be on screen (some inside display:none containers)
  const uid = useId().replace(/:/g, '');
  const clip = `tri-logo-clip-${uid}`;
  const shade = `tri-logo-shade-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={animated ? 'logo-anim' : undefined}>
      <defs>
        <clipPath id={clip}>
          <circle cx="32" cy="32" r="23" />
        </clipPath>
        <radialGradient id={shade} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="60%" stopColor="#fff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <g transform="rotate(-16 32 32)">
          <rect x="-4" y="4" width="72" height="17.5" fill="#2ee6ff" />
          <rect x="-4" y="24.5" width="72" height="15" fill="#b4ff39" />
          <rect x="-4" y="42.5" width="72" height="20" fill="#ff6a3d" />
        </g>
        <circle cx="32" cy="32" r="23" fill={`url(#${shade})`} />
      </g>
      <circle cx="32" cy="32" r="27.5" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="1.5" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx('font-display text-[23px] leading-none font-extrabold tracking-wide text-white italic uppercase', className)}>
      Tri<span className="tri-text">Atlas</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded-xl', className)} />;
}
