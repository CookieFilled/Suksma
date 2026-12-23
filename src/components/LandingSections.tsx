import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Atom,
  BarChart3,
  Bot,
  CheckCircle2,
  Code2,
  Cpu,
  FileText,
  FlaskConical,
  GitBranch,
  Globe,
  GraduationCap,
  KeyRound,
  Layers,
  Microscope,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Zap,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { Magnetic } from './Magnetic';
import { MaskedText } from './MaskedText';
import { HeroMolecule3D } from './HeroMolecule3D';
import { QuantumContourCanvas } from './QuantumContourCanvas';
import { RealPdfSpread } from './RealPdfSpread';

export const GITHUB_REPO_URL = 'https://github.com/CookieFilled/Suksma';

const REVEAL_EASE = [0.22, 1, 0.36, 1] as const;

const POP_VIEWPORT = {
  once: true,
  amount: 0.15,
  margin: '0px 0px -70px 0px',
} as const;

const POP_CARD_VIEWPORT = {
  once: true,
  amount: 0.18,
  margin: '0px 0px -40px 0px',
} as const;

/**
 * GPU-composited slow rise + soft scale entrance for each landing story section.
 */
const PopSection: React.FC<{
  id?: string;
  className?: string;
  delay?: number;
  children: React.ReactNode;
}> = ({ id, className = '', delay = 0, children }) => (
  <motion.section
    id={id}
    initial={{ opacity: 0, y: 24, scale: 0.99 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    viewport={POP_VIEWPORT}
    transition={{ duration: 0.52, delay, ease: REVEAL_EASE }}
    className={className}
    style={{ willChange: 'transform, opacity' }}
  >
    {children}
  </motion.section>
);

const PopCard: React.FC<{
  delay?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ delay = 0, className = '', style, children }) => (
  <motion.div
    initial={{ opacity: 0, y: 18, scale: 0.98 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    whileHover={{ y: -3, transition: { duration: 0.2, ease: REVEAL_EASE } }}
    viewport={POP_CARD_VIEWPORT}
    transition={{ duration: 0.45, delay, ease: REVEAL_EASE }}
    className={className}
    style={{ willChange: 'transform, opacity', ...style }}
  >
    {children}
  </motion.div>
);

interface LandingNavbarProps {
  darkMode: boolean;
  engineLabel: string;
  onToggleTheme: () => void;
  onOpenWorkbench: () => void;
  onScrollToSection: (id: string) => void;
}

export const LandingNavbar: React.FC<LandingNavbarProps> = ({
  darkMode,
  engineLabel,
  onToggleTheme,
  onOpenWorkbench,
  onScrollToSection,
}) => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 32, restDelta: 0.001 });

  return (
    <header className="sticky top-0 z-40 rainbow-glass-header backdrop-blur-xl">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Magnetic strength={0.14} maxOffset={3}>
            <BrandMark onClick={() => onScrollToSection('hero')} />
          </Magnetic>
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 text-[10px] font-mono text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
            {engineLabel}
          </span>
        </div>

        <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-1">
          {[
            { id: 'playground', label: 'Try Live' },
            { id: 'mission-story', label: 'Audience' },
            { id: 'metrics-story', label: 'Numbers' },
            { id: 'agents-story', label: 'Agents' },
            { id: 'physics-story', label: 'Physics' },
            { id: 'reports-story', label: 'Reports' },
            { id: 'protocol-story', label: 'Protocol' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onScrollToSection(item.id)}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[#475569] dark:text-[#cbd5e1] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer whitespace-nowrap"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            title="View source code on GitHub"
            className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
            <span className="hidden sm:inline">GitHub</span>
            <ArrowUpRight className="w-3 h-3 opacity-70" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-1.5 rounded-md border border-black/[0.09] dark:border-white/[0.14] bg-white/60 dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-[#FBBC05]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[#4285F4]" aria-hidden="true" />
            )}
          </button>

          <Magnetic strength={0.14} maxOffset={3}>
            <button
              type="button"
              onClick={onOpenWorkbench}
              className="qb-interactive rainbow-cta-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <span>Workbench</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </Magnetic>
        </div>
      </div>

      {/* Subtle prism scroll progress rail */}
      <motion.div
        aria-hidden="true"
        style={{
          scaleX,
          transformOrigin: '0% 50%',
          backgroundImage: 'linear-gradient(90deg, #4285F4 0%, #EA4335 35%, #FBBC05 68%, #34A853 100%)',
        }}
        className="h-[2px] w-full"
      />
    </header>
  );
};

const EN_GLYPHS = ['S', 'ū', 'k', 'ṣ', 'm', 'a'] as const;

const HeroTitleMorph: React.FC = () => {
  const [active, setActive] = useState(false);

  return (
    <div className="space-y-1">
      <h1 className="text-5xl sm:text-7xl font-display font-bold tracking-[-0.035em] leading-[1.06] text-[#0f172a] dark:text-[#f8fafc]">
        <button
          type="button"
          data-testid="hero-title-morph"
          data-title-state={active ? 'hindi' : 'english'}
          aria-label="Sūkṣma — Sanskrit सूक्ष्म, meaning subtle or atomic. Hover or focus to reveal Devanagari script."
          onMouseEnter={() => setActive(true)}
          onMouseLeave={() => setActive(false)}
          onFocus={() => setActive(true)}
          onBlur={() => setActive(false)}
          onClick={() => setActive((v) => !v)}
          style={{ perspective: '900px' }}
          className="relative inline-grid place-items-start py-1.5 pr-4 text-left bg-transparent border-0 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/60 rounded-xl"
        >
          {/* Ambient radial prism glow that blooms during the quantum morph */}
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{
              opacity: active ? 0.55 : 0,
              scale: active ? 1.18 : 0.72,
            }}
            transition={{ duration: 0.55, ease: REVEAL_EASE }}
            style={{
              background:
                'radial-gradient(60% 70% at 45% 50%, rgba(66,133,244,0.45) 0%, rgba(139,92,246,0.28) 45%, rgba(52,168,83,0.18) 72%, transparent 100%)',
            }}
            className="pointer-events-none absolute -inset-x-6 -inset-y-3 blur-2xl -z-10 rounded-full"
          />

          {/* English IAST layer: continuous rainbow gradient split per glyph for kinetic wave flip */}
          <span
            lang="en"
            aria-hidden={active}
            className="col-start-1 row-start-1 inline-flex items-baseline leading-[1.18] whitespace-nowrap"
          >
            {EN_GLYPHS.map((ch, idx) => (
              <motion.span
                key={`${ch}-${idx}`}
                initial={false}
                animate={
                  active
                    ? {
                        opacity: 0,
                        y: -26,
                        rotateX: 72,
                        scale: 0.82,
                        filter: 'blur(6px)',
                      }
                    : {
                        opacity: 1,
                        y: 0,
                        rotateX: 0,
                        scale: 1,
                        filter: 'blur(0px)',
                      }
                }
                transition={{
                  duration: active ? 0.42 : 0.5,
                  delay: active ? idx * 0.04 : (EN_GLYPHS.length - 1 - idx) * 0.032 + 0.08,
                  ease: REVEAL_EASE,
                }}
                style={{
                  display: 'inline-block',
                  transformOrigin: '50% 80%',
                  backgroundSize: '600% 100%',
                  backgroundPosition: `${(idx / (EN_GLYPHS.length - 1)) * 100}% 0%`,
                  willChange: 'transform, opacity, filter',
                }}
                className="brand-suksma-gradient bg-clip-text text-transparent"
              >
                {ch}
              </motion.span>
            ))}
          </span>

          {/* Hindi Devanagari layer: unbroken ligature shaping with liquid clip-path sweep reveal */}
          <motion.span
            lang="hi"
            aria-hidden={!active}
            initial={false}
            animate={
              active
                ? {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    filter: 'blur(0px)',
                    clipPath: 'inset(-15% -6% -26% -6%)',
                  }
                : {
                    opacity: 0,
                    y: 14,
                    scale: 0.94,
                    filter: 'blur(6px)',
                    clipPath: 'inset(-15% 106% -26% -6%)',
                  }
            }
            transition={{
              duration: active ? 0.62 : 0.36,
              delay: active ? 0.08 : 0,
              ease: REVEAL_EASE,
            }}
            style={{ willChange: 'transform, opacity, clip-path, filter' }}
            className="relative col-start-1 row-start-1 inline-block leading-[1.24] whitespace-nowrap"
          >
            <span className="font-devanagari brand-suksma-gradient bg-clip-text text-transparent">
              सूक्ष्म
            </span>
            {/* Prism underline outside bg-clip-text so it glows brightly in both themes */}
            <motion.span
              aria-hidden="true"
              initial={false}
              animate={{
                scaleX: active ? 1 : 0,
                opacity: active ? 1 : 0,
              }}
              transition={{ duration: 0.5, delay: active ? 0.14 : 0, ease: REVEAL_EASE }}
              style={{
                transformOrigin: '0% 50%',
                backgroundImage:
                  'linear-gradient(90deg, #4285F4 0%, #EA4335 34%, #FBBC05 68%, #34A853 100%)',
              }}
              className="pointer-events-none absolute -bottom-1 left-0 right-0 h-[3px] rounded-full shadow-[0_0_16px_rgba(66,133,244,0.85)]"
            />
          </motion.span>

          {/* Luminous tilted laser scan beam sweeping left -> right right on transition */}
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={
              active
                ? { x: ['-30%', '260%'], opacity: [0, 0.95, 0.8, 0] }
                : { x: ['260%', '-30%'], opacity: [0, 0.75, 0] }
            }
            transition={{ duration: 0.65, ease: [0.32, 0.05, 0.25, 1] }}
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(96,165,250,0.4) 30%, rgba(255,255,255,0.95) 52%, rgba(167,139,250,0.45) 75%, transparent 100%)',
              transform: 'skewX(-18deg)',
              mixBlendMode: 'screen',
            }}
            className="pointer-events-none absolute top-0 bottom-0 left-0 w-16 blur-[3px]"
          />
        </button>
      </h1>

      {/* Fixed-height Sanskrit etymology micro-caption (hidden at rest, zero layout shift) */}
      <div className="relative h-5 overflow-hidden text-[11px] font-mono">
        <motion.span
          initial={false}
          animate={{ opacity: active ? 1 : 0, y: active ? 0 : 10 }}
          transition={{ duration: 0.35, delay: active ? 0.12 : 0, ease: REVEAL_EASE }}
          className="absolute left-0 top-0 text-[#334155] dark:text-[#e2e8f0] whitespace-nowrap inline-flex items-center gap-1.5"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#34A853]" aria-hidden="true" />
          <span className="font-devanagari font-semibold">सूक्ष्म</span>
          <span className="opacity-50">·</span>
          <span className="text-[#005fb8] dark:text-[#7dd3fc]">/ˈsuːkʂ.mə/</span>
          <span className="opacity-50">·</span>
          <span className="italic">Sanskrit: subtle, atomic, infinitesimal</span>
        </motion.span>
      </div>
    </div>
  );
};

