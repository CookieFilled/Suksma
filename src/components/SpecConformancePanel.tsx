import React, { useState } from 'react';
import { ArrowUpRight, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { MaskedText } from './MaskedText';
import { Magnetic } from './Magnetic';

export const SpecConformancePanel: React.FC = () => {
  const [capabilitiesJson, setCapabilitiesJson] = useState<string | null>(null);
  const [failClosedJson, setFailClosedJson] = useState<string | null>(null);
  const [loadingCaps, setLoadingCaps] = useState(false);
  const [loadingFail, setLoadingFail] = useState(false);

  const testCapabilities = async () => {
    setLoadingCaps(true);
    try {
      const res = await fetch('/api/capabilities');
      const raw = await res.text();
      let formatted = raw;
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        /* keep raw body if non-JSON error page */
      }
      const statusLabel = res.statusText ? ` (${res.statusText})` : '';
      setCapabilitiesJson(res.ok ? formatted : `HTTP ${res.status}${statusLabel}\n${formatted}`);
    } catch (err) {
      setCapabilitiesJson(
        `Request failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoadingCaps(false);
    }
  };

  const testFailClosed = async () => {
    setLoadingFail(true);
    try {
      const res = await fetch('/api/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ molecule: 'water', method: 'CCSD(T)', basis: 'aug-cc-pvdz' }),
      });
      const raw = await res.text();
      let formatted = raw;
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        /* keep raw body if non-JSON error page */
      }
      const statusLabel = res.statusText ? ` (${res.statusText})` : '';
      setFailClosedJson(`HTTP ${res.status}${statusLabel}\n${formatted}`);
    } catch (err) {
      setFailClosedJson(
        `Request failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoadingFail(false);
    }
  };

  const artifacts = [
    { label: 'agent-manifest.json', href: '/agent-manifest.json', desc: 'Site manifest, router policy, and action registry' },
    { label: 'quantum_chem.network.json', href: '/quantum_chem.network.json', desc: 'Resolved 3-agent Neuro SAN data graph' },
    { label: 'quantum_chem.hocon', href: '/quantum_chem.hocon', desc: 'Human-readable source network definition' },
    { label: 'agent-mcp.json', href: '/agent-mcp.json', desc: 'Read-only Streamable HTTP MCP discovery descriptor' },
    { label: 'site-actions.js', href: '/site-actions.js', desc: 'Browser-runtime action bindings for agent tools' },
    { label: 'links.json', href: '/links.json', desc: 'Peer network export map' },
    { label: '.well-known/nsdeploy.json', href: '/.well-known/nsdeploy.json', desc: 'nsDeploy link discovery descriptor' },
    { label: '.well-known/nsdeploy-agent.json', href: '/.well-known/nsdeploy-agent.json', desc: 'nsDeploy agent descriptor' },
    { label: '.well-known/agent-card.json', href: '/.well-known/agent-card.json', desc: 'A2A-style capability card and MCP summary' },
    { label: 'bridge/action-bridge.html', href: '/bridge/action-bridge.html', desc: 'Cross-origin read-only peer bridge' },
  ];

  return (
    <section id="protocol-spec" className="ide-panel p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <MaskedText
            as="h2"
            immediate
            text="Open Agentic Web Protocol Conformance"
            className="text-base font-display font-semibold tracking-tight text-[#0f172a] dark:text-[#ffffff]"
          />
          <p className="text-xs font-mono text-[#5c6370] dark:text-[#8b93a6] mt-0.5">
            CORS-enabled protocol manifests, cross-origin bridge, strict CSP/Trusted Types, and fail-closed schema validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Magnetic strength={0.14} maxOffset={4} disabled={loadingCaps}>
            <button
              type="button"
              onClick={testCapabilities}
              disabled={loadingCaps}
              className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
              {loadingCaps ? 'Querying...' : 'Probe /api/capabilities'}
            </button>
          </Magnetic>
          <Magnetic strength={0.14} maxOffset={4} disabled={loadingFail}>
            <button
              type="button"
              onClick={testFailClosed}
              disabled={loadingFail}
              className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#FBBC05]" aria-hidden="true" />
              {loadingFail ? 'Testing...' : 'Test Fail-Closed (422)'}
            </button>
          </Magnetic>
        </div>
      </div>

      {/* File Manifest List */}
      <div className="divide-y divide-[#e5e5e5] dark:divide-[#2b2b2b] border border-[#e5e5e5] dark:border-[#2b2b2b] rounded-[4px]">
        {artifacts.map((art) => (
          <a
            key={art.href}
            href={art.href}
            target="_blank"
            rel="noreferrer"
            className="group flex flex-wrap items-center justify-between gap-3 py-2.5 px-3 hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e] transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 min-w-0">
              <span className="font-mono text-xs font-medium text-[#005fb8] dark:text-[#4fc1ff] shrink-0">
                {art.label}
              </span>
              <span className="text-xs text-[#616670] dark:text-[#858585] truncate">
                {art.desc}
              </span>
            </div>
            <ArrowUpRight
              className="w-4 h-4 text-[#858585] group-hover:text-[#005fb8] dark:group-hover:text-[#4fc1ff] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
              aria-hidden="true"
            />
          </a>
        ))}
      </div>

      {(capabilitiesJson || failClosedJson) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
          {capabilitiesJson && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-mono font-semibold text-[#0f172a] dark:text-[#ffffff]">
                Peer Discovery Output (GET /api/capabilities)
              </h3>
              <pre
                data-lenis-prevent
                className="p-3.5 bg-[#f3f3f3] dark:bg-[#181818] border border-[#e5e5e5] dark:border-[#2b2b2b] text-[#1f2328] dark:text-[#d4d4d4] rounded text-[11px] font-mono overflow-x-auto max-h-60"
              >
                {capabilitiesJson}
              </pre>
            </div>
          )}
          {failClosedJson && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-mono font-semibold text-[#0f172a] dark:text-[#ffffff]">
                Fail-Closed Guard Output (POST /api/calculate)
              </h3>
              <pre
                data-lenis-prevent
                className="p-3.5 bg-[#f3f3f3] dark:bg-[#181818] border border-[#e5e5e5] dark:border-[#2b2b2b] text-amber-800 dark:text-[#ce9178] rounded text-[11px] font-mono overflow-x-auto max-h-60"
              >
                {failClosedJson}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
