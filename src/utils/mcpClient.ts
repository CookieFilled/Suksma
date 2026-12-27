import type { CalculationOutput, SolverBasisId, SolverMethodId } from '../types/quantum';
import {
  ORACLE_KEY_URL,
  verifyReceiptInBrowser,
  type OraclePublicKeyDocument,
  type SignedOracleReceipt,
} from './oracleReceipt';
import { loadByoCompute, requestByoComputeCalculation } from './byoCompute';
import { stripRoutingPrefix } from './kanaBridge';
import type { SutraMood } from '../components/SutraAvatar';

export const AGENT_LINK_STORAGE_KEY = 'suksma_agent_link_v1';
export const AGENT_LINK_EVENT = 'suksma:agent-link-change';
export const OPEN_AGENT_LINK_EVENT = 'suksma:open-agent-link';
export const SUTRA_MOOD_PULSE_EVENT = 'suksma:sutra-mood-pulse';

const MAX_CHANNEL_ENTRIES = 30;
const MCP_PROTOCOL_VERSION = '2025-06-18';

export type AgentLinkToolName =
  | 'verify_molecule_properties'
  | 'resolve_molecule_geometry'
  | 'compare_molecules'
  | 'get_quantum_capabilities'
  | 'list_supported_elements'
  | 'nsdeploy_relay';

export type ReceiptCheckState = 'valid' | 'unsigned' | 'invalid' | 'none';

export interface AgentLinkEntry {
  id: string;
  timestamp: string;
  source: 'mcp' | 'byo' | 'nsdeploy';
  toolName: AgentLinkToolName;
  kanaPrompt: string;
  sutraSummary: string;
  sutraMood: SutraMood;
  latencyMs: number;
  ok: boolean;
  engineMode?: 'pyscf' | 'builtin-ts';
  validationStatus?: 'pass' | 'warn' | 'fail';
  receiptStatus: ReceiptCheckState;
  receiptId?: string;
  receiptReason?: string;
  rawRequest: unknown;
  rawResponse: unknown;
}

export interface McpRoutePlan {
  tool:
    | 'verify_molecule_properties'
    | 'resolve_molecule_geometry'
    | 'compare_molecules'
    | 'get_quantum_capabilities'
    | 'list_supported_elements';
  args: Record<string, unknown>;
  displayLabel: string;
}

export interface SutraMoodPulseDetail {
  mood: SutraMood;
  durationMs?: number;
}

const KNOWN_PRESETS: Record<string, string> = {
  water: 'water',
  h2o: 'water',
  'h₂o': 'water',
  methane: 'methane',
  ch4: 'methane',
  'ch₄': 'methane',
  ethylene: 'ethylene',
  ethene: 'ethylene',
  c2h4: 'ethylene',
  'c₂h₄': 'ethylene',
  formaldehyde: 'formaldehyde',
  methanal: 'formaldehyde',
  ch2o: 'formaldehyde',
  'ch₂o': 'formaldehyde',
  benzene: 'benzene',
  c6h6: 'benzene',
  'c₆h₆': 'benzene',
  ammonia: 'ammonia',
  nh3: 'ammonia',
  'nh₃': 'ammonia',
  'carbon dioxide': 'co2',
  co2: 'co2',
  'co₂': 'co2',
};

const ELEMENT_NAME_TO_SYMBOL: Record<string, string> = {
  hydrogen: 'H', helium: 'He', lithium: 'Li', beryllium: 'Be', boron: 'B',
  carbon: 'C', nitrogen: 'N', oxygen: 'O', fluorine: 'F', neon: 'Ne',
  sodium: 'Na', magnesium: 'Mg', aluminum: 'Al', aluminium: 'Al', silicon: 'Si',
  phosphorus: 'P', sulfur: 'S', sulphur: 'S', chlorine: 'Cl', argon: 'Ar',
  potassium: 'K', calcium: 'Ca', iron: 'Fe', cobalt: 'Co', nickel: 'Ni',
  copper: 'Cu', zinc: 'Zn', bromine: 'Br', krypton: 'Kr', silver: 'Ag',
  iodine: 'I', xenon: 'Xe', cesium: 'Cs', barium: 'Ba', tungsten: 'W',
  platinum: 'Pt', gold: 'Au', mercury: 'Hg', lead: 'Pb', bismuth: 'Bi',
  radon: 'Rn', uranium: 'U', oganesson: 'Og',
};

