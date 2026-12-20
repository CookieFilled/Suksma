import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  deriveRosterStatuses,
  type AgentTraceState,
  type SpanStatus,
  type TraceAgentLane,
} from '../utils/agentTrace';

interface AgentTraceViewProps {
  traceState: AgentTraceState;
  onExportTrace: () => void;
  onClearTrace: () => void;
  onSwitchToChat: () => void;
}

function StatusBadge({ status, durationMs }: { status: SpanStatus; durationMs: number | null }) {
  const timeText = durationMs !== null ? ` · ${(durationMs / 1000).toFixed(2)}s` : '';
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-mono px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" aria-hidden="true" />
        Working…
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-mono px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0">
        <XCircle className="w-2.5 h-2.5" aria-hidden="true" />
        Error{timeText}
      </span>
    );
  }
  if (status === 'declined') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-mono px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
        <ShieldAlert className="w-2.5 h-2.5" aria-hidden="true" />
        Declined{timeText}
      </span>
    );
  }
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
        <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
        Done{timeText}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[9.5px] font-mono px-1.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.07] text-[#64748b] dark:text-[#94a3b8] shrink-0">
      Idle
    </span>
  );
}

const LANE_ACCENTS: Record<string, string> = {
  quantum_coordinator: '#4285F4',
  calculation_specialist: '#10b981',
  benchmark_specialist: '#f59e0b',
  citeguard_desk: '#8b5cf6',
};

