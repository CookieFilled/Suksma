/**
 * OpenAI-compatible BYOK provider registry, prefix auto-detection, live /models
 * verification, and browser storage helpers matching nsDeploy's byok.js schema.
 *
 * Security invariant: visitor API keys stay strictly in browser storage and are
 * sent only directly from the browser to the selected provider's HTTPS endpoint
 * (or localhost for local runtimes). Never proxy visitor keys through /api/*.
 */

export const BYOK_STORE_KEY = 'nsweb-byok-profiles-v1';
export const BYOK_COOKIE_NAME = 'nsweb_byok_profiles_v1';
export const BYOK_TAB_KEY_ITEM = 'nsweb-byok-tab-key';
export const BYOK_LOOSE_KEY_ITEM = 'nsweb-byok-key';
export const BYOK_TAB_ROUTER_ITEM = 'nsweb-byok-router';
export const BYOK_TAB_MODEL_ITEM = 'nsweb-byok-model';

const STORE_VERSION = 1;
const MAX_PROFILES = 12;

export type ByokProviderId =
  | 'openai'
  | 'gemini'
  | 'openrouter'
  | 'groq'
  | 'deepseek'
  | 'xai'
  | 'anthropic'
  | 'mistral'
  | 'together'
  | 'fireworks'
  | 'cerebras'
  | 'huggingface'
  | 'cohere'
  | 'otari'
  | 'otari-eu'
  | 'custom';

export interface ByokProviderDef {
  id: ByokProviderId;
  name: string;
  shortLabel: string;
  router: string;
  defaultModel: string;
  suggestedModels: string[];
  keyUrl: string;
  keyPlaceholder: string;
  keyPrefixes: string[];
  accent: string;
  badge: string;
  note?: string;
  extraHeaders?: Record<string, string>;
  hideFromGrid?: boolean;
}

export interface ByokProfile {
  id: string;
  name: string;
  key: string;
  model: string;
  router: string;
  runner: boolean;
  updatedAt: string;
}

export interface ByokStore {
  version: number;
  selectedId: string;
  updatedAt: string;
  profiles: ByokProfile[];
}

export interface ActiveByokSetup {
  key: string;
  router: string;
  model: string;
  isActive: boolean;
  providerId: ByokProviderId | null;
  providerName: string | null;
}

