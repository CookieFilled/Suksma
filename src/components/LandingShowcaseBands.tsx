import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Atom,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Compass,
  Copy,
  Cpu,
  GitBranch,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { SutraAvatar, type SutraMood } from './SutraAvatar';
import { KanaMascot, type KanaMood } from './KanaMascot';
import type { VerifiedRunDetail } from './LandingInteractiveBands';

const EASE = [0.22, 1, 0.36, 1] as const;

const MonumentalNumber: React.FC<{ target: number; suffix?: string; prefix?: string }> = ({
  target,
  suffix = '',
  prefix = '',
}) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const [val, setVal] = useState(target);
  const ranRef = useRef(false);

  useEffect(() => {
    if (!inView || ranRef.current) return;
    ranRef.current = true;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || target === 0) {
      setVal(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1000);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setVal(target);
    };
    setVal(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, target]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {val.toLocaleString('en-US')}
      {suffix}
    </span>
  );
};

/* ==========================================================================
   BAND 1: #metrics-story — Monumental Swiss Typographic Poster + Diagonal Runs
   ========================================================================== */

const SPEC_ROWS = [
  { num: '$0', label: 'Required license or API key', detail: 'vs $5,000+ commercial suites · MIT · site-funded Gemini proxy' },
  { num: '2 Agents', label: 'Split-authority orchestration', detail: 'Sūtra (9-mood PySCF compute) + Kaṇa (zero-compute tutor, 3-layer firewall, Agent Link MCP)' },
  { num: '0.108 D', label: 'B3LYP dipole MAE vs. NIST', detail: 'Across all 7 curated molecules (builtin-ts EMSL 6-31G* vs. NIST/CCCBDB gas-phase dipoles)' },
  { num: '24', label: 'Method × Basis matrix', detail: 'HF, B3LYP, PBE, PBE0 × sto-3g, 3-21g, 6-31g*, def2-svp, def2-tzvp, cc-pvdz' },
  { num: '≤25', label: 'Atoms via PubChem 3D', detail: 'Auto-resolved CID coordinates or custom XYZ up to 25 atoms' },
  { num: '6 / 9', label: 'MCP tools / Site actions', detail: 'Streamable HTTP /api/mcp (2025-06-18, incl. verify_receipt) + 9 browser agent actions' },
  { num: '16', label: 'BYOK provider presets', detail: 'OpenAI, Gemini, OpenRouter, Groq, Claude, Otari US/EU, local Ollama / LM Studio / vLLM & more' },
  { num: '2 Peers', label: 'Live HTTPS peer origins', detail: 'CiteGuard Desk (DOI audits) + Quantum Fact-Checker (quantum-factcheck-tau.vercel.app)' },
  { num: '10⁻⁴', label: 'Molden tolerance & 2-tier PDFs', detail: 'qc-iodata 1.0.1 round-trip (Ha) + Δ⟨S²⟩ > 0.25 spin warning + Matplotlib / offline backup PDFs' },
];

const RUN_FILTERS = ['all', 'pass', 'warn', 'pyscf', 'fallback'] as const;
type RunFilter = (typeof RUN_FILTERS)[number];

