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
const SVG_NS = 'http://www.w3.org/2000/svg';
const history = [];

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
    ? { status: 'verified', label: 'Ed25519 VALID · Web Crypto' }
    : { status: 'invalid', label: 'Ed25519 INVALID' };
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

function svgEl(tag, attrs) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v));
  return n;
}

function setStep(name, state, msText) {
  const node = document.querySelector(`[data-step="${name}"]`);
  if (!node) return;
  node.className = `step ${state || ''}`.trim();
  const msEl = document.getElementById(`ms-${name}`);
  if (msEl && msText !== undefined) msEl.textContent = msText;
}

function renderParsedTokens() {
  const box = document.getElementById('parsedTokens');
  const text = document.getElementById('claimText').value;
  const c = parseClaim(text);
  const items = [];

  const mk = (cls, k, v) => {
    const sp = el('span', `tok ${cls}`.trim());
    sp.append(el('b', '', `${k}:`), document.createTextNode(v));
    return sp;
  };
  items.push(mk('', 'mol', c.molecule));
  items.push(mk('', 'theory', `${c.method}/${c.basis}`));
  if (c.energy !== null) items.push(mk('energy', 'E', `${c.energy} Ha`));
  if (c.dipole !== null) items.push(mk('dipole', 'μ', `${c.dipole} D`));
  box.replaceChildren(...items);
}