interface LandingHeroProps {
  onTryLive: () => void;
  onOpenWorkbench: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({ onTryLive, onOpenWorkbench }) => {
  return (
    <section
      id="hero"
      className="relative min-h-[calc(100vh-3.5rem)] w-full flex flex-col justify-center overflow-x-clip"
    >
      {/* Subtle architectural radial lighting bloom behind hero content */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-[10%] w-[520px] h-[520px] rounded-full blur-[120px] opacity-25 dark:opacity-20 bg-[#4285F4]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-[5%] w-[420px] h-[420px] rounded-full blur-[120px] opacity-15 dark:opacity-[0.14] bg-[#8b5cf6]"
      />

      <div className="relative z-10 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Column: Left-Aligned Title, Story Copy, CTAs & Quick Metrics */}
        <div className="lg:col-span-7 text-left space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: REVEAL_EASE }}
            className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full rainbow-glass-track text-[11px] font-mono text-[#334155] dark:text-[#e2e8f0]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
            <span>Open Agentic Web Challenge</span>
            <span className="opacity-40">·</span>
            <span className="text-emerald-700 dark:text-emerald-300">PySCF 2.9.0 + qc-iodata</span>
            <span className="opacity-40">·</span>
            <span>Z = 1..118</span>
          </motion.div>

          <div className="space-y-3">
            <HeroTitleMorph />
            <MaskedText
              as="p"
              text="Quantum chemistry you can talk to — backed by real ab-initio physics."
              immediate
              delay={0.08}
              className="text-xl sm:text-3xl font-display font-medium tracking-[-0.02em] text-[#1e293b] dark:text-[#e2e8f0] max-w-2xl"
            />
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: REVEAL_EASE }}
              className="max-w-xl text-sm sm:text-[15.5px] text-[#475569] dark:text-[#94a3b8] leading-relaxed"
            >
              Built for university undergraduates and small labs locked out of {'$5,000+'} commercial suites and HPC clusters — and as a verified oracle for other AI agents. Skip hallucinated chatbot math: ask in plain English, run audited HF/DFT with <code className="font-mono text-[12px] text-[#005fb8] dark:text-[#7dd3fc]">qc-iodata</code>, inspect 3D orbitals live, and export publication-grade PDFs.
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: REVEAL_EASE }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            <Magnetic strength={0.14} maxOffset={4}>
              <button
                type="button"
                onClick={onTryLive}
                className="qb-interactive rainbow-cta-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium cursor-pointer"
              >
                <span>Try It Live</span>
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </Magnetic>

            <Magnetic strength={0.14} maxOffset={4}>
              <button
                type="button"
                onClick={onOpenWorkbench}
                className="qb-interactive ide-btn-secondary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#4285F4]" aria-hidden="true" />
                <span>Open Full Workbench</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </Magnetic>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="qb-interactive inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.12] bg-white/45 dark:bg-white/[0.03] text-sm font-mono text-[#334155] dark:text-[#cbd5e1] hover:border-[#4285F4]/60 hover:text-[#0f172a] dark:hover:text-white transition-colors"
            >
              <Code2 className="w-4 h-4 text-[#4285F4]" aria-hidden="true" />
              <span>Source Code</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.28, ease: REVEAL_EASE }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 max-w-2xl"
          >
            {[
              { value: '118', label: 'Elements (H → Og)' },
              { value: '6 MCP', label: 'Read-Only Oracle' },
              { value: '9 Actions', label: 'Browser Agent API' },
              { value: 'Ed25519', label: 'Signed Receipts' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/55 dark:bg-white/[0.035] backdrop-blur-md px-3 py-2.5"
              >
                <div className="text-sm sm:text-[15px] font-display font-bold text-[#0f172a] dark:text-[#f8fafc] tabular-nums">
                  {stat.value}
                </div>
                <div className="text-[10.5px] font-mono text-[#5c6370] dark:text-[#94a3b8] mt-0.5">
                  {stat.label}
                </div>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Right Column: Real Three.js PBR 3D Morphing Molecule Showcase */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.16, ease: REVEAL_EASE }}
          className="lg:col-span-5"
        >
          <HeroMolecule3D />
        </motion.div>
      </div>

      {/* Subtle scroll cue separating Hero from Live Playground */}
      <motion.button
        type="button"
        onClick={onTryLive}
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.85, y: [0, 5, 0] }}
        transition={{
          opacity: { delay: 0.6, duration: 0.5 },
          y: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="hidden lg:inline-flex items-center gap-1.5 mx-auto mb-5 px-3 py-1 rounded-full text-[11px] font-mono text-[#5c6370] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
      >
        <span>Scroll to try it live</span>
        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
      </motion.button>
    </section>
  );
};

interface LandingStoryBelowProps {
  onOpenWorkbench: (tab?: 'workbench' | 'benchmarks' | 'pipeline' | 'protocol') => void;
  onScrollToPlayground: () => void;
}

const AGENT_CARDS = [
  {
    name: 'Quantum Coordinator',
    tag: 'Front Agent',
    color: '#4285F4',
    detail:
      'Interprets user requests, enforces strict grounding rules, refuses unsupported post-HF methods (MP2/CCSD(T)) fail-closed, and synthesizes final numbers verbatim.',
  },
  {
    name: 'Calculation Specialist',
    tag: 'Local Specialist',
    color: '#10b981',
    detail:
      'Resolves PubChem 3D coordinates, dispatches HF/B3LYP/PBE/PBE0 jobs with ECP coverage (Z=37..86), verifies qc-iodata round-trips, and triggers Report PDF downloads.',
  },
  {
    name: 'Benchmark Specialist',
    tag: 'Local Specialist',
    color: '#f59e0b',
    detail:
      'Runs gated multi-molecule, multi-method matrices (requiring explicit browser confirmation) and summarizes energy, gap, and dipole trends with CSV/JSON exports.',
  },
  {
    name: 'CiteGuard Desk',
    tag: 'External Peer',
    color: '#8b5cf6',
    detail:
      'Cross-origin Open Agentic Web partner at citeguard-desk.netlify.app for DOI retraction checks, citation contamination audits, and Open Access lookup behind visitor consent.',
  },
];

const AnimatedCounter: React.FC<{
  target: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}> = ({ target, decimals = 0, prefix = '', suffix = '', durationMs = 1150, className = '' }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const [display, setDisplay] = useState<number>(target);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (!inView || hasAnimatedRef.current) return;
    hasAnimatedRef.current = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || target === 0) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(target * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };
    setDisplay(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, target, durationMs]);

  const formattedTarget = target.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const formattedCurrent = display.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span
      ref={ref}
      aria-label={`${prefix}${formattedTarget}${suffix}`}
      className={`tabular-nums ${className}`}
    >
      {prefix}
      {formattedCurrent}
      {suffix}
    </span>
  );
};

