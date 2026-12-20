import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, Sparkles, Terminal } from 'lucide-react';
import { MaskedText } from './MaskedText';
import { Magnetic } from './Magnetic';
import type {
  BenchmarkResponse,
  CalculationOutput,
  MoleculeId,
  SolverBasisId,
  SolverMethodId,
} from '../types/quantum';

interface SelectedSystemState {
  molecule: MoleculeId;
  method: SolverMethodId;
  basis: SolverBasisId;
  charge?: number;
  spin?: number;
  xyz?: string;
}

interface AgentRuntimePanelProps {
  selected: SelectedSystemState;
  latestCalculation: CalculationOutput | null;
  benchmark: BenchmarkResponse | null;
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
    };
  }
}

const SAMPLE_PROMPTS: Array<{ label: string; query: string }> = [
  { label: 'Glycine', query: 'Solve glycine via PubChem 3D at B3LYP/6-31G*' },
  { label: 'Au PySCF', query: 'Verify Gold (Au) on PySCF at B3LYP/def2-SVP' },
  { label: 'Bench mix', query: 'Run a benchmark for benzene, water, and caffeine' },
  { label: 'CCSD(T)', query: 'Calculate aspirin at CCSD(T)' },
];

export const AgentRuntimePanel: React.FC<AgentRuntimePanelProps> = ({
  selected,
  latestCalculation,
  benchmark,
  onCalculationResult,
  onBenchmarkResult,
}) => {
  const [statusText, setStatusText] = useState('Connecting nsDeploy browser runtime...');
  const [bootedOk, setBootedOk] = useState(false);
  const stateRef = useRef({ selected, latestCalculation, benchmark });
  stateRef.current = { selected, latestCalculation, benchmark };

  const callbacksRef = useRef({ onCalculationResult, onBenchmarkResult });
  callbacksRef.current = { onCalculationResult, onBenchmarkResult };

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
      setCalculationResult: (res) => callbacksRef.current.onCalculationResult(res),
      setBenchmarkResult: (res) => callbacksRef.current.onBenchmarkResult(res),
    };
    return () => {
      delete window.__qchemWorkbench;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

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
          firstMsg.textContent =
            'Checking backend solver and LLM router availability...';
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
            if (health.gemini_proxy_ready) {
              if (firstMsg) {
                firstMsg.textContent = `Site-funded Google Gemini router active (${solverLabel} ready). Ask me to solve any of the 118 elements, PubChem 3D molecules (like glycine or aspirin), custom XYZ, or benchmarks — click Report PDF for Matplotlib plots & 2D orbital contours.`;
              }
              setStatusText(`nsDeploy ready · ${solverLabel} · ${modelLabel} (BYOK optional)`);
            } else {
              if (firstMsg) {
                firstMsg.textContent = `Open BYOK settings (⚙ AI model settings) to connect a key, or solve interactively with ${solverLabel}.`;
              }
              setStatusText(`nsDeploy ready · ${solverLabel} · BYOK mode`);
            }
          })
          .catch(() => {
            if (cancelled) return;
            if (firstMsg) {
              firstMsg.textContent =
                'Runtime ready. Could not reach /api/health — open BYOK settings if needed.';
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
    };
  }, []);

  const sendSampleQuery = (query: string) => {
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
    const details = document.querySelector<HTMLDetailsElement>('#agent-app details.ns-settings');
    if (details) {
      details.open = true;
      details.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      const keyInput = details.querySelector<HTMLInputElement>('input[type="password"], input');
      keyInput?.focus();
      return;
    }
    const settingsSummary = document.querySelector<HTMLElement>('#agent-app details summary');
    settingsSummary?.click();
  };

  return (
    <aside
      id="agent-network"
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
              bootedOk ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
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

      <div
        data-lenis-prevent
        className="p-2.5 flex flex-col gap-2 flex-1 min-h-0 ide-scroll-pane"
      >
        <p
          id="assistant-status"
          role="status"
          className="text-[10.5px] font-mono text-[#5c6370] dark:text-[#8b93a6] truncate shrink-0"
          title={statusText}
        >
          {statusText}
        </p>

        {bootedOk && (
          <div className="flex flex-wrap items-center gap-1 shrink-0">
            <span className="text-[10px] font-mono text-[#5c6370] dark:text-[#8b93a6] mr-0.5">
              Try:
            </span>
            {SAMPLE_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => sendSampleQuery(item.query)}
                className="qb-interactive px-2 py-0.5 rounded-[4px] border border-black/[0.09] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] text-[10.5px] font-mono text-[#005fb8] dark:text-[#4fc1ff] hover:bg-[#e4eef9] dark:hover:bg-[#04395e] hover:border-[#0078d4] whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                title={item.query}
              >
                <Terminal className="w-2.5 h-2.5 opacity-70 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Official nsDeploy runtime mount */}
        <div id="agent-app" className="w-full shrink-0">
          <div data-ns-slot="header" />
          <div data-ns-slot="chat" data-lenis-prevent />
          <div data-ns-slot="agents" className="mt-2" />
          <div data-ns-slot="settings" className="mt-2" />
        </div>

        <p className="text-[10.5px] text-[#5c6370] dark:text-[#8b93a6] leading-snug border-t border-black/[0.06] dark:border-white/[0.08] pt-2 shrink-0">
          Site Gemini proxy is built in (BYOK optional and browser-local).
        </p>
      </div>
    </aside>
  );
};
