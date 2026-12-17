import React, { useEffect, useRef, useState } from 'react';
import { KeyRound } from 'lucide-react';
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

const SAMPLE_PROMPTS = [
  'Solve glycine via PubChem 3D at B3LYP/6-31G*',
  'Verify Gold (Au) on PySCF at B3LYP/def2-SVP',
  'Run the full 5-molecule benchmark',
  'Calculate aspirin at CCSD(T)',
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
      if (mountEl.getAttribute('data-ns-booted') === '1') return;
      mountEl.setAttribute('data-ns-booted', '1');

      try {
        const runtimeUrl = `${window.location.origin}/runtime/index.js`;
        const mod = await import(/* @vite-ignore */ runtimeUrl);
        if (cancelled) return;

        const booted = await mod.boot('#agent-app', {
          originUrl: `${window.location.origin}/`,
          sandboxWorkerUrl: `${window.location.origin}/runtime/sandbox-worker.js`,
        });

        if (cancelled) return;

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
            const benchItem = items.find((i) => i.action === 'benchmark_molecules')!;
            const mols = Array.isArray(benchItem.arguments?.molecules)
              ? (benchItem.arguments.molecules as string[]).join(', ')
              : 'all 5 molecules';
            const meths = Array.isArray(benchItem.arguments?.methods)
              ? (benchItem.arguments.methods as Array<{ type: string; basis: string }>)
                  .map((m) => `${m.type}/${m.basis}`)
                  .join(', ')
              : 'HF/sto-3g, B3LYP/6-31g*';

            const heading = document.createElement('h2');
            heading.tabIndex = -1;
            heading.textContent = 'Run Full Quantum Chemistry Benchmark?';
            const desc = document.createElement('p');
            desc.textContent =
              'This executes deterministic SCF/DFT calculations on the backend and updates the benchmark table.';
            const dl = document.createElement('dl');
            const rows: Array<[string, string]> = [
              ['Action', 'benchmark_molecules'],
              ['Targets', mols],
              ['Methods', meths],
              ['Destination', `${window.location.origin}/api/benchmark`],
            ];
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
            confirmBtn.textContent = 'Run Benchmark Batch';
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
            'Site-funded Google Gemini router active (no BYOK key required). Ask me to solve any of the 118 elements, custom XYZ geometries, or run the 5x2 benchmark.';
        }

        setBootedOk(true);
        setStatusText('nsDeploy ready · Gemini 3.5 Flash-Lite proxy (BYOK optional)');

        void fetch('/api/health')
          .then((r) => (r.ok ? r.json() : null))
          .then((health) => {
            if (cancelled || !health) return;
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
                firstMsg.textContent = `Site-funded Google Gemini router active (${solverLabel} ready). Ask me to solve any of the 118 elements, PubChem 3D molecules (like glycine or aspirin), custom XYZ, or benchmarks.`;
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
            /* keep default ready status if /api/health probe fails */
          });
      } catch (err) {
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
      className="flex flex-col gap-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <MaskedText
            as="h2"
            text="Agentic Web Console"
            immediate
            delay={0.08}
            className="text-base font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]"
          />
          <p id="assistant-status" role="status" className="text-xs text-[#6e6e73] dark:text-[#98989d] mt-0.5">
            {statusText}
          </p>
        </div>
        <Magnetic strength={0.18} maxOffset={5}>
          <button
            type="button"
            onClick={openByokSettings}
            title="Optional: supply your own LLM API key instead of the site default Gemini proxy"
            className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
            BYOK
          </button>
        </Magnetic>
      </div>

      {bootedOk && (
        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07] border-y border-black/[0.05] dark:border-white/[0.07]">
          {SAMPLE_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendSampleQuery(q)}
              className="w-full text-left text-xs py-2 px-1 text-[#0071e3] dark:text-[#0a84ff] hover:underline truncate transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Official nsDeploy runtime mount */}
      <div id="agent-app" className="w-full">
        <div data-ns-slot="header" />
        <div data-ns-slot="chat" data-lenis-prevent />
        <div data-ns-slot="agents" className="mt-2.5" />
        <div data-ns-slot="settings" className="mt-2" />
      </div>

      <p className="text-[11px] text-[#5f6368] dark:text-[#98989d] leading-relaxed">
        Default inference runs through the site Google Gemini proxy without a key. Optional BYOK keys stay browser-local and are never sent to the site proxy.
      </p>
    </aside>
  );
};