interface PersonaSpec {
  id: 'undergrad' | 'labs' | 'agents';
  label: string;
  badge: string;
  accent: string;
  image: string;
  imageAlt: string;
  imagePosition: string;
  tagline: string;
  headline: string;
  summary: string;
  pills: string[];
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  kpis: { value: string; label: string }[];
  bullets: string[];
  primaryCta: { label: string; kind: 'playground' | 'workbench' | 'pipeline' | 'protocol' };
  secondaryLink?: { label: string; href: string };
}

const AUDIENCE_PERSONAS: PersonaSpec[] = [
  {
    id: 'undergrad',
    label: 'Undergrad Students',
    badge: 'Primary Audience',
    accent: '#4285F4',
    image: '/images/audience-study.webp',
    imageAlt: 'Open matte-aluminum laptop displaying glowing cobalt and coral 3D molecular orbitals on a dark frosted-glass desk beside a glass molecular model',
    imagePosition: '54% 48%',
    tagline: 'Zero-install browser lab for courses, labs, and problem sets.',
    headline: 'Learn Hartree-Fock & DFT without $5,000 licenses or broken Python installs.',
    summary:
      'Open any laptop or phone, ask for water, benzene, or glycine in plain English, rotate real 3D HOMO/LUMO lobes, and export study-ready PDF reports for free.',
    pills: ['$0 Cost', '0 Installs', 'Z = 1..118'],
    icon: GraduationCap,
    kpis: [
      { value: '$0', label: 'Required license or API key' },
      { value: '118', label: 'Periodic elements (H → Og)' },
      { value: '2-Tier', label: 'Offline + Matplotlib PDF' },
    ],
    bullets: [
      'Site-funded Gemini proxy works immediately — zero sign-up or credit card needed to ask chemistry questions.',
      'Automatic WebGL 3D ↔ crisp SVG diagram switch keeps low-GPU student laptops and lab desktops usable.',
      'Refuses fake textbook guesses: unsupported theories like CCSD(T) or MP2 stop fail-closed with clear explanations.',
    ],
    primaryCta: { label: 'Try Glycine / Water Live', kind: 'playground' },
    secondaryLink: { label: 'Open Water HF/STO-3G →', href: '/workbench?m=water&method=HF&basis=sto-3g' },
  },
  {
    id: 'labs',
    label: 'Small Research Labs',
    badge: 'Ab-Initio Verified',
    accent: '#10b981',
    image: '/images/audience-lab.webp',
    imageAlt: 'Borosilicate chemistry flasks and quartz cuvettes illuminated at twilight before a frosted molecular plate',
    imagePosition: '50% 50%',
    tagline: 'Fast single-point DFT checks with Molden round-trip audits.',
    headline: 'Audited HF/DFT screening and Molden round-trips before spending cluster time.',
    summary:
      'Run rapid single-point calculations across 4 methods and 6 basis sets (including Stuttgart-Dresden ECPs for heavy metals like Au and Pt), with every run checked by qc-iodata.',
    pills: ['PySCF 2.9.0', '6 Bases', '≤25 Atoms'],
    icon: Microscope,
    kpis: [
      { value: '4 × 6', label: 'Method × basis combinations' },
      { value: '86', label: 'Elements on PySCF (H–Rn)' },
      { value: '1e-4 Ha', label: 'Molden round-trip tolerance' },
    ],
    bullets: [
      'PubChem 3D auto-resolves named molecules up to 25 atoms with CID provenance, or paste custom XYZ geometries.',
      'Explicit validation catches elevated spin contamination (Δ⟨S²⟩ > 0.25) and dipole deviations (> 0.5 D).',
      'Export CSV/JSON benchmark matrices, Molden wavefunctions, and 3-page vector PDFs with 2D orbital contours.',
    ],
    primaryCta: { label: 'Inspect Solver Pipeline', kind: 'pipeline' },
    secondaryLink: { label: 'Open Glycine B3LYP/6-31G* →', href: '/workbench?m=glycine&method=B3LYP&basis=6-31g*' },
  },
  {
    id: 'agents',
    label: 'Peer AI Agents',
    badge: 'OAW Oracle',
    accent: '#8b5cf6',
    image: '/images/audience-agents.webp',
    imageAlt: 'Smoked-glass geometric nodes communicating through a central glass prism oracle with prism filaments',
    imagePosition: '50% 50%',
    tagline: 'Read-only MCP oracle with SHA-256 and Ed25519 receipts.',
    headline: 'A deterministic quantum oracle with MCP discovery and Ed25519 receipts.',
    summary:
      'External autonomous agents call /api/mcp over streamable HTTP to fetch capabilities, run audited single-point verifications, compare molecules, and cryptographically verify receipts.',
    pills: ['6 MCP Tools', 'Ed25519', '9 Actions'],
    icon: Users,
    kpis: [
      { value: '6', label: 'Read-only MCP tools' },
      { value: '256', label: 'LRU calc cache entries (6h)' },
      { value: '9', label: 'Live browser site actions' },
    ],
    bullets: [
      'Discoverable via agent-manifest.json, agent-mcp.json, links.json, llms.txt, and /.well-known/suksma-oracle-key.json.',
      'Canonical SHA-256 Molden digests and optional Ed25519 signatures let callers verify results via verify_receipt.',
      'Closed peer allowlist collaborates with CiteGuard Desk for DOI retraction checks behind explicit visitor consent.',
    ],
    primaryCta: { label: 'Open Protocol Inspector', kind: 'protocol' },
    secondaryLink: { label: 'Inspect /agent-mcp.json →', href: '/agent-mcp.json' },
  },
];

