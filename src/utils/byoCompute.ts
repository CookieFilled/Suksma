import type { BenchmarkResponse, CalculationOutput, CalculationRequest, SolverBasisId, SolverMethodId } from '../types/quantum';

export const BYO_COMPUTE_KEY = 'suksma-byo-compute-v1';
export const BYO_COMPUTE_EVENT = 'suksma:byo-compute-change';

const BYO_PRESET_IDS = new Set([
  'water',
  'methane',
  'ethylene',
  'formaldehyde',
  'benzene',
  'ammonia',
  'co2',
]);

export interface ByoComputeConfig {
  enabled: boolean;
  url: string;
  token: string;
  version?: string;
  methods?: string[];
  bases?: string[];
  authEnforced?: boolean;
}

export interface ByoHealthResult {
  ok: boolean;
  url?: string;
  version?: string;
  methods?: string[];
  bases?: string[];
  authEnforced?: boolean;
  latencyMs?: number;
  error?: string;
}

export class ByoComputeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ByoComputeError';
    this.status = status;
  }
}

export function extractByoErrorDetail(body: Record<string, unknown> | null, status: number): string {
  if (typeof body?.detail === 'string' && body.detail.trim()) {
    return body.detail.trim();
  }
  if (Array.isArray(body?.detail) && body.detail.length > 0) {
    const parts = body.detail
      .slice(0, 3)
      .map((item) => {
        if (!item || typeof item !== 'object') return String(item);
        const rec = item as { loc?: unknown; msg?: unknown };
        const loc = Array.isArray(rec.loc) ? rec.loc.filter((x) => x !== 'body').join('.') : '';
        const msg = typeof rec.msg === 'string' ? rec.msg : JSON.stringify(rec);
        return loc ? `${loc}: ${msg}` : msg;
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join('; ');
  }
  if (typeof body?.error === 'string' && body.error.trim()) {
    return body.error.trim();
  }
  return `BYO PySCF HTTP ${status}`;
}

/**
 * Validates and normalizes a user-supplied browser-direct PySCF endpoint URL.
 * Strictly allows HTTPS anywhere or HTTP on loopback (localhost / 127.0.0.1) only,
 * and rejects embedded credentials, query strings, or hash fragments.
 */
export function normalizeByoComputeUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a PySCF server URL (e.g. http://127.0.0.1:8000 or https://...).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include http:// or https://.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Do not embed credentials in the URL. Use the Bearer Token field.' };
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, error: 'Compute URL cannot include query strings or hash fragments.' };
  }
  const isLoopback = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol === 'http:' && !isLoopback) {
    return { ok: false, error: 'Plain HTTP is allowed only for localhost / 127.0.0.1. Use HTTPS for remote servers.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only HTTPS (or HTTP loopback) URLs are allowed.' };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return { ok: true, url: `${parsed.origin}${cleanPath}` };
}

export function loadByoCompute(): ByoComputeConfig | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(BYO_COMPUTE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ByoComputeConfig>;
    if (!parsed || typeof parsed.url !== 'string') return null;
    const norm = normalizeByoComputeUrl(parsed.url);
    if (!norm.ok) return null;
    return {
      enabled: Boolean(parsed.enabled),
      url: norm.url,
      token: typeof parsed.token === 'string' ? parsed.token : '',
      version: typeof parsed.version === 'string' ? parsed.version : undefined,
      methods: Array.isArray(parsed.methods) ? parsed.methods.map(String) : undefined,
      bases: Array.isArray(parsed.bases) ? parsed.bases.map(String) : undefined,
      authEnforced: typeof parsed.authEnforced === 'boolean' ? parsed.authEnforced : undefined,
    };
  } catch {
    return null;
  }
}

export function saveByoCompute(cfg: ByoComputeConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(BYO_COMPUTE_KEY, JSON.stringify(cfg));
    window.dispatchEvent(new CustomEvent(BYO_COMPUTE_EVENT, { detail: cfg }));
  } catch {
    // ignore storage quota errors
  }
}

export function clearByoCompute(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(BYO_COMPUTE_KEY);
    window.dispatchEvent(new CustomEvent(BYO_COMPUTE_EVENT, { detail: null }));
  } catch {
    // ignore
  }
}

function buildHeaders(token?: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  const t = String(token || '').trim();
  if (t) headers.Authorization = `Bearer ${t}`;
  return headers;
}

