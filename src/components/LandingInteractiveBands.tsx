import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';

const EASE = [0.22, 1, 0.36, 1] as const;

export interface VerifiedRunDetail {
  label: string;
  subtitle: string;
  theory: string;
  engine: string;
  engineKind: 'pyscf' | 'fallback';
  primaryMetric: string;
  secondaryMetric: string;
  timing: string;
  status: 'pass' | 'warn';
  note: string;
  auditDetail: string;
  href: string;
}

const RUN_FILTERS = ['all', 'pass', 'warn', 'pyscf', 'fallback'] as const;
type RunFilter = (typeof RUN_FILTERS)[number];

export const InteractiveRunExplorer: React.FC<{ runs: VerifiedRunDetail[] }> = ({ runs }) => {
  const [filter, setFilter] = useState<RunFilter>('all');
  const [expandedLabel, setExpandedLabel] = useState<string | null>(null);

  const visibleRuns = runs.filter((run) => {
    if (filter === 'all') return true;
    if (filter === 'pass' || filter === 'warn') return run.status === filter;
    return run.engineKind === filter;
  });

  return (
    <div className="rounded-2xl border border-black/[0.09] dark:border-white/[0.12] bg-white/75 dark:bg-white/[0.035] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#0f172a] dark:text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          <span>Verified Reference Runs (suksma-alpha.vercel.app)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter reference runs">
          {RUN_FILTERS.map((f) => {
            const active = filter === f;
            const label = f === 'all' ? `All (${runs.length})` : f === 'pyscf' ? 'PySCF' : f[0].toUpperCase() + f.slice(1);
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
                    layoutId="run-filter-pill"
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

      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
        <AnimatePresence initial={false}>
          {visibleRuns.map((run) => {
            const isPass = run.status === 'pass';
            const expanded = expandedLabel === run.label;
            return (
              <motion.div
                key={run.label}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE }}
              >
                <button
                  type="button"
                  data-testid="verified-run-row"
                  aria-expanded={expanded}
                  onClick={() => setExpandedLabel(expanded ? null : run.label)}
                  className="group w-full text-left grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center px-5 py-3.5 hover:bg-[#2563eb]/[0.05] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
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
                    <ChevronDown
                      className={`w-4 h-4 text-[#64748b] dark:text-[#94a3b8] transition-transform duration-200 ${
                        expanded ? 'rotate-180 text-[#005fb8] dark:text-[#7dd3fc]' : ''
                      }`}
                      aria-hidden="true"
                    />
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
                      <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-[#090e1a]/80 border-t border-black/[0.05] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs font-mono text-[#334155] dark:text-slate-300 leading-relaxed">
                          <span className="text-[#005fb8] dark:text-[#7dd3fc] font-semibold">Audit:</span>{' '}
                          {run.auditDetail}
                        </p>
                        <a
                          href={run.href}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2563eb]/35 bg-white dark:bg-[#0f172a] text-[11px] font-mono font-medium text-[#005fb8] dark:text-[#7dd3fc] hover:bg-[#2563eb]/10 transition-colors"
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
  );
};

interface TraceStep {
  agentIndex: number; // 0 Coordinator, 1 Calc, 2 Bench, 3 CiteGuard
  label: string;
  duration: string;
  payload: string;
}

interface TraceScenario {
  id: string;
  label: string;
  summary: string;
  steps: TraceStep[];
}

const TRACE_SCENARIOS: TraceScenario[] = [
  {
    id: 'glycine',
    label: 'Glycine B3LYP',
    summary: 'Auto-resolves PubChem CID 750, runs PySCF DFT, audits Molden, prepares PDF.',
    steps: [
      { agentIndex: 0, label: 'Parse request', duration: '120 ms', payload: '{ intent: "calculate", target: "glycine", method: "B3LYP", basis: "6-31g*" }' },
      { agentIndex: 1, label: 'PubChem 3D lookup', duration: '410 ms', payload: 'GET /api/resolve-molecule?name=glycine -> { cid: 750, atoms: 10, formula: "C2H5NO2" }' },
      { agentIndex: 1, label: 'PySCF + qc-iodata', duration: '2,439 ms', payload: '{ energy_hartree: -284.413885, gap_ev: 6.614, dipole_debye: 1.592, status: "pass" }' },
      { agentIndex: 0, label: 'Report & button', duration: '80 ms', payload: 'website_prepare_report_pdf({ molecule: "glycine", format: "matplotlib" })' },
    ],
  },
  {
    id: 'au-ecp',
    label: 'Au ECP Check',
    summary: 'Detects heavy element Z=79 and routes to PySCF Stuttgart-Dresden ECP basis.',
    steps: [
      { agentIndex: 0, label: 'Check coverage', duration: '95 ms', payload: 'get_quantum_capabilities() -> Z=37..86 ECP via def2-svp / def2-tzvp' },
      { agentIndex: 1, label: 'ECP basis select', duration: '18 ms', payload: '{ element: "Au", Z: 79, basis: "def2-svp", ecp: "Stuttgart-Dresden" }' },
      { agentIndex: 1, label: 'Open-shell UHF/DFT', duration: '1,120 ms', payload: '{ spin: 1, multiplicity: 2, engine_mode: "pyscf", molden_roundtrip: true }' },
      { agentIndex: 0, label: 'Return citation', duration: '65 ms', payload: 'Synthesized verbatim with basis_model & ECP provenance.' },
    ],
  },
  {
    id: 'refusal',
    label: 'CCSD(T) Refusal',
    summary: 'Refuses unsupported post-HF theory fail-closed instead of guessing energies.',
    steps: [
      { agentIndex: 0, label: 'Inspect request', duration: '90 ms', payload: '{ target: "aspirin", method: "CCSD(T)" }' },
      { agentIndex: 0, label: 'Boundary check', duration: '12 ms', payload: 'supported_methods = ["HF", "B3LYP", "PBE", "PBE0"] -> CCSD(T) NOT supported' },
      { agentIndex: 0, label: 'Fail-closed reply', duration: '55 ms', payload: '{ refused: true, alternatives: ["B3LYP/6-31g*", "PBE0/def2-svp"] }' },
    ],
  },
  {
    id: 'citeguard',
    label: 'CiteGuard Peer',
    summary: 'Cross-origin A2A delegation pauses behind explicit visitor consent gate.',
    steps: [
      { agentIndex: 0, label: 'Detect DOI query', duration: '110 ms', payload: '{ action: "delegate_peer", peer: "citeguard-desk.netlify.app/citeguard_desk" }' },
      { agentIndex: 0, label: 'Consent gate', duration: 'paused', payload: 'Dialog: "Contact CiteGuard Desk on your behalf? [Allow] [Decline]"' },
      { agentIndex: 3, label: 'Peer DOI audit', duration: '890 ms', payload: '{ peer: "CiteGuard Desk", check: "retraction_status + OpenAlex OA" }' },
      { agentIndex: 0, label: 'Merge response', duration: '70 ms', payload: 'Combined Sūkṣma observables with cited peer DOI verdict.' },
    ],
  },
];

export const RecordedTraceReplay: React.FC<{
  agentCards: Array<{ name: string; tag: string; color: string; detail: string }>;
}> = ({ agentCards }) => {
  const [scenarioId, setScenarioId] = useState<string>(TRACE_SCENARIOS[0].id);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);

  const scenario = TRACE_SCENARIOS.find((s) => s.id === scenarioId) ?? TRACE_SCENARIOS[0];
  const currentStep = scenario.steps[stepIdx] ?? scenario.steps[0];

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
    }, 1500);
    return () => window.clearInterval(id);
  }, [playing, scenario.steps.length]);

  const progressPct = ((stepIdx + 1) / scenario.steps.length) * 100;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.11] bg-white/70 dark:bg-white/[0.03] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Choose recorded trace scenario">
            {TRACE_SCENARIOS.map((sc) => {
              const active = sc.id === scenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`trace-scenario-${sc.id}`}
                  onClick={() => {
                    setScenarioId(sc.id);
                    setStepIdx(0);
                    setPlaying(false);
                  }}
                  className={`relative px-2.5 py-1 rounded-md text-[11px] font-mono cursor-pointer transition-colors ${
                    active
                      ? 'text-[#0f172a] dark:text-white font-semibold'
                      : 'text-[#64748b] dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="trace-scenario-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-[#2563eb]/12 dark:bg-[#38bdf8]/16 border border-[#2563eb]/25 dark:border-[#38bdf8]/30 -z-10"
                    />
                  )}
                  {sc.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-wider text-[#64748b] dark:text-slate-400 mr-1">
              Recorded Trace Replay
            </span>
            <button
              type="button"
              data-testid="trace-play-btn"
              onClick={() => {
                if (!playing && stepIdx >= scenario.steps.length - 1) setStepIdx(0);
                setPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#0d1424] text-[11px] font-mono text-[#0f172a] dark:text-white hover:border-[#2563eb]/50 cursor-pointer"
            >
              {playing ? <Pause className="w-3 h-3" aria-hidden="true" /> : <Play className="w-3 h-3" aria-hidden="true" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              aria-label="Reset trace replay"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              className="p-1 rounded-md border border-black/[0.1] dark:border-white/[0.14] text-[#475569] dark:text-slate-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <p className="text-xs text-[#475569] dark:text-slate-300">{scenario.summary}</p>

        {/* Interactive Step Rail */}
        <div className="space-y-2">
          <div className="h-[3px] w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35, ease: EASE }}
              style={{ backgroundColor: agentCards[currentStep.agentIndex]?.color ?? '#4285F4' }}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {scenario.steps.map((st, idx) => {
              const active = idx === stepIdx;
              const done = idx < stepIdx;
              const color = agentCards[st.agentIndex]?.color ?? '#4285F4';
              return (
                <button
                  key={`${scenario.id}-${st.label}`}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(idx);
                  }}
                  className={`text-left rounded-lg px-2.5 py-2 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#0d1424] border-black/[0.14] dark:border-white/[0.2] shadow-sm'
                      : done
                        ? 'bg-slate-50/70 dark:bg-white/[0.03] border-black/[0.06] dark:border-white/[0.08] opacity-85'
                        : 'bg-transparent border-black/[0.05] dark:border-white/[0.06] opacity-65 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                    <span className="font-semibold tabular-nums" style={{ color }}>
                      {idx + 1}. {st.duration}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-[#0f172a] dark:text-slate-100 truncate mt-0.5">
                    {st.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Step Payload Excerpt */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${scenario.id}-${stepIdx}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#0b1020] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-200 overflow-x-auto"
          >
            <span className="text-sky-400 shrink-0">
              [{agentCards[currentStep.agentIndex]?.name}]
            </span>
            <code className="flex-1 min-w-[200px] text-emerald-300/95 break-all">
              {currentStep.payload}
            </code>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Synchronized Agent Cards — Active lane lights up cleanly */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {agentCards.map((card, idx) => {
          const isActive = currentStep.agentIndex === idx;
          return (
            <motion.div
              key={card.name}
              animate={{
                y: isActive ? -3 : 0,
                opacity: isActive ? 1 : 0.78,
              }}
              transition={{ duration: 0.24, ease: EASE }}
              className={`rounded-xl border bg-white/75 dark:bg-white/[0.035] p-4 flex flex-col gap-2.5 transition-shadow ${
                isActive
                  ? 'border-black/[0.16] dark:border-white/[0.22] shadow-[0_14px_34px_-18px_rgba(37,99,235,0.45)]'
                  : 'border-black/[0.08] dark:border-white/[0.1]'
              }`}
              style={{ borderTopWidth: '3px', borderTopColor: card.color }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wide text-[#64748b] dark:text-[#94a3b8]">
                  {isActive ? 'Active Step' : card.tag}
                </span>
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: card.color,
                    boxShadow: isActive ? `0 0 10px ${card.color}` : 'none',
                  }}
                />
              </div>
              <h3 className="text-[15px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc]">
                {card.name}
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#cbd5e1] leading-relaxed">
                {card.detail}
              </p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

const WATER_COMPARE = {
  'hf-sto3g': {
    label: 'HF / sto-3g',
    energy: '-74.962947 Ha',
    gap: '27.125 eV',
    dipole: 1.726,
    deltaExp: '-0.124 D vs exp',
    time: '0.034 s',
    note: 'Minimal basis overestimates HOMO–LUMO gap; compact reference matching Szabo & Ostlund.',
  },
  'b3lyp-631gs': {
    label: 'B3LYP / 6-31g*',
    energy: '-76.375013 Ha',
    gap: '9.727 eV',
    dipole: 2.062,
    deltaExp: '+0.212 D vs exp',
    time: '0.291 s',
    note: 'Hybrid DFT with polarization lowers the gap dramatically toward realistic optical scale.',
  },
} as const;

export const PhysicsCompareWidget: React.FC = () => {
  const [mode, setMode] = useState<keyof typeof WATER_COMPARE>('hf-sto3g');
  const active = WATER_COMPARE[mode];
  const MAX_D = 2.4;
  const activePct = Math.min(100, Math.max(0, (active.dipole / MAX_D) * 100));
  const expPct = (1.85 / MAX_D) * 100;

  return (
    <div className="rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white/75 dark:bg-white/[0.035] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-semibold text-[#0f172a] dark:text-white">
          Water (H₂O) · Dipole vs. Experimental 1.85 D
        </span>
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08]">
          {(['hf-sto3g', 'b3lyp-631gs'] as const).map((id) => {
            const on = mode === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`physics-toggle-${id}`}
                onClick={() => setMode(id)}
                className={`relative px-2.5 py-1 rounded-md text-[10.5px] font-mono cursor-pointer transition-colors ${
                  on ? 'text-[#0f172a] dark:text-white font-semibold' : 'text-[#64748b] dark:text-slate-400'
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="physics-mode-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-white dark:bg-[#0f172a] shadow-sm -z-10"
                  />
                )}
                {WATER_COMPARE[id].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Dipole Scale Bar */}
      <div className="space-y-1.5 pt-1">
        <div className="relative h-2.5 rounded-full bg-slate-200 dark:bg-white/[0.08]">
          {/* Experimental 1.85 D reference tick */}
          <div
            className="absolute top-[-4px] bottom-[-4px] w-[2px] bg-emerald-500 rounded-full"
            style={{ left: `${expPct}%` }}
            title="Gas-phase experimental dipole: 1.85 D"
          />
          <motion.div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#2563eb] border-2 border-white shadow-md"
            animate={{ left: `${activePct}%` }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono text-[#64748b] dark:text-slate-400 tabular-nums">
          <span>0.00 D</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Exp: 1.85 D</span>
          <span>2.40 D</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1">
        {[
          { k: 'Energy', v: active.energy },
          { k: 'Gap', v: active.gap },
          { k: 'Dipole', v: `${active.dipole.toFixed(3)} D` },
        ].map((item) => (
          <div
            key={item.k}
            className="rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#090e1a]/70 px-2.5 py-2"
          >
            <div className="text-[9.5px] font-mono uppercase text-[#64748b] dark:text-slate-400">{item.k}</div>
            <div className="text-xs font-mono font-semibold text-[#0f172a] dark:text-white tabular-nums mt-0.5">
              {item.v}
            </div>
          </div>
        ))}
      </div>
      <p className="text-[10.5px] font-mono text-[#5c6370] dark:text-slate-400">
        {active.deltaExp} · built-in TS reference ({active.time}). {active.note}
      </p>
    </div>
  );
};

interface DiscoveryItem {
  label: string;
  href: string;
  note: string;
}

export const LiveProtocolInspector: React.FC<{ items: DiscoveryItem[] }> = ({ items }) => {
  const [selected, setSelected] = useState<DiscoveryItem | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [mcpPing, setMcpPing] = useState<{
    ms: number;
    tools: string[];
    error?: string;
  } | null>(null);
  const [pinging, setPinging] = useState<boolean>(false);

  const inspectEndpoint = async (item: DiscoveryItem) => {
    setSelected(item);
    setLoading(true);
    setPreview('');
    try {
      const resp = await fetch(item.href);
      const text = await resp.text();
      if (item.href.endsWith('.json')) {
        try {
          setPreview(JSON.stringify(JSON.parse(text), null, 2).slice(0, 2200));
        } catch {
          setPreview(text.slice(0, 2200));
        }
      } else {
        setPreview(text.slice(0, 2200));
      }
    } catch (err) {
      setPreview(`Failed to fetch ${item.href}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const pingMcp = async () => {
    setPinging(true);
    setMcpPing(null);
    const t0 = performance.now();
    try {
      const resp = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      const data = await resp.json();
      const ms = Math.round(performance.now() - t0);
      const tools = Array.isArray(data?.result?.tools)
        ? data.result.tools.map((t: { name: string }) => t.name)
        : [];
      setMcpPing({ ms, tools });
    } catch (err) {
      setMcpPing({
        ms: Math.round(performance.now() - t0),
        tools: [],
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setPinging(false);
    }
  };

  const copyCurl = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://suksma-alpha.vercel.app';
    const cmd = selected
      ? `curl -sS ${origin}${selected.href}`
      : `curl -sS -X POST ${origin}/api/mcp -H "Content-Type: application/json" -H "MCP-Protocol-Version: 2025-06-18" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;
    await navigator.clipboard?.writeText(cmd).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-[#5c6370] dark:text-slate-400">
          Click any endpoint to inspect its live response inline, or ping <code className="text-[#005fb8] dark:text-[#7dd3fc]">/api/mcp</code> directly.
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="ping-mcp-btn"
            onClick={pingMcp}
            disabled={pinging}
            className="qb-interactive inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-60"
          >
            <Zap className="w-3 h-3" aria-hidden="true" />
            {pinging ? 'Pinging...' : 'Ping /api/mcp'}
          </button>
          <button
            type="button"
            onClick={copyCurl}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] text-[11px] font-mono text-[#334155] dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy curl'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mcpPing && (
          <motion.div
            data-testid="mcp-ping-result"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="rounded-xl border border-emerald-500/25 bg-[#090e1a] px-4 py-3 text-xs font-mono text-slate-200 flex flex-wrap items-center justify-between gap-2"
          >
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
                      className="px-2 py-0.5 rounded bg-white/[0.07] border border-white/10 text-[10px] text-sky-300"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => {
          const isSelected = selected?.label === item.label;
          return (
            <button
              key={item.label}
              type="button"
              data-testid={`protocol-card-${item.label}`}
              onClick={() => inspectEndpoint(item)}
              className={`qb-interactive group text-left h-full rounded-xl border p-4 flex flex-col justify-between gap-2 cursor-pointer transition-colors ${
                isSelected
                  ? 'border-[#2563eb] bg-[#2563eb]/[0.07] dark:bg-[#38bdf8]/[0.08]'
                  : 'border-black/[0.08] dark:border-white/[0.1] bg-white/65 dark:bg-white/[0.03] hover:border-[#2563eb]/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-semibold text-[#005fb8] dark:text-[#7dd3fc] truncate">
                  {item.label}
                </span>
                <Terminal className="w-3.5 h-3.5 shrink-0 opacity-60 group-hover:opacity-100" aria-hidden="true" />
              </div>
              <p className="text-[11px] text-[#5c6370] dark:text-[#94a3b8] leading-snug">
                {item.note}
              </p>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {selected && (
          <motion.div
            key={selected.label}
            data-testid="protocol-preview-pane"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-[#090e1a] overflow-hidden shadow-lg"
          >
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-sky-400">GET {selected.href}</span>
              <a
                href={selected.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
              >
                Open raw
                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
            <pre className="p-4 text-[11px] leading-relaxed font-mono text-slate-200 max-h-64 overflow-auto">
              {loading ? 'Fetching live endpoint...' : preview}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
