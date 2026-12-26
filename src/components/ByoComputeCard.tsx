import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Cpu, Loader2, Server, XCircle } from 'lucide-react';
import {
  clearByoCompute,
  loadByoCompute,
  saveByoCompute,
  testByoComputeHealth,
  type ByoComputeConfig,
} from '../utils/byoCompute';

const LOCAL_CMD = 'uvicorn app:app --host 127.0.0.1 --port 8000';

export const ByoComputeCard: React.FC = () => {
  const [saved, setSaved] = useState<ByoComputeConfig | null>(() => loadByoCompute());
  const [expanded, setExpanded] = useState<boolean>(() => Boolean(loadByoCompute()?.enabled));
  const [url, setUrl] = useState<string>(() => loadByoCompute()?.url || 'http://127.0.0.1:8000');
  const [token, setToken] = useState<string>(() => loadByoCompute()?.token || '');
  const [testing, setTesting] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const isActive = Boolean(saved?.enabled && saved.url);

  const handleTestAndEnable = async () => {
    setTesting(true);
    setStatus(null);
    const res = await testByoComputeHealth(url, token);
    setTesting(false);
    if (!res.ok || !res.url) {
      setStatus({ ok: false, msg: res.error || 'Connection failed.' });
      return;
    }
    const cfg: ByoComputeConfig = {
      enabled: true,
      url: res.url,
      token: token.trim(),
      version: res.version,
      methods: res.methods,
      bases: res.bases,
      authEnforced: res.authEnforced,
    };
    saveByoCompute(cfg);
    setSaved(cfg);
    setUrl(res.url);
    setStatus({
      ok: true,
      msg: `Connected in ${res.latencyMs ?? 0} ms · PySCF ${res.version ?? 'ready'}${
        res.authEnforced ? ' (token required)' : ''
      }. Single runs, benchmarks, and Report PDFs now go directly from your browser.`,
    });
  };

  const handleDisable = () => {
    clearByoCompute();
    setSaved(null);
    setStatus({ ok: true, msg: 'Switched back to Sūkṣma default oracle.' });
  };

  const copyCommand = async () => {
    await navigator.clipboard?.writeText(LOCAL_CMD).catch(() => {});
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1500);
  };

  return (
    <section
      data-testid="byo-compute-card"
      className="rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white/60 dark:bg-white/[0.03] backdrop-blur-md p-3 space-y-2.5"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Cpu
            className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-500' : 'text-[#4285F4]'}`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc] truncate">
              Compute Engine (BYO-Compute)
            </div>
            <div className="text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] truncate">
              {isActive
                ? `Browser-direct → ${saved?.url}`
                : 'Default: Sūkṣma PySCF oracle + TS fallback'}
            </div>
          </div>
        </div>
        <span
          className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold border ${
            isActive
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-black/[0.08] dark:border-white/[0.12] bg-black/[0.04] dark:bg-white/[0.05] text-[#475569] dark:text-[#cbd5e1]'
          }`}
        >
          {isActive ? 'BYO Active' : 'Oracle'}
        </span>
      </button>

      {expanded && (
        <div className="space-y-2 pt-1.5 border-t border-black/[0.07] dark:border-white/[0.08]">
          <p className="text-[9.5px] font-mono leading-snug text-[#475569] dark:text-[#94a3b8]">
            Run calculations, benchmarks, and Report PDFs directly from your browser on your own laptop or private HF Space (PubChem name lookups still use /api/resolve-molecule).
          </p>

          <div>
            <label
              htmlFor="suksma-byo-compute-url"
              className="block text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] mb-0.5"
            >
              PySCF Endpoint URL (HTTPS or localhost)
            </label>
            <input
              id="suksma-byo-compute-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="http://127.0.0.1:8000"
              spellCheck={false}
              className="ide-input w-full px-2 py-1 text-[10.5px] font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="suksma-byo-compute-token"
              className="block text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] mb-0.5"
            >
              Bearer Token (optional, stays browser-local)
            </label>
            <input
              id="suksma-byo-compute-token"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Optional PYSCF_SERVICE_TOKEN"
              autoComplete="off"
              className="ide-input w-full px-2 py-1 text-[10.5px] font-mono"
            />
          </div>

          <div className="flex items-center justify-between gap-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-black/[0.03] dark:bg-[#050811]/70 px-2 py-1.5">
            <code className="text-[9px] font-mono text-[#334155] dark:text-sky-200 truncate">
              {LOCAL_CMD}
            </code>
            <button
              type="button"
              onClick={copyCommand}
              title="Copy local startup command for pyscf-service/"
              className="shrink-0 inline-flex items-center gap-0.5 text-[9px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:underline cursor-pointer"
            >
              {copiedCmd ? <Check className="w-2.5 h-2.5" aria-hidden="true" /> : <Copy className="w-2.5 h-2.5" aria-hidden="true" />}
              {copiedCmd ? 'Copied' : 'Copy'}
            </button>
          </div>

          {status && (
            <p
              role="status"
              className={`text-[9.5px] font-mono leading-snug rounded-md px-2 py-1.5 border ${
                status.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="w-3 h-3 inline mr-1 -mt-0.5" aria-hidden="true" />
              ) : (
                <XCircle className="w-3 h-3 inline mr-1 -mt-0.5" aria-hidden="true" />
              )}
              {status.msg}
            </p>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={testing}
              onClick={handleTestAndEnable}
              className="qb-interactive rainbow-cta-btn flex-1 py-1.5 px-2.5 text-[10.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {testing ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <Server className="w-3 h-3" aria-hidden="true" />
              )}
              {testing ? 'Checking…' : 'Test & Enable'}
            </button>
            {isActive && (
              <button
                type="button"
                onClick={handleDisable}
                className="py-1.5 px-2.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[10px] font-mono text-[#334155] dark:text-[#cbd5e1] cursor-pointer whitespace-nowrap"
              >
                Use Oracle
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
