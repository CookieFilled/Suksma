import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import { KanaMascot, type KanaMood } from './KanaMascot';

export const TOUR_STORAGE_KEY = 'suksma_workbench_tour_v1';
const TOUR_VERSION = 1;

export type TourStepId = 'intro' | 'systems' | 'viewport' | 'analysis' | 'sutra' | 'kana' | 'export';

interface TourStepDef {
  id: TourStepId;
  selector: string;
  title: string;
  body: string;
  mood: KanaMood;
  preferredSide: 'center' | 'right' | 'left' | 'top' | 'bottom-left';
  actionLabel?: string;
  nextLabel?: string;
}

const TOUR_STEPS: TourStepDef[] = [
  {
    id: 'intro',
    selector: '',
    title: "Hello! I'm Kaṇa (कण)",
    body: "Kaṇa means 'tiny particle' or 'atom' in Sanskrit — so lovely to meet you! Sūkṣma can look a little intense at first, so let me walk you around my favorite corners of the lab.",
    mood: 'invite',
    preferredSide: 'center',
    nextLabel: 'Show me around!',
  },
  {
    id: 'systems',
    selector: '[data-tour="systems"]',
    title: 'Pick your molecule first!',
    body: 'Start with a preset, browse all 118 elements, pull PubChem 3D coords, or paste custom XYZ (up to 25 atoms) — go ahead and click around!',
    mood: 'look-left',
    preferredSide: 'right',
  },
  {
    id: 'viewport',
    selector: '[data-tour="viewport"]',
    title: 'Spin the 3D magic',
    body: 'Give it a drag! Toggle Ball & Stick, Space-Fill, or live HOMO/LUMO lobes — or flip to SVG for razor-sharp PDF diagrams.',
    mood: 'curious',
    preferredSide: 'left',
    actionLabel: 'Preview HOMO',
  },
  {
    id: 'analysis',
    selector: '[data-tour="analysis"]',
    title: 'Zero fake math down here',
    body: 'Every plot is real SCF physics: check convergence, frontier gaps, DOS, Mulliken charges, and qc-iodata Molden round-trip proofs.',
    mood: 'look-down',
    preferredSide: 'top',
  },
  {
    id: 'sutra',
    selector: '[data-tour="sutra"]',
    title: 'Say hi to Sūtra (सूत्र)!',
    body: "Sūtra means 'thread' or 'formula' in Sanskrit. I like her very much, even though she can be really mean sometimes! Ask in plain English — she runs PySCF, builds benchmarks, and grabs PDFs. Just… maybe skip saying 'hlo'.",
    mood: 'excited',
    preferredSide: 'left',
  },
  {
    id: 'kana',
    selector: '[data-tour="kana-button"]',
    title: 'Talk to me anytime!',
    body: "I live right here in the left bar! I have zero calculation tools so I'll never guess a number — ask me to explain concepts simply, or I'll automatically pass real math straight to Sūtra.",
    mood: 'happy',
    preferredSide: 'right',
  },
  {
    id: 'export',
    selector: '[data-tour="export"]',
    title: 'All yours — go wild!',
    body: "Grab publication Matplotlib PDFs right here, and tap BYOK in Sūtra's header anytime to bring your own API key or local PySCF engine.",
    mood: 'happy',
    preferredSide: 'bottom-left',
  },
];

export interface StoredTourState {
  status: 'done' | 'skipped';
  version: number;
  updatedAt: string;
}