const HEAVY_ECP_SYMBOLS = new Set([
  'rb', 'sr', 'y', 'zr', 'nb', 'mo', 'tc', 'ru', 'rh', 'pd', 'ag', 'cd', 'in', 'sn', 'sb', 'te', 'i', 'xe',
  'cs', 'ba', 'la', 'ce', 'pr', 'nd', 'pm', 'sm', 'eu', 'gd', 'tb', 'dy', 'ho', 'er', 'tm', 'yb', 'lu',
  'hf', 'ta', 'w', 're', 'os', 'ir', 'pt', 'au', 'hg', 'tl', 'pb', 'bi', 'po', 'at', 'rn',
]);

const SYMBOL_RE = /\b(He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Sc|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|Rb|Sr|Zr|Nb|Mo|Tc|Ru|Rh|Pd|Ag|Cd|In|Sn|Sb|Te|Xe|Cs|Ba|La|Ce|Hf|Ta|Re|Os|Ir|Pt|Au|Hg|Tl|Pb|Bi|Po|At|Rn|Fr|Ra|Og)\b/;

const CHEM_TYPO_ALIASES: Record<string, string> = {
  toulene: 'toluene',
  toluen: 'toluene',
  benezene: 'benzene',
  benzin: 'benzene',
  caffiene: 'caffeine',
  cafine: 'caffeine',
  asprin: 'aspirin',
  aspirine: 'aspirin',
  glcyine: 'glycine',
  glycein: 'glycine',
  glycin: 'glycine',
  ethonal: 'ethanol',
  ethanl: 'ethanol',
  methonal: 'methanol',
  aceton: 'acetone',
  amonia: 'ammonia',
  ammona: 'ammonia',
  methan: 'methane',
  formaldehide: 'formaldehyde',
  formadehyde: 'formaldehyde',
  ethelene: 'ethylene',
  ethlene: 'ethylene',
  watre: 'water',
  wter: 'water',
};

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'for', 'in', 'on', 'at', 'to', 'with', 'via', 'using', 'from', 'by',
  'me', 'us', 'my', 'your', 'our', 'their', 'his', 'its', 'this', 'that', 'is', 'are', 'was', 'be', 'please', 'can', 'you',
  'sutra', 'sutras', 'kana', 'kanas', 'sis', 'sister', 'her', 'she', 'ask', 'have', 'tell',
  'say', 'said', 'let', 'want', 'wanted', 'would', 'could', 'should', 'maybe', 'try', 'just',
  'now', 'next', 'about', 'like', 'do', 'does', 'did', 'make', 'something', 'some', 'thing',
  'stuff', 'hey', 'hi', 'hii', 'yo', 'oh', 'um', 'umm', 'ok', 'okay', 'bro', 'dude', 'also',
  'then', 'energy', 'total', 'homo', 'lumo', 'gap', 'dipole', 'moment', 'charge',
  'charges', 'mulliken', 'spin', 'scf', 'bond', 'orbitals', 'orbital', 'properties', 'property',
  'value', 'values', 'result', 'results', 'calculate', 'calc', 'compute', 'solve', 'run',
  'verify', 'check', 'find', 'get', 'give', 'tell', 'what', 'whats', 'show', 'molecule',
  'compound', 'element', 'atom', 'pubchem', 'cid', 'coords', 'coordinates', 'geometry', 'formula',
  'lookup', 'resolve', 'pyscf', '3d', 'method', 'basis', 'set',
  'charge', 'multiplicity', 'single', 'point', 'and', 'vs', 'versus', 'compare', 'both',
]);

const MUST_USE_NSDEPLOY_RE =
  /\b(pdf|report|benchmark|suite|matrix|5x2|5×2|citeguard|doi|retract|citation|viewer|webgl|svg|space-?fill|ball-?and-?stick|periodic table|tab|inspector|open|switch|xyz)\b/i;

