/**
 * Pure reducer transforming nsDeploy TraceBus events into structured per-turn
 * and per-agent activity lanes for the Agentic Copilot sidebar.
 */

export type AgentRosterId =
  | 'quantum_coordinator'
  | 'calculation_specialist'
  | 'benchmark_specialist'
  | 'citeguard_desk';

export type SpanStatus = 'idle' | 'running' | 'ok' | 'error' | 'declined';

export interface TraceEventPayload {
  seq?: number;
  t?: number;
  wall?: number;
  phase?: 'start' | 'update' | 'end' | 'note' | string;
  id?: string;
  kind?: string;
  parent?: string | null;
  origin?: string;
  peerOrigin?: string;
  agent?: string;
  network?: string;
  displayAs?: string;
  isTopFrontMan?: boolean;
  tool?: string;
  toolKind?: string;
  args?: unknown;
  status?: string;
  error?: string;
  durationMs?: number;
  resultPreview?: string;
  preview?: string;
  text?: string;
  decision?: string;
  answerChars?: number;
  reason?: string;
}

export interface TraceToolEntry {
  id: string;
  tool: string;
  toolKind: string;
  argsPreview: string;
  resultPreview: string;
  status: SpanStatus;
  durationMs: number | null;
  error: string | null;
}

export interface TraceNoteEntry {
  seq: number;
  kind: string;
  label: string;
  detail: string;
  tone: 'neutral' | 'ok' | 'warn' | 'error';
}

export interface TraceAgentLane {
  spanId: string;
  parentSpanId: string | null;
  calledBy: string | null;
  agentKey: AgentRosterId | string;
  displayName: string;
  isExternal: boolean;
  status: SpanStatus;
  durationMs: number | null;
  answerChars: number | null;
  summaryText: string | null;
  error: string | null;
  tools: TraceToolEntry[];
  notes: TraceNoteEntry[];
}

export interface TraceTurn {
  turnId: string;
  index: number;
  startedWall: number;
  status: SpanStatus;
  lanes: TraceAgentLane[];
}

export interface AgentRosterStatus {
  id: AgentRosterId;
  label: string;
  role: string;
  external: boolean;
  accent: string;
  status: SpanStatus;
  callCount: number;
  lastDurationMs: number | null;
  lastDetail: string | null;
}

export interface AgentTraceState {
  turns: TraceTurn[];
  rawEvents: TraceEventPayload[];
  spanToTurn: Record<string, string>;
  spanToAgentKey: Record<string, string>;
  spanToOwnerLane: Record<string, string>;
  activeLine: string | null;
  hasRunning: boolean;
}

export const AGENT_ROSTER_META: Array<{
  id: AgentRosterId;
  label: string;
  role: string;
  external: boolean;
  accent: string;
}> = [
  {
    id: 'quantum_coordinator',
    label: 'Quantum Coordinator',
    role: 'Router & final synthesis',
    external: false,
    accent: '#4285F4',
  },
  {
    id: 'calculation_specialist',
    label: 'Calculation Specialist',
    role: 'PySCF · PubChem 3D · qc-iodata',
    external: false,
    accent: '#10b981',
  },
  {
    id: 'benchmark_specialist',
    label: 'Benchmark Specialist',
    role: 'Multi-molecule matrix & trends',
    external: false,
    accent: '#f59e0b',
  },
  {
    id: 'citeguard_desk',
    label: 'CiteGuard Desk',
    role: 'External peer · DOI & retractions',
    external: true,
    accent: '#8b5cf6',
  },
];

const MAX_RAW_EVENTS = 250;
const MAX_TURNS = 16;

export function createInitialTraceState(): AgentTraceState {
  return {
    turns: [],
    rawEvents: [],
    spanToTurn: {},
    spanToAgentKey: {},
    spanToOwnerLane: {},
    activeLine: null,
    hasRunning: false,
  };
}

export function normalizeAgentKey(name?: string, network?: string, origin?: string): string {
  const raw = `${name || ''} ${network || ''} ${origin || ''}`.toLowerCase();
  if (raw.includes('citeguard')) return 'citeguard_desk';
  if (raw.includes('calculation_specialist')) return 'calculation_specialist';
  if (raw.includes('benchmark_specialist')) return 'benchmark_specialist';
  if (raw.includes('quantum_coordinator')) return 'quantum_coordinator';
  return (name || network || 'agent').replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
}

