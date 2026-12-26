const SAMPLES = {
  'water-bad': 'At HF/STO-3G, water has total energy -76.42 Ha and dipole moment 2.95 D.',
  'methane-bad': 'Methane at HF/STO-3G has a dipole moment of 0.85 D and energy -40.51 Ha.',
  'formaldehyde-dft': 'Formaldehyde at B3LYP/6-31G* has total energy -114.50 Ha and dipole moment 2.21 D.',
  'water-ok': 'Water at HF/STO-3G has total energy -74.963 Ha and dipole moment 1.726 D.',
};

const KNOWN = ['water', 'methane', 'ethylene', 'formaldehyde', 'benzene', 'ammonia', 'co2', 'glycine', 'aspirin', 'caffeine'];
const BASES = ['def2-tzvp', 'def2-svp', 'cc-pvdz', '6-31g*', '3-21g', 'sto-3g'];
const PAYLOAD_KEYS = [
  'basis', 'charge', 'dipole_debye', 'energy_hartree', 'engine', 'engine_mode', 'formula',
  'gap_ev', 'input_sha256', 'iodata_auditor', 'key_id', 'method', 'molden_digest_scope',
  'molden_sha256', 'molecule', 'receipt_id', 'spin', 'timestamp', 'validation_status', 'version',
  'xyz_sha256',
];

function parseClaim(text) {
  const lower = text.toLowerCase();
  const molecule = KNOWN.find((m) => new RegExp(`\\b${m}\\b`, 'i').test(lower)) || 'water';
  const method = /\bb3lyp\b/i.test(text) ? 'B3LYP' : /\bpbe0\b/i.test(text) ? 'PBE0' : /\bpbe\b/i.test(text) ? 'PBE' : 'HF';
  const basis = BASES.find((b) => lower.includes(b.replace('*', ''))) || (method === 'HF' ? 'sto-3g' : '6-31g*');
  const eMatch = text.match(/([-+]?\d+(?:\.\d+)?)\s*(?:ha|hartree)/i);
  const dMatch = text.match(/([-+]?\d+(?:\.\d+)?)\s*(?:d|debye)\b/i);
  return {
    molecule,
    method,
    basis,
    energy: eMatch ? Number(eMatch[1]) : null,
    dipole: dMatch ? Number(dMatch[1]) : null,
  };
}

function canonicalize(r) {
  const o = {};
  for (const k of PAYLOAD_KEYS) o[k] = r[k] ?? null;
  return JSON.stringify(o);
}

function b64ToBytes(b64) {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyEd25519(receipt, keyDoc) {
  if (!receipt || !receipt.signed || !receipt.signature_b64) {
    return { status: 'unsigned', label: 'Unsigned digest (SHA-256 only)' };
  }
  if (!keyDoc || !keyDoc.public_key_jwk || receipt.signature_alg !== 'Ed25519' || receipt.version !== 1) {
    return { status: 'invalid', label: 'Invalid key or receipt metadata' };
  }
  const key = await crypto.subtle.importKey('jwk', keyDoc.public_key_jwk, { name: 'Ed25519' }, false, ['verify']);
  const ok = await crypto.subtle.verify(
    { name: 'Ed25519' },
    key,
    b64ToBytes(receipt.signature_b64),
    new TextEncoder().encode(canonicalize(receipt))
  );
  return ok
    ? { status: 'verified', label: 'Ed25519 VALID (Web Crypto)' }
    : { status: 'invalid', label: 'Ed25519 INVALID' };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildMetricCard(check) {
  const card = el('div', `metric-card ${check.ok ? 'ok' : 'bad'}`);
  const head = el('div', 'metric-head');
  head.append(
    el('span', '', check.label),
    el('span', `pill ${check.ok ? 'ok' : 'bad'}`, check.ok ? 'MATCH' : 'OFF')
  );

  const vals = el('div', 'vals');
  const left = el('div');
  left.append(el('div', 'val-lbl', 'Claimed'), el('div', 'val-num', `${check.claimed.toFixed(check.digits)} ${check.unit}`));
  const right = el('div');
  right.append(el('div', 'val-lbl', 'Computed'), el('div', 'val-num', `${check.computed.toFixed(check.digits)} ${check.unit}`));
  vals.append(left, right);

  const diff = check.claimed - check.computed;
  const sign = diff >= 0 ? '+' : '';
  const delta = el('div', 'delta', `Δ = ${sign}${diff.toFixed(check.digits)} ${check.unit}  (tol ±${check.tol} ${check.unit})`);
  card.append(head, vals, delta);
  return card;
}

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('claimText').value = SAMPLES[btn.dataset.sample];
  });
});