function parseMethod(text: string): string | undefined {
  if (/\bccsd\s*\(\s*t\s*\)/i.test(text)) return 'CCSD(T)';
  if (/\bmp4\b/i.test(text)) return 'MP4';
  if (/\bmp3\b/i.test(text)) return 'MP3';
  if (/\bmp2\b/i.test(text)) return 'MP2';
  if (/\bb3lyp\b/i.test(text)) return 'B3LYP';
  if (/\bpbe0\b/i.test(text)) return 'PBE0';
  if (/\bpbe\b/i.test(text)) return 'PBE';
  if (/\b(?:rhf|uhf|hf|hartree[- ]?fock)\b/i.test(text)) return 'HF';
  return undefined;
}

function parseBasis(text: string): string | undefined {
  const m = text.match(/\b(sto-?3g|3-21g|6-31g\*?|def2-?svp|def2-?tzvp|cc-?pvdz)(?=$|[\s,.;:?!)/])/i);
  if (!m) return undefined;
  const norm = m[1]
    .toLowerCase()
    .replace(/^sto3g$/, 'sto-3g')
    .replace(/^def2svp$/, 'def2-svp')
    .replace(/^def2tzvp$/, 'def2-tzvp')
    .replace(/^ccpvdz$/, 'cc-pvdz');
  return norm;
}

function extractCandidateTargets(rawText: string): string[] {
  const cleaned = stripRoutingPrefix(rawText)
    .replace(/\b(?:b3lyp|pbe0?|rhf|uhf|hf|hartree[- ]?fock|ccsd(?:\(t\))?|mp[234]|sto-?3g|3-21g|6-31g\*?|def2-?(?:svp|tzvp)|cc-?pvdz|pubchem\s*3d|pyscf|geometry\s+opt(?:imization)?|solvation)(?=$|[\s,.;:?!)/])/gi, ' ')
    .replace(/\bcharge\s*[:=]?\s*[-+]?\d+\b/gi, ' ')
    .replace(/\bspin\s*[:=]?\s*\d+\b/gi, ' ')
    .replace(/[()]/g, ' ');

  const found: string[] = [];
  const pushUnique = (val: string) => {
    const key = val.toLowerCase();
    if (!found.some((x) => x.toLowerCase() === key)) found.push(val);
  };

  // Presets & chemical formulas
  if (/\bcarbon\s+dioxide\b/i.test(cleaned)) pushUnique('co2');
  for (const token of cleaned.toLowerCase().split(/[^a-z0-9₂₃₄₆]+/).filter(Boolean)) {
    if (KNOWN_PRESETS[token]) {
      pushUnique(KNOWN_PRESETS[token]);
      continue;
    }
    if (ELEMENT_NAME_TO_SYMBOL[token]) {
      pushUnique(ELEMENT_NAME_TO_SYMBOL[token]);
    }
  }

  // Case-sensitive 2-letter periodic element symbols (avoid confusing "in", "at", "he", "co")
  const symMatches = cleaned.match(new RegExp(SYMBOL_RE.source, 'g')) || [];
  for (const sym of symMatches) {
    if (sym === 'He' && /\bhe\b/.test(cleaned) && !/\bHe\b/.test(cleaned)) continue;
    pushUnique(sym);
  }

  // Single-letter element mentions explicitly preceded by "element" / "atom" or standalone capitalized after verb
  const singleEl = cleaned.match(/\b(?:element|atom)\s+([HBCNOFPSIKVWYU])\b/);
  if (singleEl?.[1]) pushUnique(singleEl[1]);

  if (found.length > 0) return found;

  // Fallback PubChem compound name extraction (e.g. "glycine", "caffeine", "toluene", typo-corrected)
  const pubchemTokens = cleaned
    .replace(/[^a-zA-Z0-9- ]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
    .map((w) => CHEM_TYPO_ALIASES[w] || w);

  for (const tok of pubchemTokens) {
    if (KNOWN_PRESETS[tok]) {
      pushUnique(KNOWN_PRESETS[tok]);
    } else if (ELEMENT_NAME_TO_SYMBOL[tok]) {
      pushUnique(ELEMENT_NAME_TO_SYMBOL[tok]);
    } else {
      pushUnique(tok);
    }
  }
  return found;
}

