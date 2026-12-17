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
      const data = await res.json();
      setCapabilitiesJson(JSON.stringify(data, null, 2));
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
        body: JSON.stringify({ molecule: 'aspirin', method: 'CCSD(T)', basis: 'aug-cc-pvdz' }),
      });
      const data = await res.json();
      setFailClosedJson(`HTTP ${res.status} (${res.statusText})\n${JSON.stringify(data, null, 2)}`);
    } finally {
      setLoadingFail(false);
    }
  };

  const artifacts = [
    { label: 'agent-manifest.json', href: '/agent-manifest.json', desc: 'Site manifest, router policy, and action registry' },
    { label: 'quantum_chem.network.json', href: '/quantum_chem.network.json', desc: 'Resolved 3-agent Neuro SAN data graph' },
    { label: 'links.json', href: '/links.json', desc: 'Peer network export map' },
    { label: '.well-known/nsdeploy.json', href: '/.well-known/nsdeploy.json', desc: 'nsDeploy link discovery descriptor' },
    { label: 'bridge/action-bridge.html', href: '/bridge/action-bridge.html', desc: 'Cross-origin read-only peer bridge' },
  ];

  return (
    <section id="protocol-spec" className="glass-card p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <MaskedText
            as="h2"
            immediate
            text="Open Agentic Web Protocol Conformance"
            className="text-xl font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]"
          />
          <p className="text-sm text-[#5f6368] dark:text-[#98989d] mt-1">
            CORS-enabled static protocol artifacts, unmodified nsDeploy runtime, and fail-closed parameter validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Magnetic strength={0.18} maxOffset={5} disabled={loadingCaps}>
            <button
              type="button"
              onClick={testCapabilities}
              disabled={loadingCaps}
              className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
              {loadingCaps ? 'Querying...' : 'Probe /api/capabilities'}
            </button>
          </Magnetic>
          <Magnetic strength={0.18} maxOffset={5} disabled={loadingFail}>
            <button
              type="button"
              onClick={testFailClosed}
              disabled={loadingFail}
              className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#FBBC05]" aria-hidden="true" />
              {loadingFail ? 'Testing...' : 'Test Fail-Closed (422)'}
            </button>
          </Magnetic>
        </div>
      </div>

      {/* Hairline-divided Apple Documentation Row List (no card boxes) */}
      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] border-y border-black/[0.06] dark:border-white/[0.08]">
        {artifacts.map((art) => (
          <a
            key={art.href}
            href={art.href}
            target="_blank"
            rel="noreferrer"
            className="group flex flex-wrap items-center justify-between gap-3 py-3.5 px-1 hover:bg-[#f5f5f7] dark:hover:bg-[#1c1c1e] transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 min-w-0">
              <span className="font-mono text-xs font-medium text-[#0071e3] dark:text-[#0a84ff] shrink-0">
                {art.label}
              </span>
              <span className="text-xs text-[#6e6e73] dark:text-[#98989d] truncate">
                {art.desc}
              </span>
            </div>
            <ArrowUpRight
              className="w-4 h-4 text-[#8e8e93] group-hover:text-[#0071e3] dark:group-hover:text-[#0a84ff] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
              aria-hidden="true"
            />
          </a>
        ))}
      </div>

      {(capabilitiesJson || failClosedJson) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {capabilitiesJson && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Peer Discovery Output (GET /api/capabilities)
              </h3>
              <pre
                data-lenis-prevent
                className="p-4 bg-[#1d1d1f] dark:bg-[#141416] text-[#f5f5f7] rounded-2xl text-[11px] font-mono overflow-x-auto max-h-60"
              >
                {capabilitiesJson}
              </pre>
            </div>
          )}
          {failClosedJson && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Fail-Closed Guard Output (POST /api/calculate)
              </h3>
              <pre
                data-lenis-prevent
                className="p-4 bg-[#1d1d1f] dark:bg-[#141416] text-amber-300 rounded-2xl text-[11px] font-mono overflow-x-auto max-h-60"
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
