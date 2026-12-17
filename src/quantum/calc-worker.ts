import { parentPort, workerData } from 'node:worker_threads';
import { runSingleCalculation } from './validator';
import type { CalculationRequest } from '../types/quantum';

if (parentPort) {
  const req = workerData as CalculationRequest;
  try {
    const result = runSingleCalculation(req);
    parentPort.postMessage({ ok: true, result });
  } catch (err) {
    parentPort.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