/**
 * Detects LLM replies that promise to run a calculation ("Running B3LYP/6-31G* right now...")
 * without actually returning any real numeric energy/orbital/dipole tool output.
 */
export function looksLikeUnfinishedPromise(replyText: string): boolean {
  const txt = String(replyText || '').trim();
  if (!txt) return false;
  const hasRealNumbers = /[-+]?\d+\.\d{2,}\s*(?:ha\b|hartree|ev\b|d\b|debye)/i.test(txt);
  if (hasRealNumbers) return false;
  return /\b(running|calculating|computing|fetching|checking|solving)\b.{0,45}\b(right now|now|moment|sec(?:ond)?)\b|\.{3}\s*$/i.test(
    txt
  );
}

/**
 * Deterministic router that picks a direct read-only MCP tool call for Path A
 * (calculations, property lookups, PubChem coords, quick comparisons, capabilities),
 * or returns null for Path B (PDFs, full benchmarks, UI controls, CiteGuard, ambiguous text).
 * Optional `originalUserText` ensures a delegated [[ASK_SUTRA:...]] rewrite never overrides
 * basis/method choices the user did not specify (e.g. keeping def2-svp for heavy atoms).
 */
export function parseMcpPromptIntent(
  rawInput: string,
  originalUserText?: string
): McpRoutePlan | null {
  const text = stripRoutingPrefix(rawInput);
  if (!text) return null;
  const userSource = originalUserText ? stripRoutingPrefix(originalUserText) : text;

  // UI/state-mutating/partner workflows always stay on Sūtra's live nsDeploy pane.
  if (MUST_USE_NSDEPLOY_RE.test(text) || MUST_USE_NSDEPLOY_RE.test(userSource)) return null;
  // Multi-line custom XYZ stays on Sūtra's pane / workbench.
  if (text.includes('\n') && /-?\d+\.\d+/.test(text)) return null;

  // Capabilities / supported methods
  if (/\b(supported|available|what)\b.*\b(methods?|bas(?:is|es)|capabilities|models?)\b/i.test(text)) {
    return {
      tool: 'get_quantum_capabilities',
      args: {},
      displayLabel: 'get_quantum_capabilities()',
    };
  }

  // Supported elements / ECP list
  if (/\b(list|which|supported|show)\b.*\b(elements?|ecp)\b/i.test(text)) {
    const ecpOnly = /\becp\b/i.test(text);
    return {
      tool: 'list_supported_elements',
      args: ecpOnly ? { ecpOnly: true } : {},
      displayLabel: ecpOnly ? 'list_supported_elements({ ecpOnly: true })' : 'list_supported_elements()',
    };
  }

  // PubChem 3D geometry lookup (CID / coords / formula only)
  if (/\b(cid|pubchem|coords?|coordinates|geometry)\b/i.test(text) && !/\b(energy|homo|lumo|gap|dipole|calculate|compute|solve|verify)\b/i.test(text)) {
    const targets = extractCandidateTargets(text);
    if (targets.length === 1) {
      return {
        tool: 'resolve_molecule_geometry',
        args: { name: targets[0] },
        displayLabel: `resolve_molecule_geometry("${targets[0]}")`,
      };
    }
    return null;
  }

  // Respect explicit method/basis typed by the user; do not let an ASK_SUTRA rewrite downgrade basis.
  const userMethod = parseMethod(userSource);
  const userBasis = parseBasis(userSource);
  const method = userMethod ?? parseMethod(text);
  const explicitBasis = userBasis ?? (originalUserText ? undefined : parseBasis(text));
  const targets = extractCandidateTargets(text);

  // Quick comparison (<= 3 molecules) over MCP compare_molecules
  if (/\b(compare|versus|vs\.?)\b/i.test(text) && targets.length >= 2 && targets.length <= 3) {
    const useMethod = (method && ['HF', 'B3LYP', 'PBE', 'PBE0'].includes(method) ? method : 'B3LYP') as SolverMethodId;
    const useBasis = (explicitBasis || '6-31g*') as SolverBasisId;
    return {
      tool: 'compare_molecules',
      args: {
        molecules: targets.slice(0, 3),
        methods: [{ type: useMethod, basis: useBasis }],
      },
      displayLabel: `compare_molecules([${targets.slice(0, 3).join(', ')}], ${useMethod}/${useBasis})`,
    };
  }

  // Single-point calculation, numeric property lookup, casual handoff ("ask your sis to do toluene"), or refusal
  const isCalcOrProp =
    Boolean(method) ||
    Boolean(explicitBasis) ||
    /\b(calculate|calc|compute|solve|verify|check|energy|hartree|homo|lumo|gap|dipole|debye|mulliken|charges?|do like|run|sis|sister)\b/i.test(
      text
    );

  if (!isCalcOrProp) return null;

  if (targets.length === 1) {
    const molecule = targets[0];
    const chargeMatch = userSource.match(/\bcharge\s*[:=]?\s*([-+]?\d+)\b/i) ?? text.match(/\bcharge\s*[:=]?\s*([-+]?\d+)\b/i);
    const spinMatch = userSource.match(/\bspin\s*[:=]?\s*(\d+)\b/i) ?? text.match(/\bspin\s*[:=]?\s*(\d+)\b/i);
    const isHeavy = HEAVY_ECP_SYMBOLS.has(molecule.toLowerCase());
    const chosenMethod = method || 'B3LYP';
    const chosenBasis = explicitBasis || (isHeavy ? 'def2-svp' : '6-31g*');

    const args: Record<string, unknown> = {
      molecule,
      method: chosenMethod,
      basis: chosenBasis,
    };
    if (chargeMatch) args.charge = Number(chargeMatch[1]);
    if (spinMatch) args.spin = Number(spinMatch[1]);

    return {
      tool: 'verify_molecule_properties',
      args,
      displayLabel: `verify_molecule_properties(${molecule}, ${chosenMethod}/${chosenBasis})`,
    };
  }

  // Unsupported method with no specific molecule still goes to MCP/Sūtra cleanly via verify_molecule_properties fail-closed
  if (method && !['HF', 'B3LYP', 'PBE', 'PBE0'].includes(method) && targets.length === 0) {
    return {
      tool: 'verify_molecule_properties',
      args: { molecule: 'water', method, basis: explicitBasis || '6-31g*' },
      displayLabel: `verify_molecule_properties(water, ${method}/${explicitBasis || '6-31g*'})`,
    };
  }

  return null;
}

