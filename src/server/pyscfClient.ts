import type { BenchmarkResponse, CalculationOutput } from '../types/quantum';

export interface PyscfAtomPayload {
  element: string;
  coordsAng: [number, number, number];
}

export interface PyscfCalculatePayload {
  molecule: string;
  name?: string;
  formula?: string;
  point_group?: string;
  is_symmetric_nonpolar?: boolean;
  experimental_dipole_d?: number | null;
  atoms: PyscfAtomPayload[];
  charge: number;
  spin: number;
  method: string;
  basis: string;
}

export interface PyscfHealthStatus {
  configured: boolean;
  reachable: boolean;
  version: string | null;
  iodata_version?: string | null;
  matplotlib_version?: string | null;
  service_host: string | null;
  hosting_provider: string | null;
  methods: string[];
  bases: string[];
  ecp_bases: string[];
  allow_fallback: boolean;
}

export interface PyscfClientConfig {
  baseUrl: string | null;
  token: string;
  timeoutMs: number;
  allowFallback: boolean;
}

export type PyscfCallResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      error: string;
      detail: string;
      fallbackAllowed: boolean;
    };

type FetchLike = typeof fetch;

const DEFAULT_TIMEOUT_MS = 90_000;
const MIN_TIMEOUT_MS = 2_000;
const MAX_TIMEOUT_MS = 300_000;
const HEALTH_CACHE_TTL_MS = 15_000;

export const PYSCF_SUPPORTED_METHODS = ['HF', 'B3LYP', 'PBE', 'PBE0'] as const;
export const PYSCF_SUPPORTED_BASES = [
  'sto-3g',
  '3-21g',
  '6-31g*',
  'def2-svp',
  'def2-tzvp',
  'cc-pvdz',
] as const;

/**
 * Normalizes the operator-configured PYSCF_SERVICE_URL env var.
 * Allows only http/https origins, removes embedded credentials, query/hash, and trailing slashes.
 */
export function normalizePyscfUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (!parsed.hostname) return null;
  // Strip any accidental credentials, query string, or fragment
  parsed.username = '';
  parsed.password = '';
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString().replace(/\/+$/, '');
}

export function readPyscfConfig(env: NodeJS.ProcessEnv = process.env): PyscfClientConfig {
  const baseUrl = normalizePyscfUrl(env.PYSCF_SERVICE_URL);
  const token = (env.PYSCF_SERVICE_TOKEN || '').trim();
  const parsedTimeout = Number(env.PYSCF_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout)
    ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(parsedTimeout)))
    : DEFAULT_TIMEOUT_MS;
  const allowFallbackRaw = (env.PYSCF_ALLOW_FALLBACK ?? 'true').trim().toLowerCase();
  const allowFallback = allowFallbackRaw !== 'false' && allowFallbackRaw !== '0' && allowFallbackRaw !== 'no';

  return { baseUrl, token, timeoutMs, allowFallback };
}

function buildHeaders(token: string, hasJsonBody: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseErrorDetail(resp: globalThis.Response): Promise<string> {
  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const json = (await resp.json()) as { detail?: unknown; error?: unknown };
      if (typeof json.detail === 'string' && json.detail.trim()) return json.detail.trim();
      if (typeof json.error === 'string' && json.error.trim()) return json.error.trim();
    } catch {
      /* ignore malformed upstream JSON */
    }
  }
  try {
    const text = (await resp.text()).trim();
    if (text) return text.slice(0, 300);
  } catch {
    /* ignore body read errors */
  }
  return `PySCF service returned HTTP ${resp.status}.`;
}

