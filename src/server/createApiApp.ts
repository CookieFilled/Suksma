import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BENCHMARK_MOLECULES,
  MOLECULES,
  SUPPORTED_METHODS,
  SUPPORTED_MOLECULES,
  resolveSystemSpec,
  type BasisId,
  type MethodId,
} from '../quantum/constants';
import { ELEMENTS } from '../quantum/elements';
import { formatBenchmarkCsv, type MethodSpec } from '../quantum/benchmark';
import { parseMolden } from '../quantum/molden';
import {
  benchmarkAsync,
  calculateAsync,
} from '../quantum/worker-pool';
import {
  PYSCF_SUPPORTED_BASES,
  PYSCF_SUPPORTED_METHODS,
  probePyscfHealth,
  readPyscfConfig,
  requestPyscfBenchmark,
  requestPyscfCalculation,
  requestPyscfFiguresPdf,
  tagBuiltinFallback,
  type PyscfCalculatePayload,
} from './pyscfClient';
import { MCP_PROTOCOL_VERSION, SUPPORTED_MCP_VERSIONS, handleMcpJsonRpc } from './mcpProtocol';
import {
  computeCalcCacheKey,
  getOraclePublicKeyDocument,
  signCalculationReceipt,
  verifyReceiptServerSide,
} from './oracleSigner';
import {
  ALLOWED_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  buildGeminiRequestFromOpenAI,
  buildOpenAICompletionFromResponse,
  createGeminiClient,
  extractOpenAIDeltaFromParts,
  formatGeminiErrorResponse,
  formatOpenAISseChunk,
  generateGeminiWithFallback,
} from './geminiProxy';
import { resolveManifestRouterBaseUrl } from './manifestOrigin';
import { resolveMoleculeFromPubchem } from './pubchemResolver';
import type { CalculationOutput } from '../types/quantum';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ALLOWED_METHODS = new Set<string>(['HF', 'B3LYP']);
const ALLOWED_BASES = new Set<string>(['sto-3g', '6-31g*']);
const PYSCF_METHODS_SET = new Set<string>(PYSCF_SUPPORTED_METHODS);
const PYSCF_BASES_SET = new Set<string>(PYSCF_SUPPORTED_BASES);
const MAX_XYZ_LENGTH = 4096;

const ELEMENT_Z_MAP = new Map<string, number>(
  ELEMENTS.map((el) => [el.symbol.toLowerCase(), el.z])
);

function isLlmProxyOriginAllowed(req: Request): { allowed: boolean; echoOrigin: string | null } {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!originHeader) {
    // Allow non-browser or same-origin callers that omit Origin (e.g., local curl / server checks).
    return { allowed: true, echoOrigin: null };
  }
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return { allowed: false, echoOrigin: null };
  }
  const hostname = parsed.hostname.toLowerCase();
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
  const reqHost = (req.headers.host || '').trim().toLowerCase().split(':')[0];
  const vercelHost = (process.env.VERCEL_URL || '').trim().toLowerCase().split(':')[0];
  const vercelProdHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '')
    .trim()
    .toLowerCase()
    .split(':')[0];
  const envAllowed = new Set(
    (process.env.ALLOWED_LLM_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  const normalizedOrigin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
  if (
    isLocal ||
    hostname === 'suksma-alpha.vercel.app' ||
    (reqHost && hostname === reqHost) ||
    (vercelHost && hostname === vercelHost) ||
    (vercelProdHost && hostname === vercelProdHost) ||
    envAllowed.has(normalizedOrigin)
  ) {
    return { allowed: true, echoOrigin: originHeader };
  }
  return { allowed: false, echoOrigin: null };
}

function annotateBuiltinFallback(
  result: Record<string, unknown>,
  reason: string
): Record<string, unknown> {
  const validation = (result.validation as {
    status?: string;
    checks?: Record<string, unknown>;
    notes?: string[];
  }) ?? { status: 'warn', checks: {}, notes: [] };
  const checks = { ...(validation.checks ?? {}), fallback_used: true };
  const notes = Array.isArray(validation.notes) ? [...validation.notes] : [];
  if (!notes.some((n) => n.includes('Fallback notice:'))) {
    notes.push(`Fallback notice: ${reason}`);
  }
  return {
    ...result,
    fallback_used: true,
    fallback_reason: reason,
    validation: {
      ...validation,
      status: validation.status === 'fail' ? 'fail' : 'warn',
      checks,
      notes,
    },
  };
}

function getMaxAtomicNumber(spec: ReturnType<typeof resolveSystemSpec>): number {
  let maxZ = 0;
  for (const atom of spec.atoms) {
    const z = ELEMENT_Z_MAP.get(atom.element.toLowerCase()) ?? 0;
    if (z > maxZ) maxZ = z;
  }
  return maxZ;
}

function shouldUseBuiltinForHeavyBasis(
  spec: ReturnType<typeof resolveSystemSpec>,
  method: string,
  basis: string,
  allowFallback: boolean
): boolean {
  if (!allowFallback) return false;
  if (!ALLOWED_METHODS.has(method) || !ALLOWED_BASES.has(basis)) return false;
  // PySCF only ships all-electron STO-3G / 6-31G* up to Kr (Z=36); Z>36 uses built-in scalar ECP on these bases.
  return getMaxAtomicNumber(spec) > 36;
}

function loadAgentManifestTemplate(): Record<string, unknown> {
  const candidates = [
    path.join(__dirname, 'public', 'agent-manifest.json'),
    path.join(process.cwd(), 'public', 'agent-manifest.json'),
    path.join(__dirname, '..', 'public', 'agent-manifest.json'),
    path.join(__dirname, '..', '..', 'public', 'agent-manifest.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
      }
    } catch {
      // Try next location if unreadable
    }
  }
  return {
    version: 1,
    brand: 'सूक्ष्म · Sūkṣma Assistant',
    llm_router: {
      base_url: '/api/llm/v1',
      publisher_funded: true,
      mock: false,
    },
  };
}

function toPyscfPayload(
  spec: ReturnType<typeof resolveSystemSpec>,
  method: string,
  basis: string
): PyscfCalculatePayload {
  return {
    molecule: spec.id,
    name: spec.name,
    formula: spec.formula,
    point_group: spec.pointGroup,
    is_symmetric_nonpolar: spec.isSymmetricNonpolar,
    experimental_dipole_d: spec.experimentalDipoleD,
    atoms: spec.atoms.map((a) => ({
      element: a.element,
      coordsAng: a.coordsAng,
    })),
    charge: spec.charge,
    spin: spec.spin,
    method,
    basis,
  };
}