/* ==========================================================================
   Oracle Key Cache + Web Crypto Verification
   ========================================================================== */

let cachedOracleJwk: JsonWebKey | null | undefined = undefined;

async function fetchOraclePublicKeyJwk(): Promise<JsonWebKey | null> {
  if (cachedOracleJwk !== undefined) return cachedOracleJwk;
  try {
    const resp = await fetch(ORACLE_KEY_URL, { cache: 'no-store' });
    if (!resp.ok) {
      cachedOracleJwk = null;
      return null;
    }
    const doc = (await resp.json()) as OraclePublicKeyDocument;
    cachedOracleJwk = doc?.configured && doc.public_key_jwk ? doc.public_key_jwk : null;
    return cachedOracleJwk;
  } catch {
    cachedOracleJwk = null;
    return null;
  }
}

export async function verifyOracleReceiptClient(
  receipt: SignedOracleReceipt | null | undefined
): Promise<{ status: ReceiptCheckState; receiptId?: string; reason?: string }> {
  if (!receipt) return { status: 'none' };
  if (!receipt.signed) {
    return {
      status: 'unsigned',
      receiptId: receipt.receipt_id,
      reason: receipt.unsigned_reason || 'Oracle signing key not configured on this gateway.',
    };
  }
  const jwk = await fetchOraclePublicKeyJwk();
  if (!jwk) {
    return {
      status: 'unsigned',
      receiptId: receipt.receipt_id,
      reason: 'Could not load oracle public key for browser verification.',
    };
  }
  const res = await verifyReceiptInBrowser(receipt, jwk);
  return {
    status: res.valid ? 'valid' : 'invalid',
    receiptId: receipt.receipt_id,
    reason: res.reason,
  };
}

/* ==========================================================================
   Real Browser Streamable HTTP MCP Client (POST /api/mcp)
   ========================================================================== */

