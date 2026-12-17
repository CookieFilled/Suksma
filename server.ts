import 'dotenv/config';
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
} from './src/quantum/constants';
import { ELEMENTS } from './src/quantum/elements';
import { formatBenchmarkCsv, type MethodSpec } from './src/quantum/benchmark';
import { parseMolden } from './src/quantum/molden';
import {
  benchmarkAsync,
  calculateAsync,
  getCachedBenchmarkResults,
} from './src/quantum/worker-pool';
import {
  PYSCF_SUPPORTED_BASES,
  PYSCF_SUPPORTED_METHODS,
  probePyscfHealth,
  readPyscfConfig,
  requestPyscfBenchmark,
  requestPyscfCalculation,
  tagBuiltinFallback,
  type PyscfCalculatePayload,
} from './src/server/pyscfClient';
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
} from './src/server/geminiProxy';
import { resolveManifestRouterBaseUrl } from './src/server/manifestOrigin';
import type { CalculationOutput } from './src/types/quantum';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const ALLOWED_METHODS = new Set<string>(['HF', 'B3LYP']);
const ALLOWED_BASES = new Set<string>(['sto-3g', '6-31g*']);
const PYSCF_METHODS_SET = new Set<string>(PYSCF_SUPPORTED_METHODS);
const PYSCF_BASES_SET = new Set<string>(PYSCF_SUPPORTED_BASES);
const MAX_XYZ_LENGTH = 4096;
let lastPyscfBenchmarkResults: CalculationOutput[] = [];

const ELEMENT_Z_MAP = new Map<string, number>(
  ELEMENTS.map((el) => [el.symbol.toLowerCase(), el.z])
);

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


