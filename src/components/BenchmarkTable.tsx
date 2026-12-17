import React from 'react';
import { Download } from 'lucide-react';
import { MaskedText } from './MaskedText';
import { Magnetic } from './Magnetic';
import { downloadBenchmarkCsv, downloadBenchmarkJson } from '../utils/reportExport';
import type { BenchmarkResponse, CalculationOutput } from '../types/quantum';

interface BenchmarkTableProps {
  benchmark: BenchmarkResponse | null;
  running: boolean;
  onRunBenchmark: () => void;
  onSelectRow: (calc: CalculationOutput) => void;
}

function ValidationStatusText({ status }: { status: 'pass' | 'warn' | 'fail' }) {
  if (status === 'pass') {
    return (
      <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        Pass
      </span>
    );
  }
  if (status === 'warn') {
    return (
      <span className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
        Warn
      </span>
    );
  }
  return (
    <span className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-400">
      Fail
    </span>
  );
}

export const BenchmarkTable: React.FC<BenchmarkTableProps> = ({
  benchmark,
  running,
  onRunBenchmark,
  onSelectRow,
}) => {
  return (
    <section id="benchmarks" className="glass-card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <MaskedText
            as="h2"
            immediate
            text="5x2 Benchmark Matrix"
            className="text-xl font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]"
          />
          <p className="text-sm text-[#5f6368] dark:text-[#98989d] mt-0.5">
            HF/STO-3G vs B3LYP/6-31G* across 5 reference molecules. Select any row to inspect it in the workbench.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {benchmark && (
            <>
              <Magnetic strength={0.18} maxOffset={5}>
                <button
                  type="button"
                  onClick={() => downloadBenchmarkCsv(benchmark.results)}
                  className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
                  Benchmark CSV
                </button>
              </Magnetic>
              <Magnetic strength={0.18} maxOffset={5}>
                <button
                  type="button"
                  onClick={() => downloadBenchmarkJson(benchmark.results)}
                  className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
                  Benchmark JSON
                </button>
              </Magnetic>
            </>
          )}
          <Magnetic strength={0.22} maxOffset={6} disabled={running}>
            <button
              type="button"
              onClick={onRunBenchmark}
              disabled={running}
              className="qb-interactive rainbow-cta-btn px-4 py-2 text-xs font-medium text-white disabled:opacity-50 rounded-full whitespace-nowrap shrink-0"
            >
              {running ? 'Running 10 Calculations...' : 'Run 5x2 Benchmark'}
            </button>
          </Magnetic>
        </div>
      </div>

      {!benchmark ? (
        <div className="py-14 border-y border-black/[0.06] dark:border-white/[0.08] text-center space-y-2">
          <p className="text-sm text-[#5f6368] dark:text-[#98989d]">
            {running
              ? 'Solving 10 electronic-structure problems across HF/STO-3G and B3LYP/6-31G*...'
              : 'No benchmark suite executed yet. Run the 5x2 benchmark matrix or ask the assistant to execute all molecules.'}
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto border-y border-black/[0.08] dark:border-white/[0.1]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-xs font-medium text-[#6e6e73] dark:text-[#98989d]">
                  <th className="py-3 px-3">Molecule</th>
                  <th className="py-3 px-3">Method</th>
                  <th className="py-3 px-3">Basis</th>
                  <th className="py-3 px-3 text-right">Energy (Ha)</th>
                  <th className="py-3 px-3 text-right">HOMO (eV)</th>
                  <th className="py-3 px-3 text-right">LUMO (eV)</th>
                  <th className="py-3 px-3 text-right">Gap (eV)</th>
                  <th className="py-3 px-3 text-right">Dipole (D)</th>
                  <th className="py-3 px-3 text-right">Time (s)</th>
                  <th className="py-3 px-3">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.07] font-mono tabular-nums text-xs">
                {benchmark.results.map((row) => (
                  <tr
                    key={`${row.molecule}-${row.method}-${row.basis}`}
                    onClick={() => onSelectRow(row)}
                    className="hover:bg-[#f2f2f7] dark:hover:bg-[#1c1c1e] cursor-pointer transition-colors"
                    title={row.validation.notes.join(' | ') || 'All checks passed'}
                  >
                    <td className="py-3 px-3 font-sans font-medium text-[#1d1d1f] dark:text-[#f5f5f7] capitalize">
                      {row.name || row.molecule} ({row.formula})
                    </td>
                    <td className="py-3 px-3 text-[#6e6e73] dark:text-[#d1d1d6]">
                      {row.spin_treatment || row.method}
                    </td>
                    <td className="py-3 px-3 text-[#6e6e73] dark:text-[#98989d]">{row.basis}</td>
                    <td className="py-3 px-3 text-right text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {row.energy_hartree.toFixed(6)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#6e6e73] dark:text-[#d1d1d6]">
                      {row.homo_ev.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#6e6e73] dark:text-[#d1d1d6]">
                      {row.lumo_ev.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                      {row.gap_ev.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#6e6e73] dark:text-[#d1d1d6]">
                      {row.dipole_debye.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#8e8e93]">
                      {row.time_seconds.toFixed(3)}
                    </td>
                    <td className="py-3 px-3">
                      <ValidationStatusText status={row.validation.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6e6e73] dark:text-[#98989d]">
            <span>
              Summary: {benchmark.summary.total_calculations} runs · {benchmark.summary.passed} pass ·{' '}
              {benchmark.summary.warned} warn · {benchmark.summary.failed} fail
            </span>
            <span className="font-mono tabular-nums">
              Total compute time: {benchmark.summary.total_time_seconds.toFixed(3)}s
            </span>
          </div>
        </>
      )}
    </section>
  );
};
