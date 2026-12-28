import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';

export type SutraMood =
  | 'idle'
  | 'working'
  | 'analyzing'
  | 'smug'
  | 'skeptical'
  | 'unimpressed'
  | 'amused'
  | 'blush'
  | 'stern';

export const ALL_SUTRA_MOODS: readonly SutraMood[] = [
  'idle',
  'working',
  'analyzing',
  'smug',
  'skeptical',
  'unimpressed',
  'amused',
  'blush',
  'stern',
] as const;

interface SutraAvatarProps {
  mood?: SutraMood;
  size?: number;
  className?: string;
  /** Opens a crisp floating 204px live spotlight card on hover/focus without layout clipping. */
  expandOnHover?: boolean;
  /** Optional custom caption inside the enlarged preview card. */
  hoverCaption?: string;
  /** Triggers an earlier first blink so hover-zoom spotlight feels alive immediately. */
  quickFirstBlink?: boolean;
}

const PORTRAITS: Record<SutraMood, string> = {
  idle: '/images/sutra-idle.webp',
  working: '/images/sutra-working.webp',
  analyzing: '/images/sutra-analyzing.webp',
  smug: '/images/sutra-smug.webp',
  skeptical: '/images/sutra-skeptical.webp',
  unimpressed: '/images/sutra-unimpressed.webp',
  amused: '/images/sutra-amused.webp',
  blush: '/images/sutra-blush.webp',
  stern: '/images/sutra-stern.webp',
};

const BLINK_PORTRAITS: Partial<Record<SutraMood, string>> = {
  idle: '/images/sutra-idle-blink.webp',
  smug: '/images/sutra-idle-blink.webp',
  amused: '/images/sutra-idle-blink.webp',
  blush: '/images/sutra-blush-blink.webp',
};

const AMBIENT_MOTES = [
  { x: 18, y: 74, dy: 28, r: 1.5, dur: '4.6s', begin: '0s', slot: 'A' },
  { x: 82, y: 68, dy: 24, r: 1.25, dur: '5.3s', begin: '-1.8s', slot: 'B' },
  { x: 26, y: 30, dy: 16, r: 1.1, dur: '4.2s', begin: '-0.9s', slot: 'B' },
  { x: 76, y: 34, dy: 20, r: 1.4, dur: '5.8s', begin: '-2.7s', slot: 'A' },
  { x: 52, y: 84, dy: 18, r: 1.05, dur: '4.9s', begin: '-1.2s', slot: 'A' },
] as const;

interface MoodTheme {
  ringPrimary: string;
  ringSecondary: string;
  electronA: string;
  electronB: string;
  haloA: string;
  haloB: string;
  bezel: string;
  dot: string;
  spinDur: number;
  scale: number;
}