export async function requestPyscfCalculation(
  payload: PyscfCalculatePayload,
  config: PyscfClientConfig = readPyscfConfig(),
  fetchImpl: FetchLike = fetch
): Promise<PyscfCallResult<CalculationOutput>> {
  if (!config.baseUrl) {
    return {
      ok: false,
      status: 503,
      error: 'PySCF service not configured',
      detail: 'PYSCF_SERVICE_URL is not set.',
      fallbackAllowed: config.allowFallback,
    };
  }

  try {
    const resp = await fetchImpl(`${config.baseUrl}/calculate`, {
      method: 'POST',
      headers: buildHeaders(config.token, true),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(config.timeoutMs),
    });

    if (resp.ok) {
      const data = (await resp.json()) as CalculationOutput;
      return {
        ok: true,
        data: {
          ...data,
          engine: data.engine || 'PySCF',
          engine_mode: 'pyscf',
        },
      };
    }

    const detail = await parseErrorDetail(resp);
    // Preserve explicit 4xx validation responses (e.g. HTTP 422 unsupported basis/element) instead of silently faking.
    const isClientError = resp.status >= 400 && resp.status < 500 && resp.status !== 408 && resp.status !== 429;
    return {
      ok: false,
      status: resp.status === 401 || resp.status === 403 ? 502 : resp.status,
      error: isClientError ? 'PySCF rejected calculation parameters' : 'PySCF calculation error',
      detail:
        resp.status === 401 || resp.status === 403
          ? 'Authentication with the PySCF service failed. Check PYSCF_SERVICE_TOKEN.'
          : detail,
      fallbackAllowed: !isClientError && config.allowFallback,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: 'PySCF service unreachable',
      detail: err instanceof Error ? err.message : 'Unable to reach PySCF service.',
      fallbackAllowed: config.allowFallback,
    };
  }
}

export interface PyscfFiguresPdfPayload extends PyscfCalculatePayload {
  structure_png_b64?: string;
}

export type PyscfPdfResult =
  | { ok: true; pdfBuffer: Buffer; filename: string }
  | { ok: false; status: number; error: string; detail: string };

export async function requestPyscfFiguresPdf(
  payload: PyscfFiguresPdfPayload,
  config: PyscfClientConfig = readPyscfConfig(),
  fetchImpl: FetchLike = fetch
): Promise<PyscfPdfResult> {
  if (!config.baseUrl) {
    return {
      ok: false,
      status: 503,
      error: 'PySCF service not configured',
      detail: 'PYSCF_SERVICE_URL is not set.',
    };
  }

  try {
    const resp = await fetchImpl(`${config.baseUrl}/figures/pdf`, {
      method: 'POST',
      headers: buildHeaders(config.token, true),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(Math.min(config.timeoutMs, 35_000)),
    });

    if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      const arrBuf = await resp.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      const isPdf =
        contentType.includes('application/pdf') &&
        buf.length >= 5 &&
        buf.subarray(0, 5).toString('ascii') === '%PDF-';
      if (!isPdf) {
        return {
          ok: false,
          status: 502,
          error: 'Invalid PDF response',
          detail: 'PySCF service did not return a valid PDF binary.',
        };
      }
      const disp = resp.headers.get('content-disposition') || '';
      const match = disp.match(/filename="([a-zA-Z0-9._-]+)"/);
      const safeName =
        match?.[1] ||
        `${payload.molecule.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'molecule'}_figures.pdf`;
      return { ok: true, pdfBuffer: buf, filename: safeName };
    }

    const detail = await parseErrorDetail(resp);
    return {
      ok: false,
      status: resp.status === 401 || resp.status === 403 ? 502 : resp.status,
      error: resp.status === 503 ? 'Matplotlib unavailable' : 'PySCF figures PDF error',
      detail,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: 'PySCF service unreachable',
      detail: err instanceof Error ? err.message : 'Unable to reach PySCF service.',
    };
  }
}

export async function requestPyscfBenchmark(
  items: PyscfCalculatePayload[],
  config: PyscfClientConfig = readPyscfConfig(),
  fetchImpl: FetchLike = fetch
): Promise<PyscfCallResult<BenchmarkResponse>> {
  if (!config.baseUrl) {
    return {
      ok: false,
      status: 503,
      error: 'PySCF service not configured',
      detail: 'PYSCF_SERVICE_URL is not set.',
      fallbackAllowed: config.allowFallback,
    };
  }

  try {
    const batchTimeout = Math.min(MAX_TIMEOUT_MS, config.timeoutMs * 2);
    const resp = await fetchImpl(`${config.baseUrl}/benchmark`, {
      method: 'POST',
      headers: buildHeaders(config.token, true),
      body: JSON.stringify({ items }),
      signal: AbortSignal.timeout(batchTimeout),
    });

    if (resp.ok) {
      const data = (await resp.json()) as BenchmarkResponse;
      return {
        ok: true,
        data: {
          ...data,
          results: data.results.map((r) => ({
            ...r,
            engine: r.engine || 'PySCF',
            engine_mode: 'pyscf',
          })),
        },
      };
    }

    const detail = await parseErrorDetail(resp);
    const isClientError = resp.status >= 400 && resp.status < 500 && resp.status !== 408 && resp.status !== 429;
    return {
      ok: false,
      status: resp.status === 401 || resp.status === 403 ? 502 : resp.status,
      error: isClientError ? 'PySCF rejected benchmark parameters' : 'PySCF benchmark error',
      detail:
        resp.status === 401 || resp.status === 403
          ? 'Authentication with the PySCF service failed. Check PYSCF_SERVICE_TOKEN.'
          : detail,
      fallbackAllowed: !isClientError && config.allowFallback,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: 'PySCF service unreachable',
      detail: err instanceof Error ? err.message : 'Unable to reach PySCF service.',
      fallbackAllowed: config.allowFallback,
    };
  }
}

