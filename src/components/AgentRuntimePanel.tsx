import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowDown,
  FileText,
  KeyRound,
  MessageSquare,
  Settings2,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { MaskedText } from './MaskedText';
import { Magnetic } from './Magnetic';
import { AgentTraceView } from './AgentTraceView';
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
    };
  }
}

const SAMPLE_PROMPTS: Array<{ label: string; query: string }> = [
  { label: 'Glycine', query: 'Solve glycine via PubChem 3D at B3LYP/6-31G*' },
  { label: 'Au', query: 'Verify Gold (Au) on PySCF at B3LYP/def2-SVP' },
  { label: 'Bench', query: 'Run a benchmark for benzene, water, and caffeine' },
  { label: 'PDF', query: 'Prepare the report PDF for the active molecule' },
  { label: 'CCSD(T)', query: 'Calculate aspirin at CCSD(T)' },
];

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

export const AgentRuntimePanel: React.FC<AgentRuntimePanelProps> = ({
  selected,
  latestCalculation,
  benchmark,
  viewEngine = '3d',
  pdfLoading = false,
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
                firstMsg.textContent = `Site-funded Google Gemini router active (${solverLabel} ready). Ask me to solve any of the 118 elements, PubChem 3D molecules, custom XYZ, benchmarks, or ask for the Report PDF anytime.`;
              }
              setStatusText(`${solverLabel} · ${modelLabel}`);
            } else {
              if (firstMsg) {
                firstMsg.textContent = `Open Settings → AI model settings to connect a BYOK key, or solve interactively with ${solverLabel}.`;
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

  // Enhance #ns-msgs scrolling, Lenis isolation, jump-to-bottom pill, and post-turn LaTeX cleanup.
  useEffect(() => {
    if (!bootedOk) return;
    const msgsEl = document.querySelector<HTMLElement>('#agent-app #ns-msgs');
    if (!msgsEl) return;

    msgsEl.setAttribute('data-lenis-prevent', '');

    let rafId: number | null = null;
    const syncScrollState = () => {
      const distance = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight;
      nearBottomRef.current = distance <= 84;
      setShowJumpToBottom(distance > 96);
    };

    const onScroll = () => syncScrollState();
    msgsEl.addEventListener('scroll', onScroll, { passive: true });
    syncScrollState();

    const observer = new MutationObserver(() => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        sanitizeCompletedBotMessages(msgsEl);
        if (nearBottomRef.current) {
          msgsEl.scrollTop = msgsEl.scrollHeight;
        }
        syncScrollState();
      });
    });
    observer.observe(msgsEl, { childList: true, subtree: true, characterData: true });

    // Also run once right after turn completion clears data-turn-active.
    const inputBar = document.querySelector<HTMLElement>('#agent-app .ns-inputbar');
    const barObserver = inputBar
      ? new MutationObserver(() => {
          if (inputBar.dataset.turnActive !== 'true') {
            sanitizeCompletedBotMessages(msgsEl);
            syncScrollState();
          }
        })
      : null;
    if (inputBar && barObserver) {
      barObserver.observe(inputBar, { attributes: true, attributeFilter: ['data-turn-active'] });
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncScrollState()) : null;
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

  const openByokSettings = () => {
    setSidebarTab('settings');
    window.setTimeout(() => {
      const details = document.querySelector<HTMLDetailsElement>('#agent-app details.ns-settings');
      if (details) {
        details.open = true;
        const keyInput = details.querySelector<HTMLInputElement>('input[type="password"], input');
        keyInput?.focus();
        return;
      }
      const settingsSummary = document.querySelector<HTMLElement>('#agent-app details summary');
      settingsSummary?.click();
    }, 30);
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

  const activeAgentCount = traceState.turns[traceState.turns.length - 1]?.lanes.length ?? 0;

  return (
    <aside
      id="agent-network"
      data-sidebar-tab={sidebarTab}
      aria-label="Open Agentic Web Assistant"
      className="flex flex-col h-full min-h-0"
    >
      {/* Secondary Side Bar Title Row */}
      <div className="h-9 px-3 flex items-center justify-between gap-2 border-b border-black/[0.08] dark:border-white/[0.09] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#4285F4] shrink-0" aria-hidden="true" />
          <MaskedText
            as="h2"
            text="Agentic Copilot"
            immediate
            delay={0.04}
            className="text-[11px] font-semibold tracking-wider uppercase text-[#1f2328] dark:text-[#e2e8f0] truncate"
          />
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              bootedOk
                ? traceState.hasRunning
                  ? 'bg-sky-400 animate-pulse'
                  : 'bg-emerald-500'
                : 'bg-amber-400 animate-pulse'
            }`}
          />
        </div>
        <Magnetic strength={0.14} maxOffset={3}>
          <button
            type="button"
            onClick={openByokSettings}
            title="Optional: supply your own LLM API key instead of the site default Gemini proxy"
            className="qb-interactive rainbow-glass-track inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3 h-3 text-[#4285F4]" aria-hidden="true" />
            BYOK
          </button>
        </Magnetic>
      </div>

      {/* 3-Tab Segmented Navigation: Chat | Agents | Settings */}
      <div className="px-2.5 pt-2 pb-1.5 border-b border-black/[0.06] dark:border-white/[0.07] shrink-0 flex items-center gap-1">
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

      {/* Main Dock Content Area */}
      <div className="p-2.5 flex flex-col gap-2 flex-1 min-h-0 overflow-hidden">
        {/* Chat-only compact prompt chips (wraps cleanly with zero clipping) */}
        {sidebarTab === 'chat' && bootedOk && (
          <div className="flex flex-wrap items-center gap-1 pb-0.5 shrink-0">
            <span className="text-[10px] font-mono text-[#5c6370] dark:text-[#8b93a6] shrink-0 mr-0.5">
              Try:
            </span>
            {SAMPLE_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => sendSampleQuery(item.query)}
                className="qb-interactive px-2 py-0.5 rounded-[4px] border border-black/[0.09] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] text-[10px] font-mono text-[#005fb8] dark:text-[#4fc1ff] hover:bg-[#e4eef9] dark:hover:bg-[#04395e] hover:border-[#0078d4] whitespace-nowrap cursor-pointer inline-flex items-center gap-1 shrink-0"
                title={item.query}
              >
                <Terminal className="w-2.5 h-2.5 opacity-70 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Settings-only compact health overview */}
        {sidebarTab === 'settings' && (
          <div className="rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] px-2.5 py-2 space-y-1 text-[10.5px] font-mono shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748b] dark:text-[#94a3b8]">Runtime</span>
              <span id="assistant-status" role="status" className="text-[#0f172a] dark:text-[#e2e8f0] truncate" title={statusText}>
                {statusText}
              </span>
            </div>
            {healthSummary && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748b] dark:text-[#94a3b8]">Solver / Audit</span>
                  <span className="text-emerald-700 dark:text-emerald-300 truncate">
                    {healthSummary.solver}
                    {healthSummary.iodata ? ` · qc-iodata ${healthSummary.iodata}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748b] dark:text-[#94a3b8]">Default LLM</span>
                  <span className="text-[#0f172a] dark:text-[#e2e8f0] truncate">
                    {healthSummary.proxyReady ? `${healthSummary.model} (Site Proxy)` : 'BYOK Mode'}
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.05] dark:border-white/[0.06]">
              <span className="text-[#64748b] dark:text-[#94a3b8]">Public MCP</span>
              <a
                href="/agent-mcp.json"
                target="_blank"
                rel="noreferrer"
                className="text-[#005fb8] dark:text-[#4fc1ff] hover:underline"
              >
                /api/mcp →
              </a>
            </div>
          </div>
        )}

        {/* Official nsDeploy runtime mount — stays permanently mounted; CSS reveals Chat vs Settings slots cleanly */}
        <div
          className={
            sidebarTab === 'agents'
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

          {sidebarTab === 'chat' && showJumpToBottom && (
            <button
              type="button"
              onClick={jumpToLatestMessage}
              aria-label="Scroll to latest message"
              className="absolute bottom-[56px] right-4 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#4285F4]/40 bg-white/95 dark:bg-[#1e2433]/95 backdrop-blur-md shadow-md text-[10.5px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:bg-[#e4eef9] dark:hover:bg-[#04395e] cursor-pointer transition-colors"
            >
              <ArrowDown className="w-3 h-3" aria-hidden="true" />
              Latest
            </button>
          )}
        </div>

        {/* Dedicated Live Multi-Agent Swimlane View */}
        {sidebarTab === 'agents' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <AgentTraceView
              traceState={traceState}
              onExportTrace={exportTraceJson}
              onClearTrace={() => setTraceState(createInitialTraceState())}
              onSwitchToChat={() => setSidebarTab('chat')}
            />
          </div>
        )}

        {/* Seamless Chat Report PDF Download Card */}
        {sidebarTab === 'chat' && pdfOffer && onDownloadReportPdf && (() => {
          const activeLabel = latestCalculation
            ? `${latestCalculation.name || latestCalculation.molecule} (${latestCalculation.method}/${latestCalculation.basis})`
            : `${pdfOffer.molecule} (${pdfOffer.method}/${pdfOffer.basis})`;
          const activeEngine = latestCalculation?.engine_mode ?? pdfOffer.engineMode;
          return (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.09] px-2.5 py-2 space-y-1.5 shrink-0">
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
                  className="qb-interactive shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-mono font-medium disabled:opacity-50 cursor-pointer"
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

        {/* Live 1-Line Multi-Agent Handoff Strip inside Chat */}
        {sidebarTab === 'chat' && traceState.activeLine && (
          <button
            type="button"
            onClick={() => setSidebarTab('agents')}
            title="Click to inspect each agent's separate activity lane"
            className="w-full px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#4285F4]/60 flex items-center justify-between gap-2 text-[10px] font-mono text-[#334155] dark:text-[#cbd5e1] cursor-pointer shrink-0 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  traceState.hasRunning ? 'bg-sky-400 animate-pulse' : 'bg-emerald-500'
                }`}
              />
              <span className="truncate">{traceState.activeLine}</span>
            </span>
            <span className="text-[#005fb8] dark:text-[#4fc1ff] shrink-0">View →</span>
          </button>
        )}
      </div>
    </aside>
  );
};