export function humanizeLabel(raw?: string): string {
  const cleaned = String(raw || '')
    .replace(/^website_/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Agent';
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const SUBSCRIPT_DIGITS = '₀₁₂₃₄₅₆₇₈₉';

function toUnicodeSubscript(digits: string): string {
  return digits.replace(/[0-9]/g, (d) => SUBSCRIPT_DIGITS[Number(d)] ?? d);
}

/**
 * Strips raw LaTeX delimiters/macros ($...$, \text{}, \mathrm{}, \*) that LLMs
 * occasionally emit inside plain-text / Markdown replies while preserving numbers,
 * units, currency amounts (e.g. $100), and chemical subscripts (e.g. C₂H₅NO₂).
 */
export function cleanChemistryText(input: string): string {
  if (!input) return input;
  let text = input;

  // Unwrap inline $...$ only when it contains LaTeX commands, sub/superscripts, or numeric units.
  text = text.replace(/\$([^$\n]{1,120})\$/g, (full, inner: string) => {
    const looksLikeLatex =
      /\\(?:text|mathrm|mathbf|operatorname|cdot|times|pm|approx|mu|Delta|alpha|beta|gamma|sigma|pi|angstrom|AA)\b/i.test(
        inner
      ) ||
      /[_^]/.test(inner) ||
      /^[+-]?\d+(?:\.\d+)?(?:\s*(?:Ha|eV|D|Debye|Å|A|K|s|ms|cm-1|kcal\/mol|kJ\/mol|%))?\s*$/i.test(
        inner.trim()
      );
    if (!looksLikeLatex) return full;
    return inner;
  });

  // Unwrap common LaTeX text/font wrappers even if emitted bare.
  text = text.replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1');
  // Second pass handles simple nested wrappers like \text{H$_2$O}.
  text = text.replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1');

  // Common LaTeX symbols & escaped markdown characters.
  text = text
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\pm\b/g, '±')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\mu\b/g, 'μ')
    .replace(/\\AA\b|\\angstrom\b/g, 'Å')
    .replace(/\\\*/g, '*');

  // Convert chemical formula subscripts like C_2, H_{12}, NO_2 into clean Unicode subscripts.
  text = text.replace(/([A-Za-z)\]])_\{([0-9]+)\}/g, (_m, base: string, nums: string) => `${base}${toUnicodeSubscript(nums)}`);
  text = text.replace(/([A-Za-z)\]])_([0-9]+)/g, (_m, base: string, nums: string) => `${base}${toUnicodeSubscript(nums)}`);
  // Simplify ^{+} / ^{-} charges cleanly without raw braces.
  text = text.replace(/\^\{([+-])\}/g, '$1');
  text = text.replace(/\\ /g, ' ');

  return text;
}

export function stripMarkdownForPreview(value: string, maxLen = 240): string {
  const cleaned = cleanChemistryText(value)
    .replace(/```[\s\S]*?```/g, '[code]')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\s#{1,6}\s+/g, ' · ')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function safePreview(value: unknown, maxLen = 220): string {
  if (value === undefined || value === null) return '';
  let text = '';
  if (typeof value === 'string') {
    text = value;
  } else {
    try {
      text = JSON.stringify(value);
    } catch {
      text = String(value);
    }
  }
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > maxLen ? `${compact.slice(0, maxLen - 1)}…` : compact;
}

function findTurnAndLane(
  state: AgentTraceState,
  spanId?: string | null
): { turn: TraceTurn | null; lane: TraceAgentLane | null } {
  if (!spanId) return { turn: state.turns[state.turns.length - 1] ?? null, lane: null };
  const ownerId = state.spanToOwnerLane[spanId] ?? spanId;
  const turnId = state.spanToTurn[ownerId] ?? state.spanToTurn[spanId];
  const turn = (turnId && state.turns.find((t) => t.turnId === turnId)) || null;
  if (!turn) return { turn: null, lane: null };
  const lane = turn.lanes.find((l) => l.spanId === ownerId) ?? null;
  return { turn, lane };
}

function mapSpanStatus(rawStatus?: string): SpanStatus {
  if (rawStatus === 'error') return 'error';
  if (rawStatus === 'running') return 'running';
  return 'ok';
}

