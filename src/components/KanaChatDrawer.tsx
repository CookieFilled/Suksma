import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Compass, Send, ShieldAlert, ShieldCheck, Trash2, X } from 'lucide-react';
import { KanaMascot, type KanaMood } from './KanaMascot';
import { SutraAvatar, type SutraMood } from './SutraAvatar';
import { getActiveTabByokSummary } from '../utils/byokProviders';
import {
  appendAgentLinkEntry,
  callSuksmaMcp,
  dispatchOpenAgentLink,
  dispatchSutraMoodPulse,
  looksLikeUnfinishedPromise,
  parseMcpPromptIntent,
  type ReceiptCheckState,
} from '../utils/mcpClient';
import {
  appendSharedLog,
  auditKanaReplyForUnverifiedNumbers,
  buildKanaSystemPrompt,
  buildVerifiedEvidenceText,
  clearSharedLog,
  extractBubbleText,
  loadSharedLog,
  matchLocalUiGuide,
  parseDelegationToken,
  parseUiGuideToken,
  redactApiKeys,
  resolveForwardedSutraTask,
  SHARED_LAB_LOG_EVENT,
  shouldDelegateToSutra,
  stripRoutingPrefix,
  stripUiGuideToken,
  syncSutraDomToSharedLog,
  type SharedMemoryEntry,
  type UiGuideAction,
} from '../utils/kanaBridge';
import type { CalculationOutput } from '../types/quantum';

interface KanaChatMessage {
  id: string;
  role: 'user' | 'kana' | 'bridge' | 'sutra' | 'guide';
  text: string;
  guardBlocked?: boolean;
  viaSource?: 'mcp' | 'byo' | 'nsdeploy';
  toolName?: string;
  receiptStatus?: ReceiptCheckState;
  latencyMs?: number;
  sutraMood?: SutraMood;
  sutraOk?: boolean;
  sutraPending?: boolean;
}

interface KanaChatDrawerProps {
  active: boolean;
  open: boolean;
  hiddenForTour: boolean;
  shiftRightPx?: number;
  latestCalculation: CalculationOutput | null;
  defaultModel?: string;
  onClose: () => void;
  onEnsureSutraOpen: () => void;
  onUiGuide: (action: UiGuideAction) => void;
  onCalculationResult?: (calc: CalculationOutput) => void;
}

const KANA_MESSAGES_KEY = 'suksma_kana_messages_v1';
const MAX_KANA_MESSAGES = 40;
const VALID_KANA_ROLES = new Set<KanaChatMessage['role']>([
  'user',
  'kana',
  'bridge',
  'sutra',
  'guide',
]);
const DEFAULT_WELCOME_MESSAGE: KanaChatMessage = {
  id: 'kana-welcome',
  role: 'kana',
  text: "Hiya! Ask me to explain quantum concepts simply, or ask me about anything Sūtra just calculated. Need real numbers? I'll pass it straight to Sūtra — I never guess!",
};

function loadKanaMessages(): KanaChatMessage[] {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return [DEFAULT_WELCOME_MESSAGE];
    }
    const raw = window.sessionStorage.getItem(KANA_MESSAGES_KEY);
    if (!raw) return [DEFAULT_WELCOME_MESSAGE];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [DEFAULT_WELCOME_MESSAGE];
    const valid = parsed
      .filter(
        (m): m is KanaChatMessage =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          typeof m.text === 'string' &&
          VALID_KANA_ROLES.has(m.role)
      )
      .slice(-MAX_KANA_MESSAGES);
    return valid.length > 0 ? valid : [DEFAULT_WELCOME_MESSAGE];
  } catch {
    return [DEFAULT_WELCOME_MESSAGE];
  }
}

function saveKanaMessages(messages: KanaChatMessage[]): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (messages.length === 1 && messages[0].id === DEFAULT_WELCOME_MESSAGE.id) {
      window.sessionStorage.removeItem(KANA_MESSAGES_KEY);
      return;
    }
    const sanitized = messages.slice(-MAX_KANA_MESSAGES).map((m) => ({
      ...m,
      text: redactApiKeys(m.text),
    }));
    window.sessionStorage.setItem(KANA_MESSAGES_KEY, JSON.stringify(sanitized));
  } catch {
    /* ignore storage errors */
  }
}

