/**
 * Sūkṣma — Zero-Dependency Ed25519 Receipt Verifier & <suksma-receipt-badge> Web Component
 * Host URL: https://suksma-alpha.vercel.app/embed/verify-receipt.js
 *
 * Usage (live MCP check):
 *   <script src="https://suksma-alpha.vercel.app/embed/verify-receipt.js"></script>
 *   <suksma-receipt-badge molecule="water" method="HF" basis="sto-3g"></suksma-receipt-badge>
 *
 * Usage (offline receipt JSON):
 *   <suksma-receipt-badge receipt='{"version":1,...}' origin="https://suksma-alpha.vercel.app"></suksma-receipt-badge>
 *
 * JS API:
 *   const res = await window.SuksmaVerify.verifyReceipt(receipt, keyDocOrOrigin);
 */
(function () {
  'use strict';

  var DEFAULT_ORIGIN = 'https://suksma-alpha.vercel.app';
  var PAYLOAD_KEYS = [
    'basis', 'charge', 'dipole_debye', 'energy_hartree', 'engine', 'engine_mode', 'formula',
    'gap_ev', 'input_sha256', 'iodata_auditor', 'key_id', 'method', 'molden_digest_scope',
    'molden_sha256', 'molecule', 'receipt_id', 'spin', 'timestamp', 'validation_status', 'version',
    'xyz_sha256',
  ];

  function canonicalize(receipt) {
    var obj = {};
    for (var i = 0; i < PAYLOAD_KEYS.length; i++) {
      var k = PAYLOAD_KEYS[i];
      obj[k] = receipt && Object.prototype.hasOwnProperty.call(receipt, k) ? receipt[k] : null;
    }
    return JSON.stringify(obj);
  }

  function b64ToBytes(b64) {
    var bin = atob(String(b64 || '').trim());
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function fetchPublicKey(origin) {
    var base = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, '');
    var resp = await fetch(base + '/.well-known/suksma-oracle-key.json');
    if (!resp.ok) throw new Error('Public key HTTP ' + resp.status);
    return resp.json();
  }

  async function verifyReceipt(receipt, keyDocOrOrigin) {
    if (!receipt || typeof receipt !== 'object') {
      return { ok: false, status: 'invalid', reason: 'Missing receipt object' };
    }
    if (!receipt.signed || !receipt.signature_b64) {
      return { ok: false, status: 'unsigned', reason: 'Unsigned SHA-256 digest only' };
    }
    if (receipt.version !== 1 || receipt.signature_alg !== 'Ed25519') {
      return { ok: false, status: 'invalid', reason: 'Unsupported receipt version or algorithm' };
    }
    var keyDoc =
      typeof keyDocOrOrigin === 'object' && keyDocOrOrigin !== null
        ? keyDocOrOrigin
        : await fetchPublicKey(typeof keyDocOrOrigin === 'string' ? keyDocOrOrigin : DEFAULT_ORIGIN);
    if (!keyDoc || !keyDoc.public_key_jwk) {
      return { ok: false, status: 'invalid', reason: 'Missing public_key_jwk' };
    }
    if (keyDoc.key_id && receipt.key_id && keyDoc.key_id !== receipt.key_id) {
      return { ok: false, status: 'invalid', reason: 'Key ID mismatch' };
    }
    if (!globalThis.crypto || !globalThis.crypto.subtle) {
      return { ok: false, status: 'error', reason: 'Web Crypto unavailable' };
    }
    var key = await crypto.subtle.importKey(
      'jwk',
      keyDoc.public_key_jwk,
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    var ok = await crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      b64ToBytes(receipt.signature_b64),
      new TextEncoder().encode(canonicalize(receipt))
    );
    return {
      ok: Boolean(ok),
      status: ok ? 'verified' : 'invalid',
      key_id: receipt.key_id || null,
      receipt_id: receipt.receipt_id || null,
      reason: ok ? 'Ed25519 signature valid (Web Crypto)' : 'Ed25519 signature invalid',
    };
  }

  async function verifyLiveMolecule(origin, molecule, method, basis) {
    var base = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, '');
    var results = await Promise.all([
      fetch(base + '/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'verify_molecule_properties',
            arguments: { molecule: molecule, method: method, basis: basis },
          },
        }),
      }),
      fetchPublicKey(base).catch(function () { return null; }),
    ]);
    var mcp = await results[0].json();
    var data = mcp && mcp.result && mcp.result.structuredContent;
    if (!data || (mcp.result && mcp.result.isError)) {
      throw new Error('MCP verification call failed');
    }
    var check = await verifyReceipt(data.receipt, results[1]);
    return { data: data, verification: check };
  }

  globalThis.SuksmaVerify = {
    DEFAULT_ORIGIN: DEFAULT_ORIGIN,
    PAYLOAD_KEYS: PAYLOAD_KEYS,
    canonicalize: canonicalize,
    verifyReceipt: verifyReceipt,
    verifyLiveMolecule: verifyLiveMolecule,
  };

  if (typeof globalThis.customElements !== 'undefined' && !customElements.get('suksma-receipt-badge')) {
    class SuksmaReceiptBadge extends HTMLElement {
      static get observedAttributes() {
        return ['origin', 'molecule', 'method', 'basis', 'receipt'];
      }

      constructor() {
        super();
        this.attachShadow({ mode: 'open' });
      }

      connectedCallback() {
        this._render('loading', 'Verifying Sūkṣma receipt…', '');
        void this._run();
      }

      attributeChangedCallback() {
        if (this.isConnected) void this._run();
      }

      _render(state, label, detail) {
        var root = this.shadowRoot;
        if (!root) return;
        while (root.firstChild) root.removeChild(root.firstChild);

        var palette = {
          loading: ['#38bdf8', 'rgba(56,189,248,0.12)', 'rgba(56,189,248,0.35)', '#bae6fd'],
          verified: ['#10b981', 'rgba(16,185,129,0.12)', 'rgba(16,185,129,0.4)', '#a7f3d0'],
          unsigned: ['#f59e0b', 'rgba(245,158,11,0.12)', 'rgba(245,158,11,0.4)', '#fde68a'],
          invalid: ['#f43f5e', 'rgba(244,63,94,0.12)', 'rgba(244,63,94,0.4)', '#fecdd3'],
        }[state] || ['#94a3b8', 'rgba(148,163,184,0.12)', 'rgba(148,163,184,0.35)', '#e2e8f0'];

        var style = document.createElement('style');
        style.textContent =
          ':host{display:inline-block;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}' +
          '.pill{display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;' +
          'font-size:11.5px;line-height:1.2;text-decoration:none;border:1px solid ' + palette[2] + ';' +
          'background:' + palette[1] + ';color:' + palette[3] + '}' +
          '.dot{width:7px;height:7px;border-radius:50%;background:' + palette[0] + ';flex:0 0 auto}' +
          '.meta{opacity:.8;margin-left:4px}';

        var link = document.createElement('a');
        link.className = 'pill';
        link.href = String(this.getAttribute('origin') || DEFAULT_ORIGIN).replace(/\/+$/, '') + '/workbench';
        link.target = '_blank';
        link.rel = 'noreferrer';

        var dot = document.createElement('span');
        dot.className = 'dot';
        dot.setAttribute('aria-hidden', 'true');

        var text = document.createElement('span');
        text.textContent = label;
        link.appendChild(dot);
        link.appendChild(text);

        if (detail) {
          var meta = document.createElement('span');
          meta.className = 'meta';
          meta.textContent = detail;
          link.appendChild(meta);
        }

        root.appendChild(style);
        root.appendChild(link);
      }

      async _run() {
        var origin = this.getAttribute('origin') || DEFAULT_ORIGIN;
        var rawReceipt = this.getAttribute('receipt');
        try {
          if (rawReceipt) {
            var parsed = JSON.parse(rawReceipt);
            var res = await verifyReceipt(parsed, origin);
            this._render(
              res.status === 'verified' ? 'verified' : res.status === 'unsigned' ? 'unsigned' : 'invalid',
              res.status === 'verified'
                ? 'Sūkṣma · Ed25519 Verified'
                : res.status === 'unsigned'
                  ? 'Sūkṣma · Digest Only'
                  : 'Sūkṣma · Invalid Receipt',
              parsed.molecule ? String(parsed.molecule) : ''
            );
            return;
          }
          var mol = this.getAttribute('molecule') || 'water';
          var method = this.getAttribute('method') || 'HF';
          var basis = this.getAttribute('basis') || 'sto-3g';
          var live = await verifyLiveMolecule(origin, mol, method, basis);
          var energy = typeof live.data.energy_hartree === 'number'
            ? live.data.energy_hartree.toFixed(4) + ' Ha'
            : '';
          this._render(
            live.verification.status === 'verified'
              ? 'verified'
              : live.verification.status === 'unsigned'
                ? 'unsigned'
                : 'invalid',
            live.verification.status === 'verified'
              ? 'Sūkṣma · Ed25519 Verified'
              : live.verification.status === 'unsigned'
                ? 'Sūkṣma · Verified (unsigned)'
                : 'Sūkṣma · Check Failed',
            [live.data.molecule, energy].filter(Boolean).join(' · ')
          );
        } catch (err) {
          this._render('invalid', 'Sūkṣma · Unreachable', '');
        }
      }
    }

    customElements.define('suksma-receipt-badge', SuksmaReceiptBadge);
  }
})();