document.getElementById('verifyBtn').addEventListener('click', async () => {
  const btn = document.getElementById('verifyBtn');
  const origin = document.getElementById('oracleOrigin').value.trim().replace(/\/+$/, '');
  const text = document.getElementById('claimText').value.trim();
  const resultWrap = document.getElementById('resultWrap');
  const verdictBanner = document.getElementById('verdictBanner');
  const verdictTitle = document.getElementById('verdictTitle');
  const verdictMeta = document.getElementById('verdictMeta');
  const checksGrid = document.getElementById('checksGrid');
  const cryptoBar = document.getElementById('cryptoBar');
  const cryptoStatus = document.getElementById('cryptoStatus');
  const cryptoMeta = document.getElementById('cryptoMeta');
  const out = document.getElementById('out');
  const errorBox = document.getElementById('errorBox');

  btn.disabled = true;
  btn.textContent = 'Verifying cross-origin…';
  errorBox.classList.add('hidden');
  errorBox.textContent = '';
  const t0 = performance.now();

  try {
    const claim = parseClaim(text);
    const [mcpResp, keyResp] = await Promise.all([
      fetch(`${origin}/api/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'verify_molecule_properties',
            arguments: { molecule: claim.molecule, method: claim.method, basis: claim.basis },
          },
        }),
      }),
      fetch(`${origin}/.well-known/suksma-oracle-key.json`).catch(() => null),
    ]);
    const mcp = await mcpResp.json();
    const data = mcp?.result?.structuredContent;
    if (!data || mcp?.result?.isError) {
      throw new Error(JSON.stringify(mcp?.error || mcp?.result?.content?.[0]?.text || 'MCP call failed'));
    }
    const keyDoc = keyResp && keyResp.ok ? await keyResp.json() : null;
    const receiptCheck = await verifyEd25519(data.receipt, keyDoc);
    const elapsedMs = Math.round(performance.now() - t0);

    const checks = [];
    if (claim.energy !== null) {
      checks.push({
        label: 'Total Energy',
        unit: 'Ha',
        digits: 4,
        tol: '0.01',
        claimed: claim.energy,
        computed: data.energy_hartree,
        ok: Math.abs(claim.energy - data.energy_hartree) <= 0.01,
      });
    }
    if (claim.dipole !== null) {
      checks.push({
        label: 'Dipole Moment',
        unit: 'D',
        digits: 3,
        tol: '0.10',
        claimed: claim.dipole,
        computed: data.dipole_debye,
        ok: Math.abs(claim.dipole - data.dipole_debye) <= 0.1,
      });
    }

    const refuted = checks.some((c) => !c.ok);
    const verdictKey = checks.length === 0 ? 'warn' : refuted ? 'refuted' : 'verified';
    verdictBanner.className = `verdict-banner ${verdictKey}`;
    verdictTitle.textContent = checks.length === 0 ? 'NO NUMERIC CLAIM FOUND' : refuted ? 'REFUTED BY PHYSICS' : 'VERIFIED BY PHYSICS';
    verdictMeta.textContent = `${data.molecule} · ${data.method}/${data.basis} · ${data.engine || 'oracle'} · ${elapsedMs} ms`;

    checksGrid.replaceChildren(...checks.map(buildMetricCard));

    cryptoBar.className = `crypto-bar ${receiptCheck.status === 'verified' ? '' : receiptCheck.status}`;
    cryptoStatus.textContent = receiptCheck.label;
    cryptoMeta.textContent = [
      data.receipt?.receipt_id ? `id: ${data.receipt.receipt_id}` : null,
      data.receipt?.molden_digest_scope ? `molden: ${data.receipt.molden_digest_scope}` : null,
    ].filter(Boolean).join(' · ');

    out.textContent = JSON.stringify({
      oracle: origin,
      molecule: data.molecule,
      method: data.method,
      basis: data.basis,
      engine: data.engine,
      checks: checks.map(({ label, claimed, computed, ok }) => ({ label, claimed, computed, ok })),
      receipt_verification: receiptCheck.label,
      receipt_id: data.receipt?.receipt_id || null,
      molden_digest_scope: data.receipt?.molden_digest_scope || null,
      elapsed_ms: elapsedMs,
    }, null, 2);

    resultWrap.classList.remove('hidden');
  } catch (err) {
    resultWrap.classList.add('hidden');
    errorBox.textContent = `Verification error: ${String(err)}`;
    errorBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Verify via MCP Oracle';
  }
});