export const MetricsPosterBand: React.FC<{ runs: VerifiedRunDetail[] }> = ({ runs }) => {
  const [hoveredSpec, setHoveredSpec] = useState<string | null>(SPEC_ROWS[0].label);
  const [filter, setFilter] = useState<RunFilter>('all');
  const [expandedLabel, setExpandedLabel] = useState<string | null>(null);

  const visibleRuns = runs.filter((run) => {
    if (filter === 'all') return true;
    if (filter === 'pass' || filter === 'warn') return run.status === filter;
    return run.engineKind === filter;
  });

  return (
    <section id="metrics-story" className="scroll-mt-20 space-y-12">
      {/* Top Split: Monumental 118 Anchor + Open Hairline Swiss Spec Wall */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 -left-4 w-44 h-44 rounded-full blur-3xl opacity-20 bg-[#2563eb]"
            />
            <div className="relative font-hero font-extrabold text-[6.2rem] sm:text-[8.2rem] leading-[0.82] tracking-[-0.04em] brand-suksma-gradient bg-clip-text text-transparent">
              <MonumentalNumber target={118} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-mono text-[#475569] dark:text-slate-300">
              <span className="font-semibold text-[#0f172a] dark:text-white">Elements (H → Og)</span>
              <span className="opacity-40">·</span>
              <span>86 on PySCF (Rb–Rn ECP)</span>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-[-0.025em] text-[#0f172a] dark:text-[#f8fafc] leading-tight">
            Measured benchmarks, deterministic tolerances, published limits.
          </h2>

          {/* Editorial Typographic Cost Split */}
          <div className="pt-4 border-t border-black/[0.1] dark:border-white/[0.12] flex items-end gap-6">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Sūkṣma
              </div>
              <div className="font-hero font-bold text-4xl text-[#0f172a] dark:text-white leading-none">
                $0
              </div>
            </div>
            <div className="text-xs font-mono text-[#64748b] dark:text-slate-400 pb-1">vs</div>
            <div className="opacity-55">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748b] dark:text-slate-400">
                Commercial suites
              </div>
              <div className="font-hero font-bold text-3xl line-through decoration-rose-500/70 text-[#475569] dark:text-slate-400 leading-none">
                $5,000+
              </div>
            </div>
          </div>
        </div>

        {/* Right: Open Hairline-Ruled Spec Rows (Zero Nested Box Soup!) */}
        <div className="lg:col-span-7 border-t border-black/[0.12] dark:border-white/[0.14]">
          {SPEC_ROWS.map((row) => {
            const active = hoveredSpec === row.label;
            return (
              <div
                key={row.label}
                onMouseEnter={() => setHoveredSpec(row.label)}
                onClick={() => setHoveredSpec(row.label)}
                className={`group relative border-b border-black/[0.09] dark:border-white/[0.1] py-4 sm:py-5 px-2 transition-colors cursor-pointer ${
                  active ? 'bg-[#2563eb]/[0.05] dark:bg-[#38bdf8]/[0.06]' : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.025]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="spec-wall-bar"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#2563eb] dark:bg-[#38bdf8]"
                  />
                )}
                <div className="flex items-baseline justify-between gap-4 pl-2">
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm sm:text-base font-display font-semibold text-[#0f172a] dark:text-white">
                      {row.label}
                    </div>
                    <AnimatePresence initial={false}>
                      {active && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="text-xs font-mono text-[#475569] dark:text-slate-300 overflow-hidden"
                        >
                          {row.detail}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className="shrink-0 font-hero font-extrabold text-3xl sm:text-4xl tracking-[-0.02em] text-[#0f172a] dark:text-[#f8fafc] tabular-nums leading-none">
                    {row.num}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom: Angled Status-Ribbon Reference Run Strip */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-black/[0.09] dark:border-white/[0.1]">
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#0f172a] dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            <span>Verified Reference Runs (suksma-alpha.vercel.app)</span>
          </div>
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter reference runs">
            {RUN_FILTERS.map((f) => {
              const active = filter === f;
              const label =
                f === 'all' ? `All (${runs.length})` : f === 'pyscf' ? 'PySCF' : f[0].toUpperCase() + f.slice(1);
              return (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`run-filter-${f}`}
                  onClick={() => {
                    setFilter(f);
                    setExpandedLabel(null);
                  }}
                  className={`relative px-2.5 py-1 rounded-md text-[10.5px] font-mono transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0f172a] dark:text-white font-semibold'
                      : 'text-[#64748b] dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="run-filter-ribbon-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-[#2563eb]/12 dark:bg-[#38bdf8]/16 border border-[#2563eb]/25 dark:border-[#38bdf8]/30 -z-10"
                    />
                  )}
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {visibleRuns.map((run) => {
              const isPass = run.status === 'pass';
              const expanded = expandedLabel === run.label;
              const ribbonColor = isPass ? '#10b981' : '#f59e0b';
              return (
                <motion.div
                  key={run.label}
                  layout
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className="overflow-hidden border-b border-black/[0.08] dark:border-white/[0.08] bg-white/55 dark:bg-white/[0.025]"
                >
                  <button
                    type="button"
                    data-testid="verified-run-row"
                    aria-expanded={expanded}
                    onClick={() => setExpandedLabel(expanded ? null : run.label)}
                    className="group relative w-full text-left flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-6 pr-4 py-3.5 hover:bg-[#2563eb]/[0.04] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    {/* Angled Parallelogram Status Ribbon */}
                    <div
                      className="hidden md:flex shrink-0 items-center justify-center w-24 py-2.5 text-[10.5px] font-mono font-bold uppercase text-white tracking-wider"
                      style={{
                        backgroundColor: ribbonColor,
                        clipPath: 'polygon(0 0, 100% 0, 84% 100%, 0 100%)',
                      }}
                    >
                      {isPass ? 'PASS' : 'WARN'}
                    </div>
                    <div className="pl-4 md:pl-0 flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-4 items-center">
                      <div>
                        <div className="text-sm font-display font-bold text-[#0f172a] dark:text-white group-hover:text-[#005fb8] dark:group-hover:text-[#7dd3fc] transition-colors">
                          {run.label}
                        </div>
                        <div className="text-[10.5px] font-mono text-[#64748b] dark:text-slate-400">
                          {run.subtitle}
                        </div>
                      </div>
                      <div className="text-xs font-mono text-[#334155] dark:text-slate-300">
                        <div>{run.theory}</div>
                        <div className="text-[10.5px] opacity-75">{run.engine}</div>
                      </div>
                      <div className="text-xs font-mono tabular-nums">
                        <div className="font-semibold text-[#0f172a] dark:text-white">{run.primaryMetric}</div>
                        <div className="text-[10.5px] text-[#64748b] dark:text-slate-400">{run.secondaryMetric}</div>
                      </div>
                      <div className="flex items-center sm:justify-end gap-2">
                        <span
                          className={`md:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase text-white`}
                          style={{ backgroundColor: ribbonColor }}
                        >
                          {run.status}
                        </span>
                        <span className="text-[11px] font-mono text-[#64748b] dark:text-slate-400">
                          {run.timing}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#64748b] transition-transform duration-200 ${
                            expanded ? 'rotate-180 text-[#005fb8] dark:text-[#7dd3fc]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 py-3.5 bg-[#0a0f1c] text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/10">
                          <p className="text-xs font-mono leading-relaxed">
                            <span className="text-sky-400 font-semibold">Audit:</span>{' '}
                            {run.auditDetail}
                          </p>
                          <a
                            href={run.href}
                            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-sky-400/35 bg-sky-500/10 text-[11px] font-mono text-sky-300 hover:bg-sky-500/20 transition-colors"
                          >
                            Open in Workbench
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </a>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* Quantitative Benchmark vs Published NIST/CCCBDB Experimental Dipoles */}
      <div
        data-testid="nist-accuracy-table"
        className="space-y-4 pt-4 border-t border-black/[0.09] dark:border-white/[0.1]"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-lg sm:text-xl font-display font-bold tracking-[-0.02em] text-[#0f172a] dark:text-white">
              Computed dipoles vs. NIST / CCCBDB experiment
            </h3>
            <p className="text-xs font-mono text-[#64748b] dark:text-slate-400">
              All 7 curated molecules computed with Sūkṣma&apos;s deterministic <code className="text-[#005fb8] dark:text-[#7dd3fc]">builtin-ts</code> EMSL STO-3G / 6-31G* solver.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
            <span className="px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold">
              B3LYP MAE (all 7): 0.108 D
            </span>
            <span className="px-2.5 py-1 rounded-full border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300">
              Water ΔE: 0.32 mHa vs PySCF
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-black/[0.09] dark:border-white/[0.1] bg-white/55 dark:bg-white/[0.025]">
          <table className="w-full min-w-[620px] text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-black/[0.09] dark:border-white/[0.1] text-[10.5px] text-[#64748b] dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Molecule</th>
                <th className="py-2.5 px-3 font-semibold text-right">HF/sto-3g μ (D)</th>
                <th className="py-2.5 px-3 font-semibold text-right">B3LYP/6-31g* μ (D)</th>
                <th className="py-2.5 px-3 font-semibold text-right">NIST Exp. μ (D)</th>
                <th className="py-2.5 px-4 font-semibold text-right">|Δμ| B3LYP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07] text-[#1e293b] dark:text-slate-200">
              {[
                { name: 'Water', formula: 'H₂O', hf: '1.726', dft: '2.080', exp: '1.85', err: '0.230', zero: false },
                { name: 'Formaldehyde', formula: 'CH₂O', hf: '1.510', dft: '2.214', exp: '2.33', err: '0.116', zero: false },
                { name: 'Ammonia', formula: 'NH₃', hf: '1.798', dft: '1.878', exp: '1.47', err: '0.408', zero: false },
                { name: 'Methane', formula: 'CH₄', hf: '0.000', dft: '0.000', exp: '0.00', err: '0.000', zero: true },
                { name: 'Ethylene', formula: 'C₂H₄', hf: '0.000', dft: '0.000', exp: '0.00', err: '0.000', zero: true },
                { name: 'Benzene', formula: 'C₆H₆', hf: '0.000', dft: '0.000', exp: '0.00', err: '0.000', zero: true },
                { name: 'Carbon Dioxide', formula: 'CO₂', hf: '0.000', dft: '0.000', exp: '0.00', err: '0.000', zero: true },
              ].map((row) => (
                <tr key={row.name} className="hover:bg-[#2563eb]/[0.03] dark:hover:bg-white/[0.03] transition-colors">
                  <td className="py-2.5 px-4 font-display font-semibold text-[#0f172a] dark:text-white">
                    {row.name}{' '}
                    <span className="font-mono font-normal text-[#64748b] dark:text-slate-400 text-[11px]">
                      {row.formula}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">{row.hf}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-[#005fb8] dark:text-[#7dd3fc]">{row.dft}</td>
                  <td className="py-2.5 px-3 text-right text-[#475569] dark:text-slate-300">{row.exp}</td>
                  <td
                    className={`py-2.5 px-4 text-right font-semibold ${
                      row.zero
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : Number(row.err) <= 0.15
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-[#334155] dark:text-slate-200'
                    }`}
                  >
                    {row.zero ? '0.000 (exact)' : `${row.err} D`}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-black/[0.1] dark:border-white/[0.12] bg-black/[0.025] dark:bg-white/[0.04] text-[11px] font-semibold">
                <td className="py-2.5 px-4 text-[#0f172a] dark:text-white">MAE (all 7 / 3 polar)</td>
                <td className="py-2.5 px-3 text-right">0.182 / 0.424 D</td>
                <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-300">0.108 / 0.251 D</td>
                <td className="py-2.5 px-3 text-right text-[#64748b] dark:text-slate-400">NIST CCCBDB</td>
                <td className="py-2.5 px-4 text-right text-emerald-700 dark:text-emerald-400">−41% vs HF</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* 3-Column Sample Claim Refutation Proof Strip */}
        <div
          data-testid="claim-refutation-strip"
          className="rounded-2xl border border-rose-500/20 dark:border-rose-400/20 bg-rose-500/[0.04] dark:bg-rose-500/[0.05] px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 text-xs font-mono tabular-nums">
            <div className="space-y-0.5">
              <div className="text-[10px] uppercase tracking-wider text-rose-700 dark:text-rose-300 font-semibold">
                Sample unverified claim
              </div>
              <div className="text-[#1e293b] dark:text-slate-200">
                H₂O HF/sto-3g: <span className="line-through opacity-80">−76.42 Ha · 2.95 D</span>
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300 font-semibold">
                Sūkṣma PySCF 2.9.0
              </div>
              <div className="text-[#0f172a] dark:text-white font-semibold">
                −74.962947 Ha · 1.726 D
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[10px] uppercase tracking-wider text-sky-700 dark:text-sky-300 font-semibold">
                NIST CCCBDB Ref.
              </div>
              <div className="text-[#334155] dark:text-slate-200">
                Gas-phase μ = 1.85 D · Δ = −0.124 D
              </div>
            </div>
          </div>
          <a
            href="https://quantum-factcheck-tau.vercel.app/"
            target="_blank"
            rel="noreferrer"
            className="qb-interactive shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-[11px] font-mono font-semibold whitespace-nowrap transition-colors"
          >
            Reproduce on Peer Origin ↗
          </a>
        </div>
      </div>
    </section>
  );
};

/* ==========================================================================
   BAND 1.8: #duo-story — Diagonal Split Cinema Stage + Live Duo Exchange
   ========================================================================== */

const SUTRA_DEMO_MOODS: Array<{ id: SutraMood; label: string }> = [
  { id: 'idle', label: 'Standby' },
  { id: 'working', label: 'Solving' },
  { id: 'analyzing', label: 'Analyzing' },
  { id: 'smug', label: 'Verified' },
  { id: 'skeptical', label: 'Warn' },
  { id: 'unimpressed', label: 'Refused' },
  { id: 'amused', label: 'Amused' },
  { id: 'blush', label: 'Blush' },
  { id: 'stern', label: 'Error' },
];

const KANA_DEMO_MOODS: Array<{ id: KanaMood; label: string }> = [
  { id: 'invite', label: 'Guide' },
  { id: 'curious', label: 'Thinking' },
  { id: 'excited', label: 'Relay' },
  { id: 'happy', label: 'Verified' },
];

interface DuoExchangeStep {
  delayMs: number;
  sutraMood: SutraMood;
  kanaMood: KanaMood;
  sutraLine?: string;
  kanaLine?: string;
  packet?: 'kana-to-sutra' | 'sutra-to-kana' | null;
  seamColor: string;
}

const DUO_EXCHANGES: Array<{
  id: 'gold' | 'ccsd' | 'banter';
  label: string;
  accent: string;
  steps: DuoExchangeStep[];
}> = [
  {
    id: 'gold',
    label: 'Check Gold',
    accent: '#10b981',
    steps: [
      {
        delayMs: 0,
        sutraMood: 'idle',
        kanaMood: 'excited',
        kanaLine: 'Real numbers for Gold? Passing straight to Sūtra via MCP!',
        sutraLine: 'Listening on POST /api/mcp…',
        packet: 'kana-to-sutra',
        seamColor: '#38bdf8',
      },
      {
        delayMs: 750,
        sutraMood: 'analyzing',
        kanaMood: 'curious',
        kanaLine: 'Zero guessing on my side — waiting for her signed receipt.',
        sutraLine: 'Running PySCF 2.9.0 · B3LYP/def2-SVP ECP for Au (Z=79).',
        packet: 'kana-to-sutra',
        seamColor: '#22d3ee',
      },
      {
        delayMs: 1650,
        sutraMood: 'smug',
        kanaMood: 'happy',
        sutraLine: 'Au · PySCF 2.9.0 · def2-SVP · Ed25519 VALID. Try keeping up.',
        kanaLine: 'Receipt verified! Ready to explain every orbital simply.',
        packet: 'sutra-to-kana',
        seamColor: '#34d399',
      },
    ],
  },
  {
    id: 'ccsd',
    label: 'CCSD(T)',
    accent: '#a78bfa',
    steps: [
      {
        delayMs: 0,
        sutraMood: 'idle',
        kanaMood: 'curious',
        kanaLine: 'Asking Sūtra if we can run CCSD(T) right here…',
        sutraLine: 'Checking supported method allowlist…',
        packet: 'kana-to-sutra',
        seamColor: '#c084fc',
      },
      {
        delayMs: 750,
        sutraMood: 'unimpressed',
        kanaMood: 'invite',
        sutraLine: 'CCSD(T) isn’t supported here. Try B3LYP/6-31G* or PBE0/def2-SVP.',
        kanaLine: 'Fail-closed refusal — no invented numbers, ever.',
        packet: 'sutra-to-kana',
        seamColor: '#a78bfa',
      },
    ],
  },
  {
    id: 'banter',
    label: 'Sister banter',
    accent: '#fb7185',
    steps: [
      {
        delayMs: 0,
        sutraMood: 'amused',
        kanaMood: 'happy',
        kanaLine: 'Hey Sūtra — the visitor says you secretly care about me!',
        sutraLine: '…Oh, you’re really doing this right now?',
        packet: 'kana-to-sutra',
        seamColor: '#f472b6',
      },
      {
        delayMs: 750,
        sutraMood: 'blush',
        kanaMood: 'excited',
        sutraLine: 'Don’t read into it. Focus on the chemistry.',
        kanaLine: 'Best older sister in the lab — caught her blushing!',
        packet: 'sutra-to-kana',
        seamColor: '#fb7185',
      },
    ],
  },
];

const SUTRA_IDLE_LINES: Partial<Record<SutraMood, string>> = {
  idle: 'PySCF 2.9.0 is warm. Give me a molecule, a method, and a basis.',
  working: 'Solving SCF equations — don’t rush precision.',
  analyzing: 'Auditing basis overlap and Molden round-trip eigenvalues.',
  smug: 'Converged cleanly. Molden hash verified. Obviously.',
  skeptical: 'Check that spin expectation Δ⟨S²⟩ before celebrating.',
  unimpressed: 'Unsupported method. I refuse to hallucinate math.',
  amused: 'You’re testing my patience — luckily my math is effortless.',
  blush: 'Don’t read into it. Focus on the chemistry.',
  stern: 'Calculation failed — inspect the error trace before retrying.',
};

const KANA_IDLE_LINES: Partial<Record<KanaMood, string>> = {
  invite: 'Hiya! I explain concepts simply & point you around — zero guessing!',
  curious: 'Hmm, needs real numbers? Let me ask Sūtra directly!',
  excited: 'Firing POST /api/mcp straight to Sūtra’s Agent Link!',
  happy: 'Verified receipt received! Ask me to break it down anytime.',
};

export const AgentDuoShowcaseBand: React.FC<{
  onOpenWorkbench: (tab?: 'workbench' | 'benchmarks' | 'pipeline' | 'protocol') => void;
}> = ({ onOpenWorkbench }) => {
  const [sutraMood, setSutraMood] = useState<SutraMood>('idle');
  const [kanaMood, setKanaMood] = useState<KanaMood>('invite');
  const [hoverSide, setHoverSide] = useState<'sutra' | 'kana' | null>(null);
  const [activeExchange, setActiveExchange] = useState<'gold' | 'ccsd' | 'banter' | null>(null);
  const [exchangeStep, setExchangeStep] = useState(0);
  const [sutraLine, setSutraLine] = useState<string>(SUTRA_IDLE_LINES.idle ?? '');
  const [kanaLine, setKanaLine] = useState<string>(KANA_IDLE_LINES.invite ?? '');
  const [packetDir, setPacketDir] = useState<'kana-to-sutra' | 'sutra-to-kana' | null>(null);
  const [seamColor, setSeamColor] = useState<string>('#34d399');
  const timersRef = useRef<number[]>([]);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start end', 'end start'],
  });
  const sutraMarkY = useTransform(scrollYProgress, [0, 1], [-22, 26]);
  const kanaMarkY = useTransform(scrollYProgress, [0, 1], [26, -22]);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const playExchange = (id: 'gold' | 'ccsd' | 'banter') => {
    clearTimers();
    const ex = DUO_EXCHANGES.find((item) => item.id === id);
    if (!ex) return;
    setActiveExchange(id);
    setHoverSide(null);

    ex.steps.forEach((step, idx) => {
      const tid = window.setTimeout(() => {
        setExchangeStep(idx);
        setSutraMood(step.sutraMood);
        setKanaMood(step.kanaMood);
        if (step.sutraLine) setSutraLine(step.sutraLine);
        if (step.kanaLine) setKanaLine(step.kanaLine);
        setPacketDir(step.packet ?? null);
        setSeamColor(step.seamColor);
        if (idx === ex.steps.length - 1) {
          const endId = window.setTimeout(() => setPacketDir(null), 900);
          timersRef.current.push(endId);
        }
      }, step.delayMs);
      timersRef.current.push(tid);
    });
  };

  const resetDuo = () => {
    clearTimers();
    setActiveExchange(null);
    setExchangeStep(0);
    setPacketDir(null);
    setSutraMood('idle');
    setKanaMood('invite');
    setSutraLine(SUTRA_IDLE_LINES.idle ?? '');
    setKanaLine(KANA_IDLE_LINES.invite ?? '');
    setSeamColor('#34d399');
  };

  const selectSutraMood = (m: SutraMood) => {
    clearTimers();
    setActiveExchange(null);
    setPacketDir(null);
    setSutraMood(m);
    setSutraLine(SUTRA_IDLE_LINES[m] ?? SUTRA_IDLE_LINES.idle ?? '');
    setSeamColor(m === 'blush' ? '#fb7185' : m === 'unimpressed' ? '#a78bfa' : '#34d399');
  };

  const selectKanaMood = (m: KanaMood) => {
    clearTimers();
    setActiveExchange(null);
    setPacketDir(null);
    setKanaMood(m);
    setKanaLine(KANA_IDLE_LINES[m] ?? KANA_IDLE_LINES.invite ?? '');
    setSeamColor(m === 'excited' ? '#38bdf8' : '#c084fc');
  };

  const splitPct = activeExchange ? 50 : hoverSide === 'sutra' ? 56 : hoverSide === 'kana' ? 44 : 50;
  const topSplit = splitPct + 4;
  const botSplit = splitPct - 4;
  const activeExDef = activeExchange ? DUO_EXCHANGES.find((e) => e.id === activeExchange) : null;

  return (
    <section
      id="duo-story"
      data-testid="agent-duo-showcase"
      className="scroll-mt-20 space-y-6"
    >
      {/* Header Row — Zero eyebrow pills */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-3xl sm:text-5xl font-hero font-extrabold tracking-[-0.02em] leading-[1.06] text-[#0f172a] dark:text-[#f8fafc]">
            Meet Sūtra &amp; Kaṇa.
          </h2>
          <p className="text-sm text-[#475569] dark:text-slate-300">
            Two distinct agents with strict separation of authority — trigger a live exchange across the seam or hover Sūtra for her 204px spotlight.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenWorkbench('workbench')}
          className="qb-interactive shrink-0 self-start lg:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/[0.12] dark:border-white/[0.16] bg-white/75 dark:bg-white/[0.05] text-xs font-mono font-medium text-[#0f172a] dark:text-white hover:border-[#2563eb]/60 cursor-pointer transition-colors"
        >
          <span>Meet them in Workbench</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Full-Bleed Diagonal Split Cinema Stage */}
      <div
        ref={stageRef}
        onMouseLeave={() => setHoverSide(null)}
        className="relative rounded-[28px] overflow-hidden border border-black/[0.14] dark:border-white/[0.14] bg-[#04070f] shadow-[0_32px_90px_-30px_rgba(37,99,235,0.48)]"
      >
        {/* Atmospheric Split Backdrop (Desktop Diagonal Clip-Path) */}
        <div aria-hidden="true" className="hidden lg:block pointer-events-none absolute inset-0">
          {/* Sūtra Left Half Atmosphere */}
          <div
            className="absolute inset-0 transition-[clip-path] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              clipPath: `polygon(0 0, ${topSplit}% 0, ${botSplit}% 100%, 0 100%)`,
              background:
                'radial-gradient(ellipse 68% 72% at 32% 46%, rgba(16,185,129,0.22), rgba(6,78,59,0.12) 48%, rgba(4,7,15,0.98) 85%)',
            }}
          >
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(-28deg, rgba(110,231,183,0.7) 0px, rgba(110,231,183,0.7) 1px, transparent 1px, transparent 44px)',
              }}
            />
          </div>

          {/* Kaṇa Right Half Atmosphere */}
          <div
            className="absolute inset-0 transition-[clip-path] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              clipPath: `polygon(${topSplit}% 0, 100% 0, 100% 100%, ${botSplit}% 100%)`,
              background:
                'radial-gradient(ellipse 68% 72% at 72% 46%, rgba(139,92,246,0.26), rgba(56,189,248,0.12) 44%, rgba(4,7,15,0.98) 85%)',
            }}
          >
            <div
              className="absolute inset-0 opacity-[0.14]"
              style={{
                backgroundImage: 'radial-gradient(rgba(196,181,253,0.75) 1px, transparent 1px)',
                backgroundSize: '26px 26px',
              }}
            />
          </div>

          {/* Giant Drifting Devanagari Watermarks */}
          <motion.span
            style={{ y: sutraMarkY }}
            className="select-none absolute left-[4%] bottom-[16%] font-display font-black text-[12.5rem] leading-none text-emerald-300/[0.075] tracking-tight"
          >
            सूत्र
          </motion.span>
          <motion.span
            style={{ y: kanaMarkY }}
            className="select-none absolute right-[4%] bottom-[16%] font-display font-black text-[13rem] leading-none text-violet-300/[0.08] tracking-tight"
          >
            कण
          </motion.span>

          {/* Glowing Diagonal Plasma Seam */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full overflow-visible"
          >
            <line
              x1={topSplit}
              y1="0"
              x2={botSplit}
              y2="100"
              stroke={seamColor}
              strokeOpacity="0.32"
              strokeWidth="1.2"
              style={{ transition: 'all 500ms cubic-bezier(0.22,1,0.36,1)' }}
            />
            <line
              x1={topSplit}
              y1="0"
              x2={botSplit}
              y2="100"
              stroke={seamColor}
              strokeOpacity="0.88"
              strokeWidth="0.28"
              style={{ transition: 'all 500ms cubic-bezier(0.22,1,0.36,1)' }}
            />
          </svg>

          {/* Center MCP Protocol Badge anchored right on the seam */}
          <div
            className="absolute top-[42%] -translate-x-1/2 -translate-y-1/2 z-30 transition-[left] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ left: `${splitPct}%` }}
          >
            <div
              className="px-3 py-1.5 rounded-full bg-[#050914]/95 backdrop-blur-md border text-[9.5px] font-mono font-semibold text-white whitespace-nowrap shadow-[0_0_24px_rgba(0,0,0,0.65)] transition-colors duration-300"
              style={{
                borderColor: packetDir ? seamColor : 'rgba(255,255,255,0.18)',
                boxShadow: packetDir ? `0 0 26px ${seamColor}66` : '0 0 24px rgba(0,0,0,0.65)',
              }}
            >
              POST /api/mcp · Ed25519
            </div>
          </div>

          {/* Animated Cross-Seam Energy Packet (passes cleanly behind the badge; HTML transform only!) */}
          <AnimatePresence>
            {packetDir && (
              <motion.div
                key={`${activeExchange}-${exchangeStep}-${packetDir}`}
                initial={{
                  opacity: 0,
                  x: packetDir === 'kana-to-sutra' ? '18vw' : '-18vw',
                  scale: 0.7,
                }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  x: packetDir === 'kana-to-sutra' ? '-18vw' : '18vw',
                  scale: [0.7, 1.25, 1, 0.7],
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeInOut' }}
                className={`absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1 ${
                  packetDir === 'kana-to-sutra' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <span
                  className="block w-14 h-[3px] rounded-full"
                  style={{
                    background:
                      packetDir === 'kana-to-sutra'
                        ? `linear-gradient(90deg, ${seamColor}, transparent)`
                        : `linear-gradient(270deg, ${seamColor}, transparent)`,
                  }}
                />
                <span
                  className="block w-3 h-3 rounded-full"
                  style={{
                    backgroundColor: seamColor,
                    boxShadow: `0 0 18px 4px ${seamColor}`,
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Two Character Stage Halves */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 min-h-[430px]">
          {/* LEFT HALF: Sūtra */}
          <div
            onMouseEnter={() => setHoverSide('sutra')}
            className={`relative p-7 sm:p-10 lg:pr-14 flex flex-col justify-between gap-6 transition-opacity duration-300 ${
              hoverSide === 'kana' && !activeExchange ? 'lg:opacity-65' : 'opacity-100'
            } bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.2),transparent_65%)] lg:bg-none`}
          >
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
              <div className="shrink-0 relative">
                <SutraAvatar mood={sutraMood} size={168} expandOnHover quickFirstBlink />
              </div>

              <div className="space-y-3 text-center sm:text-left min-w-0 pt-1">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h3 className="font-hero font-extrabold text-3xl sm:text-4xl tracking-[-0.02em] text-white leading-none">
                      Sūtra
                    </h3>
                    <span className="text-lg font-display font-semibold text-emerald-300/90">
                      सूत्र
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[11px] font-mono">
                    <span className="text-emerald-200/90">&ldquo;thread&rdquo; · Compute authority</span>
                    <span className="hidden sm:inline opacity-35 text-white">·</span>
                    <span className="text-sky-300">PySCF 2.9.0 · 9 actions</span>
                  </div>
                </div>

                {/* Live Voice Line */}
                <div className="relative rounded-r-xl border-l-2 border-emerald-400 bg-white/[0.045] backdrop-blur-sm px-3.5 py-2.5 text-left">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={sutraLine}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22 }}
                      data-testid="duo-sutra-line"
                      className="text-xs sm:text-[12.5px] leading-relaxed text-slate-100"
                    >
                      &ldquo;{sutraLine}&rdquo;
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Sūtra Mood Strip */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono text-slate-400">Preview mood (9 live portraits)</div>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Preview Sūtra mood">
                {SUTRA_DEMO_MOODS.map((m) => {
                  const active = sutraMood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`landing-sutra-mood-${m.id}`}
                      onClick={() => selectSutraMood(m.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'border-emerald-400/80 bg-emerald-500/28 text-white font-semibold shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                          : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-emerald-400/40 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Seam Divider */}
          <div className="lg:hidden flex items-center justify-center px-6 py-2">
            <div className="h-px flex-1 bg-white/15" />
            <span className="px-3 py-1 rounded-full border border-white/15 bg-black/60 text-[9.5px] font-mono text-sky-200">
              POST /api/mcp · Ed25519
            </span>
            <div className="h-px flex-1 bg-white/15" />
          </div>

          {/* RIGHT HALF: Kaṇa */}
          <div
            onMouseEnter={() => setHoverSide('kana')}
            className={`relative p-7 sm:p-10 lg:pl-14 flex flex-col justify-between gap-6 transition-opacity duration-300 ${
              hoverSide === 'sutra' && !activeExchange ? 'lg:opacity-65' : 'opacity-100'
            } bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.22),transparent_65%)] lg:bg-none`}
          >
            <div className="flex flex-col sm:flex-row-reverse items-center sm:items-start gap-6">
              {/* Luminous concentric halo ring so 132px SVG matches Sūtra's visual weight */}
              <div className="shrink-0 relative flex items-center justify-center w-[168px] h-[168px]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border border-violet-400/20 bg-[radial-gradient(circle,rgba(139,92,246,0.22)_0%,transparent_68%)]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-sky-400/25"
                />
                <KanaMascot mood={kanaMood} size={132} />
              </div>

              <div className="space-y-3 text-center sm:text-right min-w-0 pt-1 flex-1">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
                    <span className="text-lg font-display font-semibold text-violet-300/90">
                      कण
                    </span>
                    <h3 className="font-hero font-extrabold text-3xl sm:text-4xl tracking-[-0.02em] text-white leading-none">
                      Kaṇa
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 text-[11px] font-mono">
                    <span className="text-sky-300">Zero compute · 3-layer guard</span>
                    <span className="hidden sm:inline opacity-35 text-white">·</span>
                    <span className="text-violet-200/90">&ldquo;tiny particle&rdquo; · Tutor</span>
                  </div>
                </div>

                {/* Live Voice Line */}
                <div className="relative rounded-l-xl border-r-2 border-violet-400 bg-white/[0.045] backdrop-blur-sm px-3.5 py-2.5 text-left sm:text-right">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={kanaLine}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22 }}
                      data-testid="duo-kana-line"
                      className="text-xs sm:text-[12.5px] leading-relaxed text-slate-100"
                    >
                      &ldquo;{kanaLine}&rdquo;
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Kaṇa Mood Strip */}
            <div className="space-y-1.5 sm:text-right">
              <div className="text-[10px] font-mono text-slate-400">Preview mood (eye-tracking SVG)</div>
              <div className="flex flex-wrap sm:justify-end gap-1" role="group" aria-label="Preview Kaṇa mood">
                {KANA_DEMO_MOODS.map((m) => {
                  const active = kanaMood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`landing-kana-mood-${m.id}`}
                      onClick={() => selectKanaMood(m.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'border-violet-400/80 bg-violet-500/28 text-white font-semibold shadow-[0_0_16px_rgba(139,92,246,0.3)]'
                          : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-violet-400/40 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Docked Live Exchange Bar */}
        <div className="relative z-20 border-t border-white/10 bg-[#040812]/92 backdrop-blur-md px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-semibold text-white">
              Play exchange
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {DUO_EXCHANGES.map((ex) => {
                const active = activeExchange === ex.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    data-testid={`duo-exchange-${ex.id}`}
                    onClick={() => playExchange(ex.id)}
                    className={`qb-interactive inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono border cursor-pointer transition-all ${
                      active
                        ? 'text-white font-semibold'
                        : 'border-white/14 bg-white/[0.05] text-slate-200 hover:border-white/30 hover:text-white'
                    }`}
                    style={
                      active
                        ? {
                            borderColor: ex.accent,
                            backgroundColor: `${ex.accent}2e`,
                            boxShadow: `0 0 18px ${ex.accent}33`,
                          }
                        : undefined
                    }
                  >
                    <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    {ex.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-[10.5px] font-mono text-slate-400">
            {activeExDef ? (
              <div className="flex items-center gap-1.5" aria-label="Exchange progress">
                {activeExDef.steps.map((_, i) => (
                  <span
                    key={i}
                    className="w-1.5 h-1.5 rounded-full transition-colors"
                    style={{
                      backgroundColor: i <= exchangeStep ? activeExDef.accent : 'rgba(255,255,255,0.2)',
                    }}
                  />
                ))}
                <button
                  type="button"
                  onClick={resetDuo}
                  aria-label="Reset exchange"
                  className="ml-1 inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset
                </button>
              </div>
            ) : (
              <span>Deterministic preview · no LLM call</span>
            )}
          </div>
        </div>
      </div>

      {/* Flush Hairline 3-Column Spec Strip (Zero Box Soup!) */}
      <div className="grid grid-cols-1 md:grid-cols-3 border-t border-black/[0.1] dark:border-white/[0.1] divide-y md:divide-y-0 md:divide-x divide-black/[0.09] dark:divide-white/[0.09]">
        {[
          {
            num: '01',
            icon: Cpu,
            accent: 'text-emerald-600 dark:text-emerald-400',
            title: 'Split compute authority',
            body: 'Sūtra executes HF/B3LYP/PBE/PBE0 on PySCF 2.9.0 & 9 site actions. Kaṇa holds zero compute tools and never guesses values.',
          },
          {
            num: '02',
            icon: ShieldCheck,
            accent: 'text-violet-600 dark:text-violet-400',
            title: '3-layer numeric firewall',
            body: 'Pre-LLM intent router, ASK_SUTRA token handoff, and post-LLM numeric audit block hallucinated chemistry numbers.',
          },
          {
            num: '03',
            icon: Compass,
            accent: 'text-sky-600 dark:text-sky-400',
            title: 'Agent Link & guided UI',
            body: 'Direct POST /api/mcp backchannel keeps Sūtra’s composer clean, with allowlisted /workbench highlights & sessionStorage memory.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.num} className="py-4 md:px-6 first:md:pl-0 last:md:pr-0 space-y-1">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-[#0f172a] dark:text-white">
                <Icon className={`w-3.5 h-3.5 ${item.accent} shrink-0`} aria-hidden="true" />
                <span>{item.title}</span>
              </div>
              <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                {item.body}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};

/* ==========================================================================
   BAND 2: #agents-story — Interactive Curved SVG Constellation Topology
   ========================================================================== */

interface NodeDef {
  id: string;
  label: string;
  tag: string;
  color: string;
  x: number; // viewBox 0..1000 x 0..440
  y: number;
  detail: string;
}

const CONSTELLATION_NODES: NodeDef[] = [
  {
    id: 'kana',
    label: 'Kaṇa (Tutor)',
    tag: 'Zero-Compute Guide',
    color: '#c084fc',
    x: 115,
    y: 215,
    detail: 'Zero-tool tutor, tour guide, and /workbench highlighter. Routes chemistry requests to Sūtra via direct MCP or consent-gated relay with a 3-layer numeric firewall.',
  },
  {
    id: 'coordinator',
    label: 'Sūtra (Coordinator)',
    tag: 'Front Agent',
    color: '#4285F4',
    x: 345,
    y: 215,
    detail: 'Parses intent, enforces fail-closed physics boundaries, gates partner consent, and synthesizes final PySCF observables verbatim.',
  },
  {
    id: 'calc',
    label: 'Calculation Specialist',
    tag: 'Local Specialist',
    color: '#10b981',
    x: 595,
    y: 95,
    detail: 'Resolves PubChem 3D coordinates, runs HF/B3LYP/PBE/PBE0 with ECPs (Z=37..86), verifies Molden round-trips, prepares PDFs.',
  },
  {
    id: 'bench',
    label: 'Benchmark Specialist',
    tag: 'Local Specialist',
    color: '#f59e0b',
    x: 595,
    y: 340,
    detail: 'Executes confirmation-gated multi-molecule matrices and exports structured CSV/JSON energy, gap, and dipole trends.',
  },
  {
    id: 'citeguard',
    label: 'CiteGuard Desk',
    tag: 'External Peer',
    color: '#8b5cf6',
    x: 860,
    y: 120,
    detail: 'Cross-origin Open Agentic Web partner at citeguard-desk.netlify.app for DOI retraction checks and Open Access audits.',
  },
  {
    id: 'factcheck',
    label: 'Quantum Fact-Checker',
    tag: 'Cross-Origin Peer',
    color: '#22d3ee',
    x: 860,
    y: 320,
    detail: 'Independent companion HTTPS origin (quantum-factcheck-tau.vercel.app) calling POST /api/mcp and verifying Ed25519 receipts in Web Crypto.',
  },
];

const CONSTELLATION_EDGES: Array<{ from: number; to: number; path: string; color: string }> = [
  { from: 0, to: 1, path: 'M 115 215 L 345 215', color: '#c084fc' },
  { from: 1, to: 2, path: 'M 345 215 Q 455 95 595 95', color: '#10b981' },
  { from: 1, to: 3, path: 'M 345 215 Q 455 340 595 340', color: '#f59e0b' },
  { from: 1, to: 4, path: 'M 345 215 Q 605 175 860 120', color: '#8b5cf6' },
  { from: 2, to: 4, path: 'M 595 95 Q 725 85 860 120', color: '#38bdf8' },
  { from: 5, to: 1, path: 'M 860 320 Q 590 250 345 215', color: '#22d3ee' },
];

interface ScenarioStep {
  node: number;
  edgeIdx: number | null;
  label: string;
  ms: string;
  payload: string;
}

const CONSTELLATION_SCENARIOS: Array<{
  id: string;
  label: string;
  summary: string;
  steps: ScenarioStep[];
}> = [
  {
    id: 'kana',
    label: 'Kaṇa ↔ MCP',
    summary: 'Zero-hallucination handoff over direct Streamable HTTP /api/mcp logged in Agent Link.',
    steps: [
      { node: 0, edgeIdx: null, label: 'Pre-LLM firewall', ms: '2 ms', payload: 'shouldDelegateToSutra("check gold at B3LYP/def2-svp") -> true' },
      { node: 1, edgeIdx: 0, label: 'POST /api/mcp', ms: '1,840 ms', payload: '{ jsonrpc: "2.0", method: "tools/call", name: "verify_molecule_properties", args: { molecule: "Au" } }' },
      { node: 2, edgeIdx: 1, label: 'Signed receipt', ms: '42 ms', payload: '{ engine: "PySCF 2.9.0", basis: "def2-svp", receipt: "Ed25519 VALID" }' },
    ],
  },
  {
    id: 'glycine',
    label: 'Glycine B3LYP',
    summary: 'Auto-resolves PubChem CID 750 → PySCF DFT → Molden audit → PDF button.',
    steps: [
      { node: 1, edgeIdx: null, label: 'Parse request', ms: '120 ms', payload: '{ intent: "calculate", target: "glycine", method: "B3LYP", basis: "6-31g*" }' },
      { node: 2, edgeIdx: 1, label: 'PubChem 3D + PySCF', ms: '2,439 ms', payload: '{ cid: 750, energy_hartree: -284.413885, gap_ev: 6.614, status: "pass" }' },
      { node: 1, edgeIdx: 1, label: 'PDF & response', ms: '80 ms', payload: 'website_prepare_report_pdf({ molecule: "glycine", format: "matplotlib" })' },
    ],
  },
  {
    id: 'factcheck',
    label: 'Fact-Checker',
    summary: 'Second HTTPS origin refutes a hallucinated H₂O claim using Ed25519 Web Crypto.',
    steps: [
      { node: 5, edgeIdx: null, label: 'External claim', ms: 'client', payload: 'Claim: "Water HF/sto-3g energy -76.42 Ha, dipole 2.95 D"' },
      { node: 1, edgeIdx: 5, label: 'MCP oracle check', ms: '310 ms', payload: 'computed: { energy_ha: -74.9629466565, dipole_d: 1.725702, ok: false }' },
      { node: 5, edgeIdx: 5, label: 'REFUTED badge', ms: 'Web Crypto', payload: 'receipt_verification: "Ed25519 VALID (Web Crypto)" -> REFUTED' },
    ],
  },
  {
    id: 'bench',
    label: '5×2 Benchmark',
    summary: 'Confirmation-gated batch across HF and B3LYP with CSV/JSON exports.',
    steps: [
      { node: 1, edgeIdx: null, label: 'Confirm dialog', ms: 'gated', payload: 'Dialog: "Run Quantum Chemistry Benchmark? [Confirm] [Cancel]"' },
      { node: 3, edgeIdx: 2, label: 'Execute matrix', ms: '4,820 ms', payload: '{ runs: 10, methods: ["HF/sto-3g", "B3LYP/6-31g*"], csv: "/api/results/csv" }' },
      { node: 1, edgeIdx: 2, label: 'Trend summary', ms: '60 ms', payload: 'Returned ranked HOMO–LUMO gaps and dipole deviations verbatim.' },
    ],
  },
  {
    id: 'citeguard',
    label: 'CiteGuard Peer',
    summary: 'Cross-origin A2A handoff behind visitor consent to audit DOI citations.',
    steps: [
      { node: 1, edgeIdx: null, label: 'Consent gate', ms: 'paused', payload: 'Dialog: "Contact CiteGuard Desk on your behalf? [Allow] [Decline]"' },
      { node: 4, edgeIdx: 3, label: 'DOI audit', ms: '890 ms', payload: '{ peer: "citeguard-desk.netlify.app", check: "retraction + OpenAlex OA" }' },
      { node: 2, edgeIdx: 4, label: 'Cross-check calc', ms: '620 ms', payload: 'Re-verified referenced molecule observables on PySCF 2.9.0.' },
    ],
  },
  {
    id: 'refusal',
    label: 'CCSD(T) Refusal',
    summary: 'Stops unsupported post-HF methods fail-closed without hallucinating.',
    steps: [
      { node: 1, edgeIdx: null, label: 'Boundary check', ms: '14 ms', payload: 'supported_methods = ["HF", "B3LYP", "PBE", "PBE0"] -> CCSD(T) rejected' },
      { node: 1, edgeIdx: null, label: 'Honest fallback', ms: '45 ms', payload: '{ refused: true, alternatives: ["B3LYP/6-31g*", "PBE0/def2-svp"] }' },
    ],
  },
];

export const AgentsConstellationBand: React.FC = () => {
  const [scenarioId, setScenarioId] = useState('glycine');
  const [stepIdx, setStepIdx] = useState(1);
  const [playing, setPlaying] = useState(false);

  const scenario = CONSTELLATION_SCENARIOS.find((s) => s.id === scenarioId) ?? CONSTELLATION_SCENARIOS[0];
  const currentStep = scenario.steps[stepIdx] ?? scenario.steps[0];
  const activeNode = CONSTELLATION_NODES[currentStep.node] ?? CONSTELLATION_NODES[0];

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= scenario.steps.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1700);
    return () => window.clearInterval(id);
  }, [playing, scenario.steps.length]);

  return (
    <section id="agents-story" className="scroll-mt-20 space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="max-w-3xl space-y-2">
            <h2 className="text-3xl sm:text-5xl font-hero font-extrabold tracking-[-0.02em] leading-[1.06] text-[#0f172a] dark:text-[#f8fafc]">
              Six nodes wired in the open.
            </h2>
            <p className="text-sm text-[#475569] dark:text-slate-300">
              Click any node or replay a recorded trace to watch real handoffs fire across Kaṇa, Sūtra, local specialists, and both live HTTPS peers — zero hidden prompts.
            </p>
          </div>
          <div className="text-[11px] font-mono text-[#64748b] dark:text-slate-400 shrink-0">
            01 / 04 · Visible multi-agent &amp; cross-origin topology
          </div>
        </div>

        {/* Scenario Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {CONSTELLATION_SCENARIOS.map((sc) => {
            const on = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                data-testid={`trace-scenario-${sc.id}`}
                onClick={() => {
                  setScenarioId(sc.id);
                  setStepIdx(0);
                  setPlaying(true);
                }}
                className={`px-3 py-1.5 rounded-md text-[11px] font-mono border cursor-pointer transition-colors ${
                  on
                    ? 'border-[#2563eb] bg-[#2563eb] text-white font-semibold'
                    : 'border-black/[0.1] dark:border-white/[0.14] bg-white/70 dark:bg-white/[0.04] text-[#334155] dark:text-slate-200 hover:border-[#2563eb]/60'
                }`}
              >
                {sc.label}
              </button>
            );
          })}
          <button
            type="button"
            data-testid="trace-play-btn"
            aria-label={playing ? 'Pause replay' : 'Play replay'}
            onClick={() => {
              if (!playing && stepIdx >= scenario.steps.length - 1) setStepIdx(0);
              setPlaying((p) => !p);
            }}
            className="p-1.5 rounded-md border border-black/[0.12] dark:border-white/[0.16] bg-white dark:bg-[#0d1424] text-[#0f172a] dark:text-white cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            aria-label="Reset trace"
            onClick={() => {
              setPlaying(false);
              setStepIdx(0);
            }}
            className="p-1.5 rounded-md border border-black/[0.12] dark:border-white/[0.16] bg-white dark:bg-[#0d1424] text-[#0f172a] dark:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Full-Width Interactive Obsidian Constellation Stage */}
      <div className="relative rounded-3xl overflow-hidden border border-black/[0.12] dark:border-white/[0.14] bg-[#070b14] shadow-[0_28px_80px_-30px_rgba(37,99,235,0.45)]">
        {/* Subtle optical mesh backdrop photo at low opacity for true depth */}
        <img
          src="/images/agents-mesh.webp"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-22 mix-blend-screen"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(56,189,248,0.09),transparent_65%)]"
        />

        {/* Desktop Interactive SVG Graph */}
        <div className="relative hidden md:block h-[400px] w-full">
          <svg viewBox="0 0 1000 440" className="w-full h-full">
            <defs>
              <filter id="suksma-glow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Curved Bezier Links + Active Racing Photon Pulse */}
            {CONSTELLATION_EDGES.map((edge, idx) => {
              const isEdgeActive = currentStep.edgeIdx === idx;
              return (
                <g key={edge.path}>
                  <path
                    d={edge.path}
                    fill="none"
                    stroke={isEdgeActive ? edge.color : 'rgba(148,163,184,0.22)'}
                    strokeWidth={isEdgeActive ? 2.6 : 1.4}
                    strokeDasharray={isEdgeActive ? 'none' : '5 6'}
                    style={{ transition: 'stroke 300ms ease, stroke-width 300ms ease' }}
                  />
                  {isEdgeActive && (
                    <circle r="5.5" fill={edge.color} filter="url(#suksma-glow)">
                      <animateMotion dur="1.35s" repeatCount="indefinite" path={edge.path} />
                    </circle>
                  )}
                </g>
              );
            })}

            {/* Interactive Nodes */}
            {CONSTELLATION_NODES.map((node, idx) => {
              const active = idx === currentStep.node;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setPlaying(false);
                    const matchIdx = scenario.steps.findIndex((s) => s.node === idx);
                    if (matchIdx >= 0) setStepIdx(matchIdx);
                    else {
                      const nextSc =
                        idx === 0
                          ? 'kana'
                          : idx === 3
                            ? 'bench'
                            : idx === 4
                              ? 'citeguard'
                              : idx === 5
                                ? 'factcheck'
                                : 'glycine';
                      setScenarioId(nextSc);
                      setStepIdx(idx === 1 ? 0 : 1);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPlaying(false);
                      const nextSc =
                        idx === 0
                          ? 'kana'
                          : idx === 3
                            ? 'bench'
                            : idx === 4
                              ? 'citeguard'
                              : idx === 5
                                ? 'factcheck'
                                : 'glycine';
                      setScenarioId(nextSc);
                      setStepIdx(idx === 1 ? 0 : 1);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {active && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r="44"
                      fill={node.color}
                      opacity="0.18"
                      filter="url(#suksma-glow)"
                    />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={active ? 28 : 22}
                    fill="#0b1224"
                    stroke={node.color}
                    strokeWidth={active ? 3 : 1.75}
                    style={{ transition: 'all 260ms ease' }}
                  />
                  <circle cx={node.x} cy={node.y} r="6.5" fill={node.color} />
                  <text
                    x={node.x}
                    y={node.y + 46}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="14"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    x={node.x}
                    y={node.y + 64}
                    textAnchor="middle"
                    fill={node.color}
                    fontSize="10.5"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {node.tag}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Mobile Node Strip */}
        <div className="relative md:hidden p-4 grid grid-cols-2 gap-2">
          {CONSTELLATION_NODES.map((node, idx) => {
            const active = idx === currentStep.node;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  const nextSc =
                    idx === 0
                      ? 'kana'
                      : idx === 3
                        ? 'bench'
                        : idx === 4
                          ? 'citeguard'
                          : idx === 5
                            ? 'factcheck'
                            : 'glycine';
                  setScenarioId(nextSc);
                  setStepIdx(idx === 1 ? 0 : 1);
                }}
                className={`text-left rounded-xl p-3 border transition-colors ${
                  active ? 'bg-white/[0.1] border-white/30' : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="text-[10px] font-mono" style={{ color: node.color }}>
                  {node.tag}
                </div>
                <div className="text-xs font-display font-bold text-white mt-0.5">{node.label}</div>
              </button>
            );
          })}
        </div>

        {/* Bottom Docked Glass HUD Inspector */}
        <div className="relative border-t border-white/10 bg-[#050912]/90 backdrop-blur-md px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span
                className="px-2 py-0.5 rounded-full text-white font-semibold"
                style={{ backgroundColor: activeNode.color }}
              >
                {activeNode.label}
              </span>
              <span className="text-slate-400">
                Recorded step {stepIdx + 1}/{scenario.steps.length} · {currentStep.ms}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{activeNode.detail}</p>
          </div>
          <code className="lg:max-w-[54%] rounded-lg border border-white/10 bg-black/50 px-3.5 py-2.5 text-[11px] font-mono text-emerald-300 overflow-x-auto break-words">
            {currentStep.payload}
          </code>
        </div>
      </div>
    </section>
  );
};

