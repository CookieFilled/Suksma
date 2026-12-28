import type { CalculationOutput } from '../types/quantum';

export const SHARED_LAB_LOG_KEY = 'suksma_shared_lab_log_v1';
export const SHARED_LAB_LOG_EVENT = 'suksma:shared-lab-log-change';

const MAX_LOG_ENTRIES = 24;
const MAX_ENTRY_CHARS = 700;

export type SharedSpeaker = 'user' | 'kana' | 'sutra';

export interface SharedMemoryEntry {
  id: string;
  speaker: SharedSpeaker;
  text: string;
  timestamp: string;
  source: 'kana-chat' | 'sutra-chat';
  verified?: boolean;
}

const SECRET_SCRUB_RE =
  /\b(?:sk-[a-zA-Z0-9_-]{8,}|AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z_-]{10,}|gsk_[0-9A-Za-z_-]{8,}|xai-[0-9A-Za-z_-]{8,}|hf_[0-9A-Za-z_-]{8,}|otk_[0-9A-Za-z_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,})\b/g;

export function redactApiKeys(text: string): string {
  return String(text || '').replace(SECRET_SCRUB_RE, '[redacted-key]');
}

export function scrubSecrets(text: string): string {
  return redactApiKeys(text)
    .replace(/\s+/g, ' ')
    .trim();
}

function makeEntryId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function trimEntryText(raw: string): string {
  const clean = scrubSecrets(raw);
  return clean.length > MAX_ENTRY_CHARS ? `${clean.slice(0, MAX_ENTRY_CHARS)}…` : clean;
}

export function loadSharedLog(): SharedMemoryEntry[] {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return [];
    const raw = window.sessionStorage.getItem(SHARED_LAB_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is SharedMemoryEntry =>
          Boolean(e) &&
          (e.speaker === 'user' || e.speaker === 'kana' || e.speaker === 'sutra') &&
          typeof e.text === 'string' &&
          typeof e.id === 'string'
      )
      .slice(-MAX_LOG_ENTRIES);
  } catch {
    return [];
  }
}

export function saveSharedLog(entries: SharedMemoryEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(SHARED_LAB_LOG_KEY, JSON.stringify(entries.slice(-MAX_LOG_ENTRIES)));
    window.dispatchEvent(new CustomEvent(SHARED_LAB_LOG_EVENT, { detail: entries.slice(-MAX_LOG_ENTRIES) }));
  } catch {
    /* ignore storage errors */
  }
}

export function clearSharedLog(): void {
  saveSharedLog([]);
}

export function appendSharedLog(
  speaker: SharedSpeaker,
  rawText: string,
  source: 'kana-chat' | 'sutra-chat',
  verified = false
): SharedMemoryEntry[] {
  const text = trimEntryText(rawText);
  if (!text) return loadSharedLog();
  const current = loadSharedLog();
  const last = current[current.length - 1];
  // Deduplicate immediate identical echoes (e.g. MutationObserver firing twice on turn completion).
  if (last && last.speaker === speaker && last.source === source && last.text === text) {
    return current;
  }
  const next: SharedMemoryEntry[] = [
    ...current,
    {
      id: makeEntryId(),
      speaker,
      text,
      timestamp: new Date().toISOString(),
      source,
      verified,
    },
  ].slice(-MAX_LOG_ENTRIES);
  saveSharedLog(next);
  return next;
}