function makeMsgId(): string {
  return `k_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function callKanaLlm(
  userPrompt: string,
  sharedLog: SharedMemoryEntry[],
  activeCalc: CalculationOutput | null,
  defaultModel: string
): Promise<string> {
  const byok = getActiveTabByokSummary();
  const baseUrl = byok.isActive ? byok.router.replace(/\/+$/, '') : '/api/llm/v1';
  const model = byok.isActive && byok.model ? byok.model : defaultModel;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (byok.isActive && byok.key) {
    headers.Authorization = `Bearer ${byok.key}`;
  }
  if (byok.isActive && /api\.anthropic\.com/i.test(baseUrl)) {
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  }

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    // ZERO `tools` array: Kaṇa literally has zero access to PySCF, PubChem, PDFs, or site actions.
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: 'system', content: buildKanaSystemPrompt(sharedLog, activeCalc) },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(errText.slice(0, 140) || `HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('Empty reply from LLM.');
  }
  return content;
}

function getCompletedBotNodes(msgsEl: HTMLElement): HTMLElement[] {
  return Array.from(msgsEl.querySelectorAll<HTMLElement>('.ns-msg.bot')).filter(
    (node) =>
      !node.classList.contains('ns-turn-status') &&
      !node.classList.contains('ns-consent') &&
      !node.classList.contains('ns-linker') &&
      !node.classList.contains('ns-widget')
  );
}

function looksLikeRuntimeError(text: string): boolean {
  return /\b(llm error|llm routing error|http\s*[45]\d\d|timed out|the agent turn ended without|failed to fetch|network error|unsupported or invalid chemical system)\b/i.test(
    text
  );
}

/**
 * Dispatches a real visible request into Sūtra's live nsDeploy panel and awaits her
 * completed response without modifying any vendored file under public/runtime/.
 */
async function sendToSutraAndAwaitReply(promptText: string): Promise<
  { ok: true; reply: string; isError?: boolean } | { ok: false; error: string }
> {
  // Ensure Sūtra's Chat tab is visible so the user can watch the turn live (and wait briefly for mount).
  const chatTab = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#agent-network [role="tab"]')
  ).find((btn) => btn.textContent?.trim() === 'Chat');
  if (chatTab && chatTab.getAttribute('aria-selected') !== 'true') {
    chatTab.click();
  }

  let input: HTMLTextAreaElement | HTMLInputElement | null = null;
  let sendBtn: HTMLButtonElement | null = null;
  let inputBar: HTMLElement | null = null;
  let msgsEl: HTMLElement | null = null;

  for (let i = 0; i < 6; i++) {
    input = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '#agent-app #ns-input, #agent-app .ns-input, #agent-app textarea, #agent-app input[type="text"]'
    );
    sendBtn = document.querySelector<HTMLButtonElement>(
      '#agent-app #ns-send, #agent-app .ns-send, #agent-app button[type="submit"]'
    );
    inputBar = document.querySelector<HTMLElement>('#agent-app .ns-inputbar');
    msgsEl = document.querySelector<HTMLElement>('#agent-app #ns-msgs');
    if (input && sendBtn && msgsEl) break;
    await new Promise((r) => window.setTimeout(r, 120));
  }

  if (!input || !sendBtn || !msgsEl) {
    return { ok: false, error: "Sūtra's panel isn't ready yet — open the right sidebar first." };
  }
  if (inputBar?.dataset.turnActive === 'true') {
    return { ok: false, error: 'Sūtra is mid-calculation right now — give her a second!' };
  }
  if (input.value.trim()) {
    return {
      ok: false,
      error: "You have an unsent draft in Sūtra's input box — send or clear it first so I don't overwrite your message!",
    };
  }

  const prevNodes = getCompletedBotNodes(msgsEl);
  const prevCount = prevNodes.length;
  const prevLastNode = prevNodes[prevNodes.length - 1] ?? null;

  input.value = promptText;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  sendBtn.click();

  const startedAt = Date.now();
  let sawActive = false;

  while (Date.now() - startedAt < 90_000) {
    await new Promise((r) => window.setTimeout(r, 250));
    const isNowActive = inputBar?.dataset.turnActive === 'true';
    if (isNowActive) sawActive = true;

    const botNodes = getCompletedBotNodes(msgsEl);
    const lastNode = botNodes[botNodes.length - 1] ?? null;
    const hasNewReply =
      lastNode !== null && (botNodes.length > prevCount || lastNode !== prevLastNode);
    if (hasNewReply && !isNowActive) {
      const latestText = extractBubbleText(lastNode);
      if (latestText) {
        syncSutraDomToSharedLog(msgsEl);
        return { ok: true, reply: latestText, isError: looksLikeRuntimeError(latestText) };
      }
    }
    // Safety exit if turn ended quickly without appending a new node.
    if (sawActive && !isNowActive && Date.now() - startedAt > 1200) {
      const latestNodes = getCompletedBotNodes(msgsEl);
      const latest = latestNodes[latestNodes.length - 1] ?? null;
      if (latest && (latestNodes.length > prevCount || latest !== prevLastNode)) {
        syncSutraDomToSharedLog(msgsEl);
        const txt = extractBubbleText(latest);
        return { ok: true, reply: txt, isError: looksLikeRuntimeError(txt) };
      }
      return { ok: false, error: 'Sūtra finished without returning text — check her panel.' };
    }
  }

  return { ok: false, error: 'Timed out waiting for Sūtra — check her panel on the right.' };
}

