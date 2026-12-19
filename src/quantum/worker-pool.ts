import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSystemSpec, type BasisId, type MethodId } from './constants';
import type { CalculationOutput } from './scf';
import type { BenchmarkResponse, MethodSpec } from './benchmark';
import type { CalculationRequest } from '../types/quantum';
import { runSingleCalculation } from './validator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_SERVER_CACHE_ENTRIES = 256;
const serverCalcCache = new Map<string, CalculationOutput>();
const inflightCalcs = new Map<string, Promise<CalculationOutput>>();
let latestBenchmark: CalculationOutput[] = [];

function cacheCalculation(key: string, value: CalculationOutput): void {
  if (serverCalcCache.has(key)) {
    serverCalcCache.delete(key);
  } else if (serverCalcCache.size >= MAX_SERVER_CACHE_ENTRIES) {
    const oldest = serverCalcCache.keys().next().value;
    if (oldest !== undefined) serverCalcCache.delete(oldest);
  }
  serverCalcCache.set(key, value);
}

function spawnCalcWorker(req: CalculationRequest): Promise<CalculationOutput> {
  const workerPath = path.join(__dirname, 'calc-worker.ts');
  // Bundled serverless runtimes (e.g. Vercel) cannot spawn TS files via `--import tsx`; compute in-process instead.
  if (process.env.VERCEL || !fs.existsSync(workerPath)) {
    return Promise.resolve().then(() => runSingleCalculation(req));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const runInProcessFallback = (triggerErr?: Error) => {
      if (settled) return;
      settled = true;
      try {
        resolve(runSingleCalculation(req));
      } catch (syncErr) {
        reject(syncErr instanceof Error ? syncErr : triggerErr || new Error('Calculation failed'));
      }
    };

    try {
      const worker = new Worker(workerPath, {
        workerData: req,
        execArgv: process.execArgv.length ? process.execArgv : ['--import', 'tsx'],
      });
      worker.on('message', (msg: { ok: boolean; result?: CalculationOutput; error?: string }) => {
        if (settled) return;
        settled = true;
        if (msg.ok && msg.result) {
          resolve(msg.result);
        } else {
          reject(new Error(msg.error || 'Worker calculation failed'));
        }
      });
      worker.on('error', (err) => {
        runInProcessFallback(err instanceof Error ? err : undefined);
      });
      worker.on('exit', (code) => {
        if (!settled && code !== 0) {
          runInProcessFallback(new Error(`Worker exited with code ${code}`));
        }
      });
    } catch (err) {
      runInProcessFallback(err instanceof Error ? err : undefined);
    }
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
  if (cached) {
    serverCalcCache.delete(key);
    serverCalcCache.set(key, cached);
    return cached;
  }

  const existing = inflightCalcs.get(key);
  if (existing) return existing;

  const promise = spawnCalcWorker(req)
    .then((result) => {
      cacheCalculation(key, result);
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

export interface BenchmarkSystemInput {
  molecule?: string;
  name?: string;
  xyz?: string;
  charge?: number;
  spin?: number;
}

export async function benchmarkAsync(
  molecules: Array<string | BenchmarkSystemInput>,
  methods: MethodSpec[]
): Promise<BenchmarkResponse> {
  const results: CalculationOutput[] = [];
  let totalTime = 0;

  for (const mol of molecules) {
    const baseReq = typeof mol === 'string' ? { molecule: mol } : mol;
    for (const m of methods) {
      const res = await calculateAsync({
        ...baseReq,
        method: m.type,
        basis: m.basis,
      });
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