export interface McpCallOutcome {
  ok: boolean;
  source: 'mcp' | 'byo';
  toolName: McpRoutePlan['tool'];
  summaryText: string;
  mood: SutraMood;
  latencyMs: number;
  engineMode?: 'pyscf' | 'builtin-ts';
  validationStatus?: 'pass' | 'warn' | 'fail';
  receiptStatus: ReceiptCheckState;
  receiptId?: string;
  receiptReason?: string;
  calculation?: CalculationOutput;
  rawRequest: unknown;
  rawResponse: unknown;
}

function formatCalcSummary(calc: CalculationOutput, receiptStatus: ReceiptCheckState): string {
  const parts = [
    `${calc.name || calc.molecule} (${calc.formula}) · ${calc.method}/${calc.basis}`,
    `Engine: ${calc.engine} (${calc.engine_mode})`,
    `E_tot: ${calc.energy_hartree.toFixed(6)} Ha`,
    `HOMO: ${calc.homo_ev.toFixed(3)} eV · LUMO: ${calc.lumo_ev.toFixed(3)} eV · Gap: ${calc.gap_ev.toFixed(3)} eV`,
    `Dipole: ${calc.dipole_debye.toFixed(3)} D`,
    `Validation: ${calc.validation.status.toUpperCase()} · ${calc.time_seconds} s`,
  ];
  if (calc.s2_expectation !== undefined && calc.s2_expectation !== null) {
    parts.push(`<S²>: ${calc.s2_expectation.toFixed(4)}`);
  }
  if (receiptStatus === 'valid') parts.push('Receipt: Ed25519 VALID');
  else if (receiptStatus === 'invalid') parts.push('Receipt: INVALID');
  else if (receiptStatus === 'unsigned') parts.push('Receipt: unsigned');
  return parts.join('\n');
}

function isCalculationOutputShape(obj: unknown): obj is CalculationOutput {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return (
    typeof rec.energy_hartree === 'number' &&
    typeof rec.gap_ev === 'number' &&
    typeof rec.dipole_debye === 'number' &&
    Array.isArray(rec.atoms) &&
    Boolean(rec.validation && typeof rec.validation === 'object')
  );
}