export async function testByoComputeHealth(rawUrl: string, token?: string): Promise<ByoHealthResult> {
  const norm = normalizeByoComputeUrl(rawUrl);
  if (!norm.ok) return { ok: false, error: norm.error };

  const t0 = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${norm.url}/health`, {
      method: 'GET',
      headers: buildHeaders(token, false),
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - t0);
    if (!resp.ok) {
      return { ok: false, error: `Health endpoint returned HTTP ${resp.status}.` };
    }
    const body = (await resp.json()) as Record<string, unknown>;
    const authEnforced = body.auth_enforced === true;
    if (authEnforced && !String(token || '').trim()) {
      return {
        ok: false,
        authEnforced: true,
        error: 'This PySCF server requires a Bearer token (PYSCF_SERVICE_TOKEN).',
      };
    }
    const version =
      typeof body.pyscf_version === 'string'
        ? body.pyscf_version
        : typeof body.version === 'string'
          ? body.version
          : undefined;
    const methods = Array.isArray(body.methods) ? body.methods.map(String) : undefined;
    const bases = Array.isArray(body.bases) ? body.bases.map(String) : undefined;
    return { ok: true, url: norm.url, version, methods, bases, authEnforced, latencyMs };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: aborted
        ? 'Connection timed out after 8 s.'
        : 'Could not reach endpoint from browser (check server status and CORS).',
    };
  } finally {
    clearTimeout(timer);
  }
}

function tagByoOutput(out: CalculationOutput): CalculationOutput {
  const baseEngine = typeof out.engine === 'string' && out.engine ? out.engine : 'PySCF';
  return {
    ...out,
    engine_mode: 'pyscf',
    engine: baseEngine.includes('(BYO)') ? baseEngine : `${baseEngine} (BYO)`,
    fallback_used: false,
  };
}

export async function requestByoComputeCalculation(
  cfg: ByoComputeConfig,
  payload: CalculationRequest,
  signal?: AbortSignal
): Promise<CalculationOutput> {
  const norm = normalizeByoComputeUrl(cfg.url);
  if (!norm.ok) throw new ByoComputeError(norm.error, 400);

  const resp = await fetch(`${norm.url}/calculate`, {
    method: 'POST',
    headers: buildHeaders(cfg.token, true),
    body: JSON.stringify(payload),
    signal,
  });

  const text = await resp.text();
  let body: Record<string, unknown> | null = null;
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    body = null;
  }

  if (!resp.ok || !body) {
    throw new ByoComputeError(extractByoErrorDetail(body, resp.status), resp.status);
  }

  return tagByoOutput(body as unknown as CalculationOutput);
}

export async function requestByoComputeBenchmark(
  cfg: ByoComputeConfig,
  molecules: string[],
  methods: Array<{ type: SolverMethodId; basis: SolverBasisId }>,
  signal?: AbortSignal
): Promise<BenchmarkResponse> {
  const norm = normalizeByoComputeUrl(cfg.url);
  if (!norm.ok) throw new ByoComputeError(norm.error, 400);

  const items: CalculationRequest[] = [];
  for (const rawName of molecules) {
    const clean = String(rawName || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    let xyz: string | undefined;
    let charge = 0;
    let displayName: string | undefined;

    if (!BYO_PRESET_IDS.has(lower) && !/^[A-Za-z]{1,2}$/.test(clean)) {
      const resolveResp = await fetch(`/api/resolve-molecule?name=${encodeURIComponent(clean)}`, { signal });
      const resolved = (await resolveResp.json().catch(() => null)) as {
        xyz?: string;
        charge?: number;
        name?: string;
        detail?: string;
        error?: string;
      } | null;
      if (!resolveResp.ok || !resolved?.xyz) {
        throw new ByoComputeError(
          resolved?.detail || resolved?.error || `Could not resolve '${clean}' via PubChem.`,
          resolveResp.status
        );
      }
      xyz = resolved.xyz;
      charge = typeof resolved.charge === 'number' ? resolved.charge : 0;
      displayName = resolved.name || clean;
    }

    for (const pair of methods) {
      items.push({
        molecule: clean,
        ...(displayName ? { name: displayName } : {}),
        ...(xyz ? { xyz } : {}),
        charge,
        method: pair.type,
        basis: pair.basis,
      });
    }
  }

  const resp = await fetch(`${norm.url}/benchmark`, {
    method: 'POST',
    headers: buildHeaders(cfg.token, true),
    body: JSON.stringify({ items }),
    signal,
  });

  const text = await resp.text();
  let body: Record<string, unknown> | null = null;
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    body = null;
  }

  if (!resp.ok || !body || !Array.isArray(body.results)) {
    throw new ByoComputeError(extractByoErrorDetail(body, resp.status), resp.status);
  }

  return {
    ...(body as unknown as BenchmarkResponse),
    results: (body.results as CalculationOutput[]).map(tagByoOutput),
  };
}