let cachedHealth: { url: string | null; checkedAt: number; value: PyscfHealthStatus } | null = null;

function describePyscfHost(baseUrl: string | null): {
  service_host: string | null;
  hosting_provider: string | null;
} {
  if (!baseUrl) return { service_host: null, hosting_provider: null };
  try {
    const u = new URL(baseUrl);
    const host = u.host || null;
    const hostname = u.hostname.toLowerCase();
    let provider = 'Remote PySCF Service';
    if (hostname.endsWith('.hf.space') || hostname === 'huggingface.co') {
      provider = 'Hugging Face Spaces';
    } else if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
      provider = 'Localhost Python Runtime';
    }
    return { service_host: host, hosting_provider: provider };
  } catch {
    return { service_host: null, hosting_provider: null };
  }
}

export async function probePyscfHealth(
  config: PyscfClientConfig = readPyscfConfig(),
  fetchImpl: FetchLike = fetch,
  bypassCache = false
): Promise<PyscfHealthStatus> {
  const now = Date.now();
  if (!bypassCache && cachedHealth && cachedHealth.url === config.baseUrl && now - cachedHealth.checkedAt < HEALTH_CACHE_TTL_MS) {
    return cachedHealth.value;
  }

  const hostInfo = describePyscfHost(config.baseUrl);

  if (!config.baseUrl) {
    const unconfigured: PyscfHealthStatus = {
      configured: false,
      reachable: false,
      version: null,
      service_host: null,
      hosting_provider: null,
      methods: [],
      bases: [],
      ecp_bases: [],
      allow_fallback: config.allowFallback,
    };
    cachedHealth = { url: null, checkedAt: now, value: unconfigured };
    return unconfigured;
  }

  try {
    const resp = await fetchImpl(`${config.baseUrl}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      version?: unknown;
      iodata_version?: unknown;
      matplotlib_version?: unknown;
      methods?: unknown;
      bases?: unknown;
      ecp_bases?: unknown;
    };
    const healthy: PyscfHealthStatus = {
      configured: true,
      reachable: true,
      version: typeof data.version === 'string' ? data.version : null,
      iodata_version: typeof data.iodata_version === 'string' ? data.iodata_version : null,
      matplotlib_version: typeof data.matplotlib_version === 'string' ? data.matplotlib_version : null,
      service_host: hostInfo.service_host,
      hosting_provider: hostInfo.hosting_provider,
      methods: Array.isArray(data.methods) ? data.methods.filter((v): v is string => typeof v === 'string') : [...PYSCF_SUPPORTED_METHODS],
      bases: Array.isArray(data.bases) ? data.bases.filter((v): v is string => typeof v === 'string') : [...PYSCF_SUPPORTED_BASES],
      ecp_bases: Array.isArray(data.ecp_bases) ? data.ecp_bases.filter((v): v is string => typeof v === 'string') : ['def2-svp', 'def2-tzvp'],
      allow_fallback: config.allowFallback,
    };
    cachedHealth = { url: config.baseUrl, checkedAt: now, value: healthy };
    return healthy;
  } catch {
    const down: PyscfHealthStatus = {
      configured: true,
      reachable: false,
      version: null,
      service_host: hostInfo.service_host,
      hosting_provider: hostInfo.hosting_provider,
      methods: [],
      bases: [],
      ecp_bases: [],
      allow_fallback: config.allowFallback,
    };
    cachedHealth = { url: config.baseUrl, checkedAt: now, value: down };
    return down;
  }
}

export function tagBuiltinFallback(result: CalculationOutput): CalculationOutput {
  return {
    ...result,
    engine: result.engine || 'Built-in TS Solver',
    engine_mode: 'builtin-ts',
  };
}