export const BYOK_PROVIDERS: ByokProviderDef[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    shortLabel: 'OpenAI',
    router: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    suggestedModels: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o', 'o4-mini', 'o3-mini', 'gpt-5.5'],
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-proj-...',
    keyPrefixes: ['sk-proj-', 'sk-svcacct-'],
    accent: '#10a37f',
    badge: 'CORS ✓',
    note: 'Supports all OpenAI project, service-account, and legacy sk- keys.',
  },
  {
    id: 'gemini',
    name: 'Google AI Studio',
    shortLabel: 'Gemini',
    router: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: [
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemini-2.0-flash',
      'gemini-4-hydrogen',
      'models/gemini-3.8-flash',
    ],
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIza... or AQ....',
    keyPrefixes: ['AIza', 'AQ.'],
    accent: '#4285f4',
    badge: 'Free tier',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortLabel: 'OpenRouter',
    router: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemma-4-31b-it:free',
    suggestedModels: [
      'google/gemma-4-31b-it:free',
      'openai/gpt-4.1-mini',
      'anthropic/claude-sonnet-4',
      'deepseek/deepseek-chat-v3',
      'meta-llama/llama-3.3-70b-instruct:free',
      'qwen/qwen-2.5-72b-instruct',
    ],
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyPlaceholder: 'sk-or-v1-...',
    keyPrefixes: ['sk-or-'],
    accent: '#6366f1',
    badge: 'OAuth + Free',
    note: 'One-click OAuth works cleanly and unlocks free tool-calling models.',
  },
  {
    id: 'groq',
    name: 'Groq',
    shortLabel: 'Groq',
    router: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    suggestedModels: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'qwen/qwen3-32b', 'llama-3.1-8b-instant'],
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_...',
    keyPrefixes: ['gsk_'],
    accent: '#f97316',
    badge: 'Free tier',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortLabel: 'DeepSeek',
    router: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyPlaceholder: 'sk-...',
    keyPrefixes: [],
    accent: '#3b82f6',
    badge: 'CORS ✓',
    note: 'DeepSeek keys start with sk-; select this chip explicitly.',
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    shortLabel: 'xAI',
    router: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    suggestedModels: ['grok-3-mini', 'grok-3', 'grok-2-latest'],
    keyUrl: 'https://console.x.ai/',
    keyPlaceholder: 'xai-...',
    keyPrefixes: ['xai-'],
    accent: '#a855f7',
    badge: 'CORS ✓',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    shortLabel: 'Claude',
    router: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-6',
    suggestedModels: ['claude-sonnet-4-6', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyPlaceholder: 'sk-ant-...',
    keyPrefixes: ['sk-ant-'],
    accent: '#d97706',
    badge: 'Direct CORS',
    extraHeaders: { 'anthropic-dangerous-direct-browser-access': 'true' },
    note: 'Uses Anthropic OpenAI-compatible browser endpoint.',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    shortLabel: 'Mistral',
    router: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    suggestedModels: ['mistral-small-latest', 'mistral-large-latest', 'codestral-latest'],
    keyUrl: 'https://console.mistral.ai/api-keys/',
    keyPlaceholder: 'Mistral API key',
    keyPrefixes: [],
    accent: '#ea580c',
    badge: 'CORS ✓',
  },
  {
    id: 'together',
    name: 'Together AI',
    shortLabel: 'Together',
    router: 'https://api.together.xyz/v1',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    suggestedModels: [
      'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      'Qwen/Qwen2.5-72B-Instruct-Turbo',
      'deepseek-ai/DeepSeek-V3',
    ],
    keyUrl: 'https://api.together.ai/settings/api-keys',
    keyPlaceholder: 'Together API key',
    keyPrefixes: [],
    accent: '#06b6d4',
    badge: 'CORS ✓',
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    shortLabel: 'Fireworks',
    router: 'https://api.fireworks.ai/inference/v1',
    defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct',
    suggestedModels: [
      'accounts/fireworks/models/llama-v3p3-70b-instruct',
      'accounts/fireworks/models/qwen2p5-72b-instruct',
    ],
    keyUrl: 'https://fireworks.ai/account/api-keys',
    keyPlaceholder: 'fw_...',
    keyPrefixes: ['fw_'],
    accent: '#e11d48',
    badge: 'CORS ✓',
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    shortLabel: 'Cerebras',
    router: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    suggestedModels: ['llama-3.3-70b', 'llama3.1-8b'],
    keyUrl: 'https://cloud.cerebras.ai/',
    keyPlaceholder: 'csk-...',
    keyPrefixes: ['csk-'],
    accent: '#ec4899',
    badge: 'Fast CORS',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Router',
    shortLabel: 'HF Router',
    router: 'https://router.huggingface.co/v1',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct',
    suggestedModels: [
      'meta-llama/Llama-3.3-70B-Instruct',
      'Qwen/Qwen2.5-72B-Instruct',
      'deepseek-ai/DeepSeek-V3',
    ],
    keyUrl: 'https://huggingface.co/settings/tokens',
    keyPlaceholder: 'hf_...',
    keyPrefixes: ['hf_'],
    accent: '#eab308',
    badge: 'CORS ✓',
  },
  {
    id: 'cohere',
    name: 'Cohere',
    shortLabel: 'Cohere',
    router: 'https://api.cohere.ai/compatibility/v1',
    defaultModel: 'command-a-03-2025',
    suggestedModels: ['command-a-03-2025', 'command-r-plus-08-2024', 'command-r-08-2024'],
    keyUrl: 'https://dashboard.cohere.com/api-keys',
    keyPlaceholder: 'Cohere API key',
    keyPrefixes: [],
    accent: '#14b8a6',
    badge: 'CORS ✓',
  },
  {
    id: 'otari',
    name: 'Otari (US)',
    shortLabel: 'Otari',
    router: 'https://api.otari.ai/api/v1',
    defaultModel: 'alibaba/qwen3.8-flash',
    suggestedModels: ['alibaba/qwen3.8-flash'],
    keyUrl: 'https://otari.ai/dashboard#/keys',
    keyPlaceholder: 'otk_...',
    keyPrefixes: ['otk_'],
    accent: '#0ea5e9',
    badge: 'Manual key',
    note: 'Otari OAuth sign-in returns HTTP 404 upstream; paste an existing otk_ key here.',
  },
  {
    id: 'otari-eu',
    name: 'Otari (EU)',
    shortLabel: 'Otari EU',
    router: 'https://eu.api.otari.ai/api/v1',
    defaultModel: 'alibaba/qwen3.8-flash',
    suggestedModels: ['alibaba/qwen3.8-flash'],
    keyUrl: 'https://otari.ai/dashboard#/keys',
    keyPlaceholder: 'otk_v1_eu_...',
    keyPrefixes: ['otk_v1_eu_'],
    accent: '#0284c7',
    badge: 'Manual key',
    hideFromGrid: true,
    note: 'Auto-selected when pasting an otk_v1_eu_ key.',
  },
  {
    id: 'custom',
    name: 'Custom / Local',
    shortLabel: 'Local/Custom',
    router: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:14b',
    suggestedModels: ['qwen2.5:14b', 'llama3.2', 'gpt-4.1-mini'],
    keyUrl: '',
    keyPlaceholder: 'Optional API key (use "ollama" for local)',
    keyPrefixes: [],
    accent: '#64748b',
    badge: 'OpenAI-compat',
    note: 'Works with Ollama, LM Studio, vLLM, LiteLLM, Azure, or any OpenAI-compatible URL.',
  },
];