interface VerifiedRunRow {
  label: string;
  subtitle: string;
  theory: string;
  engine: string;
  primaryMetric: string;
  secondaryMetric: string;
  timing: string;
  status: 'pass' | 'warn';
  note: string;
  href: string;
}

const VERIFIED_LIVE_RUNS: VerifiedRunRow[] = [
  {
    label: 'Water (H₂O)',
    subtitle: 'Benchmark preset',
    theory: 'HF / sto-3g',
    engine: 'PySCF 2.9.0',
    primaryMetric: '-74.962947 Ha',
    secondaryMetric: 'Gap 27.125 eV · μ 1.726 D',
    timing: '0.069 s',
    status: 'pass',
    note: 'Exp dipole 1.85 D · Molden OK',
    href: '/workbench?m=water&method=HF&basis=sto-3g',
  },
  {
    label: 'Glycine (C₂H₅NO₂)',
    subtitle: 'PubChem CID 750',
    theory: 'B3LYP / 6-31g*',
    engine: 'PySCF 2.9.0',
    primaryMetric: '-284.413885 Ha',
    secondaryMetric: 'Gap 6.614 eV · μ 1.592 D',
    timing: '2.439 s',
    status: 'pass',
    note: '10 atoms · Auto-resolved 3D',
    href: '/workbench?m=glycine&method=B3LYP&basis=6-31g*',
  },
  {
    label: 'Iron (Fe, Z = 26)',
    subtitle: 'Open-shell quintet',
    theory: 'B3LYP / sto-3g',
    engine: 'PySCF 2.9.0',
    primaryMetric: '⟨S²⟩ = 7.0005',
    secondaryMetric: 'Exact 6.0 · Δ = +1.0005',
    timing: 'Caught live',
    status: 'warn',
    note: 'Spin contamination > 0.25 flagged',
    href: '/workbench?m=Fe&method=B3LYP&basis=sto-3g',
  },
  {
    label: 'Oganesson (Og, Z = 118)',
    subtitle: 'Superheavy element',
    theory: 'B3LYP / 6-31g*',
    engine: 'builtin-ts',
    primaryMetric: '-168.073774 Ha',
    secondaryMetric: 'Scalar ECP fallback',
    timing: 'Caveat live',
    status: 'warn',
    note: 'Non-relativistic fallback flagged',
    href: '/workbench?m=Og&method=B3LYP&basis=6-31g*',
  },
];

const KPI_TILES = [
  {
    icon: Atom,
    tag: 'Coverage',
    target: 118,
    decimals: 0,
    prefix: '',
    suffix: '',
    label: 'Periodic Elements',
    sub: 'H → Og · 86 on PySCF (Rb–Rn ECP)',
  },
  {
    icon: Zap,
    tag: 'Access',
    target: 0,
    decimals: 0,
    prefix: '$',
    suffix: '',
    label: 'Required Software Cost',
    sub: 'vs $5,000+ suites · MIT · Site-funded proxy',
  },
  {
    icon: FlaskConical,
    tag: 'Solver',
    target: 24,
    decimals: 0,
    prefix: '',
    suffix: '',
    label: 'Method × Basis Grid',
    sub: '4 methods (HF/B3LYP/PBE/PBE0) × 6 bases',
  },
  {
    icon: Layers,
    tag: 'Geometry',
    target: 25,
    decimals: 0,
    prefix: '≤',
    suffix: '',
    label: 'Atoms via PubChem 3D',
    sub: 'Auto-resolved CID coordinates or custom XYZ',
  },
  {
    icon: Globe,
    tag: 'MCP',
    target: 6,
    decimals: 0,
    prefix: '',
    suffix: '',
    label: 'Read-Only MCP Tools',
    sub: 'Streamable HTTP /api/mcp + verify_receipt',
  },
  {
    icon: Bot,
    tag: 'Actions',
    target: 9,
    decimals: 0,
    prefix: '',
    suffix: '',
    label: 'Browser Site Actions',
    sub: 'View, solver, benchmark & PDF control',
  },
  {
    icon: KeyRound,
    tag: 'Audit',
    staticValue: '10⁻⁴ Ha',
    label: 'Molden Audit Tolerance',
    sub: 'qc-iodata 1.0.1 · Δ⟨S²⟩ > 0.25 spin check',
  },
  {
    icon: FileText,
    tag: 'Reports',
    staticValue: '2-Tier',
    label: 'Vector Scientific PDFs',
    sub: 'PySCF Matplotlib + offline client backup',
  },
] as const;

const DISCOVERY_LINKS = [
  { label: 'agent-manifest.json', href: '/agent-manifest.json', note: 'Public OAW manifest & router policy' },
  { label: 'quantum_chem.network.json', href: '/quantum_chem.network.json', note: 'Compiled 3-agent + peer network spec' },
  { label: 'agent-mcp.json', href: '/agent-mcp.json', note: '6 read-only MCP tools (/api/mcp)' },
  { label: 'suksma-oracle-key.json', href: '/.well-known/suksma-oracle-key.json', note: 'Ed25519 public key for receipts' },
  { label: 'links.json', href: '/links.json', note: 'Outgoing peer graph declarations' },
  { label: 'llms.txt', href: '/llms.txt', note: 'Plain-text crawler & agent summary' },
];