function recomputeSummary(state: AgentTraceState): void {
  let hasRunning = false;
  let activeLine: string | null = null;
  const latestTurn = state.turns[state.turns.length - 1];
  if (latestTurn) {
    for (let i = latestTurn.lanes.length - 1; i >= 0; i--) {
      const lane = latestTurn.lanes[i];
      const runningTool = lane.tools.find((t) => t.status === 'running');
      if (lane.status === 'running' || runningTool) {
        hasRunning = true;
        const route = lane.calledBy ? `${lane.calledBy} → ${lane.displayName}` : lane.displayName;
        activeLine = runningTool
          ? `${route} · ${runningTool.tool}`
          : `${route} working…`;
        break;
      }
    }
    if (!activeLine && latestTurn.lanes.length > 0) {
      const chain = latestTurn.lanes.map((l) => l.displayName.replace(/ Specialist$/, '')).join(' → ');
      const last = latestTurn.lanes[latestTurn.lanes.length - 1];
      const ms = last.durationMs !== null ? ` · ${(last.durationMs / 1000).toFixed(2)}s` : '';
      activeLine = `${chain}${ms}`;
    }
  }
  state.hasRunning = hasRunning;
  state.activeLine = activeLine;
}

export function reduceTraceEvent(
  prev: AgentTraceState,
  ev: TraceEventPayload
): AgentTraceState {
  if (!ev || typeof ev !== 'object') return prev;

  // Shallow clone top-level containers cleanly for React state updates.
  const turns: TraceTurn[] = prev.turns.map((t) => ({
    ...t,
    lanes: t.lanes.map((l) => ({
      ...l,
      tools: l.tools.map((tool) => ({ ...tool })),
      notes: l.notes.map((n) => ({ ...n })),
    })),
  }));
  const spanToTurn = { ...prev.spanToTurn };
  const spanToAgentKey = { ...prev.spanToAgentKey };
  const spanToOwnerLane = { ...prev.spanToOwnerLane };
  const rawEvents = [...prev.rawEvents, ev].slice(-MAX_RAW_EVENTS);

  const next: AgentTraceState = {
    turns,
    rawEvents,
    spanToTurn,
    spanToAgentKey,
    spanToOwnerLane,
    activeLine: prev.activeLine,
    hasRunning: prev.hasRunning,
  };

  if (ev.kind === 'agent' && ev.phase === 'start' && ev.id) {
    const agentKey = normalizeAgentKey(ev.agent, ev.network, ev.origin);
    const meta = AGENT_ROSTER_META.find((m) => m.id === agentKey);
    const displayName = meta?.label ?? humanizeLabel(ev.agent || ev.network);
    const isExternal = Boolean(meta?.external || (ev.origin && ev.origin.includes('citeguard')));
    const parentId = ev.parent ?? null;
    const parentLaneRes = parentId ? findTurnAndLane(next, parentId) : { turn: null, lane: null };
    const calledBy = parentLaneRes.lane?.displayName ?? (parentId && spanToAgentKey[parentId] ? humanizeLabel(spanToAgentKey[parentId]) : null);

    let turn = parentLaneRes.turn;
    const startsNewTurn = Boolean(ev.isTopFrontMan) || !turn;
    if (startsNewTurn) {
      turn = {
        turnId: ev.id,
        index: (turns[turns.length - 1]?.index ?? 0) + 1,
        startedWall: ev.wall ?? Date.now(),
        status: 'running',
        lanes: [],
      };
      turns.push(turn);
      if (turns.length > MAX_TURNS) {
        turns.splice(0, turns.length - MAX_TURNS);
      }
    }

    const lane: TraceAgentLane = {
      spanId: ev.id,
      parentSpanId: parentId,
      calledBy: startsNewTurn ? null : calledBy,
      agentKey,
      displayName,
      isExternal,
      status: 'running',
      durationMs: null,
      answerChars: null,
      summaryText: null,
      error: null,
      tools: [],
      notes: [],
    };
    turn!.lanes.push(lane);
    spanToTurn[ev.id] = turn!.turnId;
    spanToAgentKey[ev.id] = displayName;
    spanToOwnerLane[ev.id] = ev.id;
  } else if (ev.kind === 'agent' && ev.phase === 'end' && ev.id) {
    const { turn, lane } = findTurnAndLane(next, ev.id);
    if (lane) {
      lane.status = mapSpanStatus(ev.status);
      lane.durationMs = typeof ev.durationMs === 'number' ? ev.durationMs : lane.durationMs;
      if (typeof ev.answerChars === 'number') lane.answerChars = ev.answerChars;
      if (ev.error) lane.error = ev.error;
    }
    if (turn) {
      if (lane && lane.spanId === turn.turnId) {
        turn.status = lane.status;
      } else if (turn.lanes.every((l) => l.status !== 'running')) {
        turn.status = turn.lanes.some((l) => l.status === 'error') ? 'error' : 'ok';
      }
    }
  } else if ((ev.kind === 'tool' || ev.kind === 'rest_call') && ev.phase === 'start' && ev.id) {
    const { turn, lane } = findTurnAndLane(next, ev.parent);
    if (turn && lane) {
      const toolName = ev.tool || (ev.kind === 'rest_call' ? 'rest_call' : 'tool');
      const isPeerTool = toolName.toLowerCase().includes('citeguard');
      lane.tools.push({
        id: ev.id,
        tool: toolName,
        toolKind: ev.toolKind || (isPeerTool ? 'partner network' : ev.kind),
        argsPreview: safePreview(ev.args, 240),
        resultPreview: '',
        status: 'running',
        durationMs: null,
        error: null,
      });
      spanToTurn[ev.id] = turn.turnId;
      spanToOwnerLane[ev.id] = lane.spanId;
    }
  } else if ((ev.kind === 'tool' || ev.kind === 'rest_call') && ev.phase === 'end' && ev.id) {
    const { lane } = findTurnAndLane(next, ev.id);
    const tool = lane?.tools.find((t) => t.id === ev.id);
    if (tool) {
      tool.status = mapSpanStatus(ev.status);
      tool.durationMs = typeof ev.durationMs === 'number' ? ev.durationMs : tool.durationMs;
      if (ev.error) tool.error = ev.error;
      const preview = safePreview(ev.resultPreview ?? ev.preview, 240);
      if (preview) tool.resultPreview = preview;
      if (preview.toLowerCase().includes('user declined')) {
        tool.status = 'declined';
      }
    }
  } else if (ev.phase === 'note') {
    const { lane } = findTurnAndLane(next, ev.parent);
    if (lane) {
      if (ev.kind === 'consent') {
        const declined = String(ev.decision || '').toLowerCase() === 'declined';
        lane.notes.push({
          seq: ev.seq ?? lane.notes.length,
          kind: 'consent',
          label: declined ? 'Partner call declined' : 'Partner consent recorded',
          detail: ev.peerOrigin || ev.origin || '',
          tone: declined ? 'warn' : 'ok',
        });
        if (declined && lane.isExternal) {
          lane.status = 'declined';
        }
      } else if (ev.kind === 'agent_result' && typeof ev.text === 'string' && ev.text.trim()) {
        // nsDeploy runner.js emits note:agent_result with parent=caller's tool span,
        // while ev.agent identifies the child agent that actually produced this text.
        const { turn } = findTurnAndLane(next, ev.parent);
        const targetAgentKey = normalizeAgentKey(ev.agent, ev.network, ev.origin);
        let ownerLane: TraceAgentLane | null = lane;
        if (turn) {
          for (let i = turn.lanes.length - 1; i >= 0; i--) {
            const candidate = turn.lanes[i];
            if (ev.parent && candidate.parentSpanId === ev.parent && candidate.agentKey === targetAgentKey) {
              ownerLane = candidate;
              break;
            }
          }
          if (ownerLane === lane && ev.parent) {
            for (let i = turn.lanes.length - 1; i >= 0; i--) {
              if (turn.lanes[i].parentSpanId === ev.parent) {
                ownerLane = turn.lanes[i];
                break;
              }
            }
          }
          if (ownerLane === lane && (ev.agent || ev.network)) {
            for (let i = turn.lanes.length - 1; i >= 0; i--) {
              if (turn.lanes[i].agentKey === targetAgentKey) {
                ownerLane = turn.lanes[i];
                break;
              }
            }
          }
        }
        if (ownerLane) {
          ownerLane.summaryText = stripMarkdownForPreview(ev.text, 240);
        }
      } else if (ev.kind === 'composition_limit' || ev.kind === 'composition_skip') {
        lane.notes.push({
          seq: ev.seq ?? lane.notes.length,
          kind: ev.kind,
          label: ev.kind === 'composition_limit' ? 'Hop limit reached' : 'Peer call skipped',
          detail: safePreview(ev.reason || ev.peerOrigin || '', 160),
          tone: 'warn',
        });
      }
    }
  }

  recomputeSummary(next);
  return next;
}

export function deriveRosterStatuses(state: AgentTraceState): AgentRosterStatus[] {
  return AGENT_ROSTER_META.map((meta) => {
    let status: SpanStatus = 'idle';
    let callCount = 0;
    let lastDurationMs: number | null = null;
    let lastDetail: string | null = null;

    for (const turn of state.turns) {
      for (const lane of turn.lanes) {
        if (lane.agentKey === meta.id) {
          callCount += 1;
          status = lane.status;
          lastDurationMs = lane.durationMs;
          const lastTool = lane.tools[lane.tools.length - 1];
          lastDetail = lastTool ? lastTool.tool : lane.summaryText;
        }
      }
    }

    return {
      ...meta,
      status,
      callCount,
      lastDurationMs,
      lastDetail,
    };
  });
}