const MOOD_THEME: Record<SutraMood, MoodTheme> = {
  idle: {
    ringPrimary: '#34d399',
    ringSecondary: '#38bdf8',
    electronA: '#6ee7b7',
    electronB: '#7dd3fc',
    haloA: 'rgba(16,185,129,0.40)',
    haloB: 'rgba(56,189,248,0.14)',
    bezel: 'rgba(52,211,153,0.68)',
    dot: '#10b981',
    spinDur: 7.4,
    scale: 1.09,
  },
  working: {
    ringPrimary: '#22d3ee',
    ringSecondary: '#34d399',
    electronA: '#a5f3fc',
    electronB: '#6ee7b7',
    haloA: 'rgba(34,211,238,0.58)',
    haloB: 'rgba(16,185,129,0.28)',
    bezel: 'rgba(34,211,238,0.90)',
    dot: '#22d3ee',
    spinDur: 2.3,
    scale: 1.12,
  },
  analyzing: {
    ringPrimary: '#38bdf8',
    ringSecondary: '#818cf8',
    electronA: '#bae6fd',
    electronB: '#a5b4fc',
    haloA: 'rgba(56,189,248,0.56)',
    haloB: 'rgba(99,102,241,0.32)',
    bezel: 'rgba(96,165,250,0.92)',
    dot: '#38bdf8',
    spinDur: 1.9,
    scale: 1.14,
  },
  smug: {
    ringPrimary: '#34d399',
    ringSecondary: '#fbbf24',
    electronA: '#6ee7b7',
    electronB: '#fde68a',
    haloA: 'rgba(16,185,129,0.48)',
    haloB: 'rgba(251,191,36,0.24)',
    bezel: 'rgba(110,231,183,0.88)',
    dot: '#10b981',
    spinDur: 6.4,
    scale: 1.11,
  },
  skeptical: {
    ringPrimary: '#f59e0b',
    ringSecondary: '#fde047',
    electronA: '#fcd34d',
    electronB: '#fef08a',
    haloA: 'rgba(245,158,11,0.48)',
    haloB: 'rgba(253,224,71,0.18)',
    bezel: 'rgba(245,158,11,0.84)',
    dot: '#f59e0b',
    spinDur: 5.8,
    scale: 1.1,
  },
  unimpressed: {
    ringPrimary: '#a78bfa',
    ringSecondary: '#94a3b8',
    electronA: '#c4b5fd',
    electronB: '#cbd5e1',
    haloA: 'rgba(139,92,246,0.36)',
    haloB: 'rgba(148,163,184,0.18)',
    bezel: 'rgba(167,139,250,0.72)',
    dot: '#a78bfa',
    spinDur: 9.4,
    scale: 1.09,
  },
  amused: {
    ringPrimary: '#34d399',
    ringSecondary: '#818cf8',
    electronA: '#6ee7b7',
    electronB: '#c4b5fd',
    haloA: 'rgba(16,185,129,0.44)',
    haloB: 'rgba(129,140,248,0.28)',
    bezel: 'rgba(52,211,153,0.80)',
    dot: '#34d399',
    spinDur: 5.6,
    scale: 1.1,
  },
  blush: {
    ringPrimary: '#fb7185',
    ringSecondary: '#34d399',
    electronA: '#fecdd3',
    electronB: '#6ee7b7',
    haloA: 'rgba(251,113,133,0.52)',
    haloB: 'rgba(52,211,153,0.22)',
    bezel: 'rgba(251,113,133,0.88)',
    dot: '#fb7185',
    spinDur: 5.0,
    scale: 1.1,
  },
  stern: {
    ringPrimary: '#fb7185',
    ringSecondary: '#f59e0b',
    electronA: '#fda4af',
    electronB: '#fcd34d',
    haloA: 'rgba(244,63,94,0.48)',
    haloB: 'rgba(245,158,11,0.20)',
    bezel: 'rgba(251,113,133,0.85)',
    dot: '#f43f5e',
    spinDur: 5.2,
    scale: 1.1,
  },
};

export const SUTRA_MOOD_META: Record<
  SutraMood,
  { label: string; caption: string; pillClass: string; dotClass: string }
