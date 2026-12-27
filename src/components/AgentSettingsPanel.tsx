import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  applyByokSetupToTab,
  deleteByokProfile,
  detectProviderForKey,
  findProviderByRouter,
  getActiveTabByokSummary,
  getOpenRouterManageUrl,
  getProviderById,
  GRID_PROVIDERS,
  loadByokStore,
  LOCAL_ENDPOINT_PRESETS,
  resetTabToSiteDefault,
  selectByokProfile,
  testAndFetchProviderModels,
  upsertByokProfile,
  type ByokProfile,
  type ByokProviderId,
  type ByokStore,
} from '../utils/byokProviders';
import { deriveRosterStatuses, type AgentTraceState } from '../utils/agentTrace';
import { ByoComputeCard } from './ByoComputeCard';

interface HealthSummary {
  solver: string;
  iodata: string | null;
  model: string;
  proxyReady: boolean;
}

interface AgentSettingsPanelProps {
  healthSummary: HealthSummary | null;
  statusText: string;
  bootedOk: boolean;
  traceState: AgentTraceState;
  focusByokSignal?: number;
  onOpenAgentsTab: () => void;
  onConnectOpenRouter: () => boolean;
}

type SettingsMode = 'site' | 'byok';

const QuantumOrbitalGlyph: React.FC<{ active: boolean; isByok: boolean }> = ({ active, isByok }) => (
  <div
    aria-hidden="true"
    className="relative w-12 h-12 shrink-0 flex items-center justify-center rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white/70 dark:bg-[#0f172a]/70 overflow-hidden"
  >
    <svg viewBox="0 0 64 64" className="w-11 h-11 overflow-visible">
      <defs>
        <radialGradient id="suksma-nuc-grad" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor={isByok ? '#c4b5fd' : '#7dd3fc'} />
          <stop offset="55%" stopColor={isByok ? '#7c3aed' : '#2563eb'} />
          <stop offset="100%" stopColor={isByok ? '#312e81' : '#0f172a'} />
        </radialGradient>
      </defs>

      {/* Shell 1 */}
      <g className="suksma-orbit-a" style={{ transformOrigin: '32px 32px' }}>
        <ellipse
          cx="32"
          cy="32"
          rx="24"
          ry="9.5"
          fill="none"
          stroke={isByok ? 'rgba(139,92,246,0.45)' : 'rgba(66,133,244,0.45)'}
          strokeWidth="1.2"
          transform="rotate(-28 32 32)"
        />
        <circle
          cx="54"
          cy="22"
          r="2.6"
          fill={isByok ? '#c084fc' : '#38bdf8'}
          className={active ? 'suksma-electron-glow' : ''}
        />
      </g>

      {/* Shell 2 */}
      <g className="suksma-orbit-b" style={{ transformOrigin: '32px 32px' }}>
        <ellipse
          cx="32"
          cy="32"
          rx="24"
          ry="9.5"
          fill="none"
          stroke="rgba(52,168,83,0.42)"
          strokeWidth="1.2"
          transform="rotate(34 32 32)"
        />
        <circle cx="14" cy="20" r="2.3" fill="#34d399" />
      </g>

      {/* Shell 3 */}
      <g className="suksma-orbit-c" style={{ transformOrigin: '32px 32px' }}>
        <ellipse
          cx="32"
          cy="32"
          rx="24"
          ry="8.5"
          fill="none"
          stroke="rgba(251,188,5,0.34)"
          strokeWidth="1"
          transform="rotate(90 32 32)"
        />
        <circle cx="32" cy="8" r="2" fill="#fbbf24" />
      </g>

      {/* Nucleus */}
      <circle cx="32" cy="32" r="5.5" fill="url(#suksma-nuc-grad)" />
      <circle cx="30.2" cy="30.2" r="1.4" fill="rgba(255,255,255,0.75)" />
    </svg>
  </div>
);

