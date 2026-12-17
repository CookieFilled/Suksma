import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSystemSpec, type BasisId, type MethodId } from './constants';
import type { CalculationOutput } from './scf';
import type { BenchmarkResponse, MethodSpec } from './benchmark';
import type { CalculationRequest } from '../types/quantum';
import { runSingleCalculation } from './validator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverCalcCache = new Map<string, CalculationOutput>();
const inflightCalcs = new Map<string, Promise<CalculationOutput>>();
let latestBenchmark: CalculationOutput[] = [];

function spawnCalcWorker(req: CalculationRequest): Promise<CalculationOutput> {
  return new Promise((resolve, reject) => {
    const workerPath = path.join(__dirname, 'calc-worker.ts');
    const worker = new Worker(workerPath, {
      workerData: req,
      execArgv: process.execArgv.length ? process.execArgv : ['--import', 'tsx'],
    });
    worker.on('message', (msg: { ok: boolean; result?: CalculationOutput; error?: string }) => {
      if (msg.ok && msg.result) {
        resolve(msg.result);
      } else {
        reject(new Error(msg.error || 'Worker calculation failed'));
      }
    });
    worker.on('error', (err) => {
      try {
        resolve(runSingleCalculation(req));
      } catch (syncErr) {
        reject(syncErr instanceof Error ? syncErr : err);
      }
    });
  });
}

export async function calculateAsync(
  reqOrMol: CalculationRequest | string,
  methodArg?: MethodId,
  basisArg?: BasisId
): Promise<CalculationOutput> {
  const req: CalculationRequest =
    typeof reqOrMol === 'string'
      ? { molecule: reqOrMol, method: methodArg || 'B3LYP', basis: basisArg || '6-31g*' }
      : reqOrMol;

  // Validate synchronously before queueing/spawning worker so invalid requests fail closed fast
  const spec = resolveSystemSpec(req);
  const key = `${spec.cacheKey}:${req.method}:${req.basis}`;

  const cached = serverCalcCache.get(key);
  if (cached) return cached;

  const existing = inflightCalcs.get(key);
  if (existing) return existing;

  const promise = spawnCalcWorker(req)
    .then((result) => {
      serverCalcCache.set(key, result);
      inflightCalcs.delete(key);
      return result;
    })
    .catch((err) => {
      inflightCalcs.delete(key);
      throw err;
    });

  inflightCalcs.set(key, promise);
  return promise;
}

export async function benchmarkAsync(
  molecules: string[],
  methods: MethodSpec[]
): Promise<BenchmarkResponse> {
  const results: CalculationOutput[] = [];
  let totalTime = 0;

  for (const mol of molecules) {
    for (const m of methods) {
      const res = await calculateAsync({ molecule: mol, method: m.type, basis: m.basis });
      results.push(res);
      totalTime += res.time_seconds;
    }
  }

  latestBenchmark = results;

  return {
    results,
    csv_url: '/api/results/csv',
    json_url: '/api/results/json',
    summary: {
      total_calculations: results.length,
      passed: results.filter((r) => r.validation.status === 'pass').length,
      warned: results.filter((r) => r.validation.status === 'warn').length,
      failed: results.filter((r) => r.validation.status === 'fail').length,
      total_time_seconds: Number(totalTime.toFixed(3)),
    },
  };
}

export function getCachedBenchmarkResults(): CalculationOutput[] {
  return latestBenchmark;
}