const MissionParallelogramShowcase: React.FC<{
  onPersonaCta: (kind: PersonaSpec['primaryCta']['kind']) => void;
}> = ({ onPersonaCta }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const manualLockUntilRef = useRef(0);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (Date.now() < manualLockUntilRef.current) return;
    const nextIdx = latest < 0.34 ? 0 : latest < 0.68 ? 1 : 2;
    setActiveIdx((prev) => (prev === nextIdx ? prev : nextIdx));
  });

  const handleSelectPersona = (idx: number) => {
    manualLockUntilRef.current = Date.now() + 700;
    setActiveIdx(idx);
    const el = trackRef.current;
    if (!el || typeof window === 'undefined') return;
    const scrollable = el.offsetHeight - window.innerHeight;
    if (scrollable > 40) {
      const targetProgress = idx === 0 ? 0.04 : idx === 1 ? 0.5 : 0.96;
      const top = el.getBoundingClientRect().top + window.scrollY + scrollable * targetProgress;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  const activePersona = AUDIENCE_PERSONAS[activeIdx] ?? AUDIENCE_PERSONAS[0];

  return (
    <section id="mission-story" className="scroll-mt-20">
      {/* Desktop Sticky Interlocking Parallelogram Scroll Sequence */}
      <div ref={trackRef} className="hidden lg:block relative h-[260vh]">
        <div className="sticky top-[4.5rem] h-[min(600px,calc(100vh-5.75rem))] flex items-center">
          <div className="relative w-full h-full rounded-2xl overflow-hidden border border-black/[0.09] dark:border-white/[0.12] bg-white/95 dark:bg-[#0b1120] shadow-[0_24px_70px_-28px_rgba(15,23,42,0.34)]">
            {/* RIGHT PARALLELOGRAM: Cross-fading Images & Details */}
            <div
              className="absolute inset-y-0 right-0 z-10 overflow-hidden bg-[#0a0f1c]"
              style={{
                left: '38.64%',
                clipPath: 'polygon(11.99% 0, 100% 0, 100% 100%, 0 100%)',
              }}
            >
              {AUDIENCE_PERSONAS.map((persona, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <motion.div
                    key={persona.id}
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : 0,
                      scale: isActive ? 1 : 1.05,
                    }}
                    transition={{ duration: 0.62, ease: REVEAL_EASE }}
                    aria-hidden={!isActive}
                    className="absolute inset-0"
                    style={{
                      pointerEvents: isActive ? 'auto' : 'none',
                      willChange: 'opacity, transform',
                    }}
                  >
                    <img
                      src={persona.image}
                      alt={persona.imageAlt}
                      className="w-full h-full object-cover block"
                      style={{ objectPosition: persona.imagePosition }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#060a14]/96 via-[#060a14]/56 to-[#060a14]/15"
                    />
                  </motion.div>
                );
              })}

              {/* Top-Right Active Slide Badge & Pills */}
              <div className="absolute top-5 right-6 left-[15%] flex items-center justify-between gap-2 z-20">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-mono font-semibold text-white shadow-sm transition-colors duration-300"
                  style={{ backgroundColor: activePersona.accent }}
                >
                  {activePersona.badge}
                </span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {activePersona.pills.map((pill) => (
                    <span
                      key={pill}
                      className="px-2.5 py-1 rounded-full backdrop-blur-md bg-[#090e1b]/75 border border-white/15 text-[10.5px] font-mono font-semibold text-white"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bottom Overlaid Detail Panel (Cross-fades with active slide) */}
              <div className="absolute bottom-0 inset-x-0 pl-[11%] pr-7 pb-6 pt-10 z-20">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activePersona.id}
                    id={`persona-panel-${activePersona.id}`}
                    role="tabpanel"
                    data-testid="persona-spotlight-panel"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.32, ease: REVEAL_EASE }}
                    className="space-y-3.5"
                  >
                    <h3 className="text-xl xl:text-2xl font-display font-bold tracking-[-0.02em] text-white leading-snug max-w-xl">
                      {activePersona.headline}
                    </h3>

                    <div className="grid grid-cols-3 gap-2.5">
                      {activePersona.kpis.map((kpi) => (
                        <div
                          key={kpi.label}
                          className="rounded-lg border border-white/15 bg-[#090e1b]/78 backdrop-blur-md px-3 py-2"
                        >
                          <div
                            className="text-base xl:text-lg font-display font-bold tabular-nums leading-tight"
                            style={{ color: activePersona.accent }}
                          >
                            {kpi.value}
                          </div>
                          <div className="text-[10px] font-mono text-slate-300 leading-snug mt-0.5">
                            {kpi.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <ul className="space-y-1.5 text-[12px] text-slate-200 leading-snug">
                      {activePersona.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0 mt-0.5"
                            style={{ color: activePersona.accent }}
                            aria-hidden="true"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onPersonaCta(activePersona.primaryCta.kind)}
                        className="qb-interactive rainbow-cta-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
                      >
                        <span>{activePersona.primaryCta.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {activePersona.secondaryLink && (
                        <a
                          href={activePersona.secondaryLink.href}
                          className="qb-interactive inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-white/20 bg-white/10 hover:bg-white/15 backdrop-blur-md text-xs font-mono text-white transition-colors"
                        >
                          {activePersona.secondaryLink.label}
                        </a>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* LEFT PARALLELOGRAM: Sticky Heading, Summary & Step Tabs */}
            <div
              className="relative z-10 h-full w-[46%] bg-white/95 dark:bg-[#0d1424] pl-8 pr-16 xl:pr-20 py-7 flex flex-col justify-between gap-4"
              style={{ clipPath: 'polygon(0 0, 100% 0, 84% 100%, 0 100%)' }}
            >
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Who Sūkṣma Is Built For
                </div>
                <h2 className="text-[26px] xl:text-[34px] font-display font-bold tracking-[-0.028em] leading-[1.12] text-[#0f172a] dark:text-[#f8fafc]">
                  Undergrads shouldn&apos;t choose between {'$5,000'} software and hallucinated AI.
                </h2>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-[#475569] dark:text-slate-300">
                  <span>
                    <strong className="text-[#EA4335]">Barrier:</strong> $5k+ suites
                  </span>
                  <span>
                    <strong className="text-[#d97706] dark:text-[#FBBC05]">Risk:</strong> LLM fake math
                  </span>
                  <span>
                    <strong className="text-[#16a34a] dark:text-[#34A853]">Fix:</strong> Audited browser lab
                  </span>
                </div>
              </div>

              {/* Interactive Scroll-Synced Persona Steps */}
              <div
                role="tablist"
                aria-label="Sūkṣma target audiences"
                className="space-y-1.5 pr-4"
              >
                {AUDIENCE_PERSONAS.map((persona, idx) => {
                  const isActive = idx === activeIdx;
                  const Icon = persona.icon;
                  return (
                    <button
                      key={persona.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`persona-panel-${persona.id}`}
                      data-persona-card={persona.id}
                      data-active={isActive ? 'true' : 'false'}
                      onClick={() => handleSelectPersona(idx)}
                      className={`group relative w-full text-left rounded-xl px-3.5 py-2.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4] ${
                        isActive
                          ? 'bg-slate-100/90 dark:bg-white/[0.065]'
                          : 'hover:bg-slate-100/60 dark:hover:bg-white/[0.035]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="mission-step-accent"
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                          style={{ backgroundColor: persona.accent }}
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="text-[11px] font-mono font-semibold tabular-nums"
                            style={{ color: isActive ? persona.accent : undefined }}
                          >
                            0{idx + 1}
                          </span>
                          <Icon
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: isActive ? persona.accent : '#64748b' }}
                            aria-hidden="true"
                          />
                          <span
                            className={`text-sm font-display font-semibold ${
                              isActive
                                ? 'text-[#0f172a] dark:text-white'
                                : 'text-[#475569] dark:text-slate-300'
                            }`}
                          >
                            {persona.label}
                          </span>
                        </span>
                        <span
                          className="text-[10.5px] font-mono font-semibold tabular-nums"
                          style={{ color: isActive ? persona.accent : '#64748b' }}
                        >
                          {persona.kpis[0].value}
                        </span>
                      </div>
                      <p className="mt-0.5 pl-6 text-[11px] text-[#5c6370] dark:text-slate-400 leading-snug line-clamp-1">
                        {persona.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Scroll Progress Footer */}
              <div className="space-y-1.5 pr-6">
                <div className="flex items-center justify-between text-[10.5px] font-mono text-[#64748b] dark:text-slate-400">
                  <span>Scroll to transition</span>
                  <span className="tabular-nums font-semibold" style={{ color: activePersona.accent }}>
                    0{activeIdx + 1} / 0{AUDIENCE_PERSONAS.length}
                  </span>
                </div>
                <div className="h-[2px] w-full rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      scaleX: smoothProgress,
                      transformOrigin: '0% 50%',
                      backgroundColor: activePersona.accent,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Razor-Sharp Diagonal Accent Seam Between Interlocking Parallelograms */}
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full z-20"
            >
              <line
                x1="46"
                y1="0"
                x2="38.64"
                y2="100"
                stroke={activePersona.accent}
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
                style={{ transition: 'stroke 320ms ease' }}
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Clean Vertical Stack (< lg) */}
      <div className="lg:hidden space-y-6">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Who Sūkṣma Is Built For
          </div>
          <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
            Undergrads shouldn&apos;t have to choose between {'$5,000'} software and hallucinated AI.
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
            Built for students lacking paid suites or HPC clusters, small research labs, and peer AI agents.
          </p>
        </div>

        <div className="space-y-4">
          {AUDIENCE_PERSONAS.map((persona, idx) => {
            const Icon = persona.icon;
            return (
              <div
                key={persona.id}
                className="rounded-2xl overflow-hidden border border-black/[0.09] dark:border-white/[0.12] bg-white/95 dark:bg-[#0d1424] shadow-sm"
              >
                <div className="relative h-48 w-full overflow-hidden bg-[#0a0f1c]">
                  <img
                    src={persona.image}
                    alt={persona.imageAlt}
                    loading="lazy"
                    className="w-full h-full object-cover block"
                    style={{ objectPosition: persona.imagePosition }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#080d19]/85 via-transparent to-transparent"
                  />
                  <div className="absolute top-3 left-3">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-mono font-semibold text-white"
                      style={{ backgroundColor: persona.accent }}
                    >
                      <Icon className="w-3 h-3" aria-hidden="true" />
                      0{idx + 1} · {persona.label}
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap gap-1.5">
                    {persona.pills.map((pill) => (
                      <span
                        key={pill}
                        className="px-2 py-0.5 rounded-full bg-[#090e1b]/80 border border-white/15 text-[10px] font-mono text-white"
                      >
                        {pill}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  <h3 className="text-base font-display font-bold text-[#0f172a] dark:text-white leading-snug">
                    {persona.headline}
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {persona.kpis.map((kpi) => (
                      <div
                        key={kpi.label}
                        className="rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] px-2.5 py-2"
                      >
                        <div
                          className="text-sm font-display font-bold tabular-nums"
                          style={{ color: persona.accent }}
                        >
                          {kpi.value}
                        </div>
                        <div className="text-[9.5px] font-mono text-[#5c6370] dark:text-slate-400 leading-tight mt-0.5">
                          {kpi.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onPersonaCta(persona.primaryCta.kind)}
                      className="rainbow-cta-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer"
                    >
                      <span>{persona.primaryCta.label}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export const LandingStoryBelow: React.FC<LandingStoryBelowProps> = ({
  onOpenWorkbench,
  onScrollToPlayground,
}) => {
  const handlePersonaCta = (kind: PersonaSpec['primaryCta']['kind']) => {
    if (kind === 'playground') {
      onScrollToPlayground();
      return;
    }
    onOpenWorkbench(kind);
  };

  return (
    <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pb-20 space-y-24">
      <MissionParallelogramShowcase onPersonaCta={handlePersonaCta} />

      {/* Dedicated Verified Numbers Band */}
      <PopSection id="metrics-story" className="space-y-7 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#005fb8] dark:text-[#7dd3fc]">
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
              Specifications &amp; Reference Runs
            </div>
            <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
              Measured benchmarks, deterministic tolerances, published limits.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              Every figure below reflects exact backend capabilities, <code className="font-mono text-[12px]">qc-iodata</code> audit thresholds, or recorded runs you can re-open directly in <code className="font-mono text-[12px]">/workbench</code>.
            </p>
          </div>
        </div>

        {/* 8 Clean Hairline KPI Tiles (Unified Cobalt Accent) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {KPI_TILES.map((tile, idx) => {
            const Icon = tile.icon;
            return (
              <PopCard
                key={tile.label}
                delay={idx * 0.04}
                className="relative overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/75 dark:bg-white/[0.03] p-4 sm:p-5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center border border-[#2563eb]/20 bg-[#2563eb]/[0.08] dark:bg-[#38bdf8]/[0.1]">
                    <Icon className="w-4 h-4 text-[#005fb8] dark:text-[#7dd3fc]" aria-hidden="true" />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                    {tile.tag}
                  </span>
                </div>
                <div className="text-3xl sm:text-4xl font-display font-bold tracking-[-0.03em] text-[#0f172a] dark:text-[#f8fafc] leading-none pt-1">
                  {'staticValue' in tile ? (
                    <span className="tabular-nums">{tile.staticValue}</span>
                  ) : (
                    <AnimatedCounter
                      target={tile.target}
                      decimals={tile.decimals}
                      prefix={tile.prefix}
                      suffix={tile.suffix}
                      durationMs={1050 + idx * 75}
                    />
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs sm:text-[13px] font-display font-semibold text-[#0f172a] dark:text-[#f1f5f9]">
                    {tile.label}
                  </div>
                  <div className="text-[11px] font-mono text-[#5c6370] dark:text-[#94a3b8] leading-snug">
                    {tile.sub}
                  </div>
                </div>
              </PopCard>
            );
          })}
        </div>

        {/* Live Audited Run Matrix — Clickable Permalinks straight into /workbench */}
        <div className="rounded-2xl border border-black/[0.09] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.035] backdrop-blur-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#0f172a] dark:text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              <span>Verified Reference Runs (suksma-alpha.vercel.app)</span>
            </div>
            <span className="text-[11px] font-mono text-[#5c6370] dark:text-[#94a3b8]">
              Click any row to re-open its exact permalink in /workbench
            </span>
          </div>

          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {VERIFIED_LIVE_RUNS.map((run) => {
              const isPass = run.status === 'pass';
              return (
                <a
                  key={run.label}
                  href={run.href}
                  data-testid="verified-run-row"
                  className="group grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center px-5 py-3.5 hover:bg-[#4285F4]/[0.06] dark:hover:bg-white/[0.045] transition-colors"
                >
                  <div className="md:col-span-3">
                    <div className="text-sm font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] group-hover:text-[#005fb8] dark:group-hover:text-[#7dd3fc] transition-colors">
                      {run.label}
                    </div>
                    <div className="text-[11px] font-mono text-[#5c6370] dark:text-[#94a3b8]">
                      {run.subtitle}
                    </div>
                  </div>
                  <div className="md:col-span-2 text-xs font-mono text-[#334155] dark:text-[#cbd5e1]">
                    <div>{run.theory}</div>
                    <div className="text-[10.5px] text-[#64748b] dark:text-[#94a3b8]">{run.engine}</div>
                  </div>
                  <div className="md:col-span-3 text-xs font-mono tabular-nums">
                    <div className="font-semibold text-[#0f172a] dark:text-white">{run.primaryMetric}</div>
                    <div className="text-[10.5px] text-[#5c6370] dark:text-[#94a3b8]">{run.secondaryMetric}</div>
                  </div>
                  <div className="md:col-span-2 text-[11px] font-mono text-[#475569] dark:text-[#cbd5e1]">
                    <div>{run.timing}</div>
                    <div className="text-[10.5px] text-[#64748b] dark:text-[#94a3b8]">{run.note}</div>
                  </div>
                  <div className="md:col-span-2 flex items-center md:justify-end gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-semibold uppercase ${
                        isPass
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {isPass ? (
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      )}
                      {run.status}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#64748b] dark:text-[#94a3b8] group-hover:text-[#4285F4] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </PopSection>

      {/* Beat 1: Multi-Agent Story */}
      <PopSection id="agents-story" className="relative space-y-6 scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#4285F4]">
              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              01 · Visible Multi-Agent Orchestration
            </div>
            <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
              Four specialists working in the open — every handoff traced live.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              Switch to the <strong className="text-[#0f172a] dark:text-white">Agents</strong> tab right inside the Copilot to watch real <code className="font-mono text-[12px]">TraceBus</code> spans, parent-child tool calls, timings, and consent gates as they happen — never fabricated chain-of-thought.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="suksma-prism-frame group relative rounded-2xl overflow-hidden bg-[#0a0f1c] border border-black/[0.1] dark:border-white/[0.12] shadow-[0_20px_50px_-20px_rgba(66,133,244,0.38)]">
              <div className="relative h-52 sm:h-60 w-full overflow-hidden">
                <img
                  src="/images/agents-mesh.webp"
                  alt="Four frosted quartz optical cubes linked by cobalt, emerald, amber, and violet laser filaments converging through a glass prism"
                  loading="lazy"
                  className="suksma-photo-drift w-full h-full object-cover object-center block"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#080d19]/90 via-transparent to-[#080d19]/15"
                />
                <div className="absolute bottom-3 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-white">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md bg-[#090e1b]/75 border border-white/15">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    4 Agent Lanes · TraceBus Flow
                  </span>
                  <span className="px-2.5 py-1 rounded-full backdrop-blur-md bg-[#090e1b]/70 border border-white/15 text-sky-300">
                    3 Local + 1 Peer
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sleek glass handoff pipeline rail (no cartoon SVG) */}
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.11] bg-white/55 dark:bg-white/[0.03] backdrop-blur-xl px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#4285F4]/35 bg-[#4285F4]/10 text-xs font-mono font-semibold text-[#0f172a] dark:text-white shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#4285F4] animate-pulse" aria-hidden="true" />
            Quantum Coordinator
          </div>
          <div className="hidden sm:block relative flex-1 h-[2px] bg-gradient-to-r from-[#4285F4]/30 via-[#10b981]/60 to-[#f59e0b]/40 overflow-hidden rounded-full">
            <motion.span
              aria-hidden="true"
              animate={{ x: ['-40%', '220%'] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white to-transparent opacity-80"
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {[
              { label: 'Calc', color: '#10b981' },
              { label: 'Bench', color: '#f59e0b' },
              { label: 'CiteGuard', color: '#8b5cf6' },
            ].map((s) => (
              <span
                key={s.label}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] text-[11px] font-mono text-[#1e293b] dark:text-[#e2e8f0]"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
                {s.label}
              </span>
            ))}
          </div>
          <div className="hidden sm:block relative flex-1 h-[2px] bg-gradient-to-r from-[#f59e0b]/40 via-[#38bdf8]/60 to-[#34A853]/50 overflow-hidden rounded-full">
            <motion.span
              aria-hidden="true"
              animate={{ x: ['-40%', '220%'] }}
              transition={{ duration: 2.2, delay: 0.7, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white to-transparent opacity-80"
            />
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-xs font-mono font-semibold text-[#0f172a] dark:text-white shrink-0">
            <FlaskConical className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            PySCF + PDF
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {AGENT_CARDS.map((card, idx) => (
            <PopCard
              key={card.name}
              delay={idx * 0.1}
              className="rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white/60 dark:bg-white/[0.035] backdrop-blur-lg p-4 flex flex-col gap-2.5"
              style={{ borderTopWidth: '3px', borderTopColor: card.color }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase tracking-wide text-[#64748b] dark:text-[#94a3b8]">
                  {card.tag}
                </span>
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: card.color }}
                />
              </div>
              <h3 className="text-[15px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc]">
                {card.name}
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#cbd5e1] leading-relaxed">
                {card.detail}
              </p>
            </PopCard>
          ))}
        </div>
      </PopSection>

      {/* Beat 2: Grounded Physics */}
      <PopSection
        id="physics-story"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch scroll-mt-20"
      >
        <div className="lg:col-span-5 flex flex-col justify-center space-y-4">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
            02 · Deterministic Electronic Structure
          </div>
          <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
            Zero hallucinated energies. Real SCF/DFT &amp; wavefunction audits.
          </h2>
          <p className="text-sm sm:text-[15px] text-[#475569] dark:text-[#94a3b8] leading-relaxed">
            The LLM never guesses quantum observables. Every total energy, HOMO/LUMO eigenvalue, dipole moment, and spin expectation comes from deterministic compute — cross-checked through a Molden round-trip audit powered by <code className="font-mono text-[12px]">qc-iodata</code>.
          </p>
          <div className="suksma-prism-frame group relative rounded-2xl border border-black/[0.1] dark:border-white/[0.14] overflow-hidden shadow-[0_18px_48px_-18px_rgba(37,99,235,0.35)] bg-[#0b0f1a]">
            <div className="relative h-44 sm:h-48 w-full overflow-hidden">
              <img
                src="/images/orbital-glass.webp"
                alt="Frosted glass 3D quantum p-orbital electron density lobes"
                loading="lazy"
                className="suksma-photo-drift w-full h-full object-cover block"
              />
            </div>
            <div className="px-3.5 py-2 flex items-center justify-between text-[10px] font-mono text-[#94a3b8] border-t border-white/[0.08]">
              <span>2p orbital phase density</span>
              <span className="text-sky-400">+ψ cobalt · −ψ coral</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onOpenWorkbench('pipeline')}
              className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#FBBC05]" aria-hidden="true" />
              Inspect Solver Pipeline
            </button>
            <button
              type="button"
              onClick={() => onOpenWorkbench('benchmarks')}
              className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#EA4335]" aria-hidden="true" />
              Open Benchmarks
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[
            {
              icon: Cpu,
              accent: '#4285F4',
              title: 'PySCF 2.9.0 Primary Engine',
              body: 'RHF/UHF, B3LYP, PBE, and PBE0 with sto-3g, 3-21g, 6-31g*, def2-svp, def2-tzvp, and cc-pvdz — including Stuttgart-Dresden ECPs for Z=37..86 (Ag, Au, Pt).',
            },
            {
              icon: ShieldCheck,
              accent: '#34A853',
              title: 'qc-iodata 1.0.1 Wavefunction Audit',
              body: 'Every PySCF run exports full Molden data and verifies AO overlap normalization (threshold 1e-2) and orbital energy consistency (max |ΔE| ≤ 1e-4 Ha).',
            },
            {
              icon: Atom,
              accent: '#FBBC05',
              title: 'All 118 Elements + PubChem 3D',
              body: 'Query water, methane, benzene, any element from H to Og, named compounds like glycine or aspirin (PubChem CID cited), or paste custom XYZ geometries.',
            },
            {
              icon: CheckCircle2,
              accent: '#EA4335',
              title: 'Fail-Closed Scientific Boundaries',
              body: 'Built-in TypeScript solver covers HF/B3LYP offline, while unsupported theories (MP2, CCSD(T), geometry optimization, >25 atoms) refuse clearly instead of guessing.',
            },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <PopCard
                key={item.title}
                delay={0.08 + idx * 0.1}
                className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.035] backdrop-blur-lg p-4 space-y-2"
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center border border-black/[0.06] dark:border-white/[0.1]"
                  style={{ backgroundColor: `${item.accent}18` }}
                >
                  <Icon className="w-4 h-4" style={{ color: item.accent }} aria-hidden="true" />
                </div>
                <h3 className="text-sm font-display font-semibold text-[#0f172a] dark:text-[#f8fafc]">
                  {item.title}
                </h3>
                <p className="text-xs text-[#475569] dark:text-[#cbd5e1] leading-relaxed">
                  {item.body}
                </p>
              </PopCard>
            );
          })}
        </div>
      </PopSection>

      {/* Beat 3: Two-Tier Publication PDF Reports */}
      <PopSection
        id="reports-story"
        className="rounded-2xl border border-black/[0.09] dark:border-white/[0.12] bg-white/55 dark:bg-white/[0.03] backdrop-blur-xl p-6 sm:p-8 space-y-6 scroll-mt-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#EA4335] dark:text-[#f28b82]">
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              03 · Two-Tier Scientific Report PDFs
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
              Ask for the PDF right in chat — get Matplotlib figures and real 2D orbital contours.
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              Every calculation exports as a crisp publication-grade packet — primary vector plots rendered by PySCF Matplotlib on Hugging Face Spaces, plus an automatic client-side backup whenever offline.
            </p>
            <button
              type="button"
              onClick={onScrollToPlayground}
              className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
            >
              Try Asking for a PDF ↑
            </button>
          </div>
          <div className="lg:col-span-6">
            <RealPdfSpread />
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-4 items-stretch">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
          <PopCard
            delay={0.12}
            className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-semibold text-[#0f172a] dark:text-white">
                Primary · PySCF Matplotlib PdfPages
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                Server Vector PDF
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#334155] dark:text-[#cbd5e1]">
              <li>• Page 1: KPI grid, WebGL 3D molecule snapshot card (white-bg), and geometry/charge table.</li>
              <li>• Page 2: 2×2 scientific grid — Frontier MO ladder, dual-axis SCF curve, DOS, and Mulliken charges.</li>
              <li>• Page 3: Real 2D HOMO &amp; LUMO contour slices evaluated directly from PySCF atomic orbitals.</li>
            </ul>
          </PopCard>

          <PopCard
            delay={0.24}
            className="rounded-xl border border-sky-500/25 bg-sky-500/[0.05] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-semibold text-[#0f172a] dark:text-white">
                Automatic Backup · Client Vector PDF
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                100% Offline Ready
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#334155] dark:text-[#cbd5e1]">
              <li>• Pure client-side PDF 1.4 writer triggers automatically whenever Hugging Face Spaces is unreachable.</li>
              <li>• Page 1 embeds a clean projected vector molecule diagram alongside full KPIs and Molden audit metrics.</li>
              <li>• Page 2 renders vector MO, SCF, DOS, and Mulliken charge plots with zero server dependency.</li>
            </ul>
          </PopCard>
          </div>
          <QuantumContourCanvas className="w-full lg:w-[290px] shrink-0 self-center" />
        </div>
      </PopSection>

      {/* Beat 4: Open Agentic Web Protocol & Source Code */}
      <PopSection id="protocol-story" className="relative space-y-6 scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-violet-600 dark:text-violet-400">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              04 · Open Agentic Web Infrastructure
            </div>
            <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
              Discoverable, strict-CSP, MCP-enabled, and open source.
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              Every published endpoint carries CORS headers, zero embedded API keys, canonical SHA-256 Molden digests, and an Ed25519 oracle verification route so external agents can trust what they read.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenWorkbench('protocol')}
                className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
                Protocol Inspector
              </button>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono"
              >
                <Code2 className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
                CookieFilled/Suksma
                <ArrowUpRight className="w-3 h-3 opacity-70" aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="suksma-prism-frame group relative rounded-2xl overflow-hidden bg-[#0a0f1c] border border-black/[0.1] dark:border-white/[0.12] shadow-[0_20px_50px_-20px_rgba(139,92,246,0.34)]">
              <div className="relative h-52 sm:h-60 w-full overflow-hidden">
                <img
                  src="/images/protocol-vault.webp"
                  alt="Smoked-glass hexagonal optical crystal suspended in a brushed titanium gimbal ring refracting rainbow caustics onto machined aluminum"
                  loading="lazy"
                  className="suksma-photo-drift w-full h-full object-cover object-center block"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#080d19]/88 via-transparent to-[#080d19]/15"
                />
                <div className="absolute bottom-3 left-3.5 right-3.5 flex flex-wrap gap-1.5 text-[10.5px] font-mono text-white">
                  {['Ed25519 Signed', 'SHA-256 Digest', '6 MCP Tools'].map((label) => (
                    <span
                      key={label}
                      className="px-2.5 py-1 rounded-full backdrop-blur-md bg-[#090e1b]/75 border border-white/15"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {DISCOVERY_LINKS.map((item, idx) => (
            <PopCard key={item.label} delay={idx * 0.09}>
              <a
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="qb-interactive group h-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/55 dark:bg-white/[0.03] p-4 flex flex-col justify-between gap-2 hover:border-[#4285F4]/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-[#005fb8] dark:text-[#7dd3fc] truncate">
                    {item.label}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60 group-hover:opacity-100" aria-hidden="true" />
                </div>
                <p className="text-[11px] text-[#5c6370] dark:text-[#94a3b8] leading-snug">
                  {item.note}
                </p>
              </a>
            </PopCard>
          ))}
        </div>
      </PopSection>

      {/* Closing CTA Banner */}
      <PopSection
        className="rounded-2xl border border-[#4285F4]/25 bg-gradient-to-br from-[#4285F4]/[0.09] via-white/40 to-[#34A853]/[0.09] dark:from-[#4285F4]/[0.14] dark:via-white/[0.03] dark:to-[#34A853]/[0.12] backdrop-blur-xl p-8 text-center space-y-4"
      >
        <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-[-0.02em] text-[#0f172a] dark:text-[#f8fafc]">
          Ready for the full scientific IDE?
        </h2>
        <p className="max-w-xl mx-auto text-sm text-[#475569] dark:text-[#cbd5e1]">
          Built for every undergrad without an HPC cluster — and every agent that refuses to hallucinate science. Jump into <code className="font-mono text-xs">/workbench</code> with your conversation and 3D molecule still loaded.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Magnetic strength={0.14} maxOffset={4}>
            <button
              type="button"
              onClick={() => onOpenWorkbench('workbench')}
              className="qb-interactive rainbow-cta-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium cursor-pointer"
            >
              <span>Launch Full Workbench</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </Magnetic>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-mono"
          >
            <Code2 className="w-4 h-4 text-[#4285F4]" aria-hidden="true" />
            <span>Star on GitHub</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
          </a>
        </div>
      </PopSection>

      {/* Clean Footer */}
      <footer className="border-t border-black/[0.08] dark:border-white/[0.1] pt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-[#5c6370] dark:text-[#94a3b8]">
        <div className="flex items-center gap-2">
          <span className="font-devanagari font-semibold text-[#0f172a] dark:text-white">सूक्ष्म</span>
          <span>· Sūkṣma · Open Agentic Quantum Chemistry</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onOpenWorkbench('workbench')}
            className="hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
          >
            /workbench
          </button>
          <a
            href="https://citeguard-desk.netlify.app/"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#0f172a] dark:hover:text-white"
          >
            CiteGuard Desk ↗
          </a>
          <a
            href="/agent-manifest.json"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#0f172a] dark:hover:text-white"
          >
            manifest.json
          </a>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#0f172a] dark:hover:text-white"
          >
            GitHub ↗
          </a>
        </div>
      </footer>
    </div>
  );
};