export async function callSuksmaMcp(
  plan: McpRoutePlan,
  fetchImpl: typeof fetch = fetch
): Promise<McpCallOutcome> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = () => Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started));

  // Respect BYO-Compute when configured for single-point calculations.
  if (plan.tool === 'verify_molecule_properties') {
    const byo = loadByoCompute();
    if (byo?.enabled && byo.url) {
      try {
        const calc = await requestByoComputeCalculation(byo, plan.args as {
          molecule?: string;
          method: SolverMethodId;
          basis: SolverBasisId;
          charge?: number;
          spin?: number;
        });
        const vStatus = calc.validation.status;
        return {
          ok: true,
          source: 'byo',
          toolName: plan.tool,
          summaryText: formatCalcSummary(calc, 'none'),
          mood: vStatus === 'fail' ? 'stern' : vStatus === 'warn' ? 'skeptical' : 'smug',
          latencyMs: elapsed(),
          engineMode: calc.engine_mode,
          validationStatus: vStatus,
          receiptStatus: 'none',
          calculation: calc,
          rawRequest: { byoEndpoint: `${byo.url}/calculate`, payload: plan.args },
          rawResponse: { molecule: calc.molecule, energy_hartree: calc.energy_hartree, validation: calc.validation },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          ok: false,
          source: 'byo',
          toolName: plan.tool,
          summaryText: `BYO PySCF rejected that: ${msg}`,
          mood: /unsupported|not supported|ccsd|mp[234]/i.test(msg) ? 'unimpressed' : 'stern',
          latencyMs: elapsed(),
          receiptStatus: 'none',
          rawRequest: { byoEndpoint: `${byo.url}/calculate`, payload: plan.args },
          rawResponse: { error: msg },
        };
      }
    }
  }

  const rpcRequest = {
    jsonrpc: '2.0',
    id: `kana_${Date.now().toString(36)}`,
    method: 'tools/call',
    params: {
      name: plan.tool,
      arguments: plan.args,
    },
  };

  try {
    const resp = await fetchImpl('/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
      },
      body: JSON.stringify(rpcRequest),
      signal: AbortSignal.timeout(90_000),
    });

    const rpcBody = (await resp.json().catch(() => ({}))) as {
      result?: { isError?: boolean; content?: Array<{ type?: string; text?: string }>; structuredContent?: unknown };
      error?: { code?: number; message?: string };
    };

    if (!resp.ok || rpcBody.error) {
      const msg = rpcBody.error?.message || `MCP HTTP ${resp.status}`;
      return {
        ok: false,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: msg,
        mood: /unsupported|ccsd|mp[234]|invalid|limit|25/i.test(msg) ? 'unimpressed' : 'stern',
        latencyMs: elapsed(),
        receiptStatus: 'none',
        rawRequest: rpcRequest,
        rawResponse: rpcBody,
      };
    }

    const rawText = rpcBody.result?.content?.[0]?.text || '';
    let parsed: Record<string, unknown> = {};
    if (rpcBody.result?.structuredContent && typeof rpcBody.result.structuredContent === 'object') {
      parsed = rpcBody.result.structuredContent as Record<string, unknown>;
    } else if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { text: rawText };
      }
    }

    if (rpcBody.result?.isError) {
      const errDetail =
        (typeof parsed.detail === 'string' && parsed.detail) ||
        (typeof parsed.error === 'string' && parsed.error) ||
        rawText ||
        'MCP tool refused this request.';
      return {
        ok: false,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: errDetail,
        mood: /unsupported|ccsd|mp[234]|solvation|geometry|25|invalid/i.test(errDetail)
          ? 'unimpressed'
          : 'stern',
        latencyMs: elapsed(),
        receiptStatus: 'none',
        rawRequest: rpcRequest,
        rawResponse: parsed,
      };
    }

    if (plan.tool === 'verify_molecule_properties' && isCalculationOutputShape(parsed)) {
      const receipt = (parsed as unknown as { receipt?: SignedOracleReceipt | null }).receipt;
      const rc = await verifyOracleReceiptClient(receipt);
      const vStatus = parsed.validation.status;
      return {
        ok: true,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: formatCalcSummary(parsed, rc.status),
        mood: vStatus === 'fail' ? 'stern' : vStatus === 'warn' ? 'skeptical' : 'smug',
        latencyMs: elapsed(),
        engineMode: parsed.engine_mode,
        validationStatus: vStatus,
        receiptStatus: rc.status,
        receiptId: rc.receiptId,
        receiptReason: rc.reason,
        calculation: parsed,
        rawRequest: rpcRequest,
        rawResponse: {
          molecule: parsed.molecule,
          formula: parsed.formula,
          method: parsed.method,
          basis: parsed.basis,
          engine: parsed.engine,
          energy_hartree: parsed.energy_hartree,
          gap_ev: parsed.gap_ev,
          dipole_debye: parsed.dipole_debye,
          validation: parsed.validation,
          receipt_status: rc.status,
          receipt_id: rc.receiptId,
        },
      };
    }

    if (plan.tool === 'resolve_molecule_geometry') {
      const cid = parsed.cid ?? '—';
      const formula = parsed.formula ?? '';
      const atomCount = parsed.atom_count ?? '?';
      return {
        ok: true,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: `PubChem 3D resolved ${String(parsed.name || plan.args.name)} (${String(formula)}, CID ${String(cid)}, ${String(atomCount)} atoms, charge ${String(parsed.charge ?? 0)}).`,
        mood: 'amused',
        latencyMs: elapsed(),
        receiptStatus: 'none',
        rawRequest: rpcRequest,
        rawResponse: parsed,
      };
    }

    if (plan.tool === 'compare_molecules') {
      const items = Array.isArray(parsed.results) ? parsed.results : [];
      const lines = items.map((it) => {
        const row = it as Record<string, unknown>;
        if (row.ok === false) return `• ${String(row.molecule)}: failed`;
        return `• ${String(row.molecule)} (${String(row.method)}/${String(row.basis)}): ${Number(row.energy_hartree).toFixed(5)} Ha · gap ${Number(row.gap_ev).toFixed(2)} eV · μ ${Number(row.dipole_debye).toFixed(2)} D [${String(row.validation_status).toUpperCase()}]`;
      });
      return {
        ok: true,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: lines.join('\n') || 'Comparison completed.',
        mood: items.some((i) => (i as Record<string, unknown>).validation_status === 'warn') ? 'skeptical' : 'smug',
        latencyMs: elapsed(),
        receiptStatus: 'none',
        rawRequest: rpcRequest,
        rawResponse: parsed,
      };
    }

    if (plan.tool === 'get_quantum_capabilities') {
      const solver = (parsed.solver_engine as { active?: string; pyscf_version?: string | null } | undefined);
      const methods = Array.isArray(parsed.supported_methods)
        ? parsed.supported_methods.map((m) => (typeof m === 'string' ? m : String((m as { id?: string }).id ?? ''))).filter(Boolean).join(', ')
        : 'HF, B3LYP, PBE, PBE0';
      return {
        ok: true,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: `MCP oracle online · active solver: ${solver?.active ?? 'unknown'}${solver?.pyscf_version ? ` (PySCF ${solver.pyscf_version})` : ''} · methods: ${methods} · Z=1..118.`,
        mood: 'amused',
        latencyMs: elapsed(),
        receiptStatus: 'none',
        rawRequest: rpcRequest,
        rawResponse: parsed,
      };
    }

    if (plan.tool === 'list_supported_elements') {
      const count = parsed.count ?? 0;
      const sample = Array.isArray(parsed.elements)
        ? parsed.elements.slice(0, 8).map((e) => String((e as { symbol?: string }).symbol)).join(', ')
        : '';
      return {
        ok: true,
        source: 'mcp',
        toolName: plan.tool,
        summaryText: `${String(count)} elements supported${sample ? ` (e.g. ${sample}…)` : ''}. ${String(parsed.ecp_note || '')}`.trim(),
        mood: 'amused',
        latencyMs: elapsed(),
        receiptStatus: 'none',
        rawRequest: rpcRequest,
        rawResponse: parsed,
      };
    }

    return {
      ok: true,
      source: 'mcp',
      toolName: plan.tool,
      summaryText: rawText.slice(0, 500) || 'MCP call succeeded.',
      mood: 'idle',
      latencyMs: elapsed(),
      receiptStatus: 'none',
      rawRequest: rpcRequest,
      rawResponse: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      source: 'mcp',
      toolName: plan.tool,
      summaryText: `MCP request failed: ${err instanceof Error ? err.message : String(err)}`,
      mood: 'stern',
      latencyMs: elapsed(),
      receiptStatus: 'none',
      rawRequest: rpcRequest,
      rawResponse: { error: err instanceof Error ? err.message : String(err) },
    };
  }
}

