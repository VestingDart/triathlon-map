import { useEffect, useRef, useState } from 'react';
import { Pause, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { IconButton, cx } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';
import { useMotionEnabled } from '@/lib/motion';
import { useElementSize } from '@/lib/hooks';

// ---------------------------------------------------------------------------
//  Draft zone explainer: top view of two riders. "Überholen" shows a legal
//  pass through the zone, "Windschatten" shows sitting in it until the time
//  runs out. Seen from the rider ahead, who rides at constant speed.
// ---------------------------------------------------------------------------

type Mode = 'pass' | 'draft';

const W = 720;
const PX = 16; // px per metre
const A_FRONT = 520; // x of the front wheel of the rider ahead
const ZONE = 12; // m
const ROAD = { top: 44, bottom: 172 };
const LANE = 138; // y of the riding line
const PASS_LANE = 78; // y of the passing line
const LIMIT = 25; // s allowed to pass
const LOOP = 10; // s per loop

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const seg = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

/** position of "you" (front wheel, metres relative to the front wheel ahead) and seconds spent in the zone */
function frame(mode: Mode, t: number) {
  if (mode === 'pass') {
    let x: number;
    let y = LANE;
    if (t < 0.18) x = lerp(-40, -15, ease(seg(t, 0, 0.18)));
    else if (t < 0.26) {
      x = lerp(-15, -12.5, seg(t, 0.18, 0.26));
      y = lerp(LANE, PASS_LANE, ease(seg(t, 0.18, 0.26)));
    } else if (t < 0.62) {
      x = lerp(-12.5, 4, seg(t, 0.26, 0.62));
      y = PASS_LANE;
    } else if (t < 0.74) {
      x = lerp(4, 9, seg(t, 0.62, 0.74));
      y = lerp(PASS_LANE, LANE, ease(seg(t, 0.62, 0.74)));
    } else x = lerp(9, 30, ease(seg(t, 0.74, 1)));
    // time in the zone: from entering (x = -12) until the front wheel is level (x = 0); shown as 16 s
    const inZone = x > -ZONE && x <= 0;
    const secs = seg(t, 0.265, 0.53) * 16;
    return { x, y, inZone, secs, penalty: false };
  }
  let x: number;
  if (t < 0.2) x = lerp(-40, -6.5, ease(seg(t, 0, 0.2)));
  else if (t < 0.86) x = -6.5 + Math.sin(t * 40) * 0.25;
  else x = lerp(-6.5, -40, ease(seg(t, 0.86, 1)));
  const secs = seg(t, 0.2, 0.86) * 34;
  return { x, y: LANE, inZone: x > -ZONE && t < 0.86, secs, penalty: secs >= LIMIT };
}

/** Top view of a rider on a TT bike, facing right; x is the front edge of the front wheel */
function Rider({ x, y, color, scale, glow }: { x: number; y: number; color: string; scale: number; glow?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {glow && <ellipse cx={-14} cy={0} rx={24} ry={12} fill={color} opacity={0.16} />}
      {/* wheels & frame */}
      <line x1={-28} x2={-19} y1={0} y2={0} stroke="#0b0f17" strokeWidth={4} strokeLinecap="round" />
      <line x1={-28} x2={-19} y1={0} y2={0} stroke="#c7d1e4" strokeWidth={1.6} strokeLinecap="round" />
      <line x1={-9} x2={0} y1={0} y2={0} stroke="#0b0f17" strokeWidth={4} strokeLinecap="round" />
      <line x1={-9} x2={0} y1={0} y2={0} stroke="#c7d1e4" strokeWidth={1.6} strokeLinecap="round" />
      <line x1={-21} x2={-6} y1={0} y2={0} stroke="#6b7a99" strokeWidth={1.4} />
      {/* arms on the aero bars */}
      <path d="M-13 -5.2 L-5 -2.2 M-13 5.2 L-5 2.2" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
      {/* back and aero helmet */}
      <ellipse cx={-16} cy={0} rx={7.5} ry={6.2} fill={color} />
      <path d="M-14.5 0 C-14.5 -3.6 -11.5 -4.2 -9 -3.4 C-6.8 -2.6 -6.8 2.6 -9 3.4 C-11.5 4.2 -14.5 3.6 -14.5 0 Z" fill="#e9eef7" stroke="#0b0f17" strokeWidth={0.8} />
    </g>
  );
}

/** Name tag above a rider, readable on top of road markings */
function Tag({ x, y, text, fs, accent }: { x: number; y: number; text: string; fs: number; accent?: string }) {
  const h = fs + fs * 0.7;
  const w = text.length * fs * 0.62 + fs * 1.2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} rx={h / 2} fill="#070b12" fillOpacity={0.88} stroke={accent ?? 'rgb(255 255 255 / 0.14)'} strokeOpacity={accent ? 0.6 : 1} />
      <text x={0} y={-h / 2} dominantBaseline="central" textAnchor="middle" className="fill-ink-50 font-semibold" style={{ fontSize: fs }}>
        {text}
      </text>
    </g>
  );
}

