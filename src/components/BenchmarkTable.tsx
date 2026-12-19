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
    <section id="benchmarks" className="ide-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <MaskedText
            as="h2"
            immediate
            text="5x2 Benchmark Matrix"
            className="text-base font-display font-semibold tracking-tight text-[#0f172a] dark:text-[#ffffff]"
          />
          <p className="text-xs text-[#5c6370] dark:text-[#8b93a6] font-mono mt-0.5">
            Supports presets, elements (H..Og), and PubChem 3D compounds. Click any row to load into the workbench.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {benchmark && (
            <>
              <Magnetic strength={0.14} maxOffset={4}>
                <button
                  type="button"
                  onClick={() => downloadBenchmarkCsv(benchmark.results)}
                  className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
                  Benchmark CSV
                </button>
              </Magnetic>
              <Magnetic strength={0.14} maxOffset={4}>
                <button
                  type="button"
                  onClick={() => downloadBenchmarkJson(benchmark.results)}
                  className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
                  Benchmark JSON
                </button>
              </Magnetic>
            </>
          )}
          <Magnetic strength={0.16} maxOffset={4} disabled={running}>
            <button
              type="button"
              onClick={onRunBenchmark}
              disabled={running}
              className="qb-interactive rainbow-cta-btn px-3.5 py-1.5 text-xs font-medium disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {running ? 'Running Benchmark...' : 'Run 5x2 Benchmark'}
            </button>
          </Magnetic>
        </div>
      </div>

      {!benchmark ? (
        <div className="py-12 border-y border-[#e5e5e5] dark:border-[#2b2b2b] text-center">
          <p className="text-xs font-mono text-[#616670] dark:text-[#858585]">
            {running
              ? 'Solving 10 electronic-structure problems across HF/STO-3G and B3LYP/6-31G*...'
              : 'No benchmark suite executed yet. Run the 5x2 benchmark matrix or ask Copilot to execute all molecules.'}
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto border border-[#e5e5e5] dark:border-[#2b2b2b] rounded-[4px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#f3f3f3] dark:bg-[#252526]">
                <tr className="border-b border-[#e5e5e5] dark:border-[#2b2b2b] text-[11px] font-mono text-[#616670] dark:text-[#cccccc]">
                  <th className="py-2.5 px-3">Molecule</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Basis</th>
                  <th className="py-2.5 px-3 text-right">Energy (Ha)</th>
                  <th className="py-2.5 px-3 text-right">HOMO (eV)</th>
                  <th className="py-2.5 px-3 text-right">LUMO (eV)</th>
                  <th className="py-2.5 px-3 text-right">Gap (eV)</th>
                  <th className="py-2.5 px-3 text-right">Dipole (D)</th>
                  <th className="py-2.5 px-3 text-right">Time (s)</th>
                  <th className="py-2.5 px-3">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e5] dark:divide-[#2b2b2b] font-mono tabular-nums text-xs">
                {benchmark.results.map((row, idx) => {
                  const fallbackTitle =
                    row.validation.status === 'pass'
                      ? 'All checks passed'
                      : row.validation.status === 'warn'
                        ? 'Completed with warnings'
                        : 'Validation failed';
                  return (
                    <tr
                      key={`${row.molecule}-${row.method}-${row.basis}-${row.charge ?? 0}-${row.spin ?? 0}-${idx}`}
                      tabIndex={0}
                      onClick={() => onSelectRow(row)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectRow(row);
                        }
                      }}
                      className="hover:bg-[#e4eef9] dark:hover:bg-[#04395e]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#005fb8] dark:focus-visible:ring-[#4fc1ff] cursor-pointer transition-colors"
                      title={row.validation.notes.join(' | ') || fallbackTitle}
                    >
                      <td className="py-2.5 px-3 font-sans font-medium text-[#0f172a] dark:text-[#ffffff] capitalize">
                        {row.name || row.molecule} ({row.formula})
                      </td>
                      <td className="py-2.5 px-3 text-[#616670] dark:text-[#cccccc]">
                        {row.spin_treatment || row.method}
                      </td>
                      <td className="py-2.5 px-3 text-[#616670] dark:text-[#858585]">{row.basis}</td>
                      <td className="py-2.5 px-3 text-right text-[#0f172a] dark:text-[#ffffff]">
                        {row.energy_hartree.toFixed(6)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#616670] dark:text-[#cccccc]">
                        {row.homo_ev.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#616670] dark:text-[#cccccc]">
                        {row.lumo_ev.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#005fb8] dark:text-[#4fc1ff]">
                        {row.gap_ev.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#616670] dark:text-[#cccccc]">
                        {row.dipole_debye.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#858585]">
                        {row.time_seconds.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3">
                        <ValidationStatusText status={row.validation.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#616670] dark:text-[#858585]">
            <span>
              Summary: {benchmark.summary.total_calculations} runs · {benchmark.summary.passed} pass ·{' '}
              {benchmark.summary.warned} warn · {benchmark.summary.failed} fail
            </span>
            <span className="tabular-nums">
              Total compute time: {benchmark.summary.total_time_seconds.toFixed(3)}s
            </span>
          </div>
        </>
      )}
    </section>
  );
};
