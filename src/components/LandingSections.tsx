import React, { useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import {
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
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { Magnetic } from './Magnetic';
import { MaskedText } from './MaskedText';
import { HeroMolecule3D } from './HeroMolecule3D';
import { QuantumContourCanvas } from './QuantumContourCanvas';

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
    initial={{ opacity: 0, y: 54, scale: 0.965 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    viewport={POP_VIEWPORT}
    transition={{ duration: 0.85, delay, ease: REVEAL_EASE }}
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
    initial={{ opacity: 0, y: 42, scale: 0.94 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    whileHover={{ y: -4, scale: 1.012, transition: { duration: 0.25, ease: REVEAL_EASE } }}
    viewport={POP_CARD_VIEWPORT}
    transition={{ duration: 0.72, delay, ease: REVEAL_EASE }}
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
        <span
          tabIndex={0}
          role="button"
          data-testid="hero-title-morph"
          data-title-state={active ? 'hindi' : 'english'}
          aria-label="Sūkṣma — Sanskrit सूक्ष्म, meaning subtle or atomic. Hover or focus to reveal Devanagari script."
          onMouseEnter={() => setActive(true)}
          onMouseLeave={() => setActive(false)}
          onFocus={() => setActive(true)}
          onBlur={() => setActive(false)}
          onPointerUp={(e) => {
            if (e.pointerType === 'touch') setActive((v) => !v);
          }}
          style={{ perspective: '900px' }}
          className="relative inline-grid place-items-start py-1.5 pr-4 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/60 rounded-xl"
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
        </span>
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
              { value: '4 Agents', label: '3 Local + 1 Peer' },
              { value: 'PubChem 3D', label: '≤25 Atoms Auto' },
              { value: '2-Tier PDF', label: 'Matplotlib + Vec' },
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

const DISCOVERY_LINKS = [
  { label: 'agent-manifest.json', href: '/agent-manifest.json', note: 'Public OAW manifest & router policy' },
  { label: 'quantum_chem.network.json', href: '/quantum_chem.network.json', note: 'Compiled 3-agent + peer network spec' },
  { label: 'agent-mcp.json', href: '/agent-mcp.json', note: '5 read-only MCP tools (/api/mcp)' },
  { label: 'links.json', href: '/links.json', note: 'Outgoing peer graph declarations' },
  { label: 'llms.txt', href: '/llms.txt', note: 'Plain-text crawler & agent summary' },
];

export const LandingStoryBelow: React.FC<LandingStoryBelowProps> = ({
  onOpenWorkbench,
  onScrollToPlayground,
}) => {
  return (
    <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pb-20 space-y-24">
      {/* Why Sūkṣma Exists — Social Impact & Scientific Integrity */}
      <PopSection id="mission-story" className="space-y-6 scroll-mt-20">
        <div className="max-w-3xl space-y-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Why Sūkṣma Exists
          </div>
          <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
            Undergrads shouldn&apos;t have to choose between {'$5,000'} software and hallucinated AI.
          </h2>
          <p className="text-sm sm:text-[15px] text-[#475569] dark:text-[#94a3b8] leading-relaxed">
            Quantum chemistry courses teach Hartree-Fock, DFT, and frontier orbitals — yet most students lack paid Gaussian seats or Linux/HPC clusters. Turning to general-purpose chatbots just produces fake energies and wrong geometries.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: 'The Barrier',
              accent: '#EA4335',
              title: 'Expensive suites & fragile installs',
              body: 'Commercial quantum packages cost thousands per seat, and compiling scientific Python stacks breaks everyday student laptops and lab machines.',
            },
            {
              step: 'The Risk',
              accent: '#FBBC05',
              title: 'Confident LLM hallucinations',
              body: 'Standard AI chats invent Hartree energies, dipoles, and bond lengths without running a single integral — eroding real physical intuition.',
            },
            {
              step: 'The Fix',
              accent: '#34A853',
              title: 'Audited browser lab & agent oracle',
              body: 'Zero-install HF/DFT + qc-iodata verification free in any browser (SVG + offline PDF fallback), and directly callable by peer research agents via /api/mcp.',
            },
          ].map((item, idx) => (
            <PopCard
              key={item.step}
              delay={idx * 0.1}
              className="rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white/55 dark:bg-white/[0.035] backdrop-blur-lg p-5 space-y-2"
              style={{ borderTopWidth: '3px', borderTopColor: item.accent }}
            >
              <span
                className="text-[10.5px] font-mono uppercase tracking-wider font-semibold"
                style={{ color: item.accent }}
              >
                {item.step}
              </span>
              <h3 className="text-[15px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc]">
                {item.title}
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#cbd5e1] leading-relaxed">
                {item.body}
              </p>
            </PopCard>
          ))}
        </div>
      </PopSection>

      {/* Beat 1: Multi-Agent Story */}
      <PopSection id="agents-story" className="relative space-y-6 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2">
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
          <div className="rounded-2xl border border-black/[0.1] dark:border-white/[0.14] overflow-hidden shadow-[0_18px_48px_-18px_rgba(37,99,235,0.35)] bg-[#0b0f1a]">
            <img
              src="/images/orbital-glass.jpg"
              alt="Frosted glass 3D quantum p-orbital electron density lobes"
              className="w-full h-44 sm:h-48 object-cover block"
            />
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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#EA4335] dark:text-[#f28b82]">
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              03 · Two-Tier Scientific Report PDFs
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
              Ask for the PDF right in chat — get Matplotlib figures and real 2D orbital contours.
            </h2>
          </div>
          <button
            type="button"
            onClick={onScrollToPlayground}
            className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
          >
            Try Asking for a PDF ↑
          </button>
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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-violet-600 dark:text-violet-400">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              04 · Open Agentic Web Infrastructure
            </div>
            <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc]">
              Discoverable, strict-CSP, MCP-enabled, and open source.
            </h2>
          </div>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
