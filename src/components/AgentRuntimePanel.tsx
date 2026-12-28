import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowDown,
  Atom,
  BarChart3,
  ChevronDown,
  ChevronUp,
  FileText,
  FlaskConical,
  KeyRound,
  MessageSquare,
  Settings2,
  ShieldAlert,
  Sparkles,
  SquarePen,
  Terminal,
  X,
} from 'lucide-react';
import { MaskedText } from './MaskedText';
import { Magnetic } from './Magnetic';
import { AgentTraceView } from './AgentTraceView';
import { AgentLinkFeed } from './AgentLinkFeed';
import { AgentSettingsPanel } from './AgentSettingsPanel';
import {
  AGENT_LINK_EVENT,
  loadAgentLinkFeed,
  OPEN_AGENT_LINK_EVENT,
  SUTRA_MOOD_PULSE_EVENT,
  type SutraMoodPulseDetail,
} from '../utils/mcpClient';
import {
  classifySutraTurnMood,
  SUTRA_MOOD_META,
  SutraAvatar,
  type SutraMood,
  type TransientSutraMood,
} from './SutraAvatar';
import { getActiveTabByokSummary } from '../utils/byokProviders';
import { syncSutraDomToSharedLog } from '../utils/kanaBridge';
import {
  ByoComputeError,
  loadByoCompute,
  requestByoComputeBenchmark,
  requestByoComputeCalculation,
} from '../utils/byoCompute';
import {
  cleanChemistryText,
  createInitialTraceState,
  reduceTraceEvent,
  type AgentTraceState,
  type TraceEventPayload,
} from '../utils/agentTrace';
import type {
  BenchmarkResponse,
  CalculationOutput,
  MoleculeId,
  SolverBasisId,
  SolverMethodId,
} from '../types/quantum';

type SidebarTab = 'chat' | 'agents' | 'settings';
type LlmBadgeState = 'pending' | 'real' | 'mock' | 'error';

interface SelectedSystemState {
  molecule: MoleculeId;
  method: SolverMethodId;
  basis: SolverBasisId;
  charge?: number;
  spin?: number;
  xyz?: string;
}

interface ReportPdfOffer {
  molecule: string;
  formula: string;
  method: string;
  basis: string;
  engineMode?: 'pyscf' | 'builtin-ts';
}

export interface WorkbenchUiViewPatch {
  route?: 'landing' | 'workbench';
  workspace_tab?: 'workbench' | 'benchmarks' | 'pipeline' | 'protocol';
  inspector_tab?: 'orbitals' | 'scf' | 'dos' | 'charges' | 'wavefunction';
  render_mode?: 'ball-stick' | 'space-fill' | 'homo' | 'lumo';
  view_engine?: '3d' | 'svg';
  periodic_table?: boolean;
}

export interface WorkbenchUiViewResult {
  ok: boolean;
  applied: Record<string, unknown>;
  reason?: string;
}

interface AgentRuntimePanelProps {
  selected: SelectedSystemState;
  latestCalculation: CalculationOutput | null;
  benchmark: BenchmarkResponse | null;
  viewEngine?: '3d' | 'svg';
  pdfLoading?: boolean;
  forceBlush?: boolean;
  onDownloadReportPdf?: () => void;
  onSwitchToSvg?: () => void;
  onControlUiView?: (patch: WorkbenchUiViewPatch) => WorkbenchUiViewResult;
  onCalculationResult: (res: CalculationOutput) => void;
  onBenchmarkResult: (res: BenchmarkResponse) => void;
}

declare global {
  interface Window {
    __qchemWorkbench?: {
      getState: () => {
        selected: SelectedSystemState;
        latestCalculation: CalculationOutput | null;
        benchmarkCount: number;
      };
      setCalculationResult: (res: CalculationOutput) => void;
      setBenchmarkResult: (res: BenchmarkResponse) => void;
      offerReportPdf: (offer: ReportPdfOffer) => void;
      setUiView: (patch: WorkbenchUiViewPatch) => WorkbenchUiViewResult;
      hasByoCompute: () => boolean;
      runByoCalculation: (payload: {
        molecule?: string;
        element?: string;
        name?: string;
        xyz?: string;
        charge?: number;
        spin?: number;
        method: SolverMethodId;
        basis: SolverBasisId;
      }) => Promise<
        CalculationOutput | { ok: false; status: number; error: string; reason: string }
      >;
      runByoBenchmark: (args: {
        molecules: string[];
        methods: Array<{ type: SolverMethodId; basis: SolverBasisId }>;
      }) => Promise<
        BenchmarkResponse | { ok: false; status: number; error: string; reason: string }
      >;
    };
  }
}

interface StarterCardSpec {
  id: string;
  title: string;
  tag: string;
  subtitle: string;
  query: string;
  accent: 'emerald' | 'amber' | 'sky' | 'rose';
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
}

const STARTER_CARDS: StarterCardSpec[] = [
  {
    id: 'glycine',
    title: 'Glycine',
    tag: 'PubChem 3D',
    subtitle: 'B3LYP / 6-31G*',
    query: 'Solve glycine via PubChem 3D at B3LYP/6-31G*',
    accent: 'emerald',
    icon: FlaskConical,
  },
  {
    id: 'au',
    title: 'Gold (Au)',
    tag: 'PySCF ECP',
    subtitle: 'B3LYP / def2-SVP',
    query: 'Verify Gold (Au) on PySCF at B3LYP/def2-SVP',
    accent: 'amber',
    icon: Atom,
  },
  {
    id: 'bench',
    title: 'Benchmarks',
    tag: '5×2 Matrix',
    subtitle: 'H₂O · Benzene · Caffeine',
    query: 'Run a benchmark for benzene, water, and caffeine',
    accent: 'sky',
    icon: BarChart3,
  },
  {
    id: 'ccsdt',
    title: 'CCSD(T)',
    tag: 'Fail-Closed',
    subtitle: 'Aspirin boundary test',
    query: 'Calculate aspirin at CCSD(T)',
    accent: 'rose',
    icon: ShieldAlert,
  },
];

const QUICK_PROMPT_ITEMS: Array<{ label: string; query: string }> = [
  { label: 'Glycine', query: 'Solve glycine via PubChem 3D at B3LYP/6-31G*' },
  { label: 'Au', query: 'Verify Gold (Au) on PySCF at B3LYP/def2-SVP' },
  { label: 'Bench', query: 'Run a benchmark for benzene, water, and caffeine' },
  { label: 'PDF', query: 'Prepare the report PDF for the active molecule' },
  { label: 'CCSD(T)', query: 'Calculate aspirin at CCSD(T)' },
];