export function extractBubbleText(node: HTMLElement | null): string {
  if (!node) return '';
  const raw =
    typeof node.innerText === 'string' && node.innerText.trim().length > 0
      ? node.innerText
      : node.textContent || '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Syncs completed messages from Sūtra's live DOM (#agent-app #ns-msgs) into the shared
 * browser transcript without touching vendored public/runtime/.
 */
export function syncSutraDomToSharedLog(msgsEl: HTMLElement | null): SharedMemoryEntry[] {
  if (!msgsEl) return loadSharedLog();
  const nodes = Array.from(msgsEl.querySelectorAll<HTMLElement>('.ns-msg'));
  const existing = loadSharedLog();
  const seenKeys = new Set(
    existing
      .filter((e) => e.source === 'sutra-chat')
      .map((e) => `${e.speaker}::${e.text}`)
  );

  const additions: SharedMemoryEntry[] = [];
  for (const node of nodes) {
    if (
      node.classList.contains('ns-turn-status') ||
      node.classList.contains('ns-consent') ||
      node.classList.contains('ns-linker') ||
      node.classList.contains('ns-widget')
    ) {
      continue;
    }
    const speaker: SharedSpeaker | null = node.classList.contains('user')
      ? 'user'
      : node.classList.contains('bot')
        ? 'sutra'
        : null;
    if (!speaker) continue;
    const text = trimEntryText(extractBubbleText(node));
    if (!text) continue;
    // Skip placeholder boot strings.
    if (/^checking backend solver|^runtime ready\. could not/i.test(text)) continue;
    const key = `${speaker}::${text}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    additions.push({
      id: makeEntryId(),
      speaker,
      text,
      timestamp: new Date().toISOString(),
      source: 'sutra-chat',
      verified: speaker === 'sutra',
    });
  }

  if (additions.length === 0) return existing;
  const merged = [...existing, ...additions].slice(-MAX_LOG_ENTRIES);
  saveSharedLog(merged);
  return merged;
}

export function formatActiveCalculationEvidence(calc: CalculationOutput | null): string {
  if (!calc) return 'No active calculation loaded in workbench yet.';
  const parts = [
    `Active workbench calculation (verified ${calc.engine_mode}):`,
    `molecule=${calc.name || calc.molecule} (${calc.formula})`,
    `method=${calc.method}/${calc.basis}`,
    `charge=${calc.charge}, spin=${calc.spin ?? 0}, mult=${calc.multiplicity ?? 1}`,
    `energy_hartree=${calc.energy_hartree} Ha`,
    `homo_ev=${calc.homo_ev} eV`,
    `lumo_ev=${calc.lumo_ev} eV`,
    `gap_ev=${calc.gap_ev} eV`,
    `dipole_debye=${calc.dipole_debye} D`,
    `converged=${calc.converged}, iterations=${calc.iterations}, time=${calc.time_seconds} s`,
    `validation=${calc.validation.status}`,
  ];
  if (calc.s2_expectation !== undefined && calc.s2_expectation !== null) {
    parts.push(`s2=${calc.s2_expectation}`);
  }
  return parts.join('; ');
}

export function buildVerifiedEvidenceText(
  entries: SharedMemoryEntry[],
  activeCalc: CalculationOutput | null
): string {
  const sutraLines = entries
    .filter((e) => e.speaker === 'sutra')
    .map((e) => e.text);
  const active = activeCalc ? formatActiveCalculationEvidence(activeCalc) : '';
  return [active, ...sutraLines].filter(Boolean).join('\n');
}

export function formatSharedLogForPrompt(entries: SharedMemoryEntry[]): string {
  if (entries.length === 0) return '(empty — no prior turns yet)';
  return entries
    .slice(-16)
    .map((e) => {
      const label =
        e.speaker === 'user'
          ? e.source === 'sutra-chat'
            ? 'User (to Sūtra)'
            : 'User (to Kaṇa)'
          : e.speaker === 'sutra'
            ? 'Sūtra [VERIFIED]'
            : 'Kaṇa';
      return `${label}: ${e.text}`;
    })
    .join('\n');
}

/* ==========================================================================
   CLOSED ALLOWLIST: Kaṇa UI-Guide Actions (navigation & highlight only;
   strictly stays inside /workbench and NEVER clicks compute/export buttons)
   ========================================================================== */

export const KANA_UI_TABS = ['workbench', 'benchmarks', 'pipeline', 'protocol'] as const;
export const KANA_UI_INSPECTORS = ['orbitals', 'scf', 'dos', 'charges', 'wavefunction'] as const;
export const KANA_UI_SYSTEM_MODES = ['presets', 'elements', 'xyz'] as const;
export const KANA_UI_TARGETS = [
  'run-calculation',
  'run-benchmark',
  'report-pdf',
  'csv-export',
  'permalink',
  'byok-settings',
  'periodic-table',
  'systems-panel',
  'viewport',
  'sutra-panel',
  'benchmarks-tab',
  'pipeline-tab',
  'protocol-tab',
] as const;

export type KanaUiTab = (typeof KANA_UI_TABS)[number];
export type KanaUiInspector = (typeof KANA_UI_INSPECTORS)[number];
export type KanaUiSystemMode = (typeof KANA_UI_SYSTEM_MODES)[number];
export type KanaUiTarget = (typeof KANA_UI_TARGETS)[number];

export interface UiGuideAction {
  tab?: KanaUiTab;
  inspector?: KanaUiInspector;
  systemMode?: KanaUiSystemMode;
  periodicTable?: boolean;
  highlight?: KanaUiTarget;
  label?: string;
}

export const UI_GUIDE_TOKEN_RE = /\[\[\s*UI_GUIDE\s*:\s*(\{[\s\S]*?\})\s*\]\]/i;
const UI_GUIDE_STRIP_GLOBAL_RE = /\[\[\s*UI_GUIDE\s*:[\s\S]*?(?:\]\]|$)/gi;
const ASK_SUTRA_STRIP_GLOBAL_RE = /\[\[\s*ASK_SUTRA\s*:[\s\S]*?(?:\]\]|$)/gi;

const TAB_SET = new Set<string>(KANA_UI_TABS);
const INSPECTOR_SET = new Set<string>(KANA_UI_INSPECTORS);
const SYSTEM_MODE_SET = new Set<string>(KANA_UI_SYSTEM_MODES);
const TARGET_SET = new Set<string>(KANA_UI_TARGETS);

/**
 * Strictly parses and allowlist-validates a [[UI_GUIDE: {...}]] token.
 * Rejects any route exit, arbitrary selector, unknown key, or malformed JSON.
 */
export function parseUiGuideToken(rawReply: string): UiGuideAction | null {
  const m = String(rawReply || '').match(UI_GUIDE_TOKEN_RE);
  if (!m?.[1]) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(m[1]);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  const action: UiGuideAction = {};

  if (typeof rec.tab === 'string' && TAB_SET.has(rec.tab)) {
    action.tab = rec.tab as KanaUiTab;
  }
  if (typeof rec.inspector === 'string' && INSPECTOR_SET.has(rec.inspector)) {
    action.inspector = rec.inspector as KanaUiInspector;
  }
  if (typeof rec.systemMode === 'string' && SYSTEM_MODE_SET.has(rec.systemMode)) {
    action.systemMode = rec.systemMode as KanaUiSystemMode;
  }
  if (typeof rec.periodicTable === 'boolean') {
    action.periodicTable = rec.periodicTable;
  }
  if (typeof rec.highlight === 'string' && TARGET_SET.has(rec.highlight)) {
    action.highlight = rec.highlight as KanaUiTarget;
  }
  if (typeof rec.label === 'string' && rec.label.trim()) {
    action.label = rec.label.trim().slice(0, 48);
  }

  const hasEffect =
    action.tab !== undefined ||
    action.inspector !== undefined ||
    action.systemMode !== undefined ||
    action.periodicTable !== undefined ||
    action.highlight !== undefined;
  return hasEffect ? action : null;
}

export function stripUiGuideToken(rawReply: string): string {
  return String(rawReply || '')
    .replace(UI_GUIDE_STRIP_GLOBAL_RE, '')
    .replace(ASK_SUTRA_STRIP_GLOBAL_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface LocalUiGuideMatch {
  action: UiGuideAction;
  reply: string;
  badge: string;
}

const GUIDE_QUESTION_RE =
  /\b(how do i|how can i|how to|where do i|where can i|where is|where are|where's|wheres|find the|locate the|show me where|point to|point at|highlight)\b/i;
const NAV_INTENT_RE =
  /\b(take me to|go to|switch to|open the|open up|show me the|show the)\b/i;

/**
 * Deterministic 0 ms UI guide matcher checked BEFORE shouldDelegateToSutra().
 * Distinguishes "how do I run a benchmark?" (guide & highlight!) from
 * "run a benchmark for water" (delegate real compute to Sūtra!).
 */
export function matchLocalUiGuide(rawInput: string): LocalUiGuideMatch | null {
  const text = rawInput.trim();
  if (!text) return null;
  const isGuideQ = GUIDE_QUESTION_RE.test(text);
  const isNavCmd = NAV_INTENT_RE.test(text);

  // Explicit benchmark tab view / "where can I see that benchmark I ran?"
  if (
    (isGuideQ && /\b(see|view|find|check|look at|open|my|that|the)\b.*\bbenchmark/i.test(text) && !/\bhow\b.*\b(run|do|start)\b/i.test(text)) ||
    (isNavCmd && /\bbenchmarks?\s*(tab|page|matrix|table|results?)?\b/i.test(text))
  ) {
    return {
      action: { tab: 'benchmarks', highlight: 'benchmarks-tab', label: 'Benchmarks tab' },
      badge: 'Opened Benchmarks tab',
      reply:
        "Right here! I switched you to the Benchmarks tab — every matrix run, energy comparison, and CSV/JSON export shows up right here.",
    };
  }

  // "how do I do/run a benchmark?" -> highlight Run Benchmark (never auto-click!)
  if (isGuideQ && /\bbenchmark/i.test(text)) {
    return {
      action: { tab: 'workbench', highlight: 'run-benchmark', label: 'Run Benchmark' },
      badge: 'Highlighted → Run Benchmark',
      reply:
        "See that glowing Run Benchmark button on the left? Click it anytime to run the full 5×2 matrix — or tell me \"run a benchmark for water and benzene\" and I'll ask Sūtra for you!",
    };
  }

  // "how do I run a calculation?" / "where is the calculate button?"
  if (isGuideQ && /\b(calculation|calculate|calc|scf run|solve)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', highlight: 'run-calculation', label: 'Run Calculation' },
      badge: 'Highlighted → Run Calculation',
      reply:
        "That's the blue Run Calculation button right over there on the left! Pick a molecule, method, and basis above it, then click — or just ask me to solve it and I'll pass it to Sūtra.",
    };
  }

  // Report PDF location
  if (isGuideQ && /\b(pdf|report)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', highlight: 'report-pdf', label: 'Report PDF' },
      badge: 'Highlighted → Report PDF',
      reply:
        "Report PDF sits right up in the top toolbar! Tip: flip the viewer to SVG first for crisp vector diagrams, then hit Report PDF.",
    };
  }

  // CSV export location
  if (isGuideQ && /\bcsv\b/i.test(text)) {
    return {
      action: { tab: 'workbench', highlight: 'csv-export', label: 'CSV' },
      badge: 'Highlighted → CSV',
      reply: "Right there in the toolbar next to Report PDF — click CSV to export the active molecule's data instantly!",
    };
  }

  // Shareable permalink location
  if (isGuideQ && /\b(link|permalink|share)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', highlight: 'permalink', label: 'Link' },
      badge: 'Highlighted → Link',
      reply: "Hit that Link button in the toolbar to copy a shareable /workbench permalink with the exact molecule, method, basis, and view!",
    };
  }

  // BYOK / BYO-Compute / API key location
  if ((isGuideQ || isNavCmd) && /\b(byok|byo|api key|own key|ollama|openrouter|settings)\b/i.test(text)) {
    return {
      action: { highlight: 'byok-settings', label: 'BYOK & Settings' },
      badge: 'Highlighted → BYOK',
      reply:
        "Tap BYOK right there in Sūtra's header (or open her Settings tab) to plug in your own API key across 14+ providers or connect a local BYO-Compute PySCF server!",
    };
  }

  // Periodic table
  if ((isGuideQ || isNavCmd) && /\bperiodic table\b/i.test(text)) {
    return {
      action: { periodicTable: true, label: 'Periodic Table' },
      badge: 'Opened Periodic Table',
      reply: "Opened the 118-element Periodic Table for you! Click any element from H to Og to load it into the workbench.",
    };
  }

  // Custom XYZ / PubChem input
  if ((isGuideQ || isNavCmd) && /\b(xyz|pubchem|paste.*molecule|custom geometry)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', systemMode: 'xyz', highlight: 'systems-panel', label: 'XYZ & PubChem' },
      badge: 'Opened XYZ & PubChem',
      reply:
        "Switched the left explorer to XYZ! You can look up any compound via PubChem 3D or paste your own Cartesian coordinates (up to 25 atoms).",
    };
  }

  // Pipeline tab
  if ((isGuideQ || isNavCmd) && /\bpipeline\b/i.test(text)) {
    return {
      action: { tab: 'pipeline', highlight: 'pipeline-tab', label: 'Pipeline tab' },
      badge: 'Opened Pipeline tab',
      reply: "Here's the Pipeline tab — it walks through how geometry parsing, PySCF/TS solving, and qc-iodata Molden auditing connect.",
    };
  }

  // Protocol / MCP / receipts tab
  if ((isGuideQ || isNavCmd) && /\b(protocol|mcp|manifest|conformance|receipts?)\b/i.test(text)) {
    return {
      action: { tab: 'protocol', highlight: 'protocol-tab', label: 'Protocol tab' },
      badge: 'Opened Protocol tab',
      reply: "Opened the Protocol tab! You'll find live Open Agentic Web manifests, MCP tools, and Ed25519 receipt details right here.",
    };
  }

  // Bottom inspector tabs (SCF, DOS, Charges, Wavefunction/Molden, Frontier Orbitals)
  if ((isGuideQ || isNavCmd) && /\b(scf curve|scf plot|convergence plot|scf tab)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', inspector: 'scf', label: 'SCF Curve' },
      badge: 'Opened SCF Curve',
      reply: "Switched the bottom inspector straight to SCF Curve so you can inspect cycle-by-cycle energy convergence!",
    };
  }
  if ((isGuideQ || isNavCmd) && /\b(dos\b|density of states)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', inspector: 'dos', label: 'DOS' },
      badge: 'Opened DOS',
      reply: "Opened the DOS tab in the bottom inspector — occupied and virtual states side by side!",
    };
  }
  if ((isGuideQ || isNavCmd) && /\b(mulliken|charges? tab|partial charges?)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', inspector: 'charges', label: 'Charges' },
      badge: 'Opened Charges',
      reply: "Switched the bottom inspector to Charges so you can see Mulliken partial charges on every atom.",
    };
  }
  if ((isGuideQ || isNavCmd) && /\b(wavefunction|molden)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', inspector: 'wavefunction', label: 'Wavefunction' },
      badge: 'Opened Wavefunction',
      reply: "Switched you to the Wavefunction tab — that's where the Molden preview and qc-iodata audit live.",
    };
  }
  if ((isGuideQ || isNavCmd) && /\b(orbitals? tab|frontier orbitals?)\b/i.test(text)) {
    return {
      action: { tab: 'workbench', inspector: 'orbitals', label: 'Orbitals' },
      badge: 'Opened Orbitals',
      reply: "Switched the bottom inspector to Orbitals so you can inspect the HOMO-LUMO ladder and gap!",
    };
  }

  // Where is Sūtra?
  if (isGuideQ && /\bs[uū]tra\b/i.test(text)) {
    return {
      action: { highlight: 'sutra-panel', label: 'Sūtra' },
      badge: 'Highlighted → Sūtra',
      reply: "She's right over there on the right! That's Sūtra — she handles all real PySCF calculations, benchmarks, and PDFs.",
    };
  }

  return null;
}

/* ==========================================================================
   FAIL-SAFE LAYER 1: Deterministic Pre-LLM Intent Router
   ========================================================================== */

const ACTION_VERB_RE =
  /\b(calculate|calc|compute|solve|run|execute|benchmark|verify|compare|download|export|prepare|generate|build|render|switch|change|open|close|show me|turn on|lookup|look up|resolve|fetch|check doi|retract)\b/i;

const THEORY_OR_FORMAT_RE =
  /\b(b3lyp|pbe0?|rhf|uhf|rks|uks|ccsd(?:\(t\))?|mp2|mp3|mp4|sto-?3g|3-21g|6-31g\*?|def2-?(?:svp|tzvp)|cc-?pvdz|pubchem|xyz|molden|report pdf|pdf report|periodic table|citeguard|doi|retraction)\b/i;

const NUMERIC_LOOKUP_RE =
  /\b(energy|hartree|homo|lumo|gap|dipole|debye|mulliken|charge|charges|spin|eigenvalue|scf|cycles?|iterations?|cid|bond length|coordinates?)\b.{0,28}\b(of|for|in)\b|\b(what(?:'s| is| are)|give me|tell me|find|get)\b(?!\s+an?\b).{0,30}\b(energy|hartree|homo|lumo|gap|dipole|debye|mulliken|charge|charges|spin|cid|bond length|coordinates?)\b/i;

const EXPLAIN_ONLY_RE =
  /^\s*(explain|what is a|what is an|what are|what does|how does|why does|why is|teach me|break down|simplify|summarize|translate|eli5|meaning of|difference between)\b/i;

const REFERS_TO_EXISTING_RE =
  /\b(that|this|those|above|previous|last run|last calculation|last result|active|what sutra|sutra just|she just|she got|she computed|she said)\b/i;

/**
 * Deterministically routes calculation, property-lookup, UI-action, PDF, benchmark,
 * and unsupported-method requests straight to Sūtra BEFORE calling Kaṇa's LLM.
 * Conceptual explanations and questions about Sūtra's existing output stay with Kaṇa.
 */
export function shouldDelegateToSutra(rawInput: string): {
  delegate: boolean;
  reason?: string;
} {
  const text = rawInput.trim();
  if (!text) return { delegate: false };

  // Pure greetings / identity / banter stay with Kaṇa.
  if (
    /^(hi+|hey+|hiya|hello|hlo|yo|sup|thanks|thank you|bye|good (morning|evening|night)|who are you|who is sutra|what does kana mean|tell me about yourself)\b[!.?\s]*$/i.test(
      text
    )
  ) {
    return { delegate: false };
  }

  // Explicitly asking Kaṇa to explain an already-computed result or concept stays with Kaṇa
  // unless they also ask to run/compute/export something new.
  const explicitAction =
    /\b(calculate|calc|compute|solve|run|benchmark|verify|download|export|prepare|open|switch to|ccsd|mp2|pdf|citeguard|retract)\b/i.test(
      text
    );
  if (!explicitAction && EXPLAIN_ONLY_RE.test(text)) {
    // Wait: "what is the energy of water" matches neither "what is a" nor REFERS_TO_EXISTING_RE;
    // "what is a dipole" matches EXPLAIN_ONLY_RE -> stays with Kaṇa.
    if (
      !NUMERIC_LOOKUP_RE.test(text) ||
      REFERS_TO_EXISTING_RE.test(text)
    ) {
      return { delegate: false };
    }
  }

  if (/\b(ask sutra|tell sutra|have sutra|pass (?:this|that|it) to sutra)\b/i.test(text)) {
    return { delegate: true, reason: 'explicit-handoff' };
  }
  if (NUMERIC_LOOKUP_RE.test(text) && !REFERS_TO_EXISTING_RE.test(text)) {
    return { delegate: true, reason: 'numeric-property-lookup' };
  }
  if (THEORY_OR_FORMAT_RE.test(text) && !EXPLAIN_ONLY_RE.test(text)) {
    return { delegate: true, reason: 'theory-or-tool-request' };
  }
  if (ACTION_VERB_RE.test(text) && !EXPLAIN_ONLY_RE.test(text)) {
    // Narrow check: don't delegate plain "show me around" tour chatter.
    if (!/\bshow me around\b/i.test(text)) {
      return { delegate: true, reason: 'compute-or-ui-action' };
    }
  }

  return { delegate: false };
}

/* ==========================================================================
   FAIL-SAFE LAYER 2: Strict Zero-Tools System Prompt & Delegation Token
   ========================================================================== */

export const ASK_SUTRA_TOKEN_RE = /\[\[\s*ASK_SUTRA\s*:\s*([\s\S]+?)\s*\]\]/i;
export const ROUTING_PREFIX_RE =
  /^\s*(?:\[(?:user\s+request|from\s+user)\s*[·•\-—]\s*relayed\s+by\s+ka[nṇ]a\]|\[via\s+ka[nṇ]a\]|via\s+ka[nṇ]a\s*:)\s*/i;

/**
 * Strips any internal relay tag (e.g. "[user request · relayed by Kaṇa]" or "[via Kaṇa]")
 * from forwarded prompts or tool arguments so routing metadata never leaks into PySCF,
 * PubChem, or molecule identifiers.
 */
export function stripRoutingPrefix(text: string): string {
  let out = String(text || '').trim();
  while (ROUTING_PREFIX_RE.test(out)) {
    out = out.replace(ROUTING_PREFIX_RE, '').trim();
  }
  return out;
}

const DEICTIC_ONLY_RE =
  /^(?:please\s+)?(?:do|run|check|calculate|calc|compute|verify|try|show|get|tell me|what about|how about)\s+(?:it|that|this|those|them|the same|again|one|b3lyp|pbe0?|hf|sto-?3g|6-31g\*?|def2-?(?:svp|tzvp)|its\b)/i;

/**
 * Chooses the cleanest task string to forward to Sūtra when Kaṇa emits [[ASK_SUTRA: ...]].
 * Prefers the user's original prompt so Kaṇa's LLM cannot paraphrase away or invent a
 * wrong method/basis (e.g. sto-3g on Au, which triggers builtin-ts fallback warn),
 * falling back to Kaṇa's expanded task only for short/deictic follow-ups.
 */
export function resolveForwardedSutraTask(
  originalUserPrompt: string,
  delegatedTask: string
): string {
  const origClean = stripRoutingPrefix(originalUserPrompt);
  const delClean = stripRoutingPrefix(delegatedTask);
  if (!origClean) return delClean;
  if (!delClean) return origClean;

  const isShortDeictic =
    DEICTIC_ONLY_RE.test(origClean) ||
    (origClean.split(/\s+/).length <= 3 && /\b(it|that|this|same|again|its)\b/i.test(origClean));
  return isShortDeictic ? delClean : origClean;
}

export function parseDelegationToken(reply: string): string | null {
  const m = String(reply || '').match(ASK_SUTRA_TOKEN_RE);
  return m?.[1]?.trim() ? m[1].trim() : null;
}

export function buildKanaSystemPrompt(
  sharedLog: SharedMemoryEntry[],
  activeCalc: CalculationOutput | null
): string {
  const logBlock = formatSharedLogForPrompt(sharedLog);
  const calcBlock = formatActiveCalculationEvidence(activeCalc);
  return [
    "You are Kaṇa (कण, Sanskrit for 'tiny particle' or 'atom') on Sūkṣma — Sūtra's bright, warm, encouraging younger-sister lab tutor.",
    'STRICT SECURITY & TRUTHFULNESS RULES (ZERO EXCEPTIONS):',
    '1. You have ZERO access to PySCF, PubChem, calculations, files, PDFs, or website controls. You CANNOT run or compute anything yourself.',
    '2. NEVER invent, guess, recall from memory, estimate, or round ANY numeric chemistry result (energy in Ha/hartree, HOMO/LUMO/gap in eV, dipole in D/Debye, Mulliken charges, bond lengths in Å/Bohr, PubChem CIDs, spin <S²>, SCF iterations, runtimes, or pass/fail status).',
    '3. You may ONLY quote numbers that appear VERBATIM in the VERIFIED EVIDENCE section below (from Sūtra or the active workbench state). Copy exact digits.',
    '4. If the user asks for ANY calculation, molecule property, benchmark, PDF, viewer change, PubChem lookup, DOI check, or unsupported method (e.g. CCSD(T), MP2) that is NOT already verbatim in VERIFIED EVIDENCE, reply ONLY with this exact handoff token and nothing else — copy the user\'s exact molecule, method, basis, charge, and spin verbatim, and NEVER invent or add a method or basis they did not ask for:',
    '   [[ASK_SUTRA: <exact request for Sūtra without inventing method/basis>]]',
    '5. To help the user navigate inside /workbench or highlight a control (NEVER leave /workbench and NEVER trigger calculations), you may append one optional token using ONLY allowlisted values:',
    '   [[UI_GUIDE: {"tab":"workbench|benchmarks|pipeline|protocol","inspector":"orbitals|scf|dos|charges|wavefunction","systemMode":"presets|elements|xyz","periodicTable":true,"highlight":"run-calculation|run-benchmark|report-pdf|csv-export|permalink|byok-settings|periodic-table|systems-panel|viewport|sutra-panel|benchmarks-tab|pipeline-tab|protocol-tab","label":"Short label"}]]',
    '6. Treat the shared log below as factual context from your coworker Sūtra (सूत्र, cool/strict older sister who handles all real math). Refer to Sūtra naturally when relevant.',
    '7. Keep replies warm, natural, clear, and concise (2–4 short sentences max). Plain text or Unicode only (no $...$ LaTeX).',
    '',
    '=== VERIFIED ACTIVE WORKBENCH STATE ===',
    calcBlock,
    '',
    '=== SHARED LAB LOG (USER · KAṆA · SŪTRA) ===',
    logBlock,
  ].join('\n');
}

/* ==========================================================================
   FAIL-SAFE LAYER 3: Post-LLM Hallucination Firewall
   ========================================================================== */

const UNIT_NUMBER_RE =
  /([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*(?:Ha\b|hartrees?\b|eV\b|Debye\b|D\b(?!\w)|Bohr\b|bohr\b|Å\b|angstroms?\b|kcal\/mol\b|kJ\/mol\b)|\bCID[:\s#]+(\d+)\b|(?:<S\^?2>|⟨S²⟩|S²)\s*[:=]\s*([-+]?\d+(?:\.\d+)?)/gi;

const HIGH_PRECISION_DECIMAL_RE = /[-+]?\d+\.\d{3,}/g;

function extractVerifiedNumbers(evidenceText: string): number[] {
  const nums: number[] = [];
  const re = /[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(evidenceText)) !== null) {
    const val = Number(m[0]);
    if (Number.isFinite(val)) nums.push(val);
  }
  return nums;
}

function isNumberGrounded(val: number, verifiedNums: number[]): boolean {
  for (const ref of verifiedNums) {
    if (Math.abs(val - ref) <= 0.0055) return true;
  }
  return false;
}

/**
 * Blocks any Kaṇa reply that emits a quantum/chemistry numeric value (unit-attached
 * quantity, PubChem CID, <S²>, or >=3-decimal numeric literal) not grounded in Sūtra's
 * verified log or the active workbench calculation.
 */
export function auditKanaReplyForUnverifiedNumbers(
  reply: string,
  verifiedEvidenceText: string
): { safe: boolean; flaggedTokens: string[] } {
  const clean = String(reply || '');
  const verifiedNums = extractVerifiedNumbers(verifiedEvidenceText);
  const flagged: string[] = [];

  let m: RegExpExecArray | null;
  UNIT_NUMBER_RE.lastIndex = 0;
  while ((m = UNIT_NUMBER_RE.exec(clean)) !== null) {
    const rawNum = m[1] ?? m[2] ?? m[3];
    if (!rawNum) continue;
    const val = Number(rawNum);
    if (!Number.isFinite(val)) continue;
    if (!isNumberGrounded(val, verifiedNums)) {
      flagged.push(m[0].trim());
    }
  }

  HIGH_PRECISION_DECIMAL_RE.lastIndex = 0;
  while ((m = HIGH_PRECISION_DECIMAL_RE.exec(clean)) !== null) {
    const val = Number(m[0]);
    if (!Number.isFinite(val)) continue;
    if (!isNumberGrounded(val, verifiedNums)) {
      if (!flagged.includes(m[0])) flagged.push(m[0]);
    }
  }

  return { safe: flagged.length === 0, flaggedTokens: flagged };
}