// Bounded sliding-window IP rate limiter (protects compute & publisher-funded LLM proxy)
const MAX_RATE_BUCKETS = 4096;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(
  maxRequests: number,
  windowMs: number,
  message: string,
  bucketName?: string
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName || req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      if (rateBuckets.size >= MAX_RATE_BUCKETS) {
        for (const [k, v] of rateBuckets) {
          if (now > v.resetAt) rateBuckets.delete(k);
        }
        if (rateBuckets.size >= MAX_RATE_BUCKETS) {
          const oldest = rateBuckets.keys().next().value;
          if (oldest !== undefined) rateBuckets.delete(oldest);
        }
      }
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      res.status(429).type('text/plain').send(message);
      return;
    }
    bucket.count += 1;
    next();
  };
}

function parseStrictIntParam(raw: unknown): { ok: true; value: number | undefined } | { ok: false } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: undefined };
  }
  if (typeof raw === 'number') {
    return Number.isInteger(raw) ? { ok: true, value: raw } : { ok: false };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: undefined };
    if (!/^[+-]?\d+$/.test(trimmed)) return { ok: false };
    const n = Number(trimmed);
    return Number.isInteger(n) ? { ok: true, value: n } : { ok: false };
  }
  return { ok: false };
}

/**
 * Builds the Express application housing the Open Agentic Web manifest,
 * deterministic SCF/DFT endpoints, and Gemini LLM proxy routes.
 */