> = {
  idle: {
    label: 'Standby',
    caption: 'Standing by — try asking something worthy.',
    pillClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  working: {
    label: 'Computing…',
    caption: 'Solving real SCF integrals right now.',
    pillClass: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
    dotClass: 'bg-cyan-400 animate-pulse',
  },
  analyzing: {
    label: 'Analyzing…',
    caption: 'Crunching benchmark / ECP matrices.',
    pillClass: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    dotClass: 'bg-sky-400 animate-pulse',
  },
  smug: {
    label: 'Verified ✓',
    caption: 'Converged clean. Did you doubt me?',
    pillClass: 'border-emerald-500/35 bg-emerald-500/14 text-emerald-700 dark:text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  skeptical: {
    label: 'Caution',
    caption: 'Fallback / warning active — check the notes.',
    pillClass: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
    dotClass: 'bg-amber-400',
  },
  unimpressed: {
    label: 'Refused',
    caption: "Unsupported method. I don't fake math.",
    pillClass: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    dotClass: 'bg-violet-400',
  },
  amused: {
    label: 'Amused',
    caption: 'Wait — that was actually entertaining.',
    pillClass: 'border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-200',
    dotClass: 'bg-teal-400',
  },
  blush: {
    label: 'Flustered',
    caption: "Don't read into it. Focus on the chemistry.",
    pillClass: 'border-rose-400/40 bg-rose-400/14 text-rose-700 dark:text-rose-200',
    dotClass: 'bg-rose-400 animate-pulse',
  },
  stern: {
    label: 'Error / Fail',
    caption: 'Something failed — check the error log.',
    pillClass: 'border-rose-500/40 bg-rose-500/14 text-rose-700 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
};

const BLUSH_USER_RE =
  /\b(like you|love you|you(?:'re| are) (?:so |really |kinda |kind of )?(?:cute|pretty|cool|gorgeous|hot|amazing|nice|kind|sweet|adorable|the best|soft)|blush(?:ing)?|ka[nṇ]a (?:likes|loves|adores|misses) you|do you (?:like|love|miss) ka[nṇ]a|secretly (?:care|like|sweet|love)|so fond of|shy|tsundere|compliment)\b/i;
const BLUSH_BOT_RE =
  /\b(don'?t read into|not.*blush|stop (?:looking|staring|saying that|it)|only because|she'?s? exhausting.{0,40}fine|secretly.{0,20}care|flatter(?:ing|y)|who said i (?:like|care)|don'?t get the wrong idea)\b/i;
const REFUSAL_USER_RE =
  /\b(ccsd(?:\(t\))?|mp2|mp3|mp4|geometry opt(?:imization)?|solvation|pcm|cosmo)\b/i;
const REFUSAL_BOT_RE =
  /\b(isn'?t supported|not supported|unsupported|cannot run|can'?t run|won'?t run|doesn'?t support|does not support|fail-closed|exceeds? (?:the )?25[- ]atom|>\s*25 atoms|no geometry optimization|no solvation)\b/i;
const SISTER_OR_BANTER_RE =
  /\b(who is ka[nṇ]a|who's ka[nṇ]a|tell me about ka[nṇ]a|via ka[nṇ]a|thank(?:s| you)|hi+|hlo|hey+|hiya|hello|yo|sup|how are you|good (?:morning|evening|night)|lol|haha|nice|cool|good job)\b/i;

export type TransientSutraMood = 'smug' | 'unimpressed' | 'amused' | 'blush';

/**
 * Classifies a completed Sūtra turn into an expressive reaction mood
 * (or null to let live validation/status drive idle, skeptical, or stern).
 * `calcRanThisTurn` prevents a stale earlier calculation from turning ordinary
 * chat replies into "smug", and prevents refusal keywords inside valid calc
 * prose from overriding a real pass/warn/fail verdict.
 */
export function classifySutraTurnMood(
  lastUserText: string,
  lastBotText: string,
  valStatus?: 'pass' | 'warn' | 'fail',
  calcRanThisTurn = false
): { mood: TransientSutraMood; durationMs: number } | null {
  const user = String(lastUserText || '');
  const bot = String(lastBotText || '');

  // Playful sisterly/compliment blush (rare Easter-egg reaction).
  if (BLUSH_USER_RE.test(user) || BLUSH_BOT_RE.test(bot)) {
    return { mood: 'blush', durationMs: 45_000 };
  }

  // If a real calculation/benchmark just executed this turn, let its true physics verdict lead!
  if (calcRanThisTurn) {
    if (valStatus === 'pass') {
      return { mood: 'smug', durationMs: 45_000 };
    }
    return null;
  }

  // Fail-closed refusals -> dry side-eye unimpressed.
  if (REFUSAL_BOT_RE.test(bot) || (REFUSAL_USER_RE.test(user) && /\b(no|not|won'?t|can'?t|cannot|refuse|drop)\b/i.test(bot))) {
    return { mood: 'unimpressed', durationMs: 45_000 };
  }

  // Kaṇa handoffs, greetings, or sister banter -> rare softened amused warmth.
  if (SISTER_OR_BANTER_RE.test(user)) {
    return { mood: 'amused', durationMs: 45_000 };
  }

  return null;
}

function ellipseKeyframes(rx: number, ry: number, steps = 24, dir: 1 | -1 = 1) {
  const cx: number[] = [];
  const cy: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (dir * i * 2 * Math.PI) / steps;
    cx.push(Number((50 + rx * Math.cos(theta)).toFixed(2)));
    cy.push(Number((50 + ry * Math.sin(theta)).toFixed(2)));
  }
  return { cx, cy };
}

const ORBIT_A_KF = ellipseKeyframes(46, 16.5, 24, 1);
const ORBIT_B_KF = ellipseKeyframes(44, 15, 24, -1);
const ORBIT_A_CX_VALUES = ORBIT_A_KF.cx.join(';');
const ORBIT_A_CY_VALUES = ORBIT_A_KF.cy.join(';');
const ORBIT_B_CX_VALUES = ORBIT_B_KF.cx.join(';');
const ORBIT_B_CY_VALUES = ORBIT_B_KF.cy.join(';');

/**
 * Sūtra — high-detail 9-mood cross-fading WebP portrait wrapped in live
 * split-depth back/front Motion SVG orbital rings, glass sheen, dual reticles,
 * and state-reactive aura.
 */
export const SutraAvatar: React.FC<SutraAvatarProps> = ({
  mood = 'idle',
  size = 44,
  className = '',
  expandOnHover = false,
  hoverCaption,
  quickFirstBlink = false,
}) => {
  const theme = MOOD_THEME[mood];
  const meta = SUTRA_MOOD_META[mood];
  const isMini = size <= 24;
  const isLarge = size >= 60;
  const isSpotlight = size >= 160;
  const isBusy = mood === 'working' || mood === 'analyzing';
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const prefersReduced = useReducedMotion();
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; side: 'left' | 'right' }>({
    top: 64,
    left: 16,
    side: 'left',
  });

  // Live2D-style spring-damped 3D parallax tilt following the user's cursor gently.
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const rawShiftX = useMotionValue(0);
  const rawShiftY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, { stiffness: 170, damping: 20, mass: 0.65 });
  const tiltY = useSpring(rawTiltY, { stiffness: 170, damping: 20, mass: 0.65 });
  const shiftX = useSpring(rawShiftX, { stiffness: 170, damping: 22, mass: 0.65 });
  const shiftY = useSpring(rawShiftY, { stiffness: 170, damping: 22, mass: 0.65 });

  useEffect(() => {
    if (!isLarge || prefersReduced || typeof window === 'undefined') {
      rawTiltX.set(0);
      rawTiltY.set(0);
      rawShiftX.set(0);
      rawShiftY.set(0);
      return;
    }
    const onMove = (e: PointerEvent) => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 340));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 300));
      rawTiltY.set(dx * (isSpotlight ? 11 : 8.5));
      rawTiltX.set(-dy * (isSpotlight ? 9 : 7));
      rawShiftX.set(dx * (isSpotlight ? 3.2 : 2.2));
      rawShiftY.set(dy * (isSpotlight ? 2.5 : 1.8));
    };
    const onLeave = () => {
      rawTiltX.set(0);
      rawTiltY.set(0);
      rawShiftX.set(0);
      rawShiftY.set(0);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [isLarge, isSpotlight, prefersReduced, rawTiltX, rawTiltY, rawShiftX, rawShiftY]);

  // Natural randomized Live2D blinking cadence (quick first blink inside hover spotlight!).
  const blinkSrc = BLINK_PORTRAITS[mood] ?? null;
  useEffect(() => {
    if (isMini || prefersReduced || !blinkSrc) {
      setIsBlinking(false);
      return;
    }
    let alive = true;
    const timers: number[] = [];
    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        if (alive) fn();
      }, delayMs);
      timers.push(id);
    };

    const runBlinkCycle = (first = false) => {
      const nextWait =
        first && quickFirstBlink
          ? 650 + Math.random() * 350
          : mood === 'blush'
            ? 2400 + Math.random() * 2000
            : 3000 + Math.random() * 2400;
      schedule(nextWait, () => {
        setIsBlinking(true);
        schedule(132, () => {
          setIsBlinking(false);
          if (Math.random() < (quickFirstBlink ? 0.3 : 0.22)) {
            // Subtle natural double-blink
            schedule(135, () => {
              setIsBlinking(true);
              schedule(122, () => {
                setIsBlinking(false);
                runBlinkCycle(false);
              });
            });
          } else {
            runBlinkCycle(false);
          }
        });
      });
    };

    runBlinkCycle(true);
    return () => {
      alive = false;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [blinkSrc, isMini, mood, prefersReduced, quickFirstBlink]);

  const computePopoverPos = () => {
    const el = anchorRef.current;
    if (!el || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    const sidebarEl = el.closest('#agent-network');
    const sidebarLeft = sidebarEl ? sidebarEl.getBoundingClientRect().left : r.left;
    const cardW = 248;
    const cardH = 296;
    const gap = 14;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Anchor cleanly left of #agent-network when inside Sūtra's sidebar so it never overlaps chat text.
    const anchorLeft = sidebarEl ? Math.min(r.left, sidebarLeft) : r.left;
    const fitsLeft = anchorLeft - gap - cardW >= 12;
    const side: 'left' | 'right' = fitsLeft || r.right + gap + cardW > vw - 12 ? 'left' : 'right';
    const rawLeft = side === 'left' ? anchorLeft - gap - cardW : r.right + gap;
    const left = Math.max(12, Math.min(vw - cardW - 12, rawLeft));
    const rawTop = r.top + r.height / 2 - cardH * 0.42;
    const top = Math.max(52, Math.min(vh - cardH - 12, rawTop));
    setPopoverPos({ top, left, side });
  };

  const openPreview = () => {
    if (!expandOnHover) return;
    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    openTimerRef.current = window.setTimeout(() => {
      computePopoverPos();
      setExpanded(true);
      openTimerRef.current = null;
    }, 65);
  };

  const closePreview = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setExpanded(false);
  };

  useEffect(() => {
    if (!expanded) return;
    const handleDismiss = () => setExpanded(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('resize', handleDismiss);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', handleDismiss);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, [expanded]);

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    };
  }, []);

  // Inner circular portrait occupies ~74% of outer SVG box so 3D rings sweep freely around her.
  const corePct = isMini ? 92 : 74;
  const coreOffsetPct = (100 - corePct) / 2;
  const electronAR = isLarge ? 3.2 : 3.8;
  const electronBR = isLarge ? 2.6 : 3.2;

  const renderOrbitingElectrons = () => {
    const durA = `${theme.spinDur}s`;
    const durB = `${(theme.spinDur * 1.35).toFixed(2)}s`;
    return (
      <>
        <g transform="rotate(-24 50 50)">
          <circle cx={ORBIT_A_KF.cx[0]} cy={ORBIT_A_KF.cy[0]} r={electronAR * 1.95} fill={theme.electronA} fillOpacity="0.24">
            <animate attributeName="cx" values={ORBIT_A_CX_VALUES} dur={durA} repeatCount="indefinite" />
            <animate attributeName="cy" values={ORBIT_A_CY_VALUES} dur={durA} repeatCount="indefinite" />
          </circle>
          <circle
            cx={ORBIT_A_KF.cx[0]}
            cy={ORBIT_A_KF.cy[0]}
            r={electronAR}
            fill={theme.electronA}
            style={{ filter: `drop-shadow(0 0 4px ${theme.electronA})` }}
          >
            <animate attributeName="cx" values={ORBIT_A_CX_VALUES} dur={durA} repeatCount="indefinite" />
            <animate attributeName="cy" values={ORBIT_A_CY_VALUES} dur={durA} repeatCount="indefinite" />
          </circle>
        </g>
        <g transform="rotate(28 50 50)">
          <circle cx={ORBIT_B_KF.cx[0]} cy={ORBIT_B_KF.cy[0]} r={electronBR * 1.95} fill={theme.electronB} fillOpacity="0.22">
            <animate attributeName="cx" values={ORBIT_B_CX_VALUES} dur={durB} repeatCount="indefinite" />
            <animate attributeName="cy" values={ORBIT_B_CY_VALUES} dur={durB} repeatCount="indefinite" />
          </circle>
          <circle
            cx={ORBIT_B_KF.cx[0]}
            cy={ORBIT_B_KF.cy[0]}
            r={electronBR}
            fill={theme.electronB}
            style={{ filter: `drop-shadow(0 0 4px ${theme.electronB})` }}
          >
            <animate attributeName="cx" values={ORBIT_B_CX_VALUES} dur={durB} repeatCount="indefinite" />
            <animate attributeName="cy" values={ORBIT_B_CY_VALUES} dur={durB} repeatCount="indefinite" />
          </circle>
        </g>
      </>
    );
  };

  const floatAnimate =
    isLarge && !prefersReduced
      ? mood === 'unimpressed'
        ? { y: 0, x: 0 }
        : mood === 'blush'
          ? { y: isSpotlight ? [-2, 2, -2] : [-1, 1, -1], x: isSpotlight ? [-1.2, 1.2, -1.2] : [-0.8, 0.8, -0.8] }
          : isBusy
            ? { y: isSpotlight ? [-2.6, 2.6, -2.6] : [-1.5, 1.5, -1.5], x: 0 }
            : { y: isSpotlight ? [-3.2, 3.2, -3.2] : [-2, 2, -2], x: 0 }
      : undefined;

  return (
    <>
    <motion.div
      ref={anchorRef}
      role="img"
      data-blinking={isBlinking && blinkSrc ? 'true' : 'false'}
      tabIndex={expandOnHover ? 0 : undefined}
      aria-label={`Sūtra (${mood})${expandOnHover ? ' — hover to enlarge' : ''}`}
      onMouseEnter={expandOnHover ? openPreview : undefined}
      onMouseLeave={expandOnHover ? closePreview : undefined}
      onFocus={expandOnHover ? openPreview : undefined}
      onBlur={expandOnHover ? closePreview : undefined}
      onClick={
        expandOnHover
          ? () => {
              computePopoverPos();
              setExpanded((v) => !v);
            }
          : undefined
      }
      style={{
        width: size,
        height: size,
        perspective: isLarge ? 640 : undefined,
        rotateX: isLarge ? tiltX : undefined,
        rotateY: isLarge ? tiltY : undefined,
        transformStyle: isLarge ? 'preserve-3d' : undefined,
      }}
      className={`relative shrink-0 select-none overflow-visible ${
        expandOnHover ? 'cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 rounded-full transition-transform duration-200 hover:scale-110' : ''
      } ${className}`}
      animate={floatAnimate}
      transition={
        isLarge
          ? { duration: isBusy ? 2.2 : mood === 'blush' ? 2.8 : 4.2, repeat: Infinity, ease: 'easeInOut' }
          : undefined
      }
    >
      {/* Layer 1: State-reactive ambient halo */}
      {!isMini && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle, ${theme.haloA} 0%, ${theme.haloB} 46%, transparent 72%)`,
          }}
          className={`pointer-events-none absolute -inset-[18%] rounded-full blur-md transition-all duration-500 ${
            isBusy || mood === 'blush' ? 'opacity-100 scale-105' : 'opacity-80'
          }`}
        />
      )}

      {/* Layer 2: Back orbital arcs + upper-arc electrons (sit BEHIND the portrait so face stays unobstructed) */}
      {!isMini && (
        <svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          <defs>
            <clipPath id={`sutra-back-${uid}`}>
              <rect x="-24" y="-24" width="148" height="74" />
            </clipPath>
          </defs>
          <g clipPath={`url(#sutra-back-${uid})`}>
            <g transform="rotate(-24 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="46"
                ry="16.5"
                stroke={theme.ringPrimary}
                strokeOpacity={isBusy ? '0.82' : '0.48'}
                strokeWidth="1.5"
              />
            </g>
            <g transform="rotate(28 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="44"
                ry="15"
                stroke={theme.ringSecondary}
                strokeOpacity={mood === 'analyzing' ? '0.58' : '0.38'}
                strokeWidth="1.2"
              />
            </g>
            {renderOrbitingElectrons()}
          </g>
        </svg>
      )}

      {/* Layer 3: Precision dashed calibration ring(s) when medium/large */}
      {isLarge && (
        <motion.svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[6%] w-[112%] h-[112%]"
          animate={{ rotate: isBusy ? 360 : 90 }}
          transition={
            isBusy
              ? { duration: mood === 'analyzing' ? 7 : 10, repeat: Infinity, ease: 'linear' }
              : { duration: 1.2, ease: 'easeOut' }
          }
        >
          <circle
            cx="50"
            cy="50"
            r="46"
            stroke={theme.ringPrimary}
            strokeOpacity={isBusy ? '0.68' : '0.28'}
            strokeWidth="0.9"
            strokeDasharray={mood === 'analyzing' ? '3 4 10 4' : '4 6'}
          />
        </motion.svg>
      )}
      {isLarge && mood === 'analyzing' && (
        <motion.svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[11%] w-[122%] h-[122%]"
          animate={{ rotate: -360 }}
          transition={{ duration: 11, repeat: Infinity, ease: 'linear' }}
        >
          <circle
            cx="50"
            cy="50"
            r="48"
            stroke={theme.ringSecondary}
            strokeOpacity="0.45"
            strokeWidth="0.7"
            strokeDasharray="2 8"
          />
        </motion.svg>
      )}

      {/* Layer 1b: Delicate drifting mood-matched ambient motes (native SVG animate, zero console warnings) */}
      {isLarge && !prefersReduced && (
        <svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] overflow-visible"
        >
          {AMBIENT_MOTES.map((mote, i) => (
            <circle
              key={i}
              cx={mote.x}
              cy={mote.y}
              r={isSpotlight ? mote.r * 1.4 : mote.r}
              fill={mote.slot === 'A' ? theme.electronA : theme.electronB}
              opacity="0"
            >
              <animate
                attributeName="cy"
                values={`${mote.y};${mote.y - mote.dy}`}
                dur={mote.dur}
                begin={mote.begin}
                repeatCount="indefinite"
              />
              <animate
                attributeName="opacity"
                values={isSpotlight ? '0;0.92;0.45;0' : '0;0.75;0.35;0'}
                dur={mote.dur}
                begin={mote.begin}
                repeatCount="indefinite"
              />
            </circle>
          ))}
        </svg>
      )}

      {/* Layer 4: Circular dark-glass portrait frame with Live2D breathing, parallax, blink & cross-fade */}
      <div
        style={{
          top: `${coreOffsetPct}%`,
          left: `${coreOffsetPct}%`,
          width: `${corePct}%`,
          height: `${corePct}%`,
          boxShadow: `0 0 0 1.4px ${theme.bezel}, 0 8px 24px -8px rgba(0,0,0,0.75)`,
        }}
        className="absolute rounded-full overflow-hidden bg-[#060d12] transition-shadow duration-500"
      >
        <motion.div
          className="relative w-full h-full"
          style={{
            x: isLarge ? shiftX : 0,
            y: isLarge ? shiftY : 0,
          }}
        >
        <motion.div
          className="relative w-full h-full"
          style={{ transformOrigin: '50% 92%' }}
          animate={
            !isMini && !prefersReduced
              ? {
                  scaleY: isSpotlight
                    ? [1, 1.022, 1]
                    : isBusy
                      ? [1, 1.018, 1]
                      : [1, 1.013, 1],
                  y: isSpotlight
                    ? [0, -1.8, 0]
                    : isBusy
                      ? [0, -1.2, 0]
                      : [0, -0.8, 0],
                }
              : undefined
          }
          transition={
            !isMini && !prefersReduced
              ? {
                  duration: isSpotlight ? 3.2 : isBusy ? 2.4 : 3.9,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : undefined
          }
        >
          {ALL_SUTRA_MOODS.map((m) => {
            const isActive = mood === m;
            return (
              <img
                key={m}
                src={PORTRAITS[m]}
                alt=""
                aria-hidden="true"
                decoding="async"
                loading="eager"
                style={{
                  opacity: isActive ? 1 : 0,
                  zIndex: isActive ? 1 : 0,
                  transform: isActive ? `scale(${theme.scale})` : 'scale(1.09)',
                  imageRendering: 'pixelated',
                }}
                className="absolute inset-0 w-full h-full object-cover object-[50%_20%] transition-opacity duration-250 ease-out"
              />
            );
          })}

          {/* Pixel-aligned Live2D blink overlay frames */}
          {!isMini && (
            <>
              <img
                src="/images/sutra-idle-blink.webp"
                alt=""
                aria-hidden="true"
                decoding="async"
                loading="eager"
                style={{
                  opacity: isBlinking && (mood === 'idle' || mood === 'smug' || mood === 'amused') ? 1 : 0,
                  zIndex: 2,
                  transform: `scale(${theme.scale})`,
                  imageRendering: 'pixelated',
                }}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover object-[50%_20%] transition-opacity duration-75"
              />
              <img
                src="/images/sutra-blush-blink.webp"
                alt=""
                aria-hidden="true"
                decoding="async"
                loading="eager"
                style={{
                  opacity: isBlinking && mood === 'blush' ? 1 : 0,
                  zIndex: 2,
                  transform: `scale(${theme.scale})`,
                  imageRendering: 'pixelated',
                }}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover object-[50%_20%] transition-opacity duration-75"
              />
            </>
          )}
        </motion.div>
        </motion.div>

        {/* Living speaking/thinking inner glow pulse while active */}
        {isBusy && !isMini && !prefersReduced && (
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.15, 0.42, 0.15] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              boxShadow: `inset 0 0 18px ${theme.ringPrimary}`,
            }}
            className="pointer-events-none absolute inset-0 rounded-full"
          />
        )}

        {/* Subtle glossy upper-rim reflection */}
        <div
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 38%)',
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Soft rose-tint shimmer during rare shy blush */}
        {mood === 'blush' && !isMini && (
          <div
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(circle at 50% 62%, rgba(251,113,133,0.18) 0%, transparent 64%)',
            }}
            className="pointer-events-none absolute inset-0"
          />
        )}

        {/* Diagonal holographic scan sheen sweeping across while computing, analyzing, or spotlight zoomed */}
        {(isBusy || isSpotlight) && !isMini && !prefersReduced && (
          <motion.div
            aria-hidden="true"
            initial={{ x: '-140%' }}
            animate={{ x: '220%' }}
            transition={{
              duration: mood === 'analyzing' ? 1.35 : isBusy ? 1.7 : 2.1,
              repeat: Infinity,
              ease: 'easeInOut',
              repeatDelay: mood === 'analyzing' ? 0.25 : isBusy ? 0.4 : 2.6,
            }}
            style={{
              background:
                mood === 'analyzing'
                  ? 'linear-gradient(105deg, transparent 20%, rgba(165,180,252,0.36) 50%, transparent 80%)'
                  : isBusy
                    ? 'linear-gradient(105deg, transparent 20%, rgba(165,243,252,0.34) 50%, transparent 80%)'
                    : 'linear-gradient(105deg, transparent 22%, rgba(255,255,255,0.22) 50%, transparent 78%)',
            }}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />
        )}
      </div>

      {/* Layer 5: Front orbital arcs + lower-arc electrons sweeping IN FRONT of collar/shoulders */}
      {!isMini && (
        <svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          <defs>
            <clipPath id={`sutra-front-${uid}`}>
              <rect x="-24" y="50" width="148" height="74" />
            </clipPath>
          </defs>
          <g clipPath={`url(#sutra-front-${uid})`}>
            <g transform="rotate(-24 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="46"
                ry="16.5"
                stroke={theme.ringPrimary}
                strokeOpacity={isBusy ? '0.94' : '0.7'}
                strokeWidth="1.7"
              />
            </g>
            <g transform="rotate(28 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="44"
                ry="15"
                stroke={theme.ringSecondary}
                strokeOpacity={mood === 'analyzing' ? '0.76' : '0.62'}
                strokeWidth="1.35"
              />
            </g>
            {renderOrbitingElectrons()}
          </g>
        </svg>
      )}

      {/* Subtle corner status pip on medium/large sizes */}
      {isLarge && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: theme.dot, boxShadow: `0 0 10px ${theme.dot}` }}
          className={`absolute bottom-[10%] right-[12%] rounded-full border-2 border-white dark:border-[#0b1220] transition-colors duration-300 ${
            size >= 100 ? 'w-3 h-3' : 'w-2.5 h-2.5'
          } ${isBusy || mood === 'blush' ? 'animate-pulse' : ''}`}
        />
      )}
    </motion.div>

    {expandOnHover &&
      typeof document !== 'undefined' &&
      createPortal(
        <AnimatePresence>
          {expanded && (
            <motion.div
              key="sutra-hover-spotlight"
              data-testid="sutra-hover-enlarged"
              initial={{ opacity: 0, scale: 0.78, x: popoverPos.side === 'left' ? 12 : -12 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.9, x: popoverPos.side === 'left' ? 8 : -8, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              style={{
                top: popoverPos.top,
                left: popoverPos.left,
                width: 248,
                boxShadow: `0 24px 64px -18px rgba(0,0,0,0.65), 0 0 0 1px ${theme.bezel}`,
              }}
              className="pointer-events-none fixed z-[120] rounded-3xl bg-white/95 dark:bg-[#09111f]/95 backdrop-blur-xl px-4 pt-5 pb-4 flex flex-col items-center text-center gap-2.5"
            >
              <SutraAvatar mood={mood} size={204} expandOnHover={false} quickFirstBlink />
              <div className="space-y-1 w-full">
                <div className="flex items-center justify-center gap-2">
                  <span className="text-[13px] font-display font-bold tracking-wide text-[#0f172a] dark:text-white">
                    Sūtra · सूत्र
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-mono font-medium leading-none ${meta.pillClass}`}
                  >
                    <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.label}
                  </span>
                </div>
                <p className="text-[10.5px] font-sans text-[#475569] dark:text-slate-300 leading-snug">
                  {hoverCaption || meta.caption}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};
