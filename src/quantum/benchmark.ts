import type { BasisId, MethodId } from './constants';
import type { CalculationOutput } from './scf';
import { runSingleCalculation } from './validator';

export interface MethodSpec {
  type: MethodId;
  basis: BasisId;
}

export interface BenchmarkResponse {
  results: CalculationOutput[];
  csv_url: string;
  json_url: string;
  summary: {
    total_calculations: number;
    passed: number;
    warned: number;
    failed: number;
    total_time_seconds: number;
  };
}

let latestBenchmarkResults: CalculationOutput[] = [];

export function runBenchmarkSuite(
  molecules: string[],
  methods: MethodSpec[]
): BenchmarkResponse {
  const results: CalculationOutput[] = [];
  let totalTime = 0;

  for (const mol of molecules) {
    for (const m of methods) {
      const res = runSingleCalculation({ molecule: mol, method: m.type, basis: m.basis });
      results.push(res);
      totalTime += res.time_seconds;
    }
  }

  latestBenchmarkResults = results;

  const passed = results.filter((r) => r.validation.status === 'pass').length;
  const warned = results.filter((r) => r.validation.status === 'warn').length;
  const failed = results.filter((r) => r.validation.status === 'fail').length;

  return {
    results,
    csv_url: '/api/results/csv',
    json_url: '/api/results/json',
    summary: {
      total_calculations: results.length,
      passed,
      warned,
      failed,
      total_time_seconds: Number(totalTime.toFixed(3)),
    },
  };
}

export function getLatestBenchmarkResults(): CalculationOutput[] {
  return latestBenchmarkResults;
}

const CSV_FORMULA_RE = /^[=+\-@\t\r]/;
const CSV_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

function escapeBenchmarkCsvCell(val: unknown): string {
  const raw = String(val ?? '');
  const safe = CSV_FORMULA_RE.test(raw) && !CSV_NUMBER_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatBenchmarkCsv(results: CalculationOutput[]): string {
  const headers = [
    'molecule',
    'formula',
    'point_group',
    'method',
    'spin_treatment',
    'basis',
    'charge',
    'spin_2S',
    'n_basis',
    'n_electrons',
    'converged',
    'iterations',
    'energy_hartree',
    'homo_ev',
    'lumo_ev',
    'gap_ev',
    'dipole_debye',
    'time_seconds',
    'validation_status',
    'molden_roundtrip',
  ];
  const rows = results.map((r) =>
    [
      escapeBenchmarkCsvCell(r.molecule),
      escapeBenchmarkCsvCell(r.formula),
      escapeBenchmarkCsvCell(r.point_group),
      escapeBenchmarkCsvCell(r.method),
      escapeBenchmarkCsvCell(r.spin_treatment || r.method),
      escapeBenchmarkCsvCell(r.basis),
      r.charge,
      r.spin,
      r.n_basis,
      r.n_electrons,
      r.converged,
      r.iterations,
      r.energy_hartree.toFixed(6),
      r.homo_ev.toFixed(3),
      r.lumo_ev.toFixed(3),
      r.gap_ev.toFixed(3),
      r.dipole_debye.toFixed(3),
      r.time_seconds.toFixed(3),
      r.validation.status,
      r.validation.checks.molden_roundtrip ?? r.validation.checks.iodata_roundtrip,
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n') + '\n';
}
