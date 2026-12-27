import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Link2,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  Trash2,
} from 'lucide-react';
import { KanaMascot } from './KanaMascot';
import { SutraAvatar } from './SutraAvatar';
import {
  AGENT_LINK_EVENT,
  appendAgentLinkEntry,
  callSuksmaMcp,
  clearAgentLinkFeed,
  dispatchSutraMoodPulse,
  loadAgentLinkFeed,
  type AgentLinkEntry,
} from '../utils/mcpClient';

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

const AgentLinkCard: React.FC<{ entry: AgentLinkEntry }> = ({ entry }) => {
  const [showRaw, setShowRaw] = useState(false);

  return (
    <div
      data-testid="agent-link-entry"
      className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.03] p-2.5 space-y-2"
    >
      {/* Meta row */}
      <div className="flex items-center justify-between gap-2 text-[9px] font-mono">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 rounded-full border font-semibold uppercase tracking-wide ${
              entry.source === 'mcp'
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : entry.source === 'byo'
                  ? 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {entry.source === 'mcp' ? 'MCP' : entry.source === 'byo' ? 'BYO' : 'Relay'}
          </span>
          <span className="text-[#475569] dark:text-slate-300 truncate">{entry.toolName}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-[#64748b] dark:text-slate-400">
          <span>{(entry.latencyMs / 1000).toFixed(2)}s</span>
          <span>·</span>
          <span>{formatTime(entry.timestamp)}</span>
        </div>
      </div>

      {/* Kaṇa outgoing message */}
      <div className="flex items-start gap-2">
        <KanaMascot mood="curious" size={24} className="shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 rounded-lg rounded-tl-sm border border-violet-500/20 bg-violet-500/[0.06] px-2 py-1 text-[10.5px] text-[#0f172a] dark:text-slate-100 break-words">
          <span className="font-mono text-[9px] font-semibold text-violet-700 dark:text-violet-300 block">
            Kaṇa
          </span>
          {entry.kanaPrompt}
        </div>
      </div>

      {/* Sūtra response */}
      <div className="flex items-start gap-2">
        <div className="shrink-0 mt-0.5">
          <SutraAvatar mood={entry.sutraMood} size={26} expandOnHover />
        </div>
        <div
          className={`min-w-0 flex-1 rounded-lg rounded-tl-sm border px-2 py-1.5 text-[10.5px] break-words space-y-1 ${
            entry.ok
              ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-[#0f172a] dark:text-slate-100'
              : 'border-rose-500/30 bg-rose-500/[0.07] text-rose-900 dark:text-rose-100'
          }`}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
              Sūtra
            </span>
            {entry.receiptStatus === 'valid' && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border border-emerald-500/35 bg-emerald-500/15 text-[8.5px] font-mono text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
                Ed25519 VALID
              </span>
            )}
            {entry.receiptStatus === 'invalid' && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border border-rose-500/35 bg-rose-500/15 text-[8.5px] font-mono text-rose-700 dark:text-rose-300">
                <ShieldX className="w-2.5 h-2.5" aria-hidden="true" />
                INVALID
              </span>
            )}
            {entry.receiptStatus === 'unsigned' && (
              <span className="px-1.5 py-0.2 rounded-full border border-amber-500/30 bg-amber-500/10 text-[8.5px] font-mono text-amber-700 dark:text-amber-300">
                unsigned
              </span>
            )}
            {entry.validationStatus && (
              <span
                className={`px-1.5 py-0.2 rounded border text-[8.5px] font-mono uppercase ${
                  entry.validationStatus === 'pass'
                    ? 'border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : entry.validationStatus === 'warn'
                      ? 'border-amber-500/30 text-amber-700 dark:text-amber-300'
                      : 'border-rose-500/30 text-rose-700 dark:text-rose-300'
                }`}
              >
                {entry.validationStatus}
              </span>
            )}
          </div>
          <p className="whitespace-pre-wrap font-mono text-[9.5px] leading-relaxed">
            {entry.sutraSummary}
          </p>
        </div>
      </div>

      {/* Collapsible JSON-RPC payload */}
      <div className="pt-0.5">
        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          className="inline-flex items-center gap-1 text-[9.5px] font-mono text-[#64748b] dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
        >
          {showRaw ? (
            <ChevronDown className="w-3 h-3" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3 h-3" aria-hidden="true" />
          )}
          JSON-RPC payload
        </button>
        {showRaw && (
          <div className="mt-1.5 grid grid-cols-1 gap-1.5 text-[9px] font-mono">
            <pre className="rounded-md bg-black/[0.04] dark:bg-black/35 border border-black/[0.06] dark:border-white/[0.08] p-2 overflow-x-auto max-h-32 text-[#334155] dark:text-slate-300">
              {`→ REQUEST\n${JSON.stringify(entry.rawRequest, null, 2)}`}
            </pre>
            <pre className="rounded-md bg-black/[0.04] dark:bg-black/35 border border-black/[0.06] dark:border-white/[0.08] p-2 overflow-x-auto max-h-40 text-[#334155] dark:text-slate-300">
              {`← RESPONSE\n${JSON.stringify(entry.rawResponse, null, 2)}`}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};

export const AgentLinkFeed: React.FC = () => {
  const [entries, setEntries] = useState<AgentLinkEntry[]>(() => loadAgentLinkFeed());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const sync = () => setEntries(loadAgentLinkFeed());
    sync();
    window.addEventListener(AGENT_LINK_EVENT, sync);
    return () => window.removeEventListener(AGENT_LINK_EVENT, sync);
  }, []);

  const handleSyncPing = async () => {
    if (syncing) return;
    setSyncing(true);
    dispatchSutraMoodPulse('working', 8000);
    try {
      const outcome = await callSuksmaMcp({
        tool: 'get_quantum_capabilities',
        args: {},
        displayLabel: 'get_quantum_capabilities()',
      });
      dispatchSutraMoodPulse(outcome.mood, 18_000);
      appendAgentLinkEntry({
        source: outcome.source,
        toolName: outcome.toolName,
        kanaPrompt: 'Sync check: confirm active solver & methods over MCP.',
        sutraSummary: outcome.summaryText,
        sutraMood: outcome.mood,
        latencyMs: outcome.latencyMs,
        ok: outcome.ok,
        receiptStatus: outcome.receiptStatus,
        rawRequest: outcome.rawRequest,
        rawResponse: outcome.rawResponse,
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div data-testid="agent-link-feed" className="flex flex-col flex-1 min-h-0 gap-2">
      <div className="flex items-center justify-between gap-2 px-0.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Link2 className="w-3.5 h-3.5 text-sky-500 shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-[#0f172a] dark:text-[#f1f5f9] truncate">
            Kaṇa
          </span>
          <ArrowRight className="w-3 h-3 text-[#64748b] shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-[#0f172a] dark:text-[#f1f5f9] truncate">
            Sūtra
          </span>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full border border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300">
            /api/mcp
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="agent-link-sync-btn"
            onClick={() => void handleSyncPing()}
            disabled={syncing}
            title="Run a live MCP capability ping between Kaṇa and Sūtra"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-black/[0.09] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] hover:border-sky-500/50 text-[9.5px] font-mono text-[#334155] dark:text-slate-200 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Sync
          </button>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={clearAgentLinkFeed}
              title="Clear Agent Link feed"
              aria-label="Clear Agent Link feed"
              className="p-1 rounded-md text-[#64748b] hover:text-rose-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5" data-lenis-prevent>
        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/[0.12] dark:border-white/[0.14] bg-black/[0.02] dark:bg-white/[0.02] px-3 py-5 text-center space-y-2">
            <div className="flex items-center justify-center gap-2">
              <KanaMascot mood="invite" size={38} />
              <ArrowRight className="w-3.5 h-3.5 text-[#64748b]" aria-hidden="true" />
              <SutraAvatar mood="idle" size={38} expandOnHover />
            </div>
            <div className="text-[11px] font-display font-semibold text-[#0f172a] dark:text-white">
              Direct MCP Agent Link
            </div>
            <p className="text-[10px] font-mono text-[#64748b] dark:text-slate-400 leading-relaxed">
              Calculations and lookups from Kaṇa call Sūtra&apos;s <code className="text-sky-600 dark:text-sky-300">/api/mcp</code> oracle directly — without hijacking your main chat box. Hit <strong>Sync</strong> to test the link live.
            </p>
          </div>
        ) : (
          [...entries].reverse().map((entry) => <AgentLinkCard key={entry.id} entry={entry} />)
        )}
      </div>
    </div>
  );
};