const CARD_ACCENT_CLASSES: Record<StarterCardSpec['accent'], { card: string; tag: string; icon: string }> = {
  emerald: {
    card: 'border-emerald-500/20 hover:border-emerald-500/55 bg-emerald-500/[0.045] hover:bg-emerald-500/[0.09] dark:bg-emerald-500/[0.06] dark:hover:bg-emerald-500/[0.11]',
    tag: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/25',
    icon: 'text-emerald-600 dark:text-emerald-400',
  },
  amber: {
    card: 'border-amber-500/20 hover:border-amber-500/55 bg-amber-500/[0.045] hover:bg-amber-500/[0.09] dark:bg-amber-500/[0.06] dark:hover:bg-amber-500/[0.11]',
    tag: 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/25',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  sky: {
    card: 'border-sky-500/20 hover:border-sky-500/55 bg-sky-500/[0.045] hover:bg-sky-500/[0.09] dark:bg-sky-500/[0.06] dark:hover:bg-sky-500/[0.11]',
    tag: 'text-sky-700 dark:text-sky-300 bg-sky-500/12 border-sky-500/25',
    icon: 'text-sky-600 dark:text-sky-400',
  },
  rose: {
    card: 'border-rose-500/20 hover:border-rose-500/55 bg-rose-500/[0.045] hover:bg-rose-500/[0.09] dark:bg-rose-500/[0.06] dark:hover:bg-rose-500/[0.11]',
    tag: 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/25',
    icon: 'text-rose-600 dark:text-rose-400',
  },
};

const LATEX_SIGNAL_RE =
  /\$|\\(?:text|mathrm|mathbf|operatorname|times|cdot|pm|approx|Delta|mu|AA|angstrom)\b|\\\*/;

function sanitizeCompletedBotMessages(container: HTMLElement): void {
  const inputBar = document.querySelector<HTMLElement>('#agent-app .ns-inputbar');
  const turnActive = inputBar?.dataset.turnActive === 'true';
  const botMsgs = container.querySelectorAll<HTMLElement>('.ns-msg.bot');
  botMsgs.forEach((msg, idx) => {
    if (
      msg.classList.contains('ns-turn-status') ||
      msg.classList.contains('ns-consent') ||
      msg.classList.contains('ns-linker') ||
      msg.classList.contains('ns-widget')
    ) {
      return;
    }
    // Never rewrite the live streaming bubble mid-turn.
    if (turnActive && idx === botMsgs.length - 1) return;

    const walker = document.createTreeWalker(msg, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const parentTag = node.parentElement?.tagName;
      if (parentTag === 'CODE' || parentTag === 'PRE') continue;
      const raw = node.nodeValue;
      if (!raw || !LATEX_SIGNAL_RE.test(raw)) continue;
      const cleaned = cleanChemistryText(raw);
      if (cleaned !== raw) {
        node.nodeValue = cleaned;
      }
    }
  });
}