const AgentLaneCard: React.FC<{ lane: TraceAgentLane }> = ({ lane }) => {
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const accent = LANE_ACCENTS[lane.agentKey] ?? '#64748b';

  return (
    <div
      className="rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/65 dark:bg-white/[0.03] overflow-hidden"
      style={{ borderLeftWidth: '3px', borderLeftColor: accent }}
    >
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="min-w-0">
          <div className="flex items-center gap-1 flex-wrap text-[11px] font-semibold text-[#0f172a] dark:text-[#f1f5f9]">
            {lane.calledBy && (
              <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-normal text-[#64748b] dark:text-[#94a3b8]">
                {lane.calledBy.replace(/ Specialist$/, '')}
                <ArrowRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              </span>
            )}
            <span className="truncate">{lane.displayName}</span>
            {lane.isExternal && (
              <span className="inline-flex items-center gap-0.5 text-[8.5px] font-mono uppercase px-1 py-0.2 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300">
                <ExternalLink className="w-2 h-2" aria-hidden="true" />
                Peer
              </span>
            )}
          </div>
        </div>
        <StatusBadge status={lane.status} durationMs={lane.durationMs} />
      </div>

      <div className="px-2.5 py-1.5 space-y-1.5">
        {lane.tools.length === 0 && lane.notes.length === 0 && !lane.summaryText && !lane.error && (
          <p className="text-[10.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
            {lane.status === 'running'
              ? 'Reasoning and selecting next tool…'
              : lane.answerChars
                ? `Synthesized reply (${lane.answerChars} chars).`
                : 'Completed step.'}
          </p>
        )}

        {lane.tools.map((tool) => {
          const isOpen = Boolean(expandedTools[tool.id]);
          const hasDetails = Boolean(tool.argsPreview || tool.resultPreview || tool.error);
          return (
            <div
              key={tool.id}
              className="rounded border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.025] dark:bg-black/20"
            >
              <button
                type="button"
                onClick={() =>
                  hasDetails &&
                  setExpandedTools((prev) => ({ ...prev, [tool.id]: !prev[tool.id] }))
                }
                className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left text-[10.5px] font-mono cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
              >
                <span className="inline-flex items-center gap-1 min-w-0 text-[#0f172a] dark:text-[#e2e8f0]">
                  {hasDetails &&
                    (isOpen ? (
                      <ChevronDown className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
                    ))}
                  <span className="truncate">{tool.tool}</span>
                  <span className="text-[9px] text-[#64748b] dark:text-[#94a3b8] shrink-0">
                    ({tool.toolKind})
                  </span>
                </span>
                <span className="text-[9.5px] font-mono tabular-nums text-[#64748b] dark:text-[#94a3b8] shrink-0">
                  {tool.status === 'running'
                    ? 'running…'
                    : tool.durationMs !== null
                      ? `${Math.round(tool.durationMs)}ms`
                      : tool.status}
                </span>
              </button>
              {isOpen && hasDetails && (
                <div className="px-2 pb-1.5 pt-0.5 space-y-1 border-t border-black/[0.05] dark:border-white/[0.06] text-[9.5px] font-mono break-words">
                  {tool.argsPreview && (
                    <p className="text-[#475569] dark:text-[#94a3b8]">
                      <strong className="text-[#0f172a] dark:text-[#cbd5e1]">in:</strong> {tool.argsPreview}
                    </p>
                  )}
                  {tool.resultPreview && (
                    <p className="text-[#334155] dark:text-[#cbd5e1]">
                      <strong className="text-emerald-700 dark:text-emerald-400">out:</strong> {tool.resultPreview}
                    </p>
                  )}
                  {tool.error && (
                    <p className="text-rose-700 dark:text-rose-400">
                      <strong>err:</strong> {tool.error}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {lane.notes.map((note, idx) => (
          <div
            key={`${note.seq}-${idx}`}
            className={`text-[10px] font-mono rounded px-2 py-1 ${
              note.tone === 'warn'
                ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : note.tone === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                  : 'bg-black/[0.04] dark:bg-white/[0.05] text-[#475569] dark:text-[#94a3b8]'
            }`}
          >
            <span className="font-semibold">{note.label}</span>
            {note.detail ? ` · ${note.detail}` : ''}
          </div>
        ))}

        {lane.summaryText && (
          <p className="text-[10px] text-[#475569] dark:text-[#cbd5e1] bg-black/[0.025] dark:bg-white/[0.04] rounded px-2 py-1 leading-snug break-words">
            {lane.summaryText}
          </p>
        )}

        {lane.error && (
          <p className="text-[10px] font-mono text-rose-700 dark:text-rose-400 bg-rose-500/10 rounded px-2 py-1">
            {lane.error}
          </p>
        )}
      </div>
    </div>
  );
};

export const AgentTraceView: React.FC<AgentTraceViewProps> = ({
  traceState,
  onExportTrace,
  onClearTrace,
  onSwitchToChat,
}) => {
  const roster = deriveRosterStatuses(traceState);
  const turnsNewestFirst = [...traceState.turns].reverse();

  return (
    <div className="flex flex-col h-full min-h-0 gap-2.5 overflow-hidden">
      {/* Live 4-Agent Roster (compact 2x2 grid so handoff lanes get generous vertical room) */}
      <div className="space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#5c6370] dark:text-[#94a3b8]">
            Roster (3 Local + 1 Peer)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={traceState.rawEvents.length === 0}
              onClick={onExportTrace}
              title="Export raw TraceBus spans as JSON"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-black/[0.09] dark:border-white/[0.12] text-[10px] font-mono text-[#334155] dark:text-[#cbd5e1] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] disabled:opacity-35 cursor-pointer"
            >
              <Download className="w-2.5 h-2.5" aria-hidden="true" />
              Trace
            </button>
            <button
              type="button"
              disabled={traceState.turns.length === 0}
              onClick={onClearTrace}
              title="Clear trace history"
              className="inline-flex items-center p-1 rounded border border-black/[0.09] dark:border-white/[0.12] text-[#64748b] hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-35 cursor-pointer"
            >
              <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {roster.map((agent) => (
            <div
              key={agent.id}
              title={`${agent.label} — ${agent.role}`}
              className="rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] px-2 py-1.5 flex flex-col gap-1 min-w-0"
            >
              <div className="flex items-center justify-between gap-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      agent.status === 'running' ? 'animate-pulse' : ''
                    }`}
                    style={{ backgroundColor: agent.accent }}
                  />
                  <span className="text-[10px] font-semibold text-[#0f172a] dark:text-[#f1f5f9] truncate">
                    {agent.label.replace(/ Specialist$/, '').replace(/^Quantum /, '')}
                  </span>
                </div>
                {agent.external ? (
                  <span className="text-[8px] font-mono uppercase px-1 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300 shrink-0">
                    Peer
                  </span>
                ) : (
                  agent.callCount > 0 && (
                    <span className="text-[9px] font-mono text-[#64748b] dark:text-[#94a3b8] shrink-0">
                      ×{agent.callCount}
                    </span>
                  )
                )}
              </div>
              <div className="flex items-center justify-between gap-1">
                <StatusBadge status={agent.status} durationMs={agent.lastDurationMs} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Per-Agent Activity Lanes */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex items-center gap-1.5 mb-1.5 shrink-0">
          <Activity className="w-3 h-3 text-[#4285F4]" aria-hidden="true" />
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#5c6370] dark:text-[#94a3b8]">
            Live Agent Handoff Lanes
          </span>
        </div>

        <div data-lenis-prevent className="flex-1 min-h-0 ide-scroll-pane space-y-2.5 pr-0.5">
          {turnsNewestFirst.length === 0 ? (
            <div className="rounded-md border border-dashed border-black/15 dark:border-white/15 p-3 text-center space-y-2">
              <p className="text-[11px] text-[#5c6370] dark:text-[#94a3b8] leading-snug">
                No agent runs yet. Ask a question in <strong>Chat</strong> to watch each specialist&apos;s handoffs, tool calls, and latencies live.
              </p>
              <button
                type="button"
                onClick={onSwitchToChat}
                className="px-2.5 py-1 rounded text-[10.5px] font-mono bg-[#4285F4]/15 text-[#005fb8] dark:text-[#60a5fa] hover:bg-[#4285F4]/25 cursor-pointer"
              >
                Open Chat
              </button>
            </div>
          ) : (
            turnsNewestFirst.map((turn) => (
              <div key={turn.turnId} className="space-y-1.5">
                <div className="flex items-center justify-between text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                  <span>Turn #{turn.index}</span>
                  <span>
                    {turn.lanes.length} {turn.lanes.length === 1 ? 'agent' : 'agents'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {turn.lanes.map((lane) => (
                    <AgentLaneCard key={lane.spanId} lane={lane} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