export const KanaChatDrawer: React.FC<KanaChatDrawerProps> = ({
  active,
  open,
  hiddenForTour,
  shiftRightPx,
  latestCalculation,
  defaultModel = 'gemini-3.5-flash-lite',
  onClose,
  onEnsureSutraOpen,
  onUiGuide,
  onCalculationResult,
}) => {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<KanaMood>('invite');
  const [sharedCount, setSharedCount] = useState<number>(() => loadSharedLog().length);
  const [messages, setMessages] = useState<KanaChatMessage[]>(() => loadKanaMessages());
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveKanaMessages(messages);
  }, [messages]);

  useEffect(() => {
    const sync = () => setSharedCount(loadSharedLog().length);
    sync();
    window.addEventListener(SHARED_LAB_LOG_EVENT, sync);
    return () => window.removeEventListener(SHARED_LAB_LOG_EVENT, sync);
  }, []);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, busy]);

  const runKanaFollowUp = async (
    originalUserPrompt: string,
    sutraReplyText: string,
    calcForEvidence: CalculationOutput | null
  ) => {
    const latestLog = loadSharedLog();
    const evidence = buildVerifiedEvidenceText(latestLog, calcForEvidence);
    try {
      const followUp = await callKanaLlm(
        `The user asked: "${originalUserPrompt}". Sūtra just returned this verified reply: "${sutraReplyText.slice(0, 500)}". Give a warm, super brief (1–2 sentences) plain-English reaction or tip. Do NOT invent any number not literally inside Sūtra's reply, and do NOT emit [[UI_GUIDE:...]] or [[ASK_SUTRA:...]] tokens.`,
        latestLog,
        calcForEvidence,
        defaultModel
      );
      const token = parseDelegationToken(followUp);
      const cleanFollowUp = stripUiGuideToken(followUp);
      const check =
        !token && cleanFollowUp
          ? auditKanaReplyForUnverifiedNumbers(cleanFollowUp, `${evidence}\n${sutraReplyText}`)
          : { safe: false, flaggedTokens: [] };
      if (!token && cleanFollowUp && check.safe) {
        appendSharedLog('kana', cleanFollowUp, 'kana-chat', false);
        setMessages((prev) => [...prev, { id: makeMsgId(), role: 'kana', text: cleanFollowUp }]);
      }
      setMood('happy');
    } catch {
      // Sūtra's exact verified result is already displayed cleanly above!
      setMood('happy');
    }
  };

  const bridgeThroughSutra = async (
    originalUserPrompt: string,
    sutraTask: string,
    guardBlocked = false
  ) => {
    const cleanTask = stripRoutingPrefix(sutraTask);
    const mcpPlan =
      parseMcpPromptIntent(originalUserPrompt) ??
      parseMcpPromptIntent(cleanTask, originalUserPrompt);

    // PATH A: Direct Streamable HTTP MCP backchannel (zero #ns-input hijacking!).
    if (mcpPlan) {
      setMood('excited');
      setMessages((prev) => [
        ...prev,
        {
          id: makeMsgId(),
          role: 'bridge',
          guardBlocked,
          text: guardBlocked
            ? `Caught an unverified number — checking via MCP: ${mcpPlan.displayLabel}`
            : `Calling Sūtra directly via MCP: ${mcpPlan.displayLabel}`,
        },
      ]);

      dispatchSutraMoodPulse(
        mcpPlan.tool === 'compare_molecules' ? 'analyzing' : 'working',
        12_000
      );
      const outcome = await callSuksmaMcp(mcpPlan);
      dispatchSutraMoodPulse(outcome.mood, 40_000);

      if (outcome.calculation && onCalculationResult) {
        onCalculationResult(outcome.calculation);
      }

      appendAgentLinkEntry({
        source: outcome.source,
        toolName: outcome.toolName,
        kanaPrompt: cleanTask,
        sutraSummary: outcome.summaryText,
        sutraMood: outcome.mood,
        latencyMs: outcome.latencyMs,
        ok: outcome.ok,
        engineMode: outcome.engineMode,
        validationStatus: outcome.validationStatus,
        receiptStatus: outcome.receiptStatus,
        receiptId: outcome.receiptId,
        receiptReason: outcome.receiptReason,
        rawRequest: outcome.rawRequest,
        rawResponse: outcome.rawResponse,
      });

      appendSharedLog('sutra', outcome.summaryText, 'sutra-chat', outcome.ok);

      setMessages((prev) => [
        ...prev,
        {
          id: makeMsgId(),
          role: 'sutra',
          text: outcome.summaryText,
          viaSource: outcome.source,
          toolName: outcome.toolName,
          receiptStatus: outcome.receiptStatus,
          latencyMs: outcome.latencyMs,
          sutraMood: outcome.mood,
          sutraOk: outcome.ok,
        },
      ]);

      if (!outcome.ok) {
        setMood('curious');
        return;
      }
      await runKanaFollowUp(
        originalUserPrompt,
        outcome.summaryText,
        outcome.calculation ?? latestCalculation
      );
      return;
    }

    // PATH B: Visible Sūtra nsDeploy pane (Report PDF, full benchmark consent, UI actions, CiteGuard).
    setMood('excited');
    setMessages((prev) => [
      ...prev,
      {
        id: makeMsgId(),
        role: 'bridge',
        guardBlocked,
        text: guardBlocked
          ? `Caught an unverified number — relaying to Sūtra's pane: "${cleanTask}"`
          : `Passing this action to Sūtra's pane: "${cleanTask}"`,
      },
    ]);

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    onEnsureSutraOpen();
    const relayMessage = `[user request · relayed by Kaṇa] ${cleanTask}`;
    const bridgeRes = await sendToSutraAndAwaitReply(relayMessage);
    const relayMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));

    if (!bridgeRes.ok) {
      setMood('curious');
      setMessages((prev) => [
        ...prev,
        { id: makeMsgId(), role: 'kana', text: bridgeRes.error },
      ]);
      return;
    }

    const isUnfinished = !bridgeRes.isError && looksLikeUnfinishedPromise(bridgeRes.reply);
    appendAgentLinkEntry({
      source: 'nsdeploy',
      toolName: 'nsdeploy_relay',
      kanaPrompt: cleanTask,
      sutraSummary: bridgeRes.reply,
      sutraMood: bridgeRes.isError ? 'stern' : isUnfinished ? 'skeptical' : 'amused',
      latencyMs: relayMs,
      ok: !bridgeRes.isError && !isUnfinished,
      receiptStatus: 'none',
      rawRequest: { channel: 'nsdeploy-panel', message: relayMessage },
      rawResponse: { reply: bridgeRes.reply, isError: Boolean(bridgeRes.isError), unfinishedPromise: isUnfinished },
    });

    // Show Sūtra's exact output — honestly flagged if she replied without calling a tool!
    setMessages((prev) => [
      ...prev,
      {
        id: makeMsgId(),
        role: 'sutra',
        text: bridgeRes.reply,
        viaSource: 'nsdeploy',
        toolName: 'nsdeploy_relay',
        latencyMs: relayMs,
        sutraMood: bridgeRes.isError ? 'stern' : isUnfinished ? 'skeptical' : 'amused',
        sutraOk: !bridgeRes.isError,
        sutraPending: isUnfinished,
      },
    ]);

    if (bridgeRes.isError || isUnfinished) {
      setMood('curious');
      return;
    }

    await runKanaFollowUp(originalUserPrompt, bridgeRes.reply, latestCalculation);
  };

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || busy) return;

    setInput('');
    setBusy(true);
    setMood('curious');

    const msgsEl = document.querySelector<HTMLElement>('#agent-app #ns-msgs');
    if (msgsEl) syncSutraDomToSharedLog(msgsEl);

    appendSharedLog('user', text, 'kana-chat', false);
    setMessages((prev) => [...prev, { id: makeMsgId(), role: 'user', text }]);

    try {
      // UI GUIDE SHORTCUT (0 ms, allowlisted navigation & highlight only — never computes!).
      const localGuide = matchLocalUiGuide(text);
      if (localGuide) {
        onUiGuide(localGuide.action);
        appendSharedLog('kana', localGuide.reply, 'kana-chat', false);
        setMessages((prev) => [
          ...prev,
          { id: makeMsgId(), role: 'guide', text: localGuide.badge },
          { id: makeMsgId(), role: 'kana', text: localGuide.reply },
        ]);
        setMood('happy');
        return;
      }

      // FAIL-SAFE LAYER 1: Deterministic pre-LLM check before Kaṇa's model ever runs.
      const route = shouldDelegateToSutra(text);
      if (route.delegate) {
        await bridgeThroughSutra(text, text, false);
        return;
      }

      const logSnapshot = loadSharedLog();
      const rawReply = await callKanaLlm(text, logSnapshot, latestCalculation, defaultModel);

      // FAIL-SAFE LAYER 2: Kaṇa voluntarily delegates using zero-tools ASK_SUTRA token.
      const delegatedTask = parseDelegationToken(rawReply);
      if (delegatedTask) {
        await bridgeThroughSutra(text, resolveForwardedSutraTask(text, delegatedTask), false);
        return;
      }

      // Allowlisted UI-guide token from Kaṇa's LLM (strictly inside /workbench, stripped cleanly).
      const uiAction = parseUiGuideToken(rawReply);
      const cleanReply = stripUiGuideToken(rawReply);

      // FAIL-SAFE LAYER 3: Post-LLM firewall blocks ANY unverified chemistry number!
      const evidence = buildVerifiedEvidenceText(logSnapshot, latestCalculation);
      const audit = auditKanaReplyForUnverifiedNumbers(cleanReply, evidence);
      if (!audit.safe) {
        await bridgeThroughSutra(text, text, true);
        return;
      }

      if (uiAction) {
        onUiGuide(uiAction);
        setMessages((prev) => [
          ...prev,
          {
            id: makeMsgId(),
            role: 'guide',
            text: uiAction.label
              ? `Pointed to → ${uiAction.label}`
              : uiAction.tab
                ? `Opened ${uiAction.tab} tab`
                : 'Updated workbench view',
          },
        ]);
      }

      if (cleanReply) {
        appendSharedLog('kana', cleanReply, 'kana-chat', false);
        setMessages((prev) => [...prev, { id: makeMsgId(), role: 'kana', text: cleanReply }]);
      }
      setMood('happy');
    } catch (err) {
      setMood('curious');
      setMessages((prev) => [
        ...prev,
        {
          id: makeMsgId(),
          role: 'kana',
          text: `Oops, couldn't reach the LLM right now (${err instanceof Error ? err.message.slice(0, 90) : 'network error'}). Try asking Sūtra directly on the right!`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    clearSharedLog();
    try {
      window.sessionStorage?.removeItem(KANA_MESSAGES_KEY);
    } catch {
      /* ignore storage errors */
    }
    setMessages([
      {
        id: makeMsgId(),
        role: 'kana',
        text: "Fresh lab notebook! I'm still Kaṇa — ask me concepts anytime, or I'll call Sūtra whenever real math is needed.",
      },
    ]);
    setMood('invite');
  };

  if (!active || hiddenForTour || !open) return null;

  const applyShift =
    Boolean(shiftRightPx) &&
    (typeof window === 'undefined' || window.innerWidth >= 1024);

  return (
    <div
      style={applyShift && shiftRightPx ? ({ left: shiftRightPx } as React.CSSProperties) : undefined}
      className="fixed bottom-9 left-3 lg:left-[56px] z-[80] flex flex-col items-start transition-[left] duration-200 ease-out"
    >
      <AnimatePresence>
        {open && (
          <motion.section
            key="kana-drawer"
            data-testid="kana-chat-drawer"
            data-lenis-prevent
            aria-label="Talk to Kaṇa tutor"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="w-[min(352px,calc(100vw-32px))] h-[min(470px,calc(100vh-120px))] rounded-2xl border border-black/[0.12] dark:border-white/[0.15] bg-white/95 dark:bg-[#0b1220]/96 backdrop-blur-xl shadow-[0_24px_64px_-20px_rgba(139,92,246,0.52)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-3 py-2.5 border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-2 shrink-0 bg-gradient-to-r from-violet-500/10 via-sky-500/10 to-pink-500/10">
              <div className="flex items-center gap-2 min-w-0">
                <KanaMascot mood={mood} size={42} className="-my-1 -ml-1" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-display font-bold text-[#0f172a] dark:text-white">
                      Kaṇa (कण)
                    </span>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                      Guide · No compute
                    </span>
                  </div>
                  <div className="text-[9.5px] font-mono text-[#64748b] dark:text-slate-400 truncate">
                    Tutor · Shared log: {sharedCount} {sharedCount === 1 ? 'note' : 'notes'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={handleClear}
                  title="Clear shared lab log"
                  aria-label="Clear shared lab log"
                  className="p-1.5 rounded-md text-[#64748b] hover:text-rose-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Kaṇa chat"
                  className="p-1.5 rounded-md text-[#64748b] hover:text-[#0f172a] dark:text-slate-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={listRef}
              data-lenis-prevent
              className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 text-[11.5px] leading-relaxed"
            >
              {messages.map((m) => {
                if (m.role === 'user') {
                  return (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-r from-[#2563eb] to-[#4f46e5] text-white px-3 py-1.5 shadow-sm">
                        {m.text}
                      </div>
                    </div>
                  );
                }
                if (m.role === 'guide') {
                  return (
                    <div
                      key={m.id}
                      data-testid="kana-guide-badge"
                      className="rounded-xl px-2.5 py-1.5 text-[10.5px] font-mono flex items-center gap-1.5 border bg-violet-500/10 border-violet-500/30 text-violet-800 dark:text-violet-200"
                    >
                      <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{m.text}</span>
                    </div>
                  );
                }
                if (m.role === 'bridge') {
                  return (
                    <div
                      key={m.id}
                      data-testid={m.guardBlocked ? 'kana-guard-blocked' : 'kana-bridge-notice'}
                      className={`rounded-xl px-2.5 py-1.5 text-[10.5px] font-mono flex items-start gap-1.5 border ${
                        m.guardBlocked
                          ? 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
                          : 'bg-sky-500/10 border-sky-500/30 text-sky-800 dark:text-sky-200'
                      }`}
                    >
                      {m.guardBlocked ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>{m.text}</span>
                    </div>
                  );
                }
                if (m.role === 'sutra') {
                  const isRefused = m.sutraOk === false;
                  const isPending = Boolean(m.sutraPending);
                  const isUnimpressed = isRefused && m.sutraMood === 'unimpressed';
                  return (
                    <div
                      key={m.id}
                      data-testid="kana-sutra-card"
                      className={`rounded-xl border px-3 py-2 space-y-1.5 text-[#0f172a] dark:text-slate-100 ${
                        isUnimpressed
                          ? 'border-violet-500/35 bg-violet-500/[0.08]'
                          : isPending
                            ? 'border-amber-500/35 bg-amber-500/[0.08]'
                            : isRefused
                              ? 'border-rose-500/35 bg-rose-500/[0.08]'
                              : 'border-emerald-500/30 bg-emerald-500/[0.08]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div
                          className={`flex items-center gap-1.5 text-[9.5px] font-mono font-semibold ${
                            isUnimpressed
                              ? 'text-violet-700 dark:text-violet-300'
                              : isPending
                                ? 'text-amber-700 dark:text-amber-300'
                                : isRefused
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <SutraAvatar mood={m.sutraMood ?? 'idle'} size={18} expandOnHover />
                          {isRefused || isPending ? (
                            <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>
                            {isUnimpressed
                              ? 'Refused by Sūtra'
                              : isPending
                                ? 'No tool result returned'
                                : isRefused
                                  ? 'Error from Sūtra'
                                  : 'Verified by Sūtra'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[8.5px] font-mono">
                          {m.viaSource && (
                            <span className="px-1.5 py-0.2 rounded-full border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 uppercase">
                              {m.viaSource === 'mcp' ? 'MCP' : m.viaSource === 'byo' ? 'BYO' : 'Relay'}
                            </span>
                          )}
                          {m.receiptStatus === 'valid' && (
                            <span className="px-1.5 py-0.2 rounded-full border border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Ed25519
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-[10.5px] font-mono leading-relaxed">{m.text}</p>
                      <button
                        type="button"
                        data-testid="open-agent-link-btn"
                        onClick={() => {
                          onEnsureSutraOpen();
                          dispatchOpenAgentLink();
                        }}
                        className="inline-flex items-center gap-1 text-[9px] font-mono text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                      >
                        Inspect in Agent Link →
                      </button>
                    </div>
                  );
                }
                return (
                  <div key={m.id} className="flex justify-start">
                    <div className="max-w-[90%] rounded-2xl rounded-bl-sm border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.035] dark:bg-white/[0.05] text-[#0f172a] dark:text-slate-100 px-3 py-1.5 whitespace-pre-wrap break-words">
                      {m.text}
                    </div>
                  </div>
                );
              })}

              {busy && (
                <div className="text-[10.5px] font-mono text-[#64748b] dark:text-slate-400 animate-pulse px-1">
                  Kaṇa is thinking…
                </div>
              )}
            </div>

            {/* Quick starters */}
            {messages.length <= 1 && !busy && (
              <div className="px-3 pb-1.5 flex flex-wrap gap-1 shrink-0">
                {['How do I run a benchmark?', 'Where is my benchmark?', 'What is a HOMO-LUMO gap?'].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSend(q)}
                    className="px-2 py-0.5 rounded-full border border-black/[0.1] dark:border-white/[0.14] bg-black/[0.03] dark:bg-white/[0.05] hover:border-[#8b5cf6]/55 text-[10px] font-mono text-[#334155] dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="p-2.5 border-t border-black/[0.08] dark:border-white/[0.1] flex items-center gap-1.5 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Kaṇa (auto-asks Sūtra for math)…"
                disabled={busy}
                className="ide-input flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-sans"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message to Kaṇa"
                className="qb-interactive rainbow-cta-btn p-2 rounded-lg disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};