export const GRID_PROVIDERS: ByokProviderDef[] = BYOK_PROVIDERS.filter((p) => !p.hideFromGrid);

export const LOCAL_ENDPOINT_PRESETS: Array<{ label: string; router: string; model: string }> = [
  { label: 'Ollama :11434', router: 'http://localhost:11434/v1', model: 'qwen2.5:14b' },
  { label: 'LM Studio :1234', router: 'http://localhost:1234/v1', model: 'local-model' },
  { label: 'vLLM :8000', router: 'http://localhost:8000/v1', model: 'default' },
];

export function getProviderById(id: ByokProviderId): ByokProviderDef {
  return BYOK_PROVIDERS.find((p) => p.id === id) ?? BYOK_PROVIDERS[BYOK_PROVIDERS.length - 1];
}

/**
 * Matches the longest known key prefix so otk_v1_eu_ beats otk_ and sk-or-/sk-ant- beat sk-.
 */
export function detectProviderForKey(rawKey: string): ByokProviderDef | null {
  const key = String(rawKey || '').trim();
  if (!key) return null;
  let best: ByokProviderDef | null = null;
  let bestLen = 0;
  for (const provider of BYOK_PROVIDERS) {
    for (const prefix of provider.keyPrefixes) {
      if (key.startsWith(prefix) && prefix.length > bestLen) {
        best = provider;
        bestLen = prefix.length;
      }
    }
  }
  return best;
}

export function findProviderByRouter(rawRouter: string): ByokProviderDef | null {
  const normalized = String(rawRouter || '').trim().replace(/\/+$/, '').toLowerCase();
  if (!normalized) return null;
  const exact = BYOK_PROVIDERS.find(
    (p) => p.id !== 'custom' && p.router.replace(/\/+$/, '').toLowerCase() === normalized
  );
  if (exact) return exact;
  if (/localhost|127\.0\.0\.1|\[::1\]|:11434|:1234|:8000/.test(normalized)) {
    return getProviderById('custom');
  }
  return null;
}

function normalizeModel(value: unknown): string {
  let model = String(value ?? '').trim();
  while (model.length >= 2) {
    const first = model[0];
    const last = model[model.length - 1];
    if (!((first === '"' && last === '"') || (first === "'" && last === "'"))) break;
    model = model.slice(1, -1).trim();
  }
  return model;
}

function normalizeProfile(raw: unknown): ByokProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const key = String(rec.key ?? '');
  const model = normalizeModel(rec.model);
  const router = String(rec.router ?? '').trim();
  if (!key && !model && !router) return null;
  const detected = findProviderByRouter(router) || detectProviderForKey(key);
  const id = String(rec.id ?? '').trim() || newProfileId();
  const name =
    String(rec.name ?? '').trim().slice(0, 80) || detected?.name || model || 'Custom LLM';
  return {
    id,
    name,
    key,
    model,
    router,
    runner: Boolean(rec.runner),
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : '',
  };
}