export function DraftExplainer() {
  const motionOn = useMotionEnabled();
  const [mode, setMode] = useState<Mode>('pass');
  const [playing, setPlaying] = useState(motionOn);
  const [t, setT] = useState(0.4);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const road = useRef(0);
  const [boxRef, box] = useElementSize<HTMLDivElement>();

  useEffect(() => setPlaying(motionOn), [motionOn]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      road.current += dt;
      // re-render at ~30 fps, advance by the time that really passed
      if (acc >= 1 / 30) {
        const step = acc;
        acc = 0;
        setT((v) => (v + step / LOOP) % 1);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible]);

  const f = frame(mode, t);
  const youX = A_FRONT + f.x * PX;
  const zoneX = A_FRONT - ZONE * PX;
  const dashOffset = -(road.current * 70) % 40;
  const status = f.penalty ? 'penalty' : f.inZone ? 'zone' : 'free';

  // narrow screens: crop to the interesting part and keep the text readable
  const narrow = box.width > 0 && box.width < 560;
  const vx = narrow ? 210 : 0;
  const vw = W - vx;
  const scale = box.width ? box.width / vw : 1;
  const k = Math.min(2.4, Math.max(1, 11.5 / (12 * scale)));
  const fs = 12 * k;
  const rs = narrow ? 1.9 : 1.6; // riders drawn larger than life
  const bracketY = ROAD.bottom + 18;
  const labelY = bracketY + 8 + fs;
  const vh = Math.round(labelY + 10);

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          size="sm"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setT(m === 'pass' ? 0.3 : 0.5);
          }}
          options={[
            { value: 'pass', label: 'Richtig überholen' },
            { value: 'draft', label: 'Windschatten fahren' },
          ]}
        />
        <div className="flex items-center gap-2">
          <IconButton icon={playing ? Pause : Play} label={playing ? 'Anhalten' : 'Abspielen'} size="sm" onClick={() => setPlaying((p) => !p)} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={t}
            onChange={(e) => {
              setPlaying(false);
              setT(Number(e.target.value));
            }}
            aria-label="Zeitpunkt der Animation"
            className="w-36 accent-[#b4ff39] sm:w-48"
          />
        </div>
      </div>

      <div ref={boxRef} className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#070b12]">
        <svg viewBox={`${vx} 0 ${vw} ${vh}`} className="block h-auto w-full" role="img" aria-label="Draufsicht: Windschattenzone hinter einem Rad und ein Überholvorgang">
          <defs>
            <linearGradient id="zone-fill" x1="0" x2="1">
              <stop offset="0%" stopColor="#facc15" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#facc15" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          {/* road */}
          <rect x={0} y={ROAD.top} width={W} height={ROAD.bottom - ROAD.top} fill="#0e131d" />
          <line x1={0} x2={W} y1={ROAD.top} y2={ROAD.top} stroke="rgb(255 255 255 / 0.18)" strokeWidth={2} />
          <line x1={0} x2={W} y1={ROAD.bottom} y2={ROAD.bottom} stroke="rgb(255 255 255 / 0.18)" strokeWidth={2} />
          <line
            x1={0}
            x2={W}
            y1={(ROAD.top + ROAD.bottom) / 2}
            y2={(ROAD.top + ROAD.bottom) / 2}
            stroke="rgb(255 255 255 / 0.16)"
            strokeWidth={2}
            strokeDasharray="22 18"
            strokeDashoffset={dashOffset}
          />

          {/* draft zone behind the rider ahead */}
          <rect
            x={zoneX}
            y={LANE - 22}
            width={ZONE * PX}
            height={44}
            rx={8}
            fill="url(#zone-fill)"
            stroke={status === 'penalty' ? '#f87171' : '#facc15'}
            strokeOpacity={0.75}
            strokeDasharray="6 5"
          />
          {/* 12 m bracket */}
          <line x1={zoneX} x2={A_FRONT} y1={bracketY} y2={bracketY} stroke="rgb(255 255 255 / 0.35)" />
          <line x1={zoneX} x2={zoneX} y1={bracketY - 6} y2={bracketY + 6} stroke="rgb(255 255 255 / 0.35)" />
          <line x1={A_FRONT} x2={A_FRONT} y1={bracketY - 6} y2={bracketY + 6} stroke="rgb(255 255 255 / 0.35)" />
          <text x={(zoneX + A_FRONT) / 2} y={labelY} textAnchor="middle" className="fill-ink-300" style={{ fontSize: fs }}>
            {narrow ? `Windschattenzone · ${ZONE} m` : `Windschattenzone · ${ZONE} m ab Vorderrad`}
          </text>
          {/* direction */}
          <text x={W - 14} y={labelY} textAnchor="end" className="fill-ink-400" style={{ fontSize: fs }}>
            Fahrtrichtung →
          </text>

          <Rider x={A_FRONT} y={LANE} color="#9aa7c2" scale={rs} />
          <Rider x={youX} y={f.y} color="#b4ff39" scale={rs} glow />
          <Tag x={A_FRONT - 14 * rs} y={LANE - 8 * rs - 4} text="Vorne" fs={fs} />
          <Tag x={youX - 14 * rs} y={f.y - 8 * rs - 4} text="Du" fs={fs} accent="#b4ff39" />
        </svg>
      </div>

      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
        <div
          className={cx(
            'flex items-center gap-3 rounded-2xl border px-4 py-3',
            status === 'penalty' ? 'border-[#f87171]/40 bg-[#f87171]/10' : status === 'zone' ? 'border-[#fbbf24]/35 bg-[#fbbf24]/[0.07]' : 'border-white/[0.07] bg-white/[0.03]',
          )}
          role="status"
        >
          {status === 'penalty' ? (
            <ShieldAlert size={20} className="text-[#f87171]" />
          ) : (
            <ShieldCheck size={20} className={status === 'zone' ? 'text-[#fbbf24]' : 'text-[#4ade80]'} />
          )}
          <div>
            <div className="text-[11.5px] font-semibold text-ink-400">In der Zone</div>
            <div className="font-display text-[24px] leading-none font-bold text-white tabular">
              {f.inZone || f.penalty ? Math.floor(f.secs) : 0} <span className="text-[13px] font-semibold text-ink-400">/ {LIMIT} s</span>
            </div>
          </div>
        </div>
        <p className="text-[13.5px] leading-relaxed text-ink-300">
          {mode === 'pass' ? (
            <>
              <b className="text-white">So geht’s:</b> Zum Überholen darfst du in die Zone – musst aber innerhalb der Frist vorbei sein und danach mit Abstand wieder einscheren.
              Wer überholt wurde, muss sich zurückfallen lassen.
            </>
          ) : f.penalty ? (
            <>
              <b className="text-[#f87171]">Zeitstrafe:</b> Wer hinter einem Rad in der Zone bleibt, ohne zu überholen, fährt Windschatten. Die Strafe sitzt du in der Penalty Box
              ab.
            </>
          ) : (
            <>
              <b className="text-white">Vorsicht:</b> Direkt hinter einem Rad zu fahren spart viel Kraft – genau deshalb ist es bei den meisten Altersklassenrennen verboten.
            </>
          )}
        </p>
      </div>
      <p className="hint">Beispielwerte wie bei IRONMAN: 12 m Zone, 25 s zum Überholen. Andere Veranstalter nutzen z. B. 10 m oder 20 s – verbindlich ist die Ausschreibung.</p>
    </div>
  );
}