/* ==========================================================================
   BAND 3: #physics-story — Reversed Sticky Orbital Ladder + Watermarked Chapters
   ========================================================================== */

const WATER_COMPARE = {
  'hf-sto3g': {
    label: 'HF / sto-3g',
    energy: '-74.962947 Ha',
    homo: -10.65,
    lumo: 16.48,
    gap: 27.125,
    dipole: 1.726,
    deltaExp: '-0.124 D vs exp',
    time: '0.034 s',
  },
  'b3lyp-631gs': {
    label: 'B3LYP / 6-31g*',
    energy: '-76.408393 Ha',
    homo: -7.94,
    lumo: 1.79,
    gap: 9.732,
    dipole: 2.08,
    deltaExp: '+0.230 D vs exp',
    time: '0.333 s',
  },
} as const;

const PHYSICS_CHAPTERS = [
  {
    num: '01',
    icon: Cpu,
    title: 'PySCF 2.9.0 Primary Engine',
    body: 'Genuine libcint / libxc Gaussian-basis RHF, UHF, B3LYP, PBE, and PBE0 across sto-3g, 3-21g, 6-31g*, def2-svp, def2-tzvp, and cc-pvdz — including Stuttgart-Dresden ECPs for Z=37..86 (Ag, Au, Pt).',
  },
  {
    num: '02',
    icon: ShieldCheck,
    title: 'qc-iodata 1.0.1 Wavefunction Audit',
    body: 'Every PySCF calculation hashes the full Molden wavefunction (SHA-256) and checks AO normalization and ordered MO eigenvalues (max |ΔE| ≤ 1e-4 Ha).',
  },
  {
    num: '03',
    icon: Atom,
    title: 'All 118 Elements + PubChem 3D',
    body: 'Preset molecules, periodic atoms H → Og, auto-resolved PubChem 3D compounds up to 25 atoms with CID provenance, or pasted custom XYZ geometries.',
  },
  {
    num: '04',
    icon: CheckCircle2,
    title: 'Fail-Closed Scientific Boundaries',
    body: 'Built-in TS solver backs up HF/B3LYP offline, while unsupported theories (MP2, CCSD(T), geometry optimization, >25 atoms) refuse clearly instead of guessing.',
  },
];