// Simple sliding-window IP rate limiter (protects compute & publisher-funded LLM proxy)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number, message: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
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

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Open Agentic Web MVP Profile 0.3 static artifact headers (CORS, Bridge framing & Worker CSP)
  const PUBLIC_AGENTIC_FILES = new Set([
    '/agent-manifest.json',
    '/quantum_chem.network.json',
    '/quantum_chem.hocon',
    '/links.json',
    '/agent-mcp.json',
    '/.well-known/nsdeploy.json',
    '/.well-known/nsdeploy-agent.json',
    '/.well-known/agent-card.json',
    '/site-actions.js',
    '/bridge/agent-manifest.json',
    '/bridge/action-bridge.html',
    '/bridge/bridge-actions.js',
  ]);

  app.use((req, res, next) => {
    if (PUBLIC_AGENTIC_FILES.has(req.path)) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    if (req.path.startsWith('/api/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

  // Dynamic origin-aware agent-manifest.json so publisher-funded base_url matches live host
  const manifestRaw = loadAgentManifestTemplate();
  app.get('/agent-manifest.json', (req, res) => {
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

  // --- Deterministic Quantum Chemistry API ---

  app.get('/api/health', async (_req, res) => {
    const pyscf = await probePyscfHealth();
    res.json({
      status: 'ok',
      engine: pyscf.reachable ? 'pyscf' : 'builtin-ts',
      pyscf,
      llm_provider: 'gemini',
      default_model: DEFAULT_GEMINI_MODEL,
      gemini_proxy_ready: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/capabilities', async (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const pyscf = await probePyscfHealth();
    const availableMethods = pyscf.reachable ? pyscf.methods : Array.from(ALLOWED_METHODS);
    const availableBases = pyscf.reachable ? pyscf.bases : Array.from(ALLOWED_BASES);

    res.json({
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
        max_atoms: 20,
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
      supported_methods: SUPPORTED_METHODS,
      validation_checks: [
        'scf_converged (DIIS RHF/UHF energy + density matrix convergence)',
        'symmetry_zero_dipole (|mu| < 0.01 D for atomic, Td, D2h, D6h, D_inf_h systems)',
        'iodata_roundtrip (Alpha/Beta Molden serialization & independent orbital/electron audit)',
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
    });
  });

  app.post(
    '/api/calculate',
    rateLimit(100, 10 * 60 * 1000, 'Compute rate limit reached. Please wait a moment.'),
    async (req, res) => {
      const body = req.body ?? {};
      const molecule = typeof body.molecule === 'string' ? body.molecule.trim() : '';
      const element = typeof body.element === 'string' ? body.element.trim() : '';
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const xyz = typeof body.xyz === 'string' ? body.xyz : undefined;
      const charge =
        body.charge !== undefined && body.charge !== null && body.charge !== ''
          ? Number(body.charge)
          : undefined;
      const spin =
        body.spin !== undefined && body.spin !== null && body.spin !== ''
          ? Number(body.spin)
          : undefined;
      const method = typeof body.method === 'string' ? body.method.toUpperCase().trim() : 'B3LYP';
      const basis = typeof body.basis === 'string' ? body.basis.toLowerCase().trim() : '6-31g*';

      if (xyz && xyz.length > MAX_XYZ_LENGTH) {
        res.status(422).json({
          error: 'XYZ input too large',
          detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.`,
        });
        return;
      }

      const pyscfConfig = readPyscfConfig();
      const methodSet = pyscfConfig.baseUrl ? PYSCF_METHODS_SET : ALLOWED_METHODS;
      const basisSet = pyscfConfig.baseUrl ? PYSCF_BASES_SET : ALLOWED_BASES;

      if (!methodSet.has(method)) {
        res.status(422).json({
          error: 'Unsupported method',
          detail: `Method "${String(body.method ?? '')}" is not supported. Supported: ${Array.from(methodSet).join(', ')}.`,
        });
        return;
      }
      if (!basisSet.has(basis)) {
        res.status(422).json({
          error: 'Unsupported basis set',
          detail: `Basis "${String(body.basis ?? '')}" is not supported. Supported: ${Array.from(basisSet).join(', ')}.`,
        });
        return;
      }
      if (charge !== undefined && !Number.isInteger(charge)) {
        res.status(422).json({
          error: 'Invalid charge',
          detail: 'Charge must be an integer between -6 and +6.',
        });
        return;
      }
      if (spin !== undefined && (!Number.isInteger(spin) || spin < 0)) {
        res.status(422).json({
          error: 'Invalid spin',
          detail: 'Spin (2S) must be a non-negative integer between 0 and 12.',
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
          charge,
          spin,
        });
      } catch (err) {
        res.status(422).json({
          error: 'Unsupported or invalid chemical system',
          detail: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      if (pyscfConfig.baseUrl) {
        const useBuiltinHeavy = shouldUseBuiltinForHeavyBasis(
          resolvedSpec,
          method,
          basis,
          pyscfConfig.allowFallback
        );
        if (!useBuiltinHeavy) {
          const pyscfRes = await requestPyscfCalculation(
            toPyscfPayload(resolvedSpec, method, basis),
            pyscfConfig
          );
          if (pyscfRes.ok) {
            res.json(pyscfRes.data);
            return;
          }
          const builtinCompatible = ALLOWED_METHODS.has(method) && ALLOWED_BASES.has(basis);
          if (!pyscfRes.fallbackAllowed || !builtinCompatible) {
            res.status(pyscfRes.status).json({
              error: pyscfRes.error,
              detail: builtinCompatible
                ? pyscfRes.detail
                : `${pyscfRes.detail} (${method}/${basis} requires the connected PySCF service.)`,
            });
            return;
          }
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
        res.json(tagBuiltinFallback(result));
      } catch (err) {
        res.status(500).json({
          error: 'Calculation failed',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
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
      for (const m of rawMolecules) {
        const id = typeof m === 'string' ? m.trim() : '';
        try {
          resolvedSpecs.push(resolveSystemSpec({ molecule: id }));
        } catch (err) {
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
        const hasHeavyForBuiltinBasis = resolvedSpecs.some((sys) =>
          requestedMethods.some((m) =>
            shouldUseBuiltinForHeavyBasis(sys, m.type, m.basis, pyscfConfig.allowFallback)
          )
        );
        if (!hasHeavyForBuiltinBasis) {
          const items: PyscfCalculatePayload[] = [];
          for (const sys of resolvedSpecs) {
            for (const m of requestedMethods) {
              items.push(toPyscfPayload(sys, m.type, m.basis));
            }
          }
          const pyscfRes = await requestPyscfBenchmark(items, pyscfConfig);
          if (pyscfRes.ok) {
            lastPyscfBenchmarkResults = pyscfRes.data.results;
            res.json(pyscfRes.data);
            return;
          }
          const allBuiltinCompatible = requestedMethods.every(
            (m) => ALLOWED_METHODS.has(m.type) && ALLOWED_BASES.has(m.basis)
          );
          if (!pyscfRes.fallbackAllowed || !allBuiltinCompatible) {
            res.status(pyscfRes.status).json({
              error: pyscfRes.error,
              detail: pyscfRes.detail,
            });
            return;
          }
        }
      }

      try {
        const result = await benchmarkAsync(
          resolvedSpecs.map((s) => s.id),
          requestedMethods as MethodSpec[]
        );
        lastPyscfBenchmarkResults = [];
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

  app.get('/api/results/csv', async (_req, res) => {
    let results =
      lastPyscfBenchmarkResults.length > 0
        ? lastPyscfBenchmarkResults
        : getCachedBenchmarkResults().map(tagBuiltinFallback);
    if (!results.length) {
      const bench = await benchmarkAsync(BENCHMARK_MOLECULES, [
        { type: 'HF', basis: 'sto-3g' },
        { type: 'B3LYP', basis: '6-31g*' },
      ]);
      results = bench.results.map(tagBuiltinFallback);
    }
    const csv = formatBenchmarkCsv(results);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quantum_chem_benchmark.csv"');
    res.send(csv);
  });

  app.get('/api/results/json', async (_req, res) => {
    let results =
      lastPyscfBenchmarkResults.length > 0
        ? lastPyscfBenchmarkResults
        : getCachedBenchmarkResults().map(tagBuiltinFallback);
    if (!results.length) {
      const bench = await benchmarkAsync(BENCHMARK_MOLECULES, [
        { type: 'HF', basis: 'sto-3g' },
        { type: 'B3LYP', basis: '6-31g*' },
      ]);
      results = bench.results.map(tagBuiltinFallback);
    }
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

  // --- Publisher-Funded Same-Origin Google Gemini LLM Proxy (/api/llm/v1) ---
  // Visitors chat without BYOK; server calls @google/genai with GEMINI_API_KEY and streams OpenAI-compatible SSE.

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

  return app;
}

export async function startServer() {
  const app = createApiApp();

  // --- Vite Dev Middleware or Static Production Dist ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    const pyscfCfg = readPyscfConfig();
    console.log(
      `सूक्ष्म · Sūkṣma listening on http://localhost:${PORT} (solver: ${pyscfCfg.baseUrl ? 'pyscf-upstream' : 'builtin-ts'}, llm: gemini)`
    );
    if (!pyscfCfg.baseUrl) {
      // Pre-warm Water immediately (<40ms) and defer heavy Benzene B3LYP/6-31G* warm only when running local solver
      setTimeout(() => {
        void calculateAsync('water', 'HF', 'sto-3g').catch(() => {});
      }, 50);
      setTimeout(() => {
        void calculateAsync('benzene', 'B3LYP', '6-31g*').catch(() => {});
      }, 4500);
    }
  });
}

if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
  });
}