export const AgentSettingsPanel: React.FC<AgentSettingsPanelProps> = ({
  healthSummary,
  statusText,
  bootedOk,
  traceState,
  focusByokSignal = 0,
  onOpenAgentsTab,
  onConnectOpenRouter,
}) => {
  const activeTabSetup = useMemo(() => getActiveTabByokSummary(), []);
  const [store, setStore] = useState<ByokStore>(() => loadByokStore());
  const [mode, setMode] = useState<SettingsMode>(() => (activeTabSetup.isActive ? 'byok' : 'site'));

  const initialProviderId: ByokProviderId =
    activeTabSetup.providerId ??
    (healthSummary && !healthSummary.proxyReady ? 'openai' : 'openai');
  const initialProvider = getProviderById(initialProviderId);

  const [selectedProfileId, setSelectedProfileId] = useState<string>(store.selectedId);
  const [providerId, setProviderId] = useState<ByokProviderId>(initialProviderId);
  const [apiKey, setApiKey] = useState<string>(activeTabSetup.key || '');
  const [model, setModel] = useState<string>(activeTabSetup.model || initialProvider.defaultModel);
  const [routerUrl, setRouterUrl] = useState<string>(activeTabSetup.router || initialProvider.router);
  const [profileName, setProfileName] = useState<string>(
    store.profiles.find((p) => p.id === store.selectedId)?.name || ''
  );
  const [showKey, setShowKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(
    initialProviderId === 'custom' || initialProviderId === 'otari-eu'
  );
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    models?: string[];
  } | null>(null);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const [manageUrl, setManageUrl] = useState<string | null>(null);

  const provider = getProviderById(providerId);
  const detectedProvider = useMemo(() => detectProviderForKey(apiKey), [apiKey]);
  const roster = useMemo(() => deriveRosterStatuses(traceState), [traceState]);

  useEffect(() => {
    if (focusByokSignal > 0) {
      setMode('byok');
    }
  }, [focusByokSignal]);

  useEffect(() => {
    let alive = true;
    if (apiKey.trim().startsWith('sk-or-')) {
      void getOpenRouterManageUrl(apiKey).then((u) => {
        if (alive) setManageUrl(u);
      });
    } else if (apiKey.trim().startsWith('otk_')) {
      setManageUrl('https://otari.ai/dashboard#/keys');
    } else {
      setManageUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [apiKey]);

  const handleConnectOpenRouter = () => {
    const started = onConnectOpenRouter();
    if (!started) {
      setMode('byok');
      setFeedback({
        text: 'OpenRouter OAuth requires HTTPS (or localhost) in its own browser tab. You can still paste an sk-or- key below.',
        tone: 'warn',
      });
    }
  };
  const handleSelectProvider = (nextId: ByokProviderId) => {
    const def = getProviderById(nextId);
    setProviderId(nextId);
    setRouterUrl(def.router);
    setModel(def.defaultModel);
    setFetchedModels([]);
    setTestResult(null);
    setFeedback(null);
    if (nextId === 'custom' || nextId === 'otari-eu') {
      setAdvancedOpen(true);
    }
    if (!profileName.trim() || GRID_PROVIDERS.some((p) => p.name === profileName.trim())) {
      setProfileName(def.name);
    }
  };

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    setTestResult(null);
    setFeedback(null);
    const detected = detectProviderForKey(val);
    if (detected && detected.id !== providerId) {
      setProviderId(detected.id);
      setRouterUrl(detected.router);
      setModel(detected.defaultModel);
      setFetchedModels([]);
      if (detected.id === 'otari-eu') setAdvancedOpen(true);
      setFeedback({
        text: `Auto-detected ${detected.name} key · router & default model updated.`,
        tone: 'ok',
      });
    }
  };

  const handleLoadProfile = (id: string) => {
    setSelectedProfileId(id);
    setTestResult(null);
    setFeedback(null);
    if (!id) {
      setProfileName('');
      return;
    }
    const nextStore = selectByokProfile(id);
    setStore(nextStore);
    const found: ByokProfile | undefined = nextStore.profiles.find((p) => p.id === id);
    if (!found) return;
    const matched = findProviderByRouter(found.router) || detectProviderForKey(found.key);
    setProviderId(matched?.id ?? 'custom');
    setApiKey(found.key);
    setRouterUrl(found.router);
    setModel(found.model || matched?.defaultModel || '');
    setProfileName(found.name);
    if ((matched?.id ?? 'custom') === 'custom' || matched?.id === 'otari-eu') {
      setAdvancedOpen(true);
    }
  };

  const handleDeleteProfile = () => {
    if (!selectedProfileId) return;
    const nextStore = deleteByokProfile(selectedProfileId);
    setStore(nextStore);
    setSelectedProfileId(nextStore.selectedId);
    setFeedback({ text: 'Removed saved profile from browser storage.', tone: 'ok' });
  };

  const handleTestModels = async () => {
    const cleanKey = apiKey.trim();
    if (!cleanKey && providerId !== 'custom') {
      setTestResult({ ok: false, message: 'Paste your API key first to test connectivity.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await testAndFetchProviderModels(routerUrl, cleanKey, provider);
    setTesting(false);
    if (!res.ok) {
      setTestResult({ ok: false, message: res.error });
      return;
    }
    setFetchedModels(res.models);
    if (res.models.length > 0 && !res.models.includes(model.trim())) {
      // Keep user's explicit model if it exists in curated list; otherwise pick a sensible tool-capable match.
      if (!provider.suggestedModels.includes(model.trim())) {
        setModel(res.models[0]);
      }
    }
    setTestResult({
      ok: true,
      models: res.models,
      message:
        res.models.length > 0
          ? `Connected in ${res.latencyMs} ms · ${res.models.length} live models loaded.`
          : `Connected in ${res.latencyMs} ms · endpoint accepted key.`,
    });
  };

  const handleApplyByok = () => {
    const cleanKey = apiKey.trim();
    const cleanRouter = routerUrl.trim().replace(/\/+$/, '');
    const cleanModel = model.trim() || provider.defaultModel;
    if (!cleanKey) {
      setFeedback({ text: 'API key is required before applying BYOK.', tone: 'warn' });
      return;
    }
    if (!cleanRouter) {
      setFeedback({ text: 'Provider base URL is required.', tone: 'warn' });
      return;
    }
    if (!cleanModel) {
      setFeedback({ text: 'Model ID is required.', tone: 'warn' });
      return;
    }
    const { store: nextStore, profile } = upsertByokProfile(
      {
        id: selectedProfileId || undefined,
        name: profileName.trim() || provider.name,
        key: cleanKey,
        router: cleanRouter,
        model: cleanModel,
      },
      true
    );
    if (!profile) {
      setFeedback({ text: 'Could not save BYOK profile in this browser.', tone: 'warn' });
      return;
    }
    setStore(nextStore);
    setSelectedProfileId(profile.id);
    applyByokSetupToTab(profile);
    setFeedback({ text: `Activated ${profile.name} (${profile.model}). Reloading runtime…`, tone: 'ok' });
    window.setTimeout(() => {
      window.location.reload();
    }, 220);
  };

  const handleResetToSiteDefault = () => {
    resetTabToSiteDefault();
    setSelectedProfileId('');
    setMode('site');
    setFeedback({ text: 'Switching back to free site Gemini proxy…', tone: 'ok' });
    window.setTimeout(() => {
      window.location.reload();
    }, 180);
  };

  const modelChoices = useMemo(() => {
    const merged = new Set<string>([...provider.suggestedModels, ...fetchedModels]);
    if (model.trim()) merged.add(model.trim());
    return Array.from(merged);
  }, [provider.suggestedModels, fetchedModels, model]);

  const coord = roster.find((r) => r.id === 'quantum_coordinator');
  const calcAgent = roster.find((r) => r.id === 'calculation_specialist');
  const benchAgent = roster.find((r) => r.id === 'benchmark_specialist');
  const peerAgent = roster.find((r) => r.id === 'citeguard_desk');
  const anyRunning = traceState.hasRunning;

  return (
    <div
      data-lenis-prevent
      className="ide-scroll-pane flex-1 min-h-0 flex flex-col gap-2.5 pr-0.5 pb-2"
    >
      {/* 1. Quantum Engine Telemetry Card */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative rounded-lg border border-black/[0.08] dark:border-white/[0.11] bg-gradient-to-br from-white/80 via-sky-50/45 to-violet-50/35 dark:from-[#12192a]/85 dark:via-[#0f172a]/80 dark:to-[#1a1333]/65 backdrop-blur-md p-2.5 overflow-hidden shrink-0"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-8 -right-8 w-24 h-24 rounded-full bg-sky-400/15 dark:bg-sky-400/12 blur-2xl"
        />
        <div className="relative flex items-center gap-2.5">
          <QuantumOrbitalGlyph active={bootedOk} isByok={activeTabSetup.isActive} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-display font-semibold tracking-wide text-[#0f172a] dark:text-[#f8fafc] truncate">
                Quantum Compute Engine
              </span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-mono font-medium shrink-0 ${
                  activeTabSetup.isActive
                    ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    activeTabSetup.isActive ? 'bg-violet-400' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                {activeTabSetup.isActive ? 'BYOK Active' : 'Site Free'}
              </span>
            </div>
            <div
              id="assistant-status"
              role="status"
              title={statusText}
              className="text-[10px] font-mono text-[#475569] dark:text-[#94a3b8] truncate"
            >
              {activeTabSetup.isActive
                ? `${activeTabSetup.providerName} · ${activeTabSetup.model || 'custom'}`
                : statusText}
            </div>
          </div>
        </div>

        {/* 3-cell Quantum Telemetry Strip */}
        <div className="relative mt-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] grid grid-cols-3 gap-1.5 text-[9.5px] font-mono">
          <div className="rounded-md bg-white/60 dark:bg-black/25 border border-black/[0.05] dark:border-white/[0.06] px-1.5 py-1 min-w-0">
            <div className="text-[#64748b] dark:text-[#8b93a6] text-[8.5px] uppercase">Solver</div>
            <div className="text-[#0f172a] dark:text-[#e2e8f0] font-semibold truncate">
              {healthSummary?.solver ?? 'Checking…'}
            </div>
          </div>
          <div className="rounded-md bg-white/60 dark:bg-black/25 border border-black/[0.05] dark:border-white/[0.06] px-1.5 py-1 min-w-0">
            <div className="text-[#64748b] dark:text-[#8b93a6] text-[8.5px] uppercase">Audit</div>
            <div className="text-emerald-700 dark:text-emerald-300 font-semibold truncate">
              {healthSummary?.iodata ? `iodata ${healthSummary.iodata}` : 'Molden'}
            </div>
          </div>
          <a
            href="/agent-mcp.json"
            target="_blank"
            rel="noreferrer"
            className="rounded-md bg-white/60 dark:bg-black/25 border border-black/[0.05] dark:border-white/[0.06] hover:border-[#4285F4]/50 px-1.5 py-1 min-w-0 transition-colors"
          >
            <div className="text-[#64748b] dark:text-[#8b93a6] text-[8.5px] uppercase">MCP</div>
            <div className="text-[#005fb8] dark:text-[#7dd3fc] font-semibold truncate">
              /api/mcp ↗
            </div>
          </a>
        </div>
      </motion.section>

      {/* 2. Interactive Quantum Agent Mesh Card */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-lg border border-black/[0.08] dark:border-white/[0.11] bg-white/65 dark:bg-white/[0.03] backdrop-blur-md p-2.5 shrink-0"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
            <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[#334155] dark:text-[#cbd5e1]">
              Agent Mesh
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAgentsTab}
            className="text-[9.5px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:underline cursor-pointer"
          >
            Live lanes →
          </button>
        </div>

        {/* Top Coordinator Nucleus */}
        <button
          type="button"
          onClick={onOpenAgentsTab}
          className="w-full rounded-md border border-[#4285F4]/35 bg-[#4285F4]/[0.08] dark:bg-[#4285F4]/[0.12] px-2.5 py-1.5 flex items-center justify-between gap-2 hover:border-[#4285F4]/65 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[#4285F4]/20 border border-[#4285F4]/40 text-[#1d4ed8] dark:text-[#7dd3fc] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
              S
            </span>
            <span className="text-left min-w-0">
              <span className="block text-[11px] font-semibold text-[#0f172a] dark:text-[#f8fafc] truncate">
                सूक्ष्म · Sūkṣma Coordinator
              </span>
              <span className="block text-[9.5px] font-mono text-[#475569] dark:text-[#94a3b8] truncate">
                {coord?.callCount ? `${coord.callCount} turns · routes & synthesizes` : 'Routes compute, UI & peer checks'}
              </span>
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              coord?.status === 'running'
                ? 'bg-sky-400 animate-ping'
                : bootedOk
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
            }`}
          />
        </button>

        {/* Animated SVG Covalent Bond Rails */}
        <svg viewBox="0 0 300 26" className="w-full h-[26px] block" aria-hidden="true">
          <path
            d="M 150 0 C 150 13, 50 10, 50 26"
            fill="none"
            stroke="rgba(16,185,129,0.55)"
            strokeWidth="1.4"
            strokeDasharray="4 4"
            className={anyRunning || calcAgent?.status === 'running' ? 'suksma-bond-active' : 'suksma-bond-idle'}
          />
          <path
            d="M 150 0 L 150 26"
            fill="none"
            stroke="rgba(245,158,11,0.55)"
            strokeWidth="1.4"
            strokeDasharray="4 4"
            className={anyRunning || benchAgent?.status === 'running' ? 'suksma-bond-active' : 'suksma-bond-idle'}
          />
          <path
            d="M 150 0 C 150 13, 250 10, 250 26"
            fill="none"
            stroke="rgba(139,92,246,0.55)"
            strokeWidth="1.4"
            strokeDasharray="4 4"
            className={anyRunning || peerAgent?.status === 'running' ? 'suksma-bond-active' : 'suksma-bond-idle'}
          />
          <circle cx="150" cy="2" r="2.2" fill="#4285F4" />
        </svg>

        {/* 3 Child Nodes */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            {
              key: 'calc',
              tag: 'SCF',
              label: 'Compute',
              sub: calcAgent?.callCount ? `${calcAgent.callCount} runs` : 'PySCF',
              color: '#10b981',
              status: calcAgent?.status ?? 'idle',
              external: false,
            },
            {
              key: 'bench',
              tag: '5×2',
              label: 'Bench',
              sub: benchAgent?.callCount ? `${benchAgent.callCount} runs` : 'Suite',
              color: '#f59e0b',
              status: benchAgent?.status ?? 'idle',
              external: false,
            },
            {
              key: 'peer',
              tag: '↗',
              label: 'CiteGuard',
              sub: 'Peer · Consent',
              color: '#8b5cf6',
              status: peerAgent?.status ?? 'idle',
              external: true,
            },
          ].map((node) => (
            <button
              key={node.key}
              type="button"
              onClick={onOpenAgentsTab}
              title={
                node.external
                  ? 'External peer network: citeguard-desk.netlify.app/citeguard_desk (asks consent first)'
                  : `Inspect ${node.label} lane`
              }
              className="rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/55 dark:bg-black/20 hover:border-black/20 dark:hover:border-white/25 px-1.5 py-1.5 text-center transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <span
                  style={{
                    backgroundColor: `${node.color}22`,
                    borderColor: `${node.color}55`,
                    color: node.color,
                  }}
                  className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold border leading-tight"
                >
                  {node.tag}
                </span>
                {node.status === 'running' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                )}
              </div>
              <div className="text-[10px] font-semibold text-[#0f172a] dark:text-[#f1f5f9] truncate">
                {node.label}
              </div>
              <div className="text-[8.5px] font-mono text-[#64748b] dark:text-[#94a3b8] truncate">
                {node.sub}
              </div>
            </button>
          ))}
        </div>
      </motion.section>

      {/* 3. Key Orbital Vault — Multi-Provider OpenAI-Compatible BYOK */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-lg border border-black/[0.08] dark:border-white/[0.11] bg-white/70 dark:bg-white/[0.03] backdrop-blur-md p-2.5 space-y-2.5 shrink-0"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#8b5cf6]" aria-hidden="true" />
            <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[#334155] dark:text-[#cbd5e1]">
              AI Model &amp; Key Vault
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[9px] font-mono text-[#64748b] dark:text-[#94a3b8]">
            <Lock className="w-2.5 h-2.5" aria-hidden="true" />
            Browser-local
          </span>
        </div>

        {/* Mode Switcher: Site Free Proxy | Bring Your Own Key */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-black/[0.05] dark:bg-black/30 border border-black/[0.06] dark:border-white/[0.08]">
          {(
            [
              { id: 'site', label: 'Site Free Proxy', icon: Sparkles },
              { id: 'byok', label: 'BYOK (Your Key)', icon: KeyRound },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(item.id);
                  setFeedback(null);
                }}
                className={`relative py-1.5 px-2 rounded-[5px] inline-flex items-center justify-center gap-1.5 text-[10.5px] font-medium transition-colors z-10 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#0f172a] dark:text-white'
                    : 'text-[#64748b] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-[#e2e8f0]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-vault-mode"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 rounded-[5px] rainbow-glass-pill -z-10"
                  />
                )}
                <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {mode === 'site' ? (
            <motion.div
              key="vault-site"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="space-y-2"
            >
              <div className="rounded-md border border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {healthSummary?.model ?? 'gemini-3.5-flash-lite'}
                  </span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-200">
                    No key needed
                  </span>
                </div>
                <p className="text-[10.5px] leading-snug text-[#334155] dark:text-[#cbd5e1]">
                  {activeTabSetup.isActive
                    ? `Currently overridden by ${activeTabSetup.providerName}. Reset below to resume the free site proxy.`
                    : 'Paid for by सूक्ष्म · Sūkṣma via same-origin Gemini proxy (/api/llm/v1). Tool calls stay grounded in PySCF.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode('byok')}
                  className="qb-interactive rainbow-cta-btn py-1.5 px-2.5 text-[10.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" aria-hidden="true" />
                  Add Your Key
                </button>
                <button
                  type="button"
                  onClick={handleConnectOpenRouter}
                  className="qb-interactive py-1.5 px-2.5 rounded-md border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 text-[10.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3 h-3" aria-hidden="true" />
                  OpenRouter
                </button>
              </div>

              {activeTabSetup.isActive && (
                <button
                  type="button"
                  onClick={handleResetToSiteDefault}
                  className="w-full py-1.5 px-2.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[10.5px] font-mono text-[#334155] dark:text-[#cbd5e1] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset Tab to Site Default
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="vault-byok"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="space-y-2.5"
            >
              {/* One-Click OpenRouter OAuth (Otari OAuth intentionally replaced with honest note) */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={handleConnectOpenRouter}
                  className="qb-interactive w-full py-1.5 px-3 rounded-md border border-indigo-500/45 bg-gradient-to-r from-indigo-600/90 via-violet-600/90 to-sky-600/90 hover:brightness-110 text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  Connect with OpenRouter (OAuth · Free Tier)
                </button>
                <p className="text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] leading-snug">
                  Otari (US &amp; EU) presets are in the provider list below — paste an <code className="text-[#005fb8] dark:text-[#7dd3fc]">otk_</code> key (Otari OAuth returns HTTP 404 upstream).
                </p>
              </div>

              {/* Saved Profiles Selector */}
              {store.profiles.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Saved BYOK setups"
                    value={selectedProfileId}
                    onChange={(e) => handleLoadProfile(e.target.value)}
                    className="ide-input flex-1 min-w-0 px-2 py-1 text-[10.5px] font-mono"
                  >
                    <option value="">New / unsaved setup</option>
                    {store.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.model || 'default'})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleLoadProfile('')}
                    title="New profile"
                    aria-label="New profile"
                    className="p-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={!selectedProfileId}
                    onClick={handleDeleteProfile}
                    title="Delete saved setup"
                    aria-label="Delete saved setup"
                    className="p-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-35 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* OpenAI-Compatible Provider Grid */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9.5px] font-mono uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                    Provider (OpenAI-Compatible)
                  </span>
                  {provider.keyUrl && (
                    <a
                      href={provider.keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[9.5px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:underline"
                    >
                      Get {provider.shortLabel} key
                      <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <div
                  role="radiogroup"
                  aria-label="Select OpenAI-compatible AI provider"
                  className="grid grid-cols-3 gap-1"
                >
                  {GRID_PROVIDERS.map((p) => {
                    const active = providerId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSelectProvider(p.id)}
                        title={`${p.name} — ${p.badge}`}
                        className={`px-1.5 py-1 rounded-[5px] border text-[10px] font-mono flex items-center gap-1.5 transition-all cursor-pointer min-w-0 ${
                          active
                            ? 'bg-white dark:bg-white/[0.12] text-[#0f172a] dark:text-white font-semibold shadow-sm'
                            : 'bg-white/40 dark:bg-black/20 border-black/[0.08] dark:border-white/[0.08] text-[#475569] dark:text-[#94a3b8] hover:border-black/20 dark:hover:border-white/25'
                        }`}
                        style={active ? { borderColor: p.accent } : undefined}
                      >
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: p.accent }}
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                        />
                        <span className="truncate">{p.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
                {provider.note && (
                  <p className="text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] leading-snug pt-0.5">
                    {provider.note}
                  </p>
                )}
              </div>

              {/* API Key Input with Auto-Detection & Visibility Toggle */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="suksma-byok-key"
                    className="text-[10px] font-mono text-[#334155] dark:text-[#cbd5e1]"
                  >
                    API Key
                  </label>
                  {detectedProvider ? (
                    <span
                      style={{ color: detectedProvider.accent }}
                      className="text-[9px] font-mono font-semibold"
                    >
                      Detected: {detectedProvider.shortLabel}
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                      {provider.badge}
                    </span>
                  )}
                </div>
                <div className="relative flex items-center">
                  <input
                    id="suksma-byok-key"
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => handleKeyChange(e.target.value)}
                    placeholder={provider.keyPlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    className="ide-input w-full pl-2.5 pr-8 py-1.5 text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-1.5 p-1 text-[#64748b] hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
                  >
                    {showKey ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {manageUrl && (
                  <a
                    href={manageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[9.5px] font-mono text-indigo-600 dark:text-indigo-300 hover:underline"
                  >
                    Manage / revoke this key
                    <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              {/* Model Picker + Test Connection */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="suksma-byok-model"
                    className="text-[10px] font-mono text-[#334155] dark:text-[#cbd5e1]"
                  >
                    Model ID
                  </label>
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestModels}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#4285F4]/35 bg-[#4285F4]/[0.08] hover:bg-[#4285F4]/15 text-[#005fb8] dark:text-[#7dd3fc] text-[9.5px] font-mono cursor-pointer disabled:opacity-50"
                  >
                    {testing ? (
                      <Loader2 className="w-2.5 h-2.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-2.5 h-2.5" aria-hidden="true" />
                    )}
                    {testing ? 'Testing…' : 'Test & Load Models'}
                  </button>
                </div>
                <input
                  id="suksma-byok-model"
                  type="text"
                  list="suksma-model-list"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={provider.defaultModel}
                  spellCheck={false}
                  className="ide-input w-full px-2.5 py-1.5 text-[11px] font-mono"
                />
                <datalist id="suksma-model-list">
                  {modelChoices.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>

                {/* Quick Model Chips */}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {provider.suggestedModels.slice(0, 4).map((m) => {
                    const active = model.trim() === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModel(m)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#4285F4] bg-[#4285F4]/15 text-[#005fb8] dark:text-[#7dd3fc]'
                            : 'border-black/[0.08] dark:border-white/[0.1] text-[#64748b] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white'
                        }`}
                      >
                        {m.replace(/^(models\/|accounts\/fireworks\/models\/)/, '').slice(0, 26)}
                      </button>
                    );
                  })}
                </div>

                {testResult && (
                  <p
                    role="status"
                    className={`text-[9.5px] font-mono leading-snug pt-0.5 ${
                      testResult.ok
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {testResult.ok ? '✓ ' : '✕ '}
                    {testResult.message}
                  </p>
                )}
              </div>

              {/* Endpoint & Profile Name (auto-open for Local/Custom) */}
              <div className="border-t border-black/[0.06] dark:border-white/[0.08] pt-1.5">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((o) => !o)}
                  className="w-full flex items-center justify-between text-[10px] font-mono text-[#64748b] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white cursor-pointer"
                >
                  <span>Endpoint URL &amp; Profile Name</span>
                  {advancedOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                {advancedOpen && (
                  <div className="mt-2 space-y-2">
                    <div>
                      <label
                        htmlFor="suksma-byok-router"
                        className="block text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] mb-0.5"
                      >
                        Base URL (OpenAI /v1 compatible)
                      </label>
                      <input
                        id="suksma-byok-router"
                        type="url"
                        value={routerUrl}
                        onChange={(e) => setRouterUrl(e.target.value)}
                        placeholder="https://api.openai.com/v1"
                        spellCheck={false}
                        className="ide-input w-full px-2 py-1 text-[10.5px] font-mono"
                      />
                      {providerId === 'custom' && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {LOCAL_ENDPOINT_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setRouterUrl(preset.router);
                                setModel(preset.model);
                              }}
                              className="px-1.5 py-0.5 rounded border border-black/[0.08] dark:border-white/[0.1] text-[9px] font-mono text-[#475569] dark:text-[#cbd5e1] hover:border-[#4285F4]/60 cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="suksma-byok-name"
                        className="block text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] mb-0.5"
                      >
                        Saved Setup Label
                      </label>
                      <input
                        id="suksma-byok-name"
                        type="text"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder={provider.name}
                        className="ide-input w-full px-2 py-1 text-[10.5px] font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              {feedback && (
                <p
                  role="status"
                  className={`text-[10px] font-mono leading-snug rounded-md px-2 py-1.5 border ${
                    feedback.tone === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {feedback.tone === 'ok' && (
                    <CheckCircle2 className="w-3 h-3 inline mr-1 -mt-0.5" aria-hidden="true" />
                  )}
                  {feedback.text}
                </p>
              )}

              {/* Primary Apply + Reset Footer */}
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={handleApplyByok}
                  className="qb-interactive rainbow-cta-btn flex-1 py-1.5 px-3 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Apply &amp; Start
                </button>
                <button
                  type="button"
                  onClick={handleResetToSiteDefault}
                  title="Return to site-funded free Gemini proxy (keeps saved keys)"
                  className="py-1.5 px-2.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[10.5px] font-mono text-[#334155] dark:text-[#cbd5e1] cursor-pointer whitespace-nowrap"
                >
                  Site Free
                </button>
              </div>
              <p className="text-[9px] font-mono text-[#64748b] dark:text-[#94a3b8] leading-snug">
                Keys stay in browser storage and go strictly from your browser to the chosen provider — never to Sūkṣma&apos;s servers.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      <ByoComputeCard />
    </div>
  );
};