export const PhysicsEditorialBand: React.FC<{
  onOpenWorkbench: (tab?: 'workbench' | 'benchmarks' | 'pipeline' | 'protocol') => void;
}> = ({ onOpenWorkbench }) => {
  const [mode, setMode] = useState<keyof typeof WATER_COMPARE>('hf-sto3g');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start end', 'end start'],
  });
  const orbY = useTransform(scrollYProgress, [0, 1], [-18, 18]);

  const active = WATER_COMPARE[mode];
  const minEv = -14;
  const maxEv = 20;
  const toPct = (ev: number) => ((maxEv - ev) / (maxEv - minEv)) * 100;
  const homoTop = toPct(active.homo);
  const lumoTop = toPct(active.lumo);
  const expPct = (1.85 / 2.4) * 100;
  const dipPct = (active.dipole / 2.4) * 100;

  return (
    <section id="physics-story" className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
      {/* Left: Monumental Watermarked Numbered Chapters (Zero 2×2 Box Soup!) */}
      <div className="lg:col-span-6 space-y-6">
        <div className="space-y-2.5">
          <h2 className="text-3xl sm:text-5xl font-hero font-extrabold tracking-[-0.02em] leading-[1.05] text-[#0f172a] dark:text-[#f8fafc]">
            Real SCF &amp; DFT. Never guessed.
          </h2>
          <div className="text-[11px] font-mono text-[#64748b] dark:text-slate-400">
            02 / 04 · Deterministic HF &amp; DFT electronic structure
          </div>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onOpenWorkbench('pipeline')}
              className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#2563eb] dark:text-[#7dd3fc]" aria-hidden="true" />
              Inspect Solver Pipeline
            </button>
            <button
              type="button"
              onClick={() => onOpenWorkbench('benchmarks')}
              className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
              Open Benchmarks
            </button>
          </div>
        </div>

        <div className="border-t border-black/[0.12] dark:border-white/[0.12]">
          {PHYSICS_CHAPTERS.map((ch) => {
            const Icon = ch.icon;
            return (
              <div
                key={ch.num}
                className="relative py-6 border-b border-black/[0.09] dark:border-white/[0.1] overflow-hidden"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -right-2 -top-3 font-hero font-extrabold text-[5.2rem] leading-none text-black/[0.045] dark:text-white/[0.045]"
                >
                  {ch.num}
                </span>
                <div className="relative flex items-start gap-4 pr-14">
                  <div className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center border border-emerald-500/25 bg-emerald-500/10">
                    <Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-display font-bold text-[#0f172a] dark:text-white">
                      {ch.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed">
                      {ch.body}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Sticky Live HOMO–LUMO Energy Ladder + Parallax Orbital Plate */}
      <div ref={stageRef} className="lg:col-span-6 lg:sticky lg:top-20 space-y-4">
        <div className="rounded-3xl overflow-hidden border border-black/[0.12] dark:border-white/[0.14] bg-[#080d19] shadow-[0_26px_70px_-28px_rgba(16,185,129,0.34)]">
          {/* Parallax 2p orbital plate */}
          <div className="relative h-48 sm:h-56 w-full overflow-hidden">
            <motion.img
              src="/images/orbital-glass.webp"
              alt="Frosted glass 3D quantum p-orbital electron density lobes"
              style={{ y: orbY, scale: 1.12, willChange: 'transform' }}
              className="w-full h-full object-cover block"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#080d19] via-[#080d19]/25 to-transparent"
            />
            <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-[#090e1b]/80 border border-white/15 text-[10.5px] font-mono text-sky-300">
                Water (H₂O) · Live Gap Switcher
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#090e1b]/85 border border-white/15">
                {(['hf-sto3g', 'b3lyp-631gs'] as const).map((id) => {
                  const on = mode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`physics-toggle-${id}`}
                      onClick={() => setMode(id)}
                      className={`relative px-2.5 py-1 rounded-md text-[10.5px] font-mono cursor-pointer transition-colors ${
                        on ? 'text-white font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {on && (
                        <motion.span
                          layoutId="physics-ladder-pill"
                          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                          className="absolute inset-0 rounded-md bg-emerald-500/30 border border-emerald-400/50 -z-10"
                        />
                      )}
                      {WATER_COMPARE[id].label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Animated Physical HOMO–LUMO Energy Ladder */}
          <div className="p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-7">
                <div className="relative h-52 rounded-xl border border-white/10 bg-[#050912] p-4">
                  {/* Zero-eV dashed line */}
                  <div
                    className="absolute left-3 right-3 border-t border-dashed border-white/15 text-[9.5px] font-mono text-slate-500"
                    style={{ top: `${toPct(0)}%` }}
                  >
                    <span className="-top-3.5 right-0 absolute">0 eV</span>
                  </div>

                  {/* Shaded HOMO–LUMO Gap Band that physically compresses */}
                  <motion.div
                    className="absolute left-12 right-12 rounded-sm bg-gradient-to-b from-amber-500/20 via-sky-500/10 to-sky-500/25 border-x border-sky-400/25 flex items-center justify-center"
                    animate={{
                      top: `${lumoTop}%`,
                      height: `${Math.max(4, homoTop - lumoTop)}%`,
                    }}
                    transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                  >
                    <span className="text-[11px] font-mono font-bold text-white bg-[#050912]/80 px-2 py-0.5 rounded tabular-nums">
                      ΔE = {active.gap.toFixed(3)} eV
                    </span>
                  </motion.div>

                  {/* LUMO rung */}
                  <motion.div
                    className="absolute left-6 right-6 h-[2.5px] bg-amber-400 rounded-full shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                    animate={{ top: `${lumoTop}%` }}
                    transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                  >
                    <span className="absolute -top-4 left-0 text-[10px] font-mono font-semibold text-amber-300 tabular-nums">
                      LUMO {active.lumo.toFixed(2)} eV
                    </span>
                  </motion.div>

                  {/* HOMO rung */}
                  <motion.div
                    className="absolute left-6 right-6 h-[2.5px] bg-sky-400 rounded-full shadow-[0_0_10px_rgba(56,189,248,0.7)]"
                    animate={{ top: `${homoTop}%` }}
                    transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                  >
                    <span className="absolute top-1.5 left-0 text-[10px] font-mono font-semibold text-sky-300 tabular-nums">
                      HOMO {active.homo.toFixed(2)} eV
                    </span>
                  </motion.div>
                </div>
              </div>

              <div className="sm:col-span-5 space-y-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-400">Total Energy</div>
                  <div className="font-hero font-bold text-2xl text-white tabular-nums">{active.energy}</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-400">Dipole Moment</div>
                  <div className="font-hero font-bold text-2xl text-sky-300 tabular-nums">{active.dipole.toFixed(3)} D</div>
                  <div className="text-[10px] font-mono text-emerald-400">{active.deltaExp}</div>
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  Built-in TS reference · {active.time}
                </div>
              </div>
            </div>

            {/* Dipole Scale vs Experiment */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="relative h-2 rounded-full bg-white/10">
                <div
                  className="absolute -top-1 -bottom-1 w-[2px] bg-emerald-400 rounded-full"
                  style={{ left: `${expPct}%` }}
                />
                <motion.div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-white shadow"
                  animate={{ left: `${dipPct}%` }}
                  transition={{ type: 'spring', stiffness: 240, damping: 22 }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                <span>0.00 D</span>
                <span className="text-emerald-400">Exp: 1.85 D</span>
                <span>2.40 D</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ==========================================================================
   BAND 4: #protocol-story — Split-Screen IDE Oracle Console (Syntax Colored!)
   ========================================================================== */

interface DiscoveryItem {
  label: string;
  href: string;
  note: string;
}

const renderHighlightedJson = (raw: string): React.ReactNode => {
  const lines = raw.split('\n');
  return lines.map((line, i) => {
    const m = line.match(/^(\s*)"([^"]+)":\s*(.*)$/);
    if (!m) {
      return (
        <div key={i} className="whitespace-pre">
          {line}
        </div>
      );
    }
    const [, indent, key, rest] = m;
    const isStr = rest.startsWith('"');
    const isBool = /^(true|false|null)/.test(rest);
    const isNum = /^-?\d/.test(rest);
    const valClass = isStr
      ? 'text-emerald-300'
      : isBool
        ? 'text-amber-300'
        : isNum
          ? 'text-violet-300'
          : 'text-slate-200';
    return (
      <div key={i} className="whitespace-pre">
        {indent}
        <span className="text-sky-300">&quot;{key}&quot;</span>
        <span className="text-slate-400">: </span>
        <span className={valClass}>{rest}</span>
      </div>
    );
  });
};

export const ProtocolConsoleBand: React.FC<{
  items: DiscoveryItem[];
  githubUrl: string;
  onOpenProtocol: () => void;
}> = ({ items, githubUrl, onOpenProtocol }) => {
  const [selected, setSelected] = useState<DiscoveryItem>(items[2] ?? items[0]);
  const [preview, setPreview] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [embedCopied, setEmbedCopied] = useState<boolean>(false);
  const [mcpPing, setMcpPing] = useState<{ ms: number; tools: string[]; error?: string } | null>(null);
  const [pinging, setPinging] = useState(false);

  const loadItem = async (item: DiscoveryItem) => {
    setSelected(item);
    setLoading(true);
    try {
      const resp = await fetch(item.href);
      const text = await resp.text();
      if (item.href.endsWith('.json')) {
        try {
          setPreview(JSON.stringify(JSON.parse(text), null, 2).slice(0, 2600));
        } catch {
          setPreview(text.slice(0, 2600));
        }
      } else {
        setPreview(text.slice(0, 2600));
      }
    } catch (err) {
      setPreview(`Failed to fetch ${item.href}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadItem(selected);
    // Load initial endpoint preview once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pingMcp = async () => {
    setPinging(true);
    const t0 = performance.now();
    try {
      const resp = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      const data = await resp.json();
      const tools = Array.isArray(data?.result?.tools)
        ? data.result.tools.map((t: { name: string }) => t.name)
        : [];
      setMcpPing({ ms: Math.round(performance.now() - t0), tools });
    } catch (err) {
      setMcpPing({ ms: Math.round(performance.now() - t0), tools: [], error: String(err) });
    } finally {
      setPinging(false);
    }
  };

  const copyCurl = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://suksma-alpha.vercel.app';
    await navigator.clipboard?.writeText(`curl -sS ${origin}${selected.href}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const embedSnippet = `<script src="https://suksma-alpha.vercel.app/embed/verify-receipt.js"></script>\n<suksma-receipt-badge molecule="water" method="HF" basis="sto-3g"></suksma-receipt-badge>`;

  const copyEmbed = async () => {
    await navigator.clipboard?.writeText(embedSnippet).catch(() => {});
    setEmbedCopied(true);
    setTimeout(() => setEmbedCopied(false), 1600);
  };

  return (
    <section id="protocol-story" className="scroll-mt-20 space-y-5">
      {/* Unified Split Console Window with Angled Crystal Masthead */}
      <div className="rounded-3xl overflow-hidden border border-black/[0.12] dark:border-white/[0.14] bg-[#070b14] shadow-[0_30px_80px_-30px_rgba(139,92,246,0.36)]">
        {/* Diagonal Masthead Strip */}
        <div className="relative overflow-hidden border-b border-white/10 min-h-[175px] flex items-end">
          <img
            src="/images/protocol-vault.webp"
            alt="Smoked-glass hexagonal optical crystal in a brushed titanium gimbal ring"
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#070b14] via-[#070b14]/88 to-[#070b14]/35"
          />
          <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-3xl sm:text-5xl font-hero font-extrabold tracking-[-0.02em] leading-[1.04] text-white">
                Inspect every public contract live.
              </h2>
              <div className="text-[11px] font-mono text-violet-200/80">
                04 / 04 · Open Agentic Web · CORS · Ed25519
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                data-testid="ping-mcp-btn"
                onClick={pingMcp}
                disabled={pinging}
                className="qb-interactive inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 text-[#052e16] text-xs font-mono font-bold cursor-pointer disabled:opacity-60"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                {pinging ? 'Pinging...' : 'Ping /api/mcp'}
              </button>
              <button
                type="button"
                onClick={onOpenProtocol}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/20 bg-white/10 text-xs font-mono text-white hover:bg-white/15 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                Inspector
              </button>
              <a
                href={githubUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/20 bg-white/10 text-xs font-mono text-white hover:bg-white/15"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                GitHub
              </a>
            </div>
          </div>
        </div>

        {/* Live MCP Ping Bar */}
        <AnimatePresence>
          {mcpPing && (
            <motion.div
              data-testid="mcp-ping-result"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-white/10 bg-[#0b1320]"
            >
              <div className="px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                {mcpPing.error ? (
                  <span className="text-rose-400">Error ({mcpPing.ms} ms): {mcpPing.error}</span>
                ) : (
                  <>
                    <span className="text-emerald-400 font-semibold">
                      200 OK · {mcpPing.ms} ms · {mcpPing.tools.length} read-only tools
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {mcpPing.tools.map((name) => (
                        <span
                          key={name}
                          className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-400/25 text-[10px] text-emerald-200"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Split Explorer Tree + Live Syntax-Highlighted Terminal */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[340px]">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#090f1d] p-3 space-y-1">
            <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Published Endpoints
            </div>
            {items.map((item) => {
              const active = selected.label === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  data-testid={`protocol-card-${item.label}`}
                  onClick={() => loadItem(item)}
                  className={`relative w-full text-left rounded-lg px-3 py-2.5 transition-colors cursor-pointer ${
                    active ? 'bg-violet-500/15 text-white' : 'text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="oracle-file-rail"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-violet-400"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="truncate font-semibold">{item.label}</span>
                    <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 shrink-0">
                      GET
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5 line-clamp-1">{item.note}</div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 flex flex-col bg-[#050811]">
            <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <div className="flex items-center gap-2 text-slate-300 min-w-0">
                <Terminal className="w-3.5 h-3.5 text-violet-400 shrink-0" aria-hidden="true" />
                <span className="truncate text-sky-300">GET {selected.href}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={copyCurl}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/15 text-slate-300 hover:text-white cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy curl'}
                </button>
                <a
                  href={selected.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/15 text-slate-300 hover:text-white"
                >
                  Raw
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
            <pre
              data-testid="protocol-preview-pane"
              className="flex-1 p-5 text-[11.5px] leading-relaxed font-mono text-slate-200 max-h-[360px] overflow-auto"
            >
              {loading
                ? 'Fetching live endpoint...'
                : selected.href.endsWith('.json')
                  ? renderHighlightedJson(preview)
                  : preview}
            </pre>
          </div>
        </div>

        {/* Reusable Drop-In <suksma-receipt-badge> Web Component Strip */}
        <div
          data-testid="embed-badge-strip"
          className="border-t border-white/10 bg-[#090f1d] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="font-semibold text-white">Drop-in Receipt Badge</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                0 deps · Web Crypto Ed25519
              </span>
            </div>
            <pre className="text-[10.5px] font-mono text-sky-200/95 bg-[#050811] border border-white/10 rounded-lg px-3 py-2 overflow-x-auto leading-relaxed">
              {embedSnippet}
            </pre>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyEmbed}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-mono text-white cursor-pointer transition-colors"
            >
              {embedCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {embedCopied ? 'Copied' : 'Copy snippet'}
            </button>
            <a
              href="/embed/verify-receipt.js"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-mono text-slate-200 transition-colors"
            >
              Script
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href="https://quantum-factcheck-tau.vercel.app/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-sky-500/20 border border-sky-400/35 hover:bg-sky-500/30 text-xs font-mono text-sky-200 transition-colors"
            >
              Live Peer
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ==========================================================================
   CLOSING HORIZON CTA
   ========================================================================== */

/* ==========================================================================
   BAND 3.5: #byo-story — Compact Dual Editorial Strip (BYOK + BYO-Compute)
   ========================================================================== */

const BYO_CMD = 'uvicorn app:app --host 127.0.0.1 --port 8000';
const BYOK_CHIPS = ['OpenAI', 'Gemini', 'OpenRouter', 'Groq', 'Claude', 'Otari US/EU', 'Ollama', '+8 more'] as const;

export const OwnYourStackBand: React.FC<{
  onOpenWorkbench: () => void;
}> = ({ onOpenWorkbench }) => {
  const [copiedCmd, setCopiedCmd] = useState(false);

  const copyCommand = async () => {
    await navigator.clipboard?.writeText(BYO_CMD).catch(() => {});
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1600);
  };

  return (
    <section
      id="byo-story"
      data-testid="own-your-stack-band"
      className="scroll-mt-20 space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-2xl sm:text-3xl font-hero font-extrabold tracking-[-0.02em] text-[#0f172a] dark:text-[#f8fafc]">
          Own your stack. Zero lock-in.
        </h2>
        <div className="text-[11px] font-mono text-[#64748b] dark:text-slate-400">
          MIT · Browser-first · $0 to host
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: BYOK */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="group relative overflow-hidden rounded-3xl border border-black/[0.12] dark:border-white/[0.14] bg-[#070b14] min-h-[250px] sm:min-h-[268px] flex flex-col justify-between p-6 sm:p-7 shadow-[0_24px_60px_-32px_rgba(66,133,244,0.42)]"
        >
          <img
            src="/images/byok-vault.webp"
            alt="Faceted smoked-glass optical keycore prism resting in a brushed dark-titanium cradle"
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover object-right transition-transform duration-700 ease-out group-hover:scale-[1.035]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#070b14] via-[#070b14]/88 to-[#070b14]/15"
          />

          <div className="relative z-10 max-w-[370px] space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-sky-300">
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bring Your Own Key</span>
            </div>
            <h3 className="font-display font-bold text-xl sm:text-2xl leading-tight tracking-[-0.02em] text-white">
              Your AI model,{' '}<span className="whitespace-nowrap">browser-direct.</span>
            </h3>
            <p className="text-xs leading-relaxed text-slate-300 max-w-[310px]">
              16 browser-direct presets — keys stay in browser storage and call providers straight from your tab, or use the free site proxy with zero setup.
            </p>
          </div>

          <div className="relative z-10 pt-5 space-y-3 max-w-[540px]">
            <div className="flex flex-wrap gap-1.5">
              {BYOK_CHIPS.map((chip) => (
                <span
                  key={chip}
                  className="px-2 py-0.5 rounded-full border border-white/15 bg-white/[0.07] backdrop-blur-sm text-[10px] font-mono text-slate-200 whitespace-nowrap"
                >
                  {chip}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenWorkbench}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
            >
              <span>Configure in Workbench</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </motion.div>

        {/* Card 2: BYO-Compute */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, delay: 0.08, ease: EASE }}
          className="group relative overflow-hidden rounded-3xl border border-black/[0.12] dark:border-white/[0.14] bg-[#070b14] min-h-[250px] sm:min-h-[268px] flex flex-col justify-between p-6 sm:p-7 shadow-[0_24px_60px_-32px_rgba(16,185,129,0.36)]"
        >
          <img
            src="/images/byo-compute.webp"
            alt="Compact brushed dark-titanium desktop compute cube with glowing emerald and sky-blue optical fibers under frosted quartz glass"
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover object-right transition-transform duration-700 ease-out group-hover:scale-[1.035]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#070b14] via-[#070b14]/88 to-[#070b14]/15"
          />

          <div className="relative z-10 max-w-[370px] space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
              <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bring Your Own Compute</span>
            </div>
            <h3 className="font-display font-bold text-xl sm:text-2xl leading-tight tracking-[-0.02em] text-white">
              Your PySCF engine,{' '}<span className="whitespace-nowrap">zero server cost.</span>
            </h3>
            <p className="text-xs leading-relaxed text-slate-300 max-w-[315px]">
              Run single calculations, benchmarks, and Matplotlib PDFs directly on your laptop or private HF Space (CORS + PNA ready).
            </p>
          </div>

          <div className="relative z-10 pt-5 space-y-2 max-w-[400px]">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/55 backdrop-blur-md px-3 py-2">
              <code className="text-[10.5px] font-mono text-emerald-200 truncate">
                {BYO_CMD}
              </code>
              <button
                type="button"
                onClick={copyCommand}
                className="shrink-0 inline-flex items-center gap-1 text-[10px] font-mono text-slate-200 hover:text-white cursor-pointer"
              >
                {copiedCmd ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <p className="text-[10px] font-mono text-slate-400">
              PubChem name lookups still resolve via /api/resolve-molecule.
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export const ClosingHorizonCta: React.FC<{
  githubUrl: string;
  onOpenWorkbench: () => void;
}> = ({ githubUrl, onOpenWorkbench }) => (
  <section className="relative overflow-hidden rounded-3xl border border-black/[0.1] dark:border-white/[0.12] bg-[#070b14] text-center px-6 py-16 sm:py-20 space-y-6">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-28 left-1/2 -translate-x-1/2 w-[680px] h-[260px] rounded-full blur-[110px] opacity-40 bg-gradient-to-r from-[#2563eb] via-[#8b5cf6] to-[#10b981]"
    />
    <div className="relative space-y-3 max-w-2xl mx-auto">
      <h2 className="font-hero font-extrabold text-4xl sm:text-6xl leading-[1.02] tracking-[-0.02em] text-white">
        Open one tab. Run real physics.
      </h2>
      <p className="text-sm text-slate-300 max-w-lg mx-auto">
        Zero installs. Zero hallucinations. Jump straight into <code className="font-mono text-sky-300">/workbench</code> with your conversation, 3D molecule, and verification tools ready.
      </p>
    </div>
    <div className="relative flex flex-wrap items-center justify-center gap-3">
      <button
        type="button"
        onClick={onOpenWorkbench}
        className="qb-interactive rainbow-cta-btn inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold cursor-pointer"
      >
        <span>Launch Full Workbench</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </button>
      <a
        href={githubUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 px-5 py-3 rounded-lg border border-white/20 bg-white/10 text-sm font-mono text-white hover:bg-white/15 transition-colors"
      >
        <Code2 className="w-4 h-4 text-sky-400" aria-hidden="true" />
        <span>Star on GitHub</span>
        <ArrowUpRight className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
      </a>
    </div>
  </section>
);