/* ==========================================================================
   Session-Persisted Agent Link Channel (Kaṇa ⇄ Sūtra) + Live Mood Pulses
   ========================================================================== */

export function loadAgentLinkFeed(): AgentLinkEntry[] {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return [];
    const raw = window.sessionStorage.getItem(AGENT_LINK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AgentLinkEntry[]).slice(-MAX_CHANNEL_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function saveAgentLinkFeed(entries: AgentLinkEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const trimmed = entries.slice(-MAX_CHANNEL_ENTRIES);
    window.sessionStorage.setItem(AGENT_LINK_STORAGE_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(AGENT_LINK_EVENT, { detail: trimmed }));
  } catch {
    /* ignore quota errors */
  }
}

export function appendAgentLinkEntry(
  entry: Omit<AgentLinkEntry, 'id' | 'timestamp'>
): AgentLinkEntry {
  const full: AgentLinkEntry = {
    ...entry,
    id: `link_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  saveAgentLinkFeed([...loadAgentLinkFeed(), full]);
  return full;
}

export function clearAgentLinkFeed(): void {
  saveAgentLinkFeed([]);
}

export function dispatchOpenAgentLink(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_AGENT_LINK_EVENT));
}

export function dispatchSutraMoodPulse(mood: SutraMood, durationMs = 20_000): void {
  if (typeof window === 'undefined') return;
  const detail: SutraMoodPulseDetail = { mood, durationMs };
  window.dispatchEvent(new CustomEvent(SUTRA_MOOD_PULSE_EVENT, { detail }));
}