function newProfileId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function canUseCookieMirror(): boolean {
  if (typeof location === 'undefined') return false;
  const host = location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

function writeCookieMirror(store: ByokStore): void {
  if (!canUseCookieMirror() || typeof document === 'undefined') return;
  try {
    const encoded = encodeURIComponent(JSON.stringify(store));
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    const attrs = `Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax${secure}`;
    document.cookie =
      encoded.length <= 3800
        ? `${BYOK_COOKIE_NAME}=${encoded}; ${attrs}`
        : `${BYOK_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    /* ignore cookie restrictions */
  }
}

export function loadByokStore(): ByokStore {
  const empty: ByokStore = { version: STORE_VERSION, selectedId: '', updatedAt: '', profiles: [] };
  try {
    if (typeof localStorage === 'undefined') return empty;
    const parsed = JSON.parse(localStorage.getItem(BYOK_STORE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return empty;
    const profiles = (Array.isArray(parsed.profiles) ? (parsed.profiles as unknown[]) : [])
      .map((p: unknown) => normalizeProfile(p))
      .filter((p: ByokProfile | null): p is ByokProfile => Boolean(p))
      .slice(0, MAX_PROFILES);
    const selectedId = profiles.some((p) => p.id === parsed.selectedId)
      ? String(parsed.selectedId)
      : '';
    return {
      version: STORE_VERSION,
      selectedId,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      profiles,
    };
  } catch {
    return empty;
  }
}

function saveByokStore(store: ByokStore): void {
  try {
    localStorage.setItem(BYOK_STORE_KEY, JSON.stringify(store));
  } catch {
    /* ignore quota errors */
  }
  writeCookieMirror(store);
}

export function upsertByokProfile(
  draft: Partial<ByokProfile> & { router: string; key: string; model: string },
  select = true
): { store: ByokStore; profile: ByokProfile | null } {
  const store = loadByokStore();
  const now = new Date().toISOString();
  const id = draft.id || newProfileId();
  const existing = store.profiles.find((p) => p.id === id);
  const next = normalizeProfile({
    ...existing,
    ...draft,
    id,
    runner: false,
    updatedAt: now,
  });
  if (!next) return { store, profile: null };
  const profiles = [next, ...store.profiles.filter((p) => p.id !== id)]
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, MAX_PROFILES);
  const nextStore: ByokStore = {
    version: STORE_VERSION,
    selectedId: select ? id : store.selectedId,
    updatedAt: now,
    profiles,
  };
  saveByokStore(nextStore);
  return { store: nextStore, profile: next };
}

export function deleteByokProfile(id: string): ByokStore {
  const store = loadByokStore();
  const profiles = store.profiles.filter((p) => p.id !== id);
  const nextStore: ByokStore = {
    version: STORE_VERSION,
    selectedId: store.selectedId === id ? profiles[0]?.id || '' : store.selectedId,
    updatedAt: new Date().toISOString(),
    profiles,
  };
  saveByokStore(nextStore);
  return nextStore;
}

export function selectByokProfile(id: string): ByokStore {
  const store = loadByokStore();
  const selectedId = store.profiles.some((p) => p.id === id) ? id : '';
  const nextStore: ByokStore = {
    ...store,
    selectedId,
    updatedAt: new Date().toISOString(),
  };
  saveByokStore(nextStore);
  return nextStore;
}

/**
 * Mirrors nsDeploy's saveTabByokSetup() so boot() picks up the exact key/router/model
 * on reload without touching vendor files. Writing BYOK_TAB_ROUTER_ITEM last marks it complete.
 */
export function applyByokSetupToTab(profile: Pick<ByokProfile, 'key' | 'router' | 'model'>): void {
  try {
    for (const k of [BYOK_TAB_ROUTER_ITEM, BYOK_TAB_MODEL_ITEM, BYOK_TAB_KEY_ITEM, BYOK_LOOSE_KEY_ITEM]) {
      sessionStorage.removeItem(k);
    }
    if (profile.key) {
      sessionStorage.setItem(BYOK_TAB_KEY_ITEM, profile.key);
      sessionStorage.setItem(BYOK_LOOSE_KEY_ITEM, profile.key);
    }
    sessionStorage.setItem(BYOK_TAB_MODEL_ITEM, profile.model || '');
    sessionStorage.setItem(BYOK_TAB_ROUTER_ITEM, profile.router || '');
  } catch {
    /* ignore storage errors */
  }
}

/**
 * Switches this tab back to the publisher-funded site proxy while keeping saved profiles intact.
 */
export function resetTabToSiteDefault(): void {
  const store = loadByokStore();
  if (store.selectedId) {
    saveByokStore({ ...store, selectedId: '', updatedAt: new Date().toISOString() });
  }
  try {
    sessionStorage.removeItem(BYOK_TAB_KEY_ITEM);
    sessionStorage.removeItem(BYOK_LOOSE_KEY_ITEM);
    sessionStorage.setItem(BYOK_TAB_MODEL_ITEM, '');
    sessionStorage.setItem(BYOK_TAB_ROUTER_ITEM, '');
  } catch {
    /* ignore storage errors */
  }
}

export function getActiveTabByokSummary(): ActiveByokSetup {
  let key = '';
  let router: string | null = null;
  let model = '';
  try {
    key = sessionStorage.getItem(BYOK_TAB_KEY_ITEM) || '';
    router = sessionStorage.getItem(BYOK_TAB_ROUTER_ITEM);
    model = sessionStorage.getItem(BYOK_TAB_MODEL_ITEM) || '';
  } catch {
    /* ignore */
  }
  if (router === null) {
    const store = loadByokStore();
    const sel = store.profiles.find((p) => p.id === store.selectedId);
    if (sel) {
      key = sel.key;
      router = sel.router;
      model = sel.model;
    } else {
      router = '';
    }
  }
  const cleanRouter = (router || '').trim();
  const isActive = Boolean(key && key !== 'demo' && cleanRouter && cleanRouter !== '/api/llm/v1');
  const provider = isActive ? findProviderByRouter(cleanRouter) || detectProviderForKey(key) : null;
  return {
    key,
    router: cleanRouter,
    model,
    isActive,
    providerId: provider?.id ?? (isActive ? 'custom' : null),
    providerName: provider?.name ?? (isActive ? 'Custom endpoint' : null),
  };
}

export function extractModelIds(payload: unknown): string[] {
  const list =
    payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
      ? (payload as { data: unknown[] }).data
      : Array.isArray(payload)
        ? payload
        : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const rawId =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'
          ? (item as { id: string }).id
          : '';
    if (!rawId) continue;
    const clean = rawId.replace(/^models\//, '').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

export async function testAndFetchProviderModels(
  rawRouter: string,
  rawKey: string,
  provider?: ByokProviderDef | null,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; models: string[]; latencyMs: number } | { ok: false; error: string }> {
  const router = String(rawRouter || '').trim().replace(/\/+$/, '');
  if (!router) {
    return { ok: false, error: 'Enter a valid OpenAI-compatible base URL first.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(router);
  } catch {
    return { ok: false, error: 'Base URL must start with https:// (or http://localhost).' };
  }
  const isLoopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname.toLowerCase());
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
    return { ok: false, error: 'Remote providers require HTTPS (HTTP allowed on localhost only).' };
  }

  const key = String(rawKey || '').trim();
  const headers: Record<string, string> = {
    ...(key ? { Authorization: `Bearer ${key}` } : {}),
    ...(provider?.extraHeaders ?? {}),
  };

  const started = performance.now();
  try {
    const resp = await fetchImpl(`${router}/models`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(12_000),
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      let detail = `HTTP ${resp.status}`;
      try {
        const j = JSON.parse(body);
        detail = j?.error?.message || j?.detail || detail;
      } catch {
        if (body.trim()) detail = `${detail}: ${body.trim().slice(0, 120)}`;
      }
      return { ok: false, error: detail };
    }
    const json = await resp.json().catch(() => ({}));
    const models = extractModelIds(json);
    return { ok: true, models, latencyMs };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: msg.includes('Timeout')
        ? 'Provider timed out after 12s.'
        : `Could not reach ${parsed.host} from browser (${msg.slice(0, 110)}).`,
    };
  }
}

export async function getOpenRouterManageUrl(key: string): Promise<string | null> {
  if (!key.trim().startsWith('sk-or-') || typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key.trim()));
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `https://openrouter.ai/keys/${hex}`;
  } catch {
    return null;
  }
}