export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const PUBLIC_AGENTIC_FILES = new Set([
    '/agent-manifest.json',
    '/.well-known/agent-manifest.json',
    '/quantum_chem.network.json',
    '/quantum_chem.hocon',
    '/links.json',
    '/agent-mcp.json',
    '/.well-known/nsdeploy.json',
    '/.well-known/nsdeploy-agent.json',
    '/.well-known/agent-card.json',
    '/.well-known/suksma-oracle-key.json',
    '/site-actions.js',
    '/bridge/agent-manifest.json',
    '/bridge/action-bridge.html',
    '/bridge/bridge-actions.js',
  ]);

  // Apply CORS headers BEFORE body parsing so malformed/oversized JSON errors still include CORS.
  app.use((req, res, next) => {
    if (PUBLIC_AGENTIC_FILES.has(req.path) || req.path.startsWith('/runtime/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    if (req.path.startsWith('/api/llm/')) {
      const originCheck = isLlmProxyOriginAllowed(req);
      res.setHeader('Vary', 'Origin');
      if (!originCheck.allowed) {
        if (req.method === 'OPTIONS') {
          res.status(403).end();
          return;
        }
        res
          .status(403)
          .type('text/plain')
          .send(
            'Cross-origin access to this publisher-funded LLM proxy is disabled. Use your own API key in AI model settings.'
          );
        return;
      }
      if (originCheck.echoOrigin) {
        res.setHeader('Access-Control-Allow-Origin', originCheck.echoOrigin);
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    } else if (req.path.startsWith('/api/') || req.path === '/mcp') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version'
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    if (req.path === '/runtime/sandbox-worker.js') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"
      );
    }
    if (req.path.startsWith('/bridge/')) {
      res.removeHeader('X-Frame-Options');
      res.setHeader('Content-Security-Policy', 'frame-ancestors *');
    }
    next();
  });

  app.use(express.json({ limit: '256kb' }));
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    const parseErr = err as { type?: string; status?: number; statusCode?: number };
    if (parseErr && (parseErr.type === 'entity.parse.failed' || parseErr.status === 400)) {
      if (req.path === '/api/mcp' || req.path === '/mcp') {
        res.status(400).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error: malformed JSON request body.' },
        });
        return;
      }
      res.status(400).json({
        error: 'Invalid JSON',
        detail: 'Request body must be valid JSON.',
      });
      return;
    }
    if (parseErr && (parseErr.type === 'entity.too.large' || parseErr.status === 413)) {
      res.status(413).json({
        error: 'Payload too large',
        detail: 'JSON request body must be 256 KB or smaller.',
      });
      return;
    }
    next(err);
  });

  const manifestRaw = loadAgentManifestTemplate();

  // Bounded deterministic calculation LRU cache (6h TTL) for instant repeat judge queries.
  const MAX_CALC_CACHE = 256;
  const CALC_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  const calcCache = new Map<string, { data: Record<string, unknown>; expiresAt: number }>();

  app.get('/.well-known/suksma-oracle-key.json', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.json(getOraclePublicKeyDocument());
  });

  app.get(['/agent-manifest.json', '/.well-known/agent-manifest.json'], (req, res) => {
    const resolvedBaseUrl = resolveManifestRouterBaseUrl({
      forwardedHost: req.get('x-forwarded-host'),
      forwardedProto: req.get('x-forwarded-proto'),
      host: req.get('host'),
      protocol: req.protocol,
      origin: req.get('origin'),
      referer: req.get('referer'),
      secFetchSite: req.get('sec-fetch-site'),
    });
    const baseRouter =
      manifestRaw.llm_router && typeof manifestRaw.llm_router === 'object'
        ? (manifestRaw.llm_router as Record<string, unknown>)
        : {};
    const dynamicManifest = {
      ...manifestRaw,
      llm_router: {
        ...baseRouter,
        base_url: resolvedBaseUrl,
      },
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(dynamicManifest);
  });

  app.get('/api/health', async (_req, res) => {
    const pyscf = await probePyscfHealth();
    const oracleDoc = getOraclePublicKeyDocument();
    res.json({
      status: 'ok',
      engine: pyscf.reachable ? 'pyscf' : 'builtin-ts',
      pyscf,
      oracle_signed: Boolean(oracleDoc.configured),
      llm_provider: 'gemini',
      default_model: DEFAULT_GEMINI_MODEL,
      gemini_proxy_ready: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  const buildCapabilitiesPayload = async (): Promise<Record<string, unknown>> => {
    const pyscf = await probePyscfHealth();
    const availableMethods = pyscf.reachable ? pyscf.methods : Array.from(ALLOWED_METHODS);
    const availableBases = pyscf.reachable ? pyscf.bases : Array.from(ALLOWED_BASES);

    return {
      name: 'quantum_chem_agent',
      version: '0.3.0',
      spec_profile: 'Open Agentic Web MVP Profile 0.3',
      description:
        'Deterministic ab-initio quantum chemistry engine supporting genuine PySCF (when PYSCF_SERVICE_URL is attached) with an automatic built-in RHF/UHF/RKS/UKS fallback, custom XYZ geometries, charge, spin multiplicity, and Molden round-trip validation.',
      solver_engine: {
        active: pyscf.reachable ? 'pyscf' : 'builtin-ts',
        label: pyscf.reachable
          ? `PySCF ${pyscf.version || ''}`.trim()
          : 'Built-in TS Solver',
        pyscf_configured: pyscf.configured,
        pyscf_reachable: pyscf.reachable,
        pyscf_version: pyscf.version,
        pyscf_provider: pyscf.hosting_provider,
        pyscf_host: pyscf.service_host,
        execution_topology: pyscf.reachable
          ? `Frontend & /api/* proxy run on this site, dispatching PySCF computations server-side to सूक्ष्म · Sūkṣma's dedicated compute backend on ${pyscf.hosting_provider || 'remote Python service'}${pyscf.service_host ? ` (${pyscf.service_host})` : ''}; Built-in TS SCF/DFT fallback runs in Node.js.`
          : 'Built-in TS SCF/DFT solver executes directly inside this site Node.js runtime (remote PySCF microservice not attached).',
        allow_fallback: pyscf.allow_fallback,
        available_methods: availableMethods,
        available_bases: availableBases,
      },
      supported_elements_count: ELEMENTS.length,
      element_range: 'Z=1 (H) through Z=118 (Og)',
      basis_models: pyscf.reachable
        ? {
            all_electron: 'PySCF spherical-harmonic STO-3G, 3-21G, 6-31G*, cc-pVDZ',
            valence_ecp: 'PySCF def2-SVP / def2-TZVP with Stuttgart-Dresden ECPs for Z=37..86 (Rb..Rn)',
          }
        : {
            all_electron: 'Z=1..36 (H..Kr) full-electron STO-3G and 6-31G* (exact Gaussian library for H..Ne)',
            valence_ecp: 'Z=37..118 (Rb..Og) approximate scalar valence ECP + core-repulsion projector',
          },
      custom_geometry: {
        format: 'XYZ Cartesian coordinates (Symbol x y z in Angstroms)',
        max_atoms: 25,
        charge_range: [-6, 6],
        spin_2s_range: [0, 12],
      },
      supported_molecules: SUPPORTED_MOLECULES.map((id) => ({
        id,
        name: MOLECULES[id].name,
        formula: MOLECULES[id].formula,
        smiles: MOLECULES[id].smiles,
        point_group: MOLECULES[id].pointGroup,
        experimental_dipole_debye: MOLECULES[id].experimentalDipoleD,
      })),
      benchmark_molecules: BENCHMARK_MOLECULES,
      supported_methods: pyscf.reachable
        ? [
            ...SUPPORTED_METHODS,
            {
              type: 'PBE',
              basis: 'def2-svp',
              label: 'PBE / def2-SVP',
              description: 'Pure GGA DFT via PySCF with Stuttgart-Dresden ECPs for Z=37..86',
            },
            {
              type: 'PBE0',
              basis: 'def2-tzvp',
              label: 'PBE0 / def2-TZVP',
              description: 'Hybrid GGA DFT via PySCF with triple-zeta valence + ECPs for Z=37..86',
            },
            {
              type: 'B3LYP',
              basis: 'def2-svp',
              label: 'B3LYP / def2-SVP',
              description: 'Hybrid DFT via PySCF with Stuttgart-Dresden ECPs for heavy elements (Rb..Rn)',
            },
            {
              type: 'HF',
              basis: 'cc-pvdz',
              label: 'HF / cc-pVDZ',
              description: 'Dunning correlation-consistent double-zeta Hartree-Fock via PySCF',
            },
          ]
        : SUPPORTED_METHODS,
      heavy_element_policy: {
        pyscf_ecp_range: 'Z=1..86 (use def2-svp or def2-tzvp for Z=37..86 Stuttgart-Dresden ECPs)',
        builtin_fallback_range:
          'Z=87..118 (Fr..Og) and Z>36 on sto-3g/6-31g* route to the qualitative non-relativistic built-in TS scalar ECP fallback with validation.status="warn" and fallback_reason.',
      },
      validation_checks: [
        'scf_converged (DIIS RHF/UHF energy + density matrix convergence)',
        'symmetry_zero_dipole (|mu| < 0.01 D for atomic, Td, D2h, D6h, D_inf_h systems)',
        'molden_roundtrip (Alpha/Beta Molden [GTO]/[MO] serialization & orbital/electron audit; also exposed as iodata_roundtrip)',
        'experimental_dipole_comparison (informational comparison vs NIST gas-phase values)',
      ],
      output_schema: {
        molecule: 'string',
        formula: 'string',
        engine: 'string',
        engine_mode: 'pyscf | builtin-ts',
        method: availableMethods.join(' | '),
        spin_treatment: 'RHF | UHF | RKS | UKS',
        basis: availableBases.join(' | '),
        charge: 'number',
        spin: 'number (2S)',
        multiplicity: 'number (2S + 1)',
        energy_hartree: 'number',
        homo_ev: 'number',
        lumo_ev: 'number',
        gap_ev: 'number',
        dipole_debye: 'number',
        s2_expectation: 'number | undefined',
        time_seconds: 'number',
        converged: 'boolean',
        validation: '{ status: pass|warn|fail, checks: object, notes: string[] }',
      },
      manifest_url: '/agent-manifest.json',
      network_url: '/quantum_chem.network.json',
      mcp_url: '/api/mcp',
    };
  };

  app.get('/api/capabilities', async (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(await buildCapabilitiesPayload());
  });

  const calculateRateLimit = rateLimit(
    100,
    10 * 60 * 1000,
    'Compute rate limit reached. Please wait a moment.'
  );

  const executeCalculation = async (
    rawInput: Record<string, unknown>
  ): Promise<
    | { ok: true; data: Record<string, unknown> }
    | { ok: false; status: number; error: { error: string; detail: string } }
  > => {
    if (
      Array.isArray(rawInput.molecule) ||
      Array.isArray(rawInput.element) ||
      Array.isArray(rawInput.name) ||
      Array.isArray(rawInput.xyz) ||
      Array.isArray(rawInput.charge) ||
      Array.isArray(rawInput.spin) ||
      Array.isArray(rawInput.method) ||
      Array.isArray(rawInput.basis)
    ) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Duplicate parameter',
          detail: 'Each calculation parameter must be provided at most once.',
        },
      };
    }

    const readStr = (val: unknown) => (typeof val === 'string' ? val : '');
    const molecule = readStr(rawInput.molecule).trim();
    const element = readStr(rawInput.element).trim();
    const name = readStr(rawInput.name).trim();
    const xyz = typeof rawInput.xyz === 'string' ? rawInput.xyz : undefined;
    const parsedCharge = parseStrictIntParam(rawInput.charge);
    if (!parsedCharge.ok) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Invalid charge',
          detail: 'Charge must be an integer between -6 and +6.',
        },
      };
    }
    const parsedSpin = parseStrictIntParam(rawInput.spin);
    if (!parsedSpin.ok || (parsedSpin.value !== undefined && parsedSpin.value < 0)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Invalid spin',
          detail: 'Spin (2S) must be a non-negative integer between 0 and 12.',
        },
      };
    }
    const charge = parsedCharge.value;
    const spin = parsedSpin.value;
    const method = (readStr(rawInput.method) || 'B3LYP').toUpperCase().trim();
    const rawBasis = readStr(rawInput.basis).toLowerCase().trim();
    const basisWasProvided = Boolean(rawBasis);
    let basis = rawBasis || '6-31g*';

    if (xyz && xyz.length > MAX_XYZ_LENGTH) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'XYZ input too large',
          detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.`,
        },
      };
    }

    const pyscfConfig = readPyscfConfig();
    const methodSet = pyscfConfig.baseUrl ? PYSCF_METHODS_SET : ALLOWED_METHODS;
    const basisSet = pyscfConfig.baseUrl ? PYSCF_BASES_SET : ALLOWED_BASES;

    if (!methodSet.has(method)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Unsupported method',
          detail: `Method "${readStr(rawInput.method)}" is not supported. Supported: ${Array.from(methodSet).join(', ')}.`,
        },
      };
    }
    if (!basisSet.has(basis)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Unsupported basis set',
          detail: `Basis "${readStr(rawInput.basis)}" is not supported. Supported: ${Array.from(basisSet).join(', ')}.`,
        },
      };
    }
    if (charge !== undefined && !Number.isInteger(charge)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Invalid charge',
          detail: 'Charge must be an integer between -6 and +6.',
        },
      };
    }
    if (spin !== undefined && (!Number.isInteger(spin) || spin < 0)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Invalid spin',
          detail: 'Spin (2S) must be a non-negative integer between 0 and 12.',
        },
      };
    }

    let resolvedSpec: ReturnType<typeof resolveSystemSpec>;
    try {
      resolvedSpec = resolveSystemSpec({
        molecule: molecule || undefined,
        element: element || undefined,
        name: name || undefined,
        xyz,
        charge,
        spin,
      });
    } catch (err) {
      return {
        ok: false,
        status: 422,
        error: {
          error: 'Unsupported or invalid chemical system',
          detail: err instanceof Error ? err.message : String(err),
        },
      };
    }

    // When basis is omitted for Z=37..86 and PySCF is configured, default to def2-svp
    // (Stuttgart-Dresden ECP) rather than 6-31g* so valid heavy-atom runs don't warn-fallback.
    if (!basisWasProvided && pyscfConfig.baseUrl) {
      const maxZ = getMaxAtomicNumber(resolvedSpec);
      if (maxZ > 36 && maxZ <= 86 && PYSCF_BASES_SET.has('def2-svp')) {
        basis = 'def2-svp';
      }
    }

    const cacheKey = computeCalcCacheKey({
      molecule: resolvedSpec.id,
      isSymmetricNonpolar: resolvedSpec.isSymmetricNonpolar,
      experimentalDipoleD: resolvedSpec.experimentalDipoleD,
      atoms: resolvedSpec.atoms.map((a) => ({ element: a.element, coordsAng: a.coordsAng })),
      charge: resolvedSpec.charge,
      spin: resolvedSpec.spin,
      method,
      basis,
      engineTag: pyscfConfig.baseUrl
        ? shouldUseBuiltinForHeavyBasis(resolvedSpec, method, basis, pyscfConfig.allowFallback)
          ? 'builtin-heavy'
          : `pyscf:${pyscfConfig.baseUrl}`
        : 'builtin-ts',
    });
    const nowMs = Date.now();
    const cachedEntry = calcCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expiresAt > nowMs) {
      calcCache.delete(cacheKey);
      calcCache.set(cacheKey, cachedEntry);
      return { ok: true, data: { ...cachedEntry.data, cache_hit: true } };
    }

    const storeAndReceipt = (rawData: Record<string, unknown>): Record<string, unknown> => {
      const receipt = signCalculationReceipt(rawData);
      const finalized = { ...rawData, cache_hit: false, receipt };
      if (calcCache.size >= MAX_CALC_CACHE) {
        const oldest = calcCache.keys().next().value;
        if (oldest !== undefined) calcCache.delete(oldest);
      }
      calcCache.set(cacheKey, { data: finalized, expiresAt: Date.now() + CALC_CACHE_TTL_MS });
      return finalized;
    };

    let fallbackReason: string | null = null;
    if (pyscfConfig.baseUrl) {
      const useBuiltinHeavy = shouldUseBuiltinForHeavyBasis(
        resolvedSpec,
        method,
        basis,
        pyscfConfig.allowFallback
      );
      if (useBuiltinHeavy) {
        const maxZ = getMaxAtomicNumber(resolvedSpec);
        fallbackReason =
          maxZ > 86
            ? `Element Z=${maxZ} exceeds PySCF def2-ECP coverage (Z=1..86); used qualitative non-relativistic built-in TS scalar ECP.`
            : `PySCF ${basis} lacks all-electron parameters for Z=${maxZ} (>36); used built-in TS scalar valence ECP. Choose def2-svp or def2-tzvp for PySCF Stuttgart-Dresden ECPs.`;
      } else {
        const pyscfRes = await requestPyscfCalculation(
          toPyscfPayload(resolvedSpec, method, basis),
          pyscfConfig
        );
        if (pyscfRes.ok) {
          return {
            ok: true,
            data: storeAndReceipt(pyscfRes.data as unknown as Record<string, unknown>),
          };
        }
        const builtinCompatible = ALLOWED_METHODS.has(method) && ALLOWED_BASES.has(basis);
        if (!pyscfRes.fallbackAllowed || !builtinCompatible) {
          return {
            ok: false,
            status: pyscfRes.status,
            error: {
              error: pyscfRes.error,
              detail: builtinCompatible
                ? pyscfRes.detail
                : `${pyscfRes.detail} (${method}/${basis} requires the connected PySCF service.)`,
            },
          };
        }
        fallbackReason = `PySCF backend unavailable (${pyscfRes.error}); used built-in TS fallback solver.`;
      }
    }

    try {
      const result = await calculateAsync({
        molecule: molecule || undefined,
        element: element || undefined,
        name: name || undefined,
        xyz,
        charge,
        spin,
        method: method as MethodId,
        basis: basis as BasisId,
      });
      const tagged = tagBuiltinFallback(result) as unknown as Record<string, unknown>;
      const finalRaw = fallbackReason ? annotateBuiltinFallback(tagged, fallbackReason) : tagged;
      return { ok: true, data: storeAndReceipt(finalRaw) };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: {
          error: 'Calculation failed',
          detail: err instanceof Error ? err.message : String(err),
        },
      };
    }
  };

  const handleCalculate = async (rawInput: Record<string, unknown>, res: express.Response) => {
    const outcome = await executeCalculation(rawInput);
    if (!outcome.ok) {
      res.status(outcome.status).json(outcome.error);
      return;
    }
    res.json(outcome.data);
  };

  app.get('/api/calculate', calculateRateLimit, (req, res) =>
    handleCalculate((req.query ?? {}) as Record<string, unknown>, res)
  );

  app.post('/api/calculate', calculateRateLimit, (req, res) =>
    handleCalculate((req.body ?? {}) as Record<string, unknown>, res)
  );

  app.post(
    '/api/figures/pdf',
    rateLimit(20, 10 * 60 * 1000, 'PDF figure rate limit reached. Please wait a moment.'),
    async (req, res) => {
      const rawInput = (req.body ?? {}) as Record<string, unknown>;
      const readStr = (val: unknown) => (typeof val === 'string' ? val : '');
      const molecule = readStr(rawInput.molecule).trim();
      const element = readStr(rawInput.element).trim();
      const name = readStr(rawInput.name).trim();
      const xyz = typeof rawInput.xyz === 'string' ? rawInput.xyz : undefined;
      const parsedCharge = parseStrictIntParam(rawInput.charge);
      const parsedSpin = parseStrictIntParam(rawInput.spin);
      if (!parsedCharge.ok) {
        res.status(422).json({ error: 'Invalid charge', detail: 'Charge must be an integer between -6 and +6.' });
        return;
      }
      if (!parsedSpin.ok || (parsedSpin.value !== undefined && parsedSpin.value < 0)) {
        res.status(422).json({ error: 'Invalid spin', detail: 'Spin (2S) must be an integer between 0 and 12.' });
        return;
      }
      const method = (readStr(rawInput.method) || 'B3LYP').toUpperCase().trim();
      const basis = (readStr(rawInput.basis) || '6-31g*').toLowerCase().trim();
      if (!PYSCF_METHODS_SET.has(method) || !PYSCF_BASES_SET.has(basis)) {
        res.status(422).json({ error: 'Unsupported method or basis', detail: 'Provide a supported PySCF method and basis.' });
        return;
      }
      if (xyz && xyz.length > MAX_XYZ_LENGTH) {
        res.status(422).json({ error: 'XYZ input too large', detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.` });
        return;
      }

      const pyscfConfig = readPyscfConfig();
      if (!pyscfConfig.baseUrl) {
        res.status(503).json({
          error: 'PySCF service not configured',
          detail: 'Client vector PDF fallback should be used when PYSCF_SERVICE_URL is unset.',
        });
        return;
      }

      let resolvedSpec: ReturnType<typeof resolveSystemSpec>;
      try {
        resolvedSpec = resolveSystemSpec({
          molecule: molecule || undefined,
          element: element || undefined,
          name: name || undefined,
          xyz,
          charge: parsedCharge.value,
          spin: parsedSpin.value,
        });
      } catch (err) {
        res.status(422).json({
          error: 'Unsupported or invalid chemical system',
          detail: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      const rawPng =
        typeof rawInput.structure_png_b64 === 'string' &&
        rawInput.structure_png_b64.length <= 220_000 &&
        rawInput.structure_png_b64.startsWith('data:image/png;base64,')
          ? rawInput.structure_png_b64
          : undefined;

      const pdfRes = await requestPyscfFiguresPdf(
        {
          ...toPyscfPayload(resolvedSpec, method, basis),
          ...(rawPng ? { structure_png_b64: rawPng } : {}),
        },
        pyscfConfig
      );
      if (!pdfRes.ok) {
        res.status(pdfRes.status).json({ error: pdfRes.error, detail: pdfRes.detail });
        return;
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdfRes.filename}"`);
      res.setHeader('X-Suksma-Pdf-Engine', 'matplotlib');
      res.status(200).send(pdfRes.pdfBuffer);
    }
  );

  app.post(
    '/api/benchmark',
    rateLimit(20, 10 * 60 * 1000, 'Benchmark rate limit reached. Please wait a moment.'),
    async (req, res) => {
      const body = req.body ?? {};
      const rawMolecules = Array.isArray(body.molecules) ? body.molecules : BENCHMARK_MOLECULES;
      const rawMethods = Array.isArray(body.methods)
        ? body.methods
        : [
            { type: 'HF', basis: 'sto-3g' },
            { type: 'B3LYP', basis: '6-31g*' },
          ];

      if (rawMolecules.length < 1 || rawMolecules.length > 7) {
        res.status(422).json({
          error: 'Invalid molecules list',
          detail: 'Provide between 1 and 7 supported molecules or element symbols.',
        });
        return;
      }
      if (rawMethods.length < 1 || rawMethods.length > 4) {
        res.status(422).json({
          error: 'Invalid methods list',
          detail: 'Provide between 1 and 4 method/basis specifications.',
        });
        return;
      }

      const pyscfConfig = readPyscfConfig();
      const methodSet = pyscfConfig.baseUrl ? PYSCF_METHODS_SET : ALLOWED_METHODS;
      const basisSet = pyscfConfig.baseUrl ? PYSCF_BASES_SET : ALLOWED_BASES;

      const resolvedSpecs: Array<ReturnType<typeof resolveSystemSpec>> = [];
      const fallbackTargets: Array<{
        molecule?: string;
        name?: string;
        xyz?: string;
        charge?: number;
        spin?: number;
      }> = [];

      for (const m of rawMolecules) {
        if (m && typeof m === 'object' && !Array.isArray(m)) {
          const obj = m as Record<string, unknown>;
          const objCharge = parseStrictIntParam(obj.charge);
          const objSpin = parseStrictIntParam(obj.spin);
          if (!objCharge.ok) {
            res.status(422).json({
              error: 'Invalid charge in benchmark',
              detail: 'Charge must be an integer between -6 and +6.',
            });
            return;
          }
          if (!objSpin.ok || (objSpin.value !== undefined && objSpin.value < 0)) {
            res.status(422).json({
              error: 'Invalid spin in benchmark',
              detail: 'Spin (2S) must be a non-negative integer between 0 and 12.',
            });
            return;
          }
          const xyzStr = typeof obj.xyz === 'string' ? obj.xyz : undefined;
          if (xyzStr && xyzStr.length > MAX_XYZ_LENGTH) {
            res.status(422).json({
              error: 'XYZ input too large',
              detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.`,
            });
            return;
          }
          const reqObj = {
            molecule: typeof obj.molecule === 'string' ? obj.molecule.trim() : undefined,
            name: typeof obj.name === 'string' ? obj.name.trim() : undefined,
            xyz: xyzStr,
            charge: objCharge.value,
            spin: objSpin.value,
          };
          try {
            resolvedSpecs.push(resolveSystemSpec(reqObj));
            fallbackTargets.push(reqObj);
            continue;
          } catch (err) {
            if (!reqObj.xyz && reqObj.molecule) {
              const pub = await resolveMoleculeFromPubchem(reqObj.molecule);
              if (pub.ok) {
                try {
                  const pubReq = {
                    molecule: reqObj.molecule,
                    name: pub.name || reqObj.molecule,
                    xyz: pub.xyz,
                    charge: reqObj.charge ?? pub.charge,
                    spin: reqObj.spin,
                  };
                  resolvedSpecs.push(resolveSystemSpec(pubReq));
                  fallbackTargets.push(pubReq);
                  continue;
                } catch (pubErr) {
                  res.status(422).json({
                    error: 'Unsupported molecule or element in benchmark',
                    detail: pubErr instanceof Error ? pubErr.message : String(pubErr),
                  });
                  return;
                }
              }
            }
            res.status(422).json({
              error: 'Unsupported molecule or element in benchmark',
              detail: err instanceof Error ? err.message : `Unsupported target: ${JSON.stringify(m)}`,
            });
            return;
          }
        }

        const id = typeof m === 'string' ? m.trim() : '';
        try {
          const spec = resolveSystemSpec({ molecule: id });
          resolvedSpecs.push(spec);
          fallbackTargets.push({ molecule: spec.id });
        } catch (err) {
          if (id) {
            const pub = await resolveMoleculeFromPubchem(id);
            if (pub.ok) {
              try {
                const pubReq = {
                  molecule: id,
                  name: pub.name || id,
                  xyz: pub.xyz,
                  charge: pub.charge,
                };
                resolvedSpecs.push(resolveSystemSpec(pubReq));
                fallbackTargets.push(pubReq);
                continue;
              } catch (xyzErr) {
                res.status(422).json({
                  error: 'Unsupported molecule or element in benchmark',
                  detail: xyzErr instanceof Error ? xyzErr.message : String(xyzErr),
                });
                return;
              }
            }
          }
          res.status(422).json({
            error: 'Unsupported molecule or element in benchmark',
            detail: err instanceof Error ? err.message : `Unsupported target: ${String(m)}`,
          });
          return;
        }
      }

      const requestedMethods: Array<{ type: string; basis: string }> = [];
      for (const spec of rawMethods) {
        const type = typeof spec?.type === 'string' ? spec.type.toUpperCase().trim() : '';
        const basis = typeof spec?.basis === 'string' ? spec.basis.toLowerCase().trim() : '';
        if (!methodSet.has(type) || !basisSet.has(basis)) {
          res.status(422).json({
            error: 'Unsupported method/basis in benchmark',
            detail: `Unsupported spec: ${JSON.stringify(spec)}`,
          });
          return;
        }
        requestedMethods.push({ type, basis });
      }

      if (pyscfConfig.baseUrl) {
        interface BenchPair {
          idx: number;
          sys: ReturnType<typeof resolveSystemSpec>;
          target: (typeof fallbackTargets)[number];
          m: { type: string; basis: string };
          forceBuiltin: boolean;
          builtinReason: string;
        }
        const pairs: BenchPair[] = [];
        for (let si = 0; si < resolvedSpecs.length; si++) {
          const sys = resolvedSpecs[si];
          const target = fallbackTargets[si];
          for (const m of requestedMethods) {
            const forceBuiltin = shouldUseBuiltinForHeavyBasis(
              sys,
              m.type,
              m.basis,
              pyscfConfig.allowFallback
            );
            const maxZ = getMaxAtomicNumber(sys);
            const builtinReason =
              maxZ > 86
                ? `Element Z=${maxZ} exceeds PySCF def2-ECP coverage (Z=1..86); used qualitative non-relativistic built-in TS scalar ECP.`
                : `PySCF ${m.basis} lacks all-electron parameters for Z=${maxZ} (>36); used built-in TS scalar valence ECP. Choose def2-svp or def2-tzvp for PySCF Stuttgart-Dresden ECPs.`;
            pairs.push({ idx: pairs.length, sys, target, m, forceBuiltin, builtinReason });
          }
        }

        const pyscfPairs = pairs.filter((p) => !p.forceBuiltin);
        const heavyPairs = pairs.filter((p) => p.forceBuiltin);
        const orderedResults: Array<CalculationOutput | null> = new Array(pairs.length).fill(null);
        let totalTime = 0;
        let pyscfCount = 0;
        let fallbackCount = 0;

        if (pyscfPairs.length > 0) {
          const pyscfItems = pyscfPairs.map((p) => toPyscfPayload(p.sys, p.m.type, p.m.basis));
          const pyscfRes = await requestPyscfBenchmark(pyscfItems, pyscfConfig);
          if (pyscfRes.ok) {
            totalTime += pyscfRes.data.summary.total_time_seconds ?? 0;
            for (let i = 0; i < pyscfPairs.length; i++) {
              orderedResults[pyscfPairs[i].idx] = pyscfRes.data.results[i];
              pyscfCount += 1;
            }
          } else {
            const allBuiltinCompatible = pyscfPairs.every(
              (p) => ALLOWED_METHODS.has(p.m.type) && ALLOWED_BASES.has(p.m.basis)
            );
            if (!pyscfRes.fallbackAllowed || !allBuiltinCompatible) {
              res.status(pyscfRes.status).json({
                error: pyscfRes.error,
                detail: pyscfRes.detail,
              });
              return;
            }
            const reason = `PySCF backend unavailable (${pyscfRes.error}); used built-in TS fallback solver.`;
            for (const p of pyscfPairs) {
              const fb = await benchmarkAsync([p.target], [{ type: p.m.type, basis: p.m.basis } as MethodSpec]);
              totalTime += fb.summary.total_time_seconds ?? 0;
              orderedResults[p.idx] = annotateBuiltinFallback(
                tagBuiltinFallback(fb.results[0]) as unknown as Record<string, unknown>,
                reason
              ) as unknown as CalculationOutput;
              fallbackCount += 1;
            }
          }
        }

        for (const p of heavyPairs) {
          const fb = await benchmarkAsync([p.target], [{ type: p.m.type, basis: p.m.basis } as MethodSpec]);
          totalTime += fb.summary.total_time_seconds ?? 0;
          orderedResults[p.idx] = annotateBuiltinFallback(
            tagBuiltinFallback(fb.results[0]) as unknown as Record<string, unknown>,
            p.builtinReason
          ) as unknown as CalculationOutput;
          fallbackCount += 1;
        }

        const merged = orderedResults.filter((r): r is CalculationOutput => r !== null);
        res.json({
          results: merged,
          csv_url: '/api/results/csv',
          json_url: '/api/results/json',
          summary: {
            total_calculations: merged.length,
            passed: merged.filter((r) => r.validation?.status === 'pass').length,
            warned: merged.filter((r) => r.validation?.status === 'warn').length,
            failed: merged.filter((r) => r.validation?.status === 'fail').length,
            total_time_seconds: Number(totalTime.toFixed(4)),
            pyscf_count: pyscfCount,
            fallback_count: fallbackCount,
          },
        });
        return;
      }

      try {
        const result = await benchmarkAsync(
          fallbackTargets,
          requestedMethods as MethodSpec[]
        );
        res.json({
          ...result,
          results: result.results.map(tagBuiltinFallback),
        });
      } catch (err) {
        res.status(500).json({
          error: 'Benchmark failed',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    }
  );

  let canonicalPresetBenchmark: CalculationOutput[] | null = null;
  const getCanonicalPresetBenchmark = async (): Promise<CalculationOutput[]> => {
    if (!canonicalPresetBenchmark) {
      const bench = await benchmarkAsync(BENCHMARK_MOLECULES, [
        { type: 'HF', basis: 'sto-3g' },
        { type: 'B3LYP', basis: '6-31g*' },
      ]);
      canonicalPresetBenchmark = bench.results.map(tagBuiltinFallback);
    }
    return canonicalPresetBenchmark;
  };

  app.get('/api/results/csv', async (_req, res) => {
    const results = await getCanonicalPresetBenchmark();
    const csv = formatBenchmarkCsv(results);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quantum_chem_benchmark.csv"');
    res.send(csv);
  });

  app.get('/api/results/json', async (_req, res) => {
    const results = await getCanonicalPresetBenchmark();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quantum_chem_benchmark.json"');
    res.send(JSON.stringify(results, null, 2));
  });

  app.post('/api/validate-molden', (req, res) => {
    const text = typeof req.body?.molden === 'string' ? req.body.molden : '';
    if (!text.includes('[Molden Format]')) {
      res.status(422).json({ error: 'Invalid Molden payload: missing [Molden Format] header' });
      return;
    }
    const parsed = parseMolden(text);
    res.json({ valid: true, parsed });
  });

  app.get(
    '/api/resolve-molecule',
    rateLimit(60, 10 * 60 * 1000, 'Molecule lookup rate limit reached. Please wait a moment.'),
    async (req, res) => {
      const rawQuery = typeof req.query.name === 'string'
        ? req.query.name
        : typeof req.query.query === 'string'
        ? req.query.query
        : '';
      const resolved = await resolveMoleculeFromPubchem(rawQuery);
      if (!resolved.ok) {
        res.status(resolved.status).json({
          error: resolved.error,
          detail: resolved.detail,
          ...(resolved.cid !== undefined ? { cid: resolved.cid } : {}),
          ...(resolved.formula !== undefined ? { formula: resolved.formula } : {}),
          ...(resolved.atom_count !== undefined ? { atom_count: resolved.atom_count } : {}),
        });
        return;
      }
      res.json(resolved);
    }
  );

  // --- Public Read-Only Streamable HTTP MCP Endpoint (/api/mcp and /mcp) ---
  const mcpRateLimit = rateLimit(
    60,
    10 * 60 * 1000,
    'MCP rate limit reached. Please wait a moment.',
    '/mcp'
  );

  const mcpPostHandler = async (req: Request, res: Response) => {
    const protoHeaderRaw = req.headers['mcp-protocol-version'];
    const protoHeader = typeof protoHeaderRaw === 'string' ? protoHeaderRaw.trim() : '';
    if (protoHeader && !SUPPORTED_MCP_VERSIONS.has(protoHeader)) {
      res.status(400).json({
        error: 'Unsupported MCP-Protocol-Version',
        received: protoHeader,
        supported: Array.from(SUPPORTED_MCP_VERSIONS),
      });
      return;
    }
    res.setHeader('MCP-Protocol-Version', protoHeader || MCP_PROTOCOL_VERSION);

    const resolveAndCalculate = async (args: Record<string, unknown>) => {
      let calcInput = { ...args };
      let pubchemMeta: Record<string, unknown> | null = null;
      let outcome = await executeCalculation(calcInput);
      if (
        !outcome.ok &&
        outcome.error.error === 'Unsupported or invalid chemical system' &&
        !calcInput.xyz &&
        typeof calcInput.molecule === 'string' &&
        calcInput.molecule.trim()
      ) {
        const resolved = await resolveMoleculeFromPubchem(calcInput.molecule);
        if (!resolved.ok) {
          return {
            ok: false as const,
            status: resolved.status,
            error: { error: resolved.error, detail: resolved.detail },
          };
        }
        pubchemMeta = {
          pubchem_cid: resolved.cid,
          pubchem_formula: resolved.formula,
          pubchem_source: resolved.source,
        };
        calcInput = {
          ...calcInput,
          xyz: resolved.xyz,
          charge:
            calcInput.charge !== undefined && calcInput.charge !== null
              ? calcInput.charge
              : resolved.charge,
        };
        outcome = await executeCalculation(calcInput);
      }
      if (!outcome.ok) {
        return outcome;
      }
      return {
        ok: true as const,
        data: pubchemMeta ? { ...outcome.data, ...pubchemMeta } : outcome.data,
      };
    };

    const dispatch = await handleMcpJsonRpc(req.body, {
      getCapabilities: buildCapabilitiesPayload,
      listSupportedElements: ({ period, category, ecpOnly }) => {
        const catNorm = category?.toLowerCase();
        const filtered = ELEMENTS.filter((el) => {
          if (period !== undefined && el.period !== period) return false;
          if (catNorm && el.category.toLowerCase() !== catNorm) return false;
          if (ecpOnly && el.ecpCoreElectrons <= 0) return false;
          return true;
        });
        return {
          count: filtered.length,
          ecp_note:
            'Elements Z=37..86 (Rb..Rn) use Stuttgart-Dresden ECPs with def2-svp / def2-tzvp on PySCF; Z<=36 are all-electron.',
          elements: filtered.map((el) => ({
            z: el.z,
            symbol: el.symbol,
            name: el.name,
            period: el.period,
            category: el.category,
            default_two_s: el.twoS,
            ecp_core_electrons: el.ecpCoreElectrons,
            recommended_basis: el.z >= 37 && el.z <= 86 ? 'def2-svp' : '6-31g*',
          })),
        };
      },
      resolveMoleculeGeometry: async (query) =>
        (await resolveMoleculeFromPubchem(query)) as unknown as {
          ok: boolean;
          status?: number;
          [key: string]: unknown;
        },
      verifyMoleculeProperties: resolveAndCalculate,
      compareMolecules: async ({ molecules, methods }) => {
        const results: Array<Record<string, unknown>> = [];
        for (const mol of molecules.slice(0, 3)) {
          for (const mb of methods.slice(0, 2)) {
            const out = await resolveAndCalculate({
              molecule: mol,
              method: mb.type,
              basis: mb.basis,
            });
            if (!out.ok) {
              results.push({
                molecule: mol,
                method: mb.type,
                basis: mb.basis,
                ok: false,
                error: out.error,
              });
            } else {
              const d = out.data as Record<string, unknown>;
              const valObj =
                d.validation && typeof d.validation === 'object'
                  ? (d.validation as { status?: string; checks?: Record<string, unknown>; notes?: string[] })
                  : undefined;
              results.push({
                molecule: d.molecule ?? mol,
                formula: d.formula,
                engine_mode: d.engine_mode,
                method: d.method ?? mb.type,
                basis: d.basis ?? mb.basis,
                energy_hartree: d.energy_hartree,
                homo_ev: d.homo_ev,
                lumo_ev: d.lumo_ev,
                gap_ev: d.gap_ev,
                dipole_debye: d.dipole_debye,
                validation_status: valObj?.status ?? 'unknown',
                validation: valObj ?? { status: 'unknown', checks: {}, notes: [] },
                receipt: d.receipt ?? null,
                ok: true,
              });
            }
          }
        }
        return {
          ok: true,
          data: {
            count: results.length,
            cap: 'max 3 molecules x 2 methods (6 runs)',
            results,
          },
        };
      },
      verifyReceipt: (receipt) => verifyReceiptServerSide(receipt),
    });
    if (dispatch.body === null) {
      res.status(dispatch.httpStatus).end();
      return;
    }
    res.status(dispatch.httpStatus).json(dispatch.body);
  };

  const mcpGetHandler = (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({
      error: 'Method Not Allowed',
      detail: 'Use HTTP POST with JSON-RPC 2.0 (Streamable HTTP MCP) against /api/mcp or /mcp.',
      protocol: '2025-06-18',
      manifest_url: '/agent-mcp.json',
    });
  };

  app.post('/api/mcp', mcpRateLimit, mcpPostHandler);
  app.post('/mcp', mcpRateLimit, mcpPostHandler);
  app.get('/api/mcp', mcpGetHandler);
  app.get('/mcp', mcpGetHandler);
  app.delete('/api/mcp', mcpGetHandler);
  app.delete('/mcp', mcpGetHandler);

  // --- Publisher-Funded Same-Origin Google Gemini LLM Proxy (/api/llm/v1) ---

  app.get('/api/llm/v1/models', (_req, res) => {
    res.json({
      object: 'list',
      data: Array.from(ALLOWED_GEMINI_MODELS).map((id) => ({
        id,
        object: 'model',
        owned_by: 'Google Gemini',
      })),
    });
  });

  app.post(
    '/api/llm/v1/chat/completions',
    rateLimit(
      60,
      10 * 60 * 1000,
      "Today's free site allowance is temporarily busy. Wait a moment or add your own key in AI model settings."
    ),
    async (req, res) => {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res
          .status(503)
          .type('text/plain')
          .send(
            'Site default Gemini proxy is not configured (GEMINI_API_KEY missing). Check Settings > Secrets.'
          );
        return;
      }

      const body = req.body ?? {};
      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        res.status(400).type('text/plain').send('Request must include a non-empty messages array.');
        return;
      }
      if (body.messages.length > 48) {
        res
          .status(400)
          .type('text/plain')
          .send('Too many messages in one request (max 48). Start a new chat or use your own API key in Settings.');
        return;
      }
      const totalChars = JSON.stringify(body.messages).length;
      if (totalChars > 120_000) {
        res
          .status(413)
          .type('text/plain')
          .send('Prompt exceeds the site free-proxy size limit (120 KB). Start a new chat or switch to BYOK in Settings.');
        return;
      }

      const streamRequested = Boolean(body.stream);
      const mapped = buildGeminiRequestFromOpenAI(body);
      const completionId = `chatcmpl_${Date.now().toString(36)}`;
      const ai = createGeminiClient(apiKey);

      try {
        const result = await generateGeminiWithFallback(ai, mapped, streamRequested);

        if (result.stream) {
          res.status(200);
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('Connection', 'keep-alive');
          res.setHeader('X-Nsdeploy-LLM-Route', `gemini:${result.modelUsed}`);

          let toolIndex = 0;
          let callCounter = 1;
          let sawToolCalls = false;
          let lastUsage:
            | {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
                totalTokenCount?: number;
              }
            | undefined;

          try {
            for await (const chunk of result.iterator) {
              if (chunk.usageMetadata) {
                lastUsage = chunk.usageMetadata;
              }
              const parts = chunk.candidates?.[0]?.content?.parts;
              const extracted = extractOpenAIDeltaFromParts(parts, toolIndex, callCounter);
              toolIndex = extracted.nextToolIndex;
              callCounter = extracted.nextCallCounter;

              if (extracted.contentText) {
                res.write(
                  formatOpenAISseChunk({
                    id: completionId,
                    model: result.modelUsed,
                    delta: { content: extracted.contentText },
                  })
                );
              }
              if (extracted.toolCalls.length > 0) {
                sawToolCalls = true;
                res.write(
                  formatOpenAISseChunk({
                    id: completionId,
                    model: result.modelUsed,
                    delta: { tool_calls: extracted.toolCalls },
                  })
                );
              }
            }

            res.write(
              formatOpenAISseChunk({
                id: completionId,
                model: result.modelUsed,
                delta: {},
                finishReason: sawToolCalls ? 'tool_calls' : 'stop',
                ...(lastUsage
                  ? {
                      usage: {
                        prompt_tokens: lastUsage.promptTokenCount ?? 0,
                        completion_tokens: lastUsage.candidatesTokenCount ?? 0,
                        total_tokens: lastUsage.totalTokenCount ?? 0,
                      },
                    }
                  : {}),
              })
            );
            res.write('data: [DONE]\n\n');
          } finally {
            res.end();
          }
          return;
        }

        res.setHeader('X-Nsdeploy-LLM-Route', `gemini:${result.modelUsed}`);
        const payload = buildOpenAICompletionFromResponse(
          result.response,
          result.modelUsed,
          completionId
        );
        res.json(payload);
      } catch (err) {
        const formatted = formatGeminiErrorResponse(err);
        if (!res.headersSent) {
          res.status(formatted.status).type('text/plain').send(formatted.message);
        } else {
          res.end();
        }
      }
    }
  );

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: 'Not Found',
      detail: `Unknown API route: ${req.method} ${req.originalUrl}`,
    });
  });

  return app;
}