export function loadTourStatus(): StoredTourState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTourState>;
    if (parsed?.version !== TOUR_VERSION) return null;
    if (parsed.status !== 'done' && parsed.status !== 'skipped') return null;
    return {
      status: parsed.status,
      version: TOUR_VERSION,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveTourStatus(status: 'done' | 'skipped'): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: StoredTourState = {
      status,
      version: TOUR_VERSION,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore storage restrictions */
  }
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface WorkbenchTourProps {
  active: boolean;
  replayTick: number;
  hasHomo?: boolean;
  onPrepareStep: (step: TourStepId) => void;
  onPreviewHomo: () => void;
  onActiveChange?: (visible: boolean) => void;
}

export const WorkbenchTour: React.FC<WorkbenchTourProps> = ({
  active,
  replayTick,
  hasHomo = false,
  onPrepareStep,
  onPreviewHomo,
  onActiveChange,
}) => {
  const [phase, setPhase] = useState<'idle' | 'invite' | 'running'>('idle');
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    onActiveChange?.(active && phase !== 'idle');
  }, [active, phase, onActiveChange]);

  // Offer the gentle invite toast once per browser on first /workbench visit (skip on deep permalinks).
  useEffect(() => {
    if (!active) {
      setPhase('idle');
      return;
    }
    if (loadTourStatus()) return;
    if (typeof window !== 'undefined' && window.location.search.includes('m=')) return;
    const timer = window.setTimeout(() => {
      setPhase((cur) => (cur === 'idle' ? 'invite' : cur));
    }, 550);
    return () => window.clearTimeout(timer);
  }, [active]);

  // Allow manual replay anytime from the top header button.
  useEffect(() => {
    if (!active || replayTick === 0) return;
    setStepIdx(0);
    setPhase('running');
    onPrepareStep(TOUR_STEPS[0].id);
  }, [active, replayTick, onPrepareStep]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined') return;
    const mobile = window.innerWidth < 768;
    setIsMobile(mobile);
    if (phase !== 'running') return;
    const step = TOUR_STEPS[stepIdx];
    if (!step.selector) {
      setRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(step.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) {
      setRect(null);
      return;
    }
    const pad = 6;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  }, [phase, stepIdx]);

  useEffect(() => {
    if (phase !== 'running') return;
    onPrepareStep(TOUR_STEPS[stepIdx].id);
    const raf = window.requestAnimationFrame(() => measureTarget());
    const settle = window.setTimeout(() => measureTarget(), 140);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [phase, stepIdx, measureTarget, onPrepareStep]);

  const finish = useCallback((status: 'done' | 'skipped') => {
    saveTourStatus(status);
    setPhase('idle');
  }, []);

  const startTour = () => {
    setStepIdx(0);
    setPhase('running');
    onPrepareStep(TOUR_STEPS[0].id);
  };

  const goNext = useCallback(() => {
    if (stepIdx >= TOUR_STEPS.length - 1) {
      finish('done');
    } else {
      setStepIdx((i) => i + 1);
    }
  }, [stepIdx, finish]);

  const goPrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  // Keyboard navigation while tour is open (never hijack typing inside live inputs/chat!)
  useEffect(() => {
    if (phase !== 'running') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish('skipped');
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, finish, goNext, goPrev]);

  const step = TOUR_STEPS[stepIdx];
  const progressPct = ((stepIdx + 1) / TOUR_STEPS.length) * 100;

  // Smart tooltip card placement clamped safely inside the viewport (flex-centered wrapper for intro).
  const isIntro = step.preferredSide === 'center';
  const cardStyle: React.CSSProperties = (() => {
    if (isIntro) {
      return {
        width: 'min(404px, 100%)',
      };
    }
    if (isMobile || !rect || typeof window === 'undefined') {
      return {
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'min(360px, calc(100vw - 24px))',
      };
    }
    const cardW = 356;
    const cardH = 248;
    const gap = 22;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let top = rect.top;
    let left = rect.left;

    if (step.preferredSide === 'right') {
      left = rect.left + rect.width + gap + 12;
      top = Math.min(rect.top + 48, vh - cardH - 16);
    } else if (step.preferredSide === 'left') {
      left = rect.left - cardW - gap;
      top = Math.min(Math.max(66, rect.top + 56), vh - cardH - 16);
    } else if (step.preferredSide === 'top') {
      left = rect.left + Math.max(0, (rect.width - cardW) / 2);
      top = rect.top - cardH - gap;
    } else {
      left = rect.left + rect.width - cardW;
      top = Math.max(106, rect.top + rect.height + gap + 24);
    }

    left = Math.max(44, Math.min(vw - cardW - 16, left));
    top = Math.max(62, Math.min(vh - cardH - 16, top));
    return { top, left, width: cardW };
  })();

  if (!active || phase === 'idle') return null;

  return (
    <AnimatePresence>
      {phase === 'invite' && (
        <motion.div
          key="kana-invite-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-[#050811]/72 backdrop-grayscale backdrop-brightness-75 backdrop-blur-[2.5px]"
        >
          <motion.div
            key="kana-invite-modal"
            data-testid="kana-tour-invite"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kana-tour-invite-title"
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="relative w-[min(460px,calc(100vw-32px))] rounded-3xl border border-black/[0.12] dark:border-white/[0.16] bg-white/95 dark:bg-[#0d1424]/96 backdrop-blur-xl shadow-[0_32px_90px_-18px_rgba(37,99,235,0.55)] p-7 sm:p-8 flex flex-col items-center text-center gap-4"
          >
            <div className="relative flex items-center justify-center -mt-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full bg-violet-500/25 blur-2xl scale-110"
              />
              <KanaMascot
                mood="invite"
                size={128}
                className="relative drop-shadow-[0_14px_30px_rgba(139,92,246,0.5)]"
              />
            </div>

            <div className="space-y-2 max-w-[360px]">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.12em] bg-blue-500/12 text-blue-700 dark:bg-sky-400/15 dark:text-sky-300 border border-blue-500/20 dark:border-sky-400/25">
                First visit · Lab guide
              </span>
              <h2
                id="kana-tour-invite-title"
                className="text-2xl font-display font-bold text-[#0f172a] dark:text-white tracking-tight"
              >
                Hiya, I&apos;m Kaṇa!
              </h2>
              <p className="text-[13px] font-mono text-[#475569] dark:text-slate-300 leading-relaxed">
                I&apos;m your lab guide — wanna take a quick tour? I&apos;ll walk you through the 3D viewport, live PySCF calculations, and Sūtra.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 w-full pt-1">
              <button
                type="button"
                onClick={startTour}
                className="qb-interactive rainbow-cta-btn px-6 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                Take tour
              </button>
              <button
                type="button"
                onClick={() => finish('skipped')}
                className="px-5 py-2.5 rounded-lg border border-black/[0.14] dark:border-white/[0.16] text-sm font-mono text-[#475569] dark:text-slate-300 hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer whitespace-nowrap transition-colors"
              >
                Maybe later
              </button>
            </div>

            <p className="text-[11px] font-mono text-[#64748b] dark:text-slate-400">
              You can replay anytime from the Tour button in the header.
            </p>
          </motion.div>
        </motion.div>
      )}

      {phase === 'running' && (
        <div
          key="kana-tour-overlay"
          data-testid="kana-tour-spotlight"
          role="dialog"
          aria-label={`Workbench tour step ${stepIdx + 1} of ${TOUR_STEPS.length}: ${step.title}`}
          className="pointer-events-none fixed inset-0 z-[100]"
        >
          {/* Dim backdrop on mobile or when target rect is unavailable */}
          {(!rect || isMobile) && (
            <div
              aria-hidden="true"
              className="pointer-events-auto fixed inset-0 bg-[#04070f]/70 backdrop-blur-[2px]"
            />
          )}

          {/* 4-panel cutout scrim leaves the spotlighted panel 100% live & interactive (click/drag/type!) */}
          {rect && !isMobile && (
            <>
              <div
                aria-hidden="true"
                data-testid="kana-scrim-top"
                className="pointer-events-auto fixed left-0 right-0 top-0 bg-[#04070f]/72"
                style={{ height: Math.max(0, rect.top) }}
              />
              <div
                aria-hidden="true"
                data-testid="kana-scrim-bottom"
                className="pointer-events-auto fixed left-0 right-0 bottom-0 bg-[#04070f]/72"
                style={{ top: rect.top + rect.height }}
              />
              <div
                aria-hidden="true"
                data-testid="kana-scrim-left"
                className="pointer-events-auto fixed left-0 bg-[#04070f]/72"
                style={{ top: rect.top, height: rect.height, width: Math.max(0, rect.left) }}
              />
              <div
                aria-hidden="true"
                data-testid="kana-scrim-right"
                className="pointer-events-auto fixed right-0 bg-[#04070f]/72"
                style={{ top: rect.top, height: rect.height, left: rect.left + rect.width }}
              />

              {/* Spring-gliding luminous outline ring around the live interactive hole */}
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{
                  top: rect.top,
                  left: rect.left,
                  width: rect.width,
                  height: rect.height,
                }}
                transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                style={{
                  boxShadow: '0 0 28px rgba(56, 189, 248, 0.45)',
                }}
                className="pointer-events-none fixed rounded-xl border border-sky-400/80 ring-2 ring-violet-400/25"
              />
            </>
          )}

          {/* Floating Kaṇa Guide Card (flex-centered for intro so Motion transforms never offset it) */}
          {isIntro ? (
            <div className="pointer-events-none fixed inset-0 z-[102] flex items-center justify-center p-4">
              <motion.div
                key={step.id}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                style={cardStyle}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto relative rounded-2xl border border-white/15 bg-[#0b1220]/96 text-slate-100 backdrop-blur-xl shadow-[0_28px_72px_-20px_rgba(2,132,199,0.55)] overflow-visible mt-14"
              >
                <div className="h-[3px] w-full bg-white/10 rounded-t-2xl overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                    style={{
                      backgroundImage:
                        'linear-gradient(90deg, #4285F4 0%, #8b5cf6 45%, #34d399 100%)',
                    }}
                    className="h-full"
                  />
                </div>
                <div className="px-6 pb-5 pt-2 space-y-4">
                  <div className="relative flex flex-col items-center text-center gap-2">
                    <button
                      type="button"
                      aria-label="Skip tour"
                      onClick={() => finish('skipped')}
                      className="absolute top-0 -right-1 p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <KanaMascot
                      mood={step.mood}
                      size={146}
                      className="-mt-20 drop-shadow-[0_18px_36px_rgba(139,92,246,0.5)]"
                    />
                    <div className="space-y-1.5 max-w-[336px] -mt-1">
                      <span className="inline-block text-[10px] font-mono text-pink-300/90">
                        Kaṇa · {stepIdx + 1} / {TOUR_STEPS.length}
                      </span>
                      <h3 className="text-lg font-display font-bold text-white leading-snug">
                        {step.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {step.body}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => finish('skipped')}
                      className="text-[10.5px] font-mono text-slate-400 hover:text-white cursor-pointer"
                    >
                      Skip (Esc)
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      className="qb-interactive rainbow-cta-btn inline-flex items-center gap-1 px-3.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      <span>{step.nextLabel}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          ) : (
            <motion.div
              key={step.id}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              style={cardStyle}
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed z-[102] rounded-2xl border border-white/15 bg-[#0b1220]/96 text-slate-100 backdrop-blur-xl shadow-[0_28px_72px_-20px_rgba(2,132,199,0.55)] overflow-visible"
            >
              {/* Animated rainbow step progress bar */}
              <div className="h-[3px] w-full bg-white/10 rounded-t-2xl overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #4285F4 0%, #8b5cf6 45%, #34d399 100%)',
                  }}
                  className="h-full"
                />
              </div>

              {/* Large floating Kaṇa perched playfully on the top-left rim */}
              <KanaMascot
                mood={step.mood}
                size={98}
                className="pointer-events-none absolute -top-11 -left-8 drop-shadow-[0_14px_28px_rgba(139,92,246,0.48)]"
              />

              <div className="p-4 pt-3.5 space-y-3">
                <div className="min-w-0 space-y-1 pl-16">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-sky-300/90 tabular-nums">
                      Kaṇa · {stepIdx + 1} / {TOUR_STEPS.length}
                    </span>
                    <button
                      type="button"
                      aria-label="Skip tour"
                      onClick={() => finish('skipped')}
                      className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <h3 className="text-sm font-display font-bold text-white leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-[11.5px] leading-relaxed text-slate-300">
                    {step.body}
                  </p>
                </div>

                {step.actionLabel && hasHomo && (
                  <button
                    type="button"
                    onClick={onPreviewHomo}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 text-[10.5px] font-mono text-sky-200 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    {step.actionLabel}
                  </button>
                )}

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => finish('skipped')}
                    className="text-[10.5px] font-mono text-slate-400 hover:text-white cursor-pointer"
                  >
                    Skip (Esc)
                  </button>
                  <div className="flex items-center gap-1.5">
                    {stepIdx > 0 && (
                      <button
                        type="button"
                        onClick={goPrev}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                        Back
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={goNext}
                      className="qb-interactive rainbow-cta-btn inline-flex items-center gap-1 px-3 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      <span>
                        {step.nextLabel ?? (stepIdx === TOUR_STEPS.length - 1 ? 'Start Exploring' : 'Next')}
                      </span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
};