function buildDeltaSvg(check) {
  const svg = svgEl('svg', { viewBox: '0 0 420 42', class: 'delta-svg', role: 'img', 'aria-label': `${check.label} comparison chart` });
  const span = Math.max(Math.abs(check.claimed - check.computed) * 1.45, check.tolNum * 5);
  const minV = check.computed - span;
  const maxV = check.computed + span;
  const xOf = (val) => 18 + Math.max(0, Math.min(1, (val - minV) / (maxV - minV))) * 384;

  const cx = xOf(check.computed);
  const lx = xOf(check.claimed);
  const tolLeft = xOf(check.computed - check.tolNum);
  const tolRight = xOf(check.computed + check.tolNum);

  // Axis track
  svg.appendChild(svgEl('line', { x1: 18, y1: 22, x2: 402, y2: 22, stroke: 'currentColor', 'stroke-opacity': 0.2, 'stroke-width': 2, 'stroke-linecap': 'round' }));
  // Tolerance band around computed truth
  svg.appendChild(svgEl('rect', { x: tolLeft, y: 15, width: Math.max(6, tolRight - tolLeft), height: 14, rx: 4, fill: '#10b981', 'fill-opacity': 0.28, stroke: '#10b981', 'stroke-opacity': 0.7, 'stroke-width': 1 }));
  // Error connector bar
  if (Math.abs(lx - cx) > 2) {
    svg.appendChild(svgEl('line', { x1: cx, y1: 22, x2: lx, y2: 22, stroke: check.ok ? '#10b981' : '#f43f5e', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
  }
  const isDark = document.documentElement.classList.contains('dark');
  const okClr = isDark ? '#34d399' : '#059669';
  const badClr = isDark ? '#fb7185' : '#e11d48';
  // Computed pin (green)
  svg.appendChild(svgEl('circle', { cx, cy: 22, r: 5.5, fill: '#10b981', stroke: isDark ? '#052e16' : '#ffffff', 'stroke-width': 1.5 }));
  const tComp = svgEl('text', { x: cx, y: 10, 'text-anchor': 'middle', fill: okClr, 'font-size': 9, 'font-family': 'JetBrains Mono, monospace', 'font-weight': 600 });
  tComp.textContent = 'oracle';
  svg.appendChild(tComp);

  // Claimed pin (red/green)
  svg.appendChild(svgEl('circle', { cx: lx, cy: 22, r: 5.5, fill: check.ok ? '#10b981' : '#f43f5e', stroke: '#ffffff', 'stroke-width': 1.5 }));
  const tClaim = svgEl('text', { x: Math.max(36, Math.min(384, lx)), y: 39, 'text-anchor': 'middle', fill: check.ok ? okClr : badClr, 'font-size': 9, 'font-family': 'JetBrains Mono, monospace', 'font-weight': 600 });
  tClaim.textContent = 'claimed';
  svg.appendChild(tClaim);

  return svg;
}

function buildCheckCard(check) {
  const card = el('div', `check-card ${check.ok ? 'ok' : 'bad'}`);
  const top = el('div', 'check-top');
  top.append(
    el('span', 'check-label', check.label),
    el('span', `check-status ${check.ok ? 'ok' : 'bad'}`, check.ok ? 'WITHIN TOLERANCE' : 'OUT OF RANGE')
  );

  const diff = check.claimed - check.computed;
  const sign = diff >= 0 ? '+' : '';
  const nums = el('div', 'nums-row');
  const b1 = el('div', `num-box ${check.ok ? 'ok' : 'bad'}`);
  b1.append(el('small', '', 'Claimed'), el('strong', '', `${check.claimed.toFixed(check.digits)} ${check.unit}`));
  const b2 = el('div', 'num-box');
  b2.append(el('small', '', 'Oracle'), el('strong', '', `${check.computed.toFixed(check.digits)} ${check.unit}`));
  const b3 = el('div', `num-box ${check.ok ? 'ok' : 'bad'}`);
  b3.append(el('small', '', 'Δ Error'), el('strong', '', `${sign}${diff.toFixed(check.digits)} ${check.unit}`));
  nums.append(b1, b2, b3);

  card.append(top, nums, buildDeltaSvg(check));
  return card;
}

function renderHistory() {
  const wrap = document.getElementById('historyWrap');
  const list = document.getElementById('historyList');
  if (history.length === 0) {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  list.replaceChildren(
    ...history.slice(0, 5).map((item) => {
      const btn = el('button', 'hist-row');
      btn.type = 'button';
      const left = el('span', '', `${item.molecule} · ${item.method}/${item.basis}`);
      const right = el('span', '', `${item.verdict} · ${item.ms} ms`);
      right.style.color = item.verdict === 'VERIFIED' ? 'var(--emerald)' : item.verdict === 'REFUTED' ? 'var(--rose)' : 'var(--amber)';
      btn.append(left, right);
      btn.addEventListener('click', () => {
        document.getElementById('claimText').value = item.text;
        renderParsedTokens();
        void runAudit();
      });
      return btn;
    })
  );
}

async function runAudit() {
  const btn = document.getElementById('verifyBtn');
  const origin = document.getElementById('oracleOrigin').value.trim().replace(/\/+$/, '');
  const text = document.getElementById('claimText').value.trim();
  const resultWrap = document.getElementById('resultWrap');
  const stageHint = document.getElementById('stageHint');
  const verdictSlab = document.getElementById('verdictSlab');
  const verdictWord = document.getElementById('verdictWord');
  const verdictSub = document.getElementById('verdictSub');
  const enginePill = document.getElementById('enginePill');
  const checksList = document.getElementById('checksList');
  const proofBar = document.getElementById('proofBar');
  const proofMain = document.getElementById('proofMain');
  const proofMeta = document.getElementById('proofMeta');
  const out = document.getElementById('out');
  const errorBox = document.getElementById('errorBox');

  btn.disabled = true;
  btn.textContent = 'Auditing…';
  errorBox.classList.add('hidden');
  errorBox.textContent = '';

  const t0 = performance.now();
  setStep('parse', 'active', 'parsing…');
  setStep('mcp', '', 'waiting');
  setStep('key', '', 'waiting');
  setStep('verify', '', 'waiting');

  try {
    const claim = parseClaim(text);
    setStep('parse', 'done', `${claim.molecule} parsed`);
    setStep('mcp', 'active', 'fetching…');
    setStep('key', 'active', 'fetching…');

    const tMcp = performance.now();
    const mcpPromise = fetch(`${origin}/api/mcp`, {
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
    }).then(async (r) => ({ data: await r.json(), ms: Math.round(performance.now() - tMcp) }));

    const tKey = performance.now();
    const keyPromise = fetch(`${origin}/.well-known/suksma-oracle-key.json`)
      .then(async (r) => ({ doc: r.ok ? await r.json() : null, ms: Math.round(performance.now() - tKey) }))
      .catch(() => ({ doc: null, ms: Math.round(performance.now() - tKey) }));

    const [mcpRes, keyRes] = await Promise.all([mcpPromise, keyPromise]);
    const data = mcpRes.data?.result?.structuredContent;
    if (!data || mcpRes.data?.result?.isError) {
      setStep('mcp', 'err', 'error');
      throw new Error(JSON.stringify(mcpRes.data?.error || mcpRes.data?.result?.content?.[0]?.text || 'MCP call failed'));
    }

    setStep('mcp', 'done', `${mcpRes.ms} ms`);
    setStep('key', keyRes.doc ? 'done' : 'err', keyRes.doc ? `${keyRes.ms} ms` : 'unavailable');
    setStep('verify', 'active', 'checking…');

    const tVer = performance.now();
    const receiptCheck = await verifyEd25519(data.receipt, keyRes.doc);
    const verMs = Math.max(1, Math.round(performance.now() - tVer));
    setStep(
      'verify',
      receiptCheck.status === 'invalid' ? 'err' : 'done',
      receiptCheck.status === 'verified' ? `valid · ${verMs} ms` : receiptCheck.status
    );

    const elapsedMs = Math.round(performance.now() - t0);
    const checks = [];
    if (claim.energy !== null) {
      checks.push({
        label: 'Total Electronic Energy',
        unit: 'Ha',
        digits: 4,
        tolNum: 0.01,
        claimed: claim.energy,
        computed: data.energy_hartree,
        ok: Math.abs(claim.energy - data.energy_hartree) <= 0.01,
      });
    }
    if (claim.dipole !== null) {
      checks.push({
        label: 'Electric Dipole Moment',
        unit: 'D',
        digits: 3,
        tolNum: 0.1,
        claimed: claim.dipole,
        computed: data.dipole_debye,
        ok: Math.abs(claim.dipole - data.dipole_debye) <= 0.1,
      });
    }

    const refuted = checks.some((c) => !c.ok);
    const key = checks.length === 0 ? 'warn' : refuted ? 'refuted' : 'verified';
    const word = checks.length === 0 ? 'NO NUMERIC CLAIM' : refuted ? 'REFUTED' : 'VERIFIED';

    verdictSlab.className = `verdict-slab ${key}`;
    verdictWord.textContent = word;
    verdictSub.textContent = `${data.molecule} · ${data.method}/${data.basis} · round-trip ${elapsedMs} ms`;
    enginePill.textContent = data.engine || 'oracle';
    stageHint.textContent = `Last audited: ${data.molecule}`;

    checksList.replaceChildren(...checks.map(buildCheckCard));

    proofBar.className = `proof-bar ${receiptCheck.status === 'verified' ? '' : receiptCheck.status}`.trim();
    proofMain.textContent = receiptCheck.label;
    proofMeta.textContent = [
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
    history.unshift({ text, molecule: data.molecule, method: data.method, basis: data.basis, verdict: word, ms: elapsedMs });
    renderHistory();
  } catch (err) {
    resultWrap.classList.add('hidden');
    errorBox.textContent = `Audit error: ${String(err)}`;
    errorBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Audit Against Physics →';
  }
}

document.getElementById('claimText').addEventListener('input', renderParsedTokens);
document.getElementById('verifyBtn').addEventListener('click', runAudit);
document.getElementById('originToggle').addEventListener('click', () => {
  document.getElementById('originDrawer').classList.toggle('hidden');
});
document.getElementById('themeBtn').addEventListener('click', (e) => {
  const isDark = document.documentElement.classList.toggle('dark');
  e.currentTarget.textContent = isDark ? '☀' : '☾';
});
document.getElementById('copyJsonBtn').addEventListener('click', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  await navigator.clipboard?.writeText(document.getElementById('out').textContent || '').catch(() => {});
  const b = e.currentTarget;
  b.textContent = 'Copied';
  setTimeout(() => { b.textContent = 'Copy JSON'; }, 1400);
});

document.querySelectorAll('[data-sample]').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('[data-sample]').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    document.getElementById('claimText').value = SAMPLES[card.dataset.sample];
    renderParsedTokens();
    void runAudit();
  });
});

renderParsedTokens();