function shortLlmLabel(state: LlmBadgeState, rawText: string, modelHint?: string): string {
  if (state === 'real') {
    const m = rawText.match(/\(([^)]+)\)/);
    const model = (m?.[1] || modelHint || 'Verified').replace(/^models\//, '');
    return model.length > 24 ? `${model.slice(0, 23)}…` : model;
  }
  if (state === 'mock') return 'Mock LLM';
  if (state === 'error') return 'Key / Error';
  return modelHint ? modelHint.replace(/^models\//, '').slice(0, 24) : 'Ready';
}

export const AgentRuntimePanel: React.FC<AgentRuntimePanelProps> = ({
  selected,
  latestCalculation,
  benchmark,
  viewEngine = '3d',
  pdfLoading = false,
  forceBlush = false,
  onDownloadReportPdf,
  onSwitchToSvg,
  onControlUiView,
  onCalculationResult,
  onBenchmarkResult,
}) => {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('chat');
  const [statusText, setStatusText] = useState('Connecting nsDeploy browser runtime...');
  const [healthSummary, setHealthSummary] = useState<{
    solver: string;
    iodata: string | null;
    model: string;
    proxyReady: boolean;
  } | null>(null);
  const [bootedOk, setBootedOk] = useState(false);
  const [traceState, setTraceState] = useState<AgentTraceState>(() => createInitialTraceState());
  const [pdfOffer, setPdfOffer] = useState<ReportPdfOffer | null>(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [focusByokSignal, setFocusByokSignal] = useState(0);
  const [isEmptyChat, setIsEmptyChat] = useState(true);
  const [turnActive, setTurnActive] = useState(false);
  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const [presenceCollapsed, setPresenceCollapsed] = useState(false);
  const [agentsSubTab, setAgentsSubTab] = useState<'swimlanes' | 'link'>('swimlanes');
  const [agentLinkCount, setAgentLinkCount] = useState<number>(() => loadAgentLinkFeed().length);
  const [externalPulseMood, setExternalPulseMood] = useState<SutraMood | null>(null);
  const externalPulseTimerRef = useRef<number | null>(null);
  const [transientMood, setTransientMood] = useState<TransientSutraMood | null>(null);
  const [moodLabelOverride, setMoodLabelOverride] = useState<string | null>(null);
  const transientTimerRef = useRef<number | null>(null);
  const prevCalcRef = useRef<CalculationOutput | null>(latestCalculation);
  const prevBenchRef = useRef<BenchmarkResponse | null>(benchmark);
  const prevTurnActiveRef = useRef(false);
  const calcRanThisTurnRef = useRef(false);
  const [llmBadge, setLlmBadge] = useState<{
    state: LlmBadgeState;
    text: string;
    title: string;
  }>({
    state: 'pending',
    text: 'Connecting…',
    title: 'Checking nsDeploy LLM router configuration',
  });

  const triggerTransientMood = (
    mood: TransientSutraMood,
    durationMs: number,
    labelOverride: string | null = null
  ) => {
    if (transientTimerRef.current !== null) {
      window.clearTimeout(transientTimerRef.current);
      transientTimerRef.current = null;
    }
    setTransientMood(mood);
    setMoodLabelOverride(labelOverride);
    transientTimerRef.current = window.setTimeout(() => {
      setTransientMood(null);
      setMoodLabelOverride(null);
      transientTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    const syncCount = () => setAgentLinkCount(loadAgentLinkFeed().length);
    const onOpenLink = () => {
      setSidebarTab('agents');
      setAgentsSubTab('link');
    };
    const onMoodPulse = (ev: Event) => {
      const detail = (ev as CustomEvent<SutraMoodPulseDetail>).detail;
      if (!detail?.mood) return;
      if (externalPulseTimerRef.current !== null) {
        window.clearTimeout(externalPulseTimerRef.current);
      }
      setExternalPulseMood(detail.mood);
      externalPulseTimerRef.current = window.setTimeout(() => {
        setExternalPulseMood(null);
        externalPulseTimerRef.current = null;
      }, detail.durationMs ?? 20_000);
    };
    syncCount();
    window.addEventListener(AGENT_LINK_EVENT, syncCount);
    window.addEventListener(OPEN_AGENT_LINK_EVENT, onOpenLink);
    window.addEventListener(SUTRA_MOOD_PULSE_EVENT, onMoodPulse);
    return () => {
      window.removeEventListener(AGENT_LINK_EVENT, syncCount);
      window.removeEventListener(OPEN_AGENT_LINK_EVENT, onOpenLink);
      window.removeEventListener(SUTRA_MOOD_PULSE_EVENT, onMoodPulse);
      if (externalPulseTimerRef.current !== null) {
        window.clearTimeout(externalPulseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (transientTimerRef.current !== null) {
        window.clearTimeout(transientTimerRef.current);
      }
    };
  }, []);

  // Ensure Sūtra's Chat tab is showing when Kaṇa introduces her during the tour.
  useEffect(() => {
    if (forceBlush) {
      setSidebarTab('chat');
    }
  }, [forceBlush]);

  // Brief proud smug reaction when a fresh green calculation or benchmark completes.
  useEffect(() => {
    if (latestCalculation && latestCalculation !== prevCalcRef.current) {
      calcRanThisTurnRef.current = true;
      if (latestCalculation.validation.status === 'pass') {
        triggerTransientMood('smug', 45_000);
      } else {
        setTransientMood((cur) => (cur === 'smug' ? null : cur));
      }
    }
    prevCalcRef.current = latestCalculation;
  }, [latestCalculation]);

  useEffect(() => {
    if (benchmark && benchmark !== prevBenchRef.current) {
      calcRanThisTurnRef.current = true;
      if (benchmark.summary.failed === 0 && benchmark.summary.warned === 0) {
        triggerTransientMood('smug', 45_000);
      }
    }
    prevBenchRef.current = benchmark;
  }, [benchmark]);

  // Classify completed chat turns (blush / unimpressed / amused / smug) from live DOM.
  useEffect(() => {
    const wasActive = prevTurnActiveRef.current;
    prevTurnActiveRef.current = turnActive;
    if (turnActive && !wasActive) {
      // Starting a fresh turn clears stale reaction mood and resets per-turn calc flag.
      if (transientTimerRef.current !== null) {
        window.clearTimeout(transientTimerRef.current);
        transientTimerRef.current = null;
      }
      setTransientMood(null);
      setMoodLabelOverride(null);
      calcRanThisTurnRef.current = false;
      return;
    }
    if (!wasActive || turnActive) return;

    const msgsEl = document.querySelector<HTMLElement>('#agent-app #ns-msgs');
    if (!msgsEl) return;
    const allUsers = Array.from(msgsEl.querySelectorAll<HTMLElement>('.ns-msg.user'));
    const allBots = Array.from(msgsEl.querySelectorAll<HTMLElement>('.ns-msg.bot')).filter(
      (n) =>
        !n.classList.contains('ns-turn-status') &&
        !n.classList.contains('ns-consent') &&
        !n.classList.contains('ns-linker') &&
        !n.classList.contains('ns-widget')
    );
    const lastUser = allUsers[allUsers.length - 1]?.textContent?.trim() || '';
    const lastBot = allBots[allBots.length - 1]?.textContent?.trim() || '';
    const calcRan = calcRanThisTurnRef.current;
    calcRanThisTurnRef.current = false;
    const classified = classifySutraTurnMood(
      lastUser,
      lastBot,
      stateRef.current.latestCalculation?.validation.status,
      calcRan
    );
    if (classified) {
      const mentionsKana =
        classified.mood === 'amused' &&
        !/relayed\s+by\s+ka[nṇ]a/i.test(lastUser) &&
        /\b(?:who(?:'s| is)\s+ka[nṇ]a|tell\s+me\s+about\s+ka[nṇ]a|ka[nṇ]a)\b/i.test(lastUser);
      triggerTransientMood(
        classified.mood,
        classified.durationMs,
        mentionsKana ? 'With Kaṇa' : null
      );
    }
  }, [turnActive]);

  const activeByok = getActiveTabByokSummary();
  const traceBusRef = useRef<{ export?: () => unknown } | null>(null);
  const nearBottomRef = useRef(true);

  const stateRef = useRef({ selected, latestCalculation, benchmark });
  stateRef.current = { selected, latestCalculation, benchmark };

  const callbacksRef = useRef({ onCalculationResult, onBenchmarkResult, onControlUiView });
  callbacksRef.current = { onCalculationResult, onBenchmarkResult, onControlUiView };

  useEffect(() => {
    window.__qchemWorkbench = {
      getState: () => ({
        selected: stateRef.current.selected,
        latestCalculation: stateRef.current.latestCalculation
          ? {
              ...stateRef.current.latestCalculation,
              molden_preview: '[omitted in state summary]',
            }
          : null,
        benchmarkCount: stateRef.current.benchmark?.results.length ?? 0,
      }),
      setCalculationResult: (res) => {
        callbacksRef.current.onCalculationResult(res);
        setPdfOffer({
          molecule: res.name || res.molecule,
          formula: res.formula,
          method: res.method,
          basis: res.basis,
          engineMode: res.engine_mode,
        });
      },
      setBenchmarkResult: (res) => callbacksRef.current.onBenchmarkResult(res),
      offerReportPdf: (offer) => setPdfOffer(offer),
      setUiView: (patch) =>
        callbacksRef.current.onControlUiView
          ? callbacksRef.current.onControlUiView(patch)
          : { ok: false, applied: {}, reason: 'Workbench UI view controls unavailable.' },
      hasByoCompute: () => Boolean(loadByoCompute()?.enabled),
      runByoCalculation: async (payload) => {
        const byo = loadByoCompute();
        if (!byo?.enabled) {
          return { ok: false, status: 400, error: 'BYO-Compute disabled', reason: 'BYO-Compute is not enabled.' };
        }
        try {
          return await requestByoComputeCalculation(byo, {
            molecule: payload.molecule || payload.element || payload.name || 'custom',
            name: payload.name,
            xyz: payload.xyz,
            charge: payload.charge,
            spin: payload.spin,
            method: payload.method,
            basis: payload.basis,
          });
        } catch (err) {
          const status = err instanceof ByoComputeError ? err.status : 0;
          const reason = err instanceof Error ? err.message : String(err);
          const isUnsupported =
            status === 422 && /unsupported chemical system/i.test(reason);
          return {
            ok: false,
            status,
            error: isUnsupported ? 'Unsupported or invalid chemical system' : 'BYO PySCF error',
            reason,
          };
        }
      },
      runByoBenchmark: async (args) => {
        const byo = loadByoCompute();
        if (!byo?.enabled) {
          return { ok: false, status: 400, error: 'BYO-Compute disabled', reason: 'BYO-Compute is not enabled.' };
        }
        try {
          return await requestByoComputeBenchmark(byo, args.molecules, args.methods);
        } catch (err) {
          const status = err instanceof ByoComputeError ? err.status : 0;
          const reason = err instanceof Error ? err.message : String(err);
          return { ok: false, status, error: 'BYO PySCF benchmark error', reason };
        }
      },
    };
    return () => {
      delete window.__qchemWorkbench;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let detachTrace: (() => void) | null = null;

    async function mountRuntime() {
      const mountEl = document.querySelector('#agent-app');
      if (!mountEl) return;
      if (mountEl.getAttribute('data-ns-booted') === '1' || mountEl.getAttribute('data-ns-booting') === '1') {
        return;
      }
      mountEl.setAttribute('data-ns-booting', '1');

      try {
        const runtimeUrl = `${window.location.origin}/runtime/index.js`;
        const mod = await import(/* @vite-ignore */ runtimeUrl);
        if (cancelled) {
          mountEl.removeAttribute('data-ns-booting');
          return;
        }

        const booted = await mod.boot('#agent-app', {
          originUrl: `${window.location.origin}/`,
          sandboxWorkerUrl: `${window.location.origin}/runtime/sandbox-worker.js`,
        });

        if (cancelled) {
          mountEl.removeAttribute('data-ns-booting');
          return;
        }

        mountEl.removeAttribute('data-ns-booting');
        mountEl.setAttribute('data-ns-booted', '1');

        // Subscribe cleanly to real TraceBus spans emitted by nsDeploy (zero vendor modification).
        if (booted.trace && typeof booted.trace.addEventListener === 'function') {
          traceBusRef.current = booted.trace;
          const onTrace = (evt: Event) => {
            const detail = (evt as CustomEvent<TraceEventPayload>).detail;
            if (!detail || cancelled) return;
            setTraceState((prev) => reduceTraceEvent(prev, detail));
          };
          booted.trace.addEventListener('event', onTrace);
          detachTrace = () => booted.trace.removeEventListener('event', onTrace);
        }

        const defaultReview = booted.engine.onActionConfirm;
        booted.engine.onActionConfirm = async (items: Array<{
          action: string;
          origin: string;
          effect: string;
          arguments: Record<string, unknown>;
        }>) => {
          const hasBenchmark = items.some(
            (i) => i.origin === window.location.origin && i.action === 'benchmark_molecules'
          );
          if (!hasBenchmark) {
            return defaultReview ? defaultReview(items) : true;
          }

          return new Promise<boolean>((resolve) => {
            const dlg = document.createElement('dialog');
            dlg.className = 'assistant-review';

            const heading = document.createElement('h2');
            heading.tabIndex = -1;
            heading.textContent =
              items.length > 1
                ? `Approve ${items.length} Queued Workbench Actions?`
                : 'Run Quantum Chemistry Benchmark?';
            const desc = document.createElement('p');
            desc.textContent =
              items.length > 1
                ? 'Review every queued action below before execution. Benchmark runs execute deterministic SCF/DFT calculations on the backend.'
                : 'This executes deterministic SCF/DFT calculations on the backend and updates the benchmark table.';
            const dl = document.createElement('dl');
            const rows: Array<[string, string]> = [];
            items.forEach((item, idx) => {
              const prefix = items.length > 1 ? `[${idx + 1}] ` : '';
              if (item.action === 'benchmark_molecules') {
                const mols = Array.isArray(item.arguments?.molecules)
                  ? (item.arguments.molecules as string[]).join(', ')
                  : 'all 5 molecules';
                const meths = Array.isArray(item.arguments?.methods)
                  ? (item.arguments.methods as Array<{ type: string; basis: string }>)
                      .map((m) => `${m.type}/${m.basis}`)
                      .join(', ')
                  : 'HF/sto-3g, B3LYP/6-31g*';
                rows.push(
                  [`${prefix}Action`, `${item.action} (${item.effect})`],
                  [`${prefix}Targets`, mols],
                  [`${prefix}Methods`, meths],
                  [`${prefix}Destination`, `${item.origin}/api/benchmark`]
                );
              } else {
                rows.push(
                  [`${prefix}Action`, `${item.action} (${item.effect})`],
                  [`${prefix}Arguments`, JSON.stringify(item.arguments ?? {})],
                  [`${prefix}Origin`, item.origin]
                );
              }
            });
            for (const [k, v] of rows) {
              const dt = document.createElement('dt');
              dt.textContent = k;
              const dd = document.createElement('dd');
              dd.textContent = v;
              dl.append(dt, dd);
            }
            const actionsRow = document.createElement('div');
            actionsRow.className = 'review-actions';
            const confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'review-confirm';
            confirmBtn.textContent =
              items.length > 1 ? `Approve ${items.length} Actions` : 'Run Benchmark Batch';
            const declineBtn = document.createElement('button');
            declineBtn.type = 'button';
            declineBtn.className = 'review-decline';
            declineBtn.textContent = 'Keep Current Results';

            const finish = (ok: boolean) => {
              dlg.close();
              dlg.remove();
              resolve(ok);
            };
            confirmBtn.addEventListener('click', () => finish(true));
            declineBtn.addEventListener('click', () => finish(false));
            dlg.addEventListener('cancel', (e) => {
              e.preventDefault();
              finish(false);
            });

            actionsRow.append(confirmBtn, declineBtn);
            dlg.append(heading, desc, dl, actionsRow);
            document.body.append(dlg);
            dlg.showModal();
            heading.focus();
          });
        };

        const firstMsg = document.querySelector('#ns-msgs .ns-msg.bot');
        if (firstMsg) {
          firstMsg.textContent = 'Checking backend solver and LLM router availability...';
        }

        setBootedOk(true);
        setStatusText('nsDeploy ready · checking /api/health...');

        void fetch('/api/health')
          .then((r) => (r.ok ? r.json() : null))
          .then((health) => {
            if (cancelled) return;
            if (!health) {
              if (firstMsg) {
                firstMsg.textContent =
                  'Runtime ready. Could not verify backend health right now — direct workbench controls or BYOK settings remain available.';
              }
              setStatusText('nsDeploy ready · health check unavailable');
              return;
            }
            const solverLabel =
              health.engine === 'pyscf' && health.pyscf?.version
                ? `PySCF ${health.pyscf.version}`
                : 'Built-in TS Solver';
            const modelLabel =
              typeof health.default_model === 'string' && health.default_model
                ? health.default_model
                : 'gemini-3.5-flash-lite';
            const iodataVer =
              typeof health.pyscf?.iodata_version === 'string' ? health.pyscf.iodata_version : null;
            setHealthSummary({
              solver: solverLabel,
              iodata: iodataVer,
              model: modelLabel,
              proxyReady: Boolean(health.gemini_proxy_ready),
            });
            if (health.gemini_proxy_ready) {
              if (firstMsg) {
                firstMsg.textContent = `I'm Sūtra (सूत्र). ${solverLabel} is ready and I don't guess energies. Give me a molecule, a method, and a basis — I'll handle the hard part.`;
              }
              setStatusText(`${solverLabel} · ${modelLabel}`);
            } else {
              if (firstMsg) {
                firstMsg.textContent = `I'm Sūtra (सूत्र). Connect a BYOK key under Settings → AI model settings, or run ${solverLabel} directly.`;
              }
              setStatusText(`${solverLabel} · BYOK mode`);
            }
          })
          .catch(() => {
            if (cancelled) return;
            if (firstMsg) {
              firstMsg.textContent =
                'Runtime ready. Could not reach /api/health — open Settings if needed.';
            }
            setStatusText('nsDeploy ready · health check unavailable');
          });
      } catch (err) {
        mountEl.removeAttribute('data-ns-booting');
        if (!cancelled) {
          setStatusText(
            `Agent runtime could not initialize (${err instanceof Error ? err.message : String(err)}). Direct workbench controls remain operational.`
          );
        }
      }
    }

    mountRuntime();
    return () => {
      cancelled = true;
      detachTrace?.();
    };
  }, []);

  // Mirror nsDeploy's authoritative .ns-llmbadge state into the compact header dot/pill.
  useEffect(() => {
    if (!bootedOk) return;
    const headerSlot = document.querySelector<HTMLElement>('#agent-app [data-ns-slot="header"]');
    if (!headerSlot) return;

    const syncBadge = () => {
      const badge = headerSlot.querySelector<HTMLElement>('.ns-llmbadge');
      if (!badge) return;
      const cls = badge.classList;
      const state: LlmBadgeState = cls.contains('error')
        ? 'error'
        : cls.contains('mock')
          ? 'mock'
          : cls.contains('real')
            ? 'real'
            : 'pending';
      setLlmBadge({
        state,
        text: badge.textContent?.trim() || 'LLM configured',
        title: badge.getAttribute('title') || badge.textContent?.trim() || 'LLM status',
      });
    };

    syncBadge();
    const obs = new MutationObserver(syncBadge);
    obs.observe(headerSlot, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'title'],
    });
    return () => obs.disconnect();
  }, [bootedOk]);

  // Enhance #ns-msgs scrolling, empty-state detection, turn state, and post-turn LaTeX cleanup.
  useEffect(() => {
    if (!bootedOk) return;
    const msgsEl = document.querySelector<HTMLElement>('#agent-app #ns-msgs');
    if (!msgsEl) return;

    msgsEl.setAttribute('data-lenis-prevent', '');
    const inputBar = document.querySelector<HTMLElement>('#agent-app .ns-inputbar');

    let rafId: number | null = null;
    const syncScrollAndEmpty = () => {
      const distance = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight;
      nearBottomRef.current = distance <= 84;
      setShowJumpToBottom(distance > 96);

      const active = inputBar?.dataset.turnActive === 'true';
      setTurnActive(active);
      const itemCount = msgsEl.querySelectorAll('.ns-msg, .ns-consent, .ns-linker, .ns-widget').length;
      const emptyNow = itemCount <= 1 && !active;
      setIsEmptyChat(emptyNow);
      if (emptyNow) setShowQuickPrompts(false);
    };

    const onScroll = () => {
      const distance = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight;
      nearBottomRef.current = distance <= 84;
      setShowJumpToBottom(distance > 96);
    };
    msgsEl.addEventListener('scroll', onScroll, { passive: true });
    syncScrollAndEmpty();

    const observer = new MutationObserver(() => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        sanitizeCompletedBotMessages(msgsEl);
        if (nearBottomRef.current) {
          msgsEl.scrollTop = msgsEl.scrollHeight;
        }
        syncScrollAndEmpty();
      });
    });
    observer.observe(msgsEl, { childList: true, subtree: true, characterData: true });

    const barObserver = inputBar
      ? new MutationObserver(() => {
          if (inputBar.dataset.turnActive !== 'true') {
            sanitizeCompletedBotMessages(msgsEl);
            syncSutraDomToSharedLog(msgsEl);
          }
          syncScrollAndEmpty();
        })
      : null;
    if (inputBar && barObserver) {
      barObserver.observe(inputBar, { attributes: true, attributeFilter: ['data-turn-active'] });
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncScrollAndEmpty()) : null;
    resizeObserver?.observe(msgsEl);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      msgsEl.removeEventListener('scroll', onScroll);
      observer.disconnect();
      barObserver?.disconnect();
      resizeObserver?.disconnect();
    };
  }, [bootedOk, sidebarTab]);

  const jumpToLatestMessage = () => {
    const msgsEl = document.querySelector<HTMLElement>('#agent-app #ns-msgs');
    if (!msgsEl) return;
    msgsEl.scrollTo({ top: msgsEl.scrollHeight, behavior: 'smooth' });
    nearBottomRef.current = true;
    setShowJumpToBottom(false);
  };

  const sendSampleQuery = (query: string) => {
    setSidebarTab('chat');
    setShowQuickPrompts(false);
    const input = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '#agent-app #ns-input, #agent-app .ns-input, #agent-app textarea, #agent-app input[type="text"]'
    );
    const sendBtn = document.querySelector<HTMLButtonElement>(
      '#agent-app #ns-send, #agent-app .ns-send, #agent-app button[type="submit"]'
    );
    if (input) {
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (sendBtn) {
        sendBtn.click();
      }
    }
  };

  const triggerNewChat = () => {
    const btn = document.querySelector<HTMLButtonElement>('#agent-app #ns-newchat');
    if (!btn || btn.disabled) return;
    btn.click();
    setShowQuickPrompts(false);
    setShowJumpToBottom(false);
    setIsEmptyChat(true);
  };

  const openByokSettings = () => {
    setSidebarTab('settings');
    setFocusByokSignal((n) => n + 1);
  };

  const triggerOpenRouterConnect = (): boolean => {
    const btn = document.querySelector<HTMLButtonElement>('#agent-app #ns-connect-openrouter');
    if (!btn) return false;
    btn.click();
    return true;
  };

  const exportTraceJson = () => {
    const payload = traceBusRef.current?.export?.() ?? {
      version: 1,
      generatedAt: new Date().toISOString(),
      events: traceState.rawEvents,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'suksma_agent_trace.json';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const activeLanes = traceState.turns[traceState.turns.length - 1]?.lanes ?? [];
  const activeAgentCount = activeLanes.length;
  const isBenchmarkRunning = activeLanes.some((lane) =>
    lane.tools.some((t) => t.status === 'running' && /benchmark/i.test(t.tool))
  );
  const isHeavyEcpRunning = activeLanes.some((lane) =>
    lane.tools.some(
      (t) =>
        t.status === 'running' &&
        /run_calculation/i.test(t.tool) &&
        /def2-|(?:"|')(?:Au|Ag|Pt|Pd|Hg|Pb|Ba|Ir|Os|W|Re|I|Bi|Rn|U|Og)(?:"|')/i.test(t.argsPreview)
    )
  );

  const badgeDotColor =
    llmBadge.state === 'error'
      ? 'bg-rose-500'
      : llmBadge.state === 'mock'
        ? 'bg-amber-400'
        : llmBadge.state === 'real'
          ? 'bg-emerald-400'
          : 'bg-sky-400';

  const badgePillClass =
    llmBadge.state === 'error'
      ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
      : llmBadge.state === 'mock'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : llmBadge.state === 'real'
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          : 'border-sky-500/25 bg-sky-500/[0.08] text-sky-700 dark:text-sky-300';

  const badgeLabel = activeByok.isActive
    ? activeByok.providerName?.split(' ')[0] || 'BYOK'
    : shortLlmLabel(llmBadge.state, llmBadge.text, healthSummary?.model);

  const calcLabel = latestCalculation
    ? latestCalculation.formula || latestCalculation.name || latestCalculation.molecule
    : selected.molecule;

  const calcMethod = latestCalculation
    ? `${latestCalculation.method}/${latestCalculation.basis}`
    : `${selected.method}/${selected.basis}`;

  const calcEngineTag = latestCalculation
    ? latestCalculation.engine?.includes('(BYO)')
      ? 'BYO PySCF'
      : latestCalculation.engine_mode === 'pyscf'
        ? 'PySCF'
        : 'TS'
    : null;

  const valStatus = latestCalculation?.validation.status;
  const sutraMood: SutraMood = forceBlush
    ? 'blush'
    : pdfLoading || isBenchmarkRunning || isHeavyEcpRunning
      ? 'analyzing'
      : turnActive || traceState.hasRunning
        ? 'working'
        : externalPulseMood
          ? externalPulseMood
          : transientMood === 'blush'
            ? 'blush'
            : llmBadge.state === 'error' || valStatus === 'fail'
              ? 'stern'
              : transientMood === 'unimpressed'
                ? 'unimpressed'
                : transientMood === 'amused'
                  ? 'amused'
                  : valStatus === 'warn'
                    ? 'skeptical'
                    : transientMood === 'smug'
                      ? 'smug'
                      : 'idle';
  const moodMeta = SUTRA_MOOD_META[sutraMood];
  const displayMoodLabel = forceBlush
    ? "Shy · Kaṇa's intro"
    : sutraMood === 'amused' && moodLabelOverride
      ? moodLabelOverride
      : moodMeta.label;
  const displayHoverCaption = forceBlush
    ? "K-Kaṇa, don't introduce me like that."
    : sutraMood === 'amused' && moodLabelOverride === 'With Kaṇa'
      ? "Kaṇa's dramatic, sure — still alright."
      : undefined;

  return (
    <aside
      id="agent-network"
      data-sidebar-tab={sidebarTab}
      data-chat-empty={isEmptyChat && sidebarTab === 'chat' ? 'true' : 'false'}
      data-turn-active={turnActive ? 'true' : 'false'}
      aria-label="Sūtra AI Assistant"
      className="relative flex flex-col h-full min-h-0 overflow-hidden"
    >
      {/* Subtle Quantum Ambient Wash (behind borderless chat canvas) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full blur-[78px] opacity-25 dark:opacity-[0.18] bg-[#4285F4]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 -left-16 w-52 h-52 rounded-full blur-[82px] opacity-15 dark:opacity-[0.15] bg-[#8b5cf6]"
      />

      {/* Unified Top Header Bar */}
      <div className="relative z-10 h-10 px-3 flex items-center justify-between gap-2 border-b border-black/[0.08] dark:border-white/[0.08] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <SutraAvatar mood={sutraMood} size={30} expandOnHover hoverCaption={displayHoverCaption} />
          <MaskedText
            as="h2"
            text="Sūtra"
            immediate
            delay={0.04}
            className="text-[11.5px] font-semibold tracking-wider uppercase text-[#1f2328] dark:text-[#f1f5f9] shrink-0"
          />
          {bootedOk && (
            <span
              data-testid="copilot-llm-pill"
              title={llmBadge.title}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9.5px] font-mono leading-none truncate max-w-[164px] ${badgePillClass}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${badgeDotColor} ${
                  turnActive || llmBadge.state === 'pending' ? 'animate-pulse' : ''
                }`}
              />
              <span className="truncate">{badgeLabel}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {sidebarTab === 'chat' && bootedOk && (
            <button
              type="button"
              data-testid="copilot-newchat-btn"
              onClick={triggerNewChat}
              disabled={turnActive || isEmptyChat}
              title="Start a new chat"
              aria-label="Start a new chat"
              className="p-1.5 rounded-md border border-transparent text-[#5c6370] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:border-black/[0.08] dark:hover:border-white/[0.1] disabled:opacity-35 disabled:cursor-default cursor-pointer transition-colors"
            >
              <SquarePen className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <Magnetic strength={0.14} maxOffset={3}>
            <button
              type="button"
              data-kana-target="byok-settings"
              onClick={openByokSettings}
              title="Optional: supply your own LLM API key instead of the site default Gemini proxy"
              className="qb-interactive rainbow-glass-track inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className={`w-3 h-3 ${activeByok.isActive ? 'text-violet-400' : 'text-[#4285F4]'}`} aria-hidden="true" />
              {activeByok.isActive ? 'BYOK ●' : 'BYOK'}
            </button>
          </Magnetic>
        </div>
      </div>

      {/* Slim 3-Tab Segmented Navigation */}
      <div className="relative z-10 px-2.5 pt-2 pb-1.5 border-b border-black/[0.06] dark:border-white/[0.07] shrink-0 flex items-center gap-1">
        {(
          [
            { id: 'chat', label: 'Chat', icon: MessageSquare },
            { id: 'agents', label: 'Agents', icon: Activity },
            { id: 'settings', label: 'Settings', icon: Settings2 },
          ] as const
        ).map((tab) => {
          const active = sidebarTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSidebarTab(tab.id)}
              className={`relative flex-1 inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition-colors z-10 cursor-pointer whitespace-nowrap ${
                active
                  ? 'text-[#0f172a] dark:text-[#ffffff]'
                  : 'text-[#5c6370] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-[#e2e8f0]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="copilot-tab-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  className="absolute inset-0 rounded-md rainbow-glass-pill -z-10"
                />
              )}
              <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.id === 'agents' && activeAgentCount > 0 && (
                <span
                  className={`text-[9px] font-mono px-1 rounded-full leading-tight ${
                    traceState.hasRunning
                      ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300 animate-pulse'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {activeAgentCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Pinned Sūtra Presence Banner (#1) when chat is active, or slim HUD strip on launchpad */}
      {sidebarTab === 'chat' && !isEmptyChat ? (
        <div
          data-testid="sutra-presence-banner"
          className="relative z-10 mx-2.5 mt-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.11] bg-white/75 dark:bg-white/[0.04] backdrop-blur-md px-2.5 py-2 shrink-0 overflow-visible shadow-[0_8px_28px_-18px_rgba(16,185,129,0.4)]"
        >
          {presenceCollapsed ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <SutraAvatar mood={sutraMood} size={32} expandOnHover hoverCaption={displayHoverCaption} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10.5px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] truncate">
                      {calcLabel}
                    </span>
                    <span
                      data-testid="sutra-mood-pill"
                      className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[8.5px] font-mono leading-none ${moodMeta.pillClass}`}
                    >
                      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${moodMeta.dotClass}`} />
                      {forceBlush ? "Kaṇa's intro" : displayMoodLabel}
                    </span>
                  </div>
                  <div className="text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] truncate">
                    {latestCalculation ? `${latestCalculation.energy_hartree.toFixed(4)} Ha · ${latestCalculation.gap_ev.toFixed(2)} eV` : calcMethod}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPresenceCollapsed(false)}
                aria-label="Expand Sūtra banner"
                title="Expand Sūtra banner"
                className="p-1 rounded-md text-[#64748b] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
              >
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3.5">
              <div className="shrink-0 pl-0.5 overflow-visible">
                <SutraAvatar mood={sutraMood} size={84} expandOnHover hoverCaption={displayHoverCaption} />
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span className="text-[11px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] truncate">
                      {calcLabel}
                    </span>
                    <span className="text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] truncate">
                      {calcMethod}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPresenceCollapsed(true)}
                    aria-label="Collapse Sūtra banner"
                    title="Collapse Sūtra banner"
                    className="p-0.5 rounded-md text-[#64748b] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
                  >
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    data-testid="sutra-mood-pill"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-mono font-medium leading-none ${moodMeta.pillClass}`}
                  >
                    <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${moodMeta.dotClass}`} />
                    {displayMoodLabel}
                  </span>
                  {calcEngineTag && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[8.5px] font-mono font-semibold leading-none ${
                        calcEngineTag === 'PySCF' || calcEngineTag === 'BYO PySCF'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                      }`}
                    >
                      {calcEngineTag}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <div className="rounded-md bg-sky-500/[0.06] dark:bg-sky-500/[0.08] border border-sky-500/15 px-1.5 py-0.5 min-w-0">
                    <div className="text-[8px] font-mono text-sky-700/85 dark:text-sky-300/85 leading-tight">
                      E_tot
                    </div>
                    <div className="text-[9.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                      {latestCalculation ? `${latestCalculation.energy_hartree.toFixed(4)}` : '—'}
                    </div>
                  </div>
                  <div className="rounded-md bg-violet-500/[0.06] dark:bg-violet-500/[0.08] border border-violet-500/15 px-1.5 py-0.5 min-w-0">
                    <div className="text-[8px] font-mono text-violet-700/85 dark:text-violet-300/85 leading-tight">
                      Gap
                    </div>
                    <div className="text-[9.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                      {latestCalculation ? `${latestCalculation.gap_ev.toFixed(2)} eV` : '—'}
                    </div>
                  </div>
                  <div className="rounded-md bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] border border-emerald-500/15 px-1.5 py-0.5 min-w-0">
                    <div className="text-[8px] font-mono text-emerald-700/85 dark:text-emerald-300/85 leading-tight">
                      μ
                    </div>
                    <div className="text-[9.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                      {latestCalculation ? `${latestCalculation.dipole_debye.toFixed(2)} D` : '—'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : sidebarTab === 'chat' ? (
        <div
          data-testid="copilot-telemetry-hud"
          className="relative z-10 mx-2.5 mt-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/65 dark:bg-white/[0.035] backdrop-blur-md px-2.5 py-2 shrink-0"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  valStatus === 'pass'
                    ? 'bg-emerald-500'
                    : valStatus === 'warn'
                      ? 'bg-amber-400'
                      : valStatus === 'fail'
                        ? 'bg-rose-500'
                        : 'bg-slate-400'
                }`}
              />
              <span className="text-[10.5px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] truncate">
                {calcLabel}
              </span>
              <span className="text-[10px] font-mono text-[#64748b] dark:text-[#94a3b8] truncate">
                {calcMethod}
              </span>
            </div>
            {calcEngineTag ? (
              <span
                className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold leading-none ${
                  calcEngineTag === 'PySCF' || calcEngineTag === 'BYO PySCF'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                }`}
              >
                {calcEngineTag}
              </span>
            ) : (
              <span className="shrink-0 text-[9px] font-mono text-[#64748b] dark:text-slate-400">
                idle
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg bg-sky-500/[0.06] dark:bg-sky-500/[0.08] border border-sky-500/15 px-2 py-1 min-w-0">
              <div className="text-[9px] font-mono tracking-wide text-sky-700/85 dark:text-sky-300/85">
                E_tot
              </div>
              <div className="text-[10.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                {latestCalculation ? `${latestCalculation.energy_hartree.toFixed(4)} Ha` : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-violet-500/[0.06] dark:bg-violet-500/[0.08] border border-violet-500/15 px-2 py-1 min-w-0">
              <div className="text-[9px] font-mono tracking-wide text-violet-700/85 dark:text-violet-300/85">
                Gap
              </div>
              <div className="text-[10.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                {latestCalculation ? `${latestCalculation.gap_ev.toFixed(3)} eV` : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] border border-emerald-500/15 px-2 py-1 min-w-0">
              <div className="text-[9px] font-mono tracking-wide text-emerald-700/85 dark:text-emerald-300/85">
                μ
              </div>
              <div className="text-[10.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                {latestCalculation ? `${latestCalculation.dipole_debye.toFixed(3)} D` : '—'}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Dock Content Area */}
      <div className="relative z-10 flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Quantum-Themed Settings, Agent Mesh & Multi-Provider BYOK Vault */}
        {sidebarTab === 'settings' && (
          <div className="p-2.5 flex-1 min-h-0 flex flex-col overflow-hidden">
            <AgentSettingsPanel
              healthSummary={healthSummary}
              statusText={statusText}
              bootedOk={bootedOk}
              traceState={traceState}
              focusByokSignal={focusByokSignal}
              onOpenAgentsTab={() => setSidebarTab('agents')}
              onConnectOpenRouter={triggerOpenRouterConnect}
            />
          </div>
        )}

        {/* Official nsDeploy runtime mount — stays permanently mounted; borderless glass canvas */}
        <div
          className={
            sidebarTab !== 'chat'
              ? 'hidden'
              : 'relative w-full flex-1 min-h-0 flex flex-col'
          }
        >
          {/* Keep #agent-app className static so React never wipes nsDeploy's runtime-added .ns-composed-app class */}
          <div id="agent-app" className="w-full flex-1 min-h-0">
            <div data-ns-slot="header" />
            <div data-ns-slot="chat" data-lenis-prevent />
            <div data-ns-slot="agents" />
            <div data-ns-slot="settings" />
          </div>

          {/* Quantum HUD Empty-State Launchpad Overlay (sits above empty message area; clears on turn 1) */}
          <AnimatePresence>
            {sidebarTab === 'chat' && isEmptyChat && (
              <motion.div
                key="quantum-launchpad"
                data-testid="copilot-launchpad"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8, scale: 0.985 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto absolute inset-x-0 top-0 bottom-[62px] z-10 overflow-y-auto px-3 py-3 flex flex-col"
              >
                <div className="my-auto space-y-3.5">
                  {/* Live Animated Sūtra Portrait Centerpiece */}
                  <div className="flex flex-col items-center text-center gap-2 pt-1">
                    <SutraAvatar mood={sutraMood} size={136} />
                    {sutraMood !== 'idle' && (
                      <span
                        data-testid="sutra-center-mood-pill"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-mono leading-none ${moodMeta.pillClass}`}
                      >
                        <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${moodMeta.dotClass}`} />
                        {forceBlush ? "Shy · Kaṇa's intro" : moodMeta.label}
                      </span>
                    )}
                    <div className="space-y-0.5 max-w-[260px]">
                      <div className="text-[13.5px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] leading-snug">
                        Ask for real quantum physics
                      </div>
                      <p className="text-[11px] text-[#64748b] dark:text-[#94a3b8] leading-snug">
                        Solve any element, PubChem 3D molecule, custom XYZ, benchmark, or PDF.
                      </p>
                    </div>
                  </div>

                  {/* Color-Coded 2×2 Interactive Starter Cards */}
                  <div className="grid grid-cols-2 gap-2">
                    {STARTER_CARDS.map((card) => {
                      const Icon = card.icon;
                      const theme = CARD_ACCENT_CLASSES[card.accent];
                      return (
                        <button
                          key={card.id}
                          type="button"
                          data-testid={`copilot-starter-${card.id}`}
                          disabled={!bootedOk}
                          onClick={() => sendSampleQuery(card.query)}
                          className={`group text-left rounded-xl border p-2.5 backdrop-blur-sm transition-all duration-150 cursor-pointer hover:-translate-y-0.5 disabled:opacity-50 ${theme.card}`}
                          title={card.query}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <Icon className={`w-3.5 h-3.5 shrink-0 ${theme.icon}`} aria-hidden="true" />
                            <span
                              className={`px-1.5 py-0.5 rounded-full border text-[8.5px] font-mono leading-none whitespace-nowrap ${theme.tag}`}
                            >
                              {card.tag}
                            </span>
                          </div>
                          <div className="text-[12px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] leading-tight">
                            {card.title}
                          </div>
                          <div className="text-[10px] font-mono text-[#64748b] dark:text-[#94a3b8] mt-0.5 truncate">
                            {card.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Subtle Secondary PDF Shortcut */}
                  <button
                    type="button"
                    disabled={!bootedOk}
                    onClick={() => sendSampleQuery('Prepare the report PDF for the active molecule')}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/55 dark:bg-white/[0.03] hover:border-[#4285F4]/50 hover:bg-[#4285F4]/[0.06] text-[10.5px] font-mono text-[#334155] dark:text-[#cbd5e1] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <FileText className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
                      <span className="truncate">Prepare Report PDF for active system</span>
                    </span>
                    <span className="text-[#005fb8] dark:text-[#7dd3fc] shrink-0">→</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mid-chat Quick Prompts Popover */}
          <AnimatePresence>
            {sidebarTab === 'chat' && !isEmptyChat && showQuickPrompts && (
              <motion.div
                key="quick-prompts-popover"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16 }}
                className="absolute bottom-[64px] inset-x-2.5 z-20 rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-white/95 dark:bg-[#0f1626]/95 backdrop-blur-xl shadow-lg p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                    Quick prompts
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQuickPrompts(false)}
                    aria-label="Close quick prompts"
                    className="p-0.5 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                  >
                    <X className="w-3 h-3 text-[#64748b] dark:text-[#94a3b8]" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {QUICK_PROMPT_ITEMS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => sendSampleQuery(item.query)}
                      className="px-2 py-1 rounded-md border border-black/[0.09] dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.05] text-[10px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:border-[#4285F4]/60 cursor-pointer inline-flex items-center gap-1"
                      title={item.query}
                    >
                      <Terminal className="w-2.5 h-2.5 opacity-70" aria-hidden="true" />
                      {item.label}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {sidebarTab === 'chat' && !isEmptyChat && showJumpToBottom && (
            <button
              type="button"
              onClick={jumpToLatestMessage}
              aria-label="Scroll to latest message"
              className="absolute bottom-[68px] right-4 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#4285F4]/40 bg-white/95 dark:bg-[#1e2433]/95 backdrop-blur-md shadow-md text-[10.5px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:bg-[#e4eef9] dark:hover:bg-[#04395e] cursor-pointer transition-colors"
            >
              <ArrowDown className="w-3 h-3" aria-hidden="true" />
              Latest
            </button>
          )}
        </div>

        {/* Dedicated Live Multi-Agent Swimlane & Direct MCP Agent Link View */}
        {sidebarTab === 'agents' && (
          <div className="p-2.5 flex-1 min-h-0 flex flex-col gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04] shrink-0">
              <button
                type="button"
                data-testid="agents-subtab-swimlanes"
                onClick={() => setAgentsSubTab('swimlanes')}
                className={`flex-1 py-1 px-2 rounded-md text-[10px] font-mono transition-colors cursor-pointer ${
                  agentsSubTab === 'swimlanes'
                    ? 'bg-white dark:bg-white/[0.12] text-[#0f172a] dark:text-white shadow-sm font-semibold'
                    : 'text-[#64748b] dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-white'
                }`}
              >
                Swimlanes
              </button>
              <button
                type="button"
                data-testid="agents-subtab-link"
                onClick={() => setAgentsSubTab('link')}
                className={`flex-1 py-1 px-2 rounded-md text-[10px] font-mono inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  agentsSubTab === 'link'
                    ? 'bg-white dark:bg-white/[0.12] text-[#0f172a] dark:text-white shadow-sm font-semibold'
                    : 'text-[#64748b] dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-white'
                }`}
              >
                <span>Agent Link</span>
                {agentLinkCount > 0 && (
                  <span className="px-1 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[8.5px]">
                    {agentLinkCount}
                  </span>
                )}
              </button>
            </div>

            {agentsSubTab === 'swimlanes' ? (
              <AgentTraceView
                traceState={traceState}
                onExportTrace={exportTraceJson}
                onClearTrace={() => setTraceState(createInitialTraceState())}
                onSwitchToChat={() => setSidebarTab('chat')}
              />
            ) : (
              <AgentLinkFeed />
            )}
          </div>
        )}

        {/* Seamless Chat Report PDF Download Card */}
        {sidebarTab === 'chat' && pdfOffer && onDownloadReportPdf && (() => {
          const activeLabel = latestCalculation
            ? `${latestCalculation.name || latestCalculation.molecule} (${latestCalculation.method}/${latestCalculation.basis})`
            : `${pdfOffer.molecule} (${pdfOffer.method}/${pdfOffer.basis})`;
          const activeEngine = latestCalculation?.engine_mode ?? pdfOffer.engineMode;
          return (
            <div className="mx-2.5 mb-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] dark:bg-emerald-500/[0.09] backdrop-blur-md px-2.5 py-2 space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold text-[#0f172a] dark:text-[#f1f5f9] truncate">
                    {activeLabel}
                  </div>
                  <div className="text-[9.5px] font-mono text-[#475569] dark:text-[#94a3b8] truncate">
                    {activeEngine === 'pyscf'
                      ? 'PySCF Matplotlib + 2D orbital contours'
                      : 'Vector PDF backup charts ready'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pdfLoading || !latestCalculation}
                  onClick={onDownloadReportPdf}
                  className="qb-interactive shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-mono font-medium disabled:opacity-50 cursor-pointer"
                >
                  <FileText className="w-3 h-3" aria-hidden="true" />
                  {pdfLoading ? 'Building…' : 'Download PDF'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-emerald-500/20 text-[9.5px] font-mono text-[#475569] dark:text-[#94a3b8]">
                <span className="truncate">
                  {viewEngine === 'svg'
                    ? 'SVG active — crispest PDF · WebGL 3D best live'
                    : 'Tip: SVG = crispest PDF · WebGL 3D = best live'}
                </span>
                {viewEngine !== 'svg' && onSwitchToSvg && (
                  <button
                    type="button"
                    onClick={onSwitchToSvg}
                    className="shrink-0 px-1.5 py-0.5 rounded border border-emerald-600/35 bg-white/70 dark:bg-white/[0.06] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/15 cursor-pointer transition-colors"
                  >
                    Use SVG
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Live Context Micro-Bar + Handoff + Mid-Chat Prompts Toggle */}
        {sidebarTab === 'chat' && (
          <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] shrink-0">
            {traceState.activeLine ? (
              <button
                type="button"
                onClick={() => setSidebarTab('agents')}
                title="Click to inspect each agent's separate activity lane"
                className="inline-flex items-center gap-1.5 min-w-0 hover:text-[#0f172a] dark:hover:text-white cursor-pointer transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    traceState.hasRunning ? 'bg-sky-400 animate-pulse' : 'bg-emerald-500'
                  }`}
                />
                <span className="truncate">{traceState.activeLine}</span>
                <span className="text-[#005fb8] dark:text-[#7dd3fc] shrink-0">View →</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    bootedOk ? 'bg-emerald-500/80' : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span className="truncate">
                  {viewEngine === 'svg' ? 'SVG 2D' : 'WebGL 3D'} · {healthSummary?.solver ?? 'Connecting'}
                </span>
              </span>
            )}

            {!isEmptyChat && (
              <button
                type="button"
                onClick={() => setShowQuickPrompts((v) => !v)}
                className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#4285F4]/50 text-[#334155] dark:text-[#cbd5e1] cursor-pointer transition-colors"
              >
                <Terminal className="w-2.5 h-2.5 text-[#4285F4]" aria-hidden="true" />
                Prompts
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
