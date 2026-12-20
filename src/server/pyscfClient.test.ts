import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePyscfUrl,
  probePyscfHealth,
  readPyscfConfig,
  requestPyscfCalculation,
  requestPyscfFiguresPdf,
  type PyscfCalculatePayload,
} from './pyscfClient.ts';

const SAMPLE_PAYLOAD: PyscfCalculatePayload = {
  molecule: 'water',
  name: 'Water',
  formula: 'H2O',
  point_group: 'C2v',
  atoms: [
    { element: 'O', coordsAng: [0, 0, 0.117] },
    { element: 'H', coordsAng: [0, 0.757, -0.469] },
    { element: 'H', coordsAng: [0, -0.757, -0.469] },
  ],
  charge: 0,
  spin: 0,
  method: 'HF',
  basis: 'sto-3g',
};

test('normalizePyscfUrl enforces http/https and strips credentials and trailing slashes', () => {
  assert.equal(normalizePyscfUrl('http://pyscf.railway.internal:8000///'), 'http://pyscf.railway.internal:8000');
  assert.equal(normalizePyscfUrl('https://user:pass@pyscf.example.com/api/?a=1#frag'), 'https://pyscf.example.com/api');
  assert.equal(normalizePyscfUrl('file:///etc/passwd'), null);
  assert.equal(normalizePyscfUrl('javascript:alert(1)'), null);
  assert.equal(normalizePyscfUrl('   '), null);
});

test('readPyscfConfig bounds timeout and parses allowFallback flag', () => {
  const cfg = readPyscfConfig({
    PYSCF_SERVICE_URL: 'https://pyscf.example.com/',
    PYSCF_SERVICE_TOKEN: 'secret-tok',
    PYSCF_TIMEOUT_MS: '500',
    PYSCF_ALLOW_FALLBACK: 'false',
  });
  assert.equal(cfg.baseUrl, 'https://pyscf.example.com');
  assert.equal(cfg.token, 'secret-tok');
  assert.equal(cfg.timeoutMs, 2000);
  assert.equal(cfg.allowFallback, false);
});

test('requestPyscfCalculation injects Bearer token and tags engine_mode pyscf', async () => {
  let seenAuth: string | undefined;
  let seenUrl = '';
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    seenAuth = headers?.Authorization;
    return new Response(
      JSON.stringify({ molecule: 'water', method: 'HF', basis: 'sto-3g', energy_hartree: -74.963, engine: 'PySCF 2.8.0' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const res = await requestPyscfCalculation(
    SAMPLE_PAYLOAD,
    { baseUrl: 'http://pyscf.internal:8000', token: 'tok123', timeoutMs: 5000, allowFallback: true },
    fakeFetch
  );
  assert.equal(seenUrl, 'http://pyscf.internal:8000/calculate');
  assert.equal(seenAuth, 'Bearer tok123');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.engine_mode, 'pyscf');
    assert.equal(res.data.engine, 'PySCF 2.8.0');
  }
});

test('requestPyscfCalculation preserves HTTP 422 without falling back', async () => {
  const fakeFetch = (async () =>
    new Response(JSON.stringify({ detail: 'Basis not defined for element Og.' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  const res = await requestPyscfCalculation(
    SAMPLE_PAYLOAD,
    { baseUrl: 'http://pyscf.internal:8000', token: '', timeoutMs: 5000, allowFallback: true },
    fakeFetch
  );
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 422);
    assert.equal(res.fallbackAllowed, false);
    assert.match(res.detail, /Basis not defined/);
  }
});

test('requestPyscfCalculation respects allowFallback when upstream is unreachable', async () => {
  const downFetch = (async () => {
    throw new Error('connect ECONNREFUSED');
  }) as typeof fetch;

  const soft = await requestPyscfCalculation(
    SAMPLE_PAYLOAD,
    { baseUrl: 'http://pyscf.internal:8000', token: '', timeoutMs: 5000, allowFallback: true },
    downFetch
  );
  assert.equal(soft.ok, false);
  if (!soft.ok) assert.equal(soft.fallbackAllowed, true);

  const strict = await requestPyscfCalculation(
    SAMPLE_PAYLOAD,
    { baseUrl: 'http://pyscf.internal:8000', token: '', timeoutMs: 5000, allowFallback: false },
    downFetch
  );
  assert.equal(strict.ok, false);
  if (!strict.ok) assert.equal(strict.fallbackAllowed, false);
});

test('probePyscfHealth reads version, methods, and bases cleanly', async () => {
  const healthyFetch = (async () =>
    new Response(
      JSON.stringify({
        status: 'ok',
        engine: 'pyscf',
        version: '2.8.0',
        methods: ['HF', 'B3LYP', 'PBE'],
        bases: ['sto-3g', '6-31g*', 'def2-svp'],
        ecp_bases: ['def2-svp'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  const health = await probePyscfHealth(
    { baseUrl: 'https://ripiece-suksma-pyscf.hf.space', token: '', timeoutMs: 5000, allowFallback: true },
    healthyFetch,
    true
  );
  assert.equal(health.configured, true);
  assert.equal(health.reachable, true);
  assert.equal(health.version, '2.8.0');
  assert.equal(health.service_host, 'ripiece-suksma-pyscf.hf.space');
  assert.equal(health.hosting_provider, 'Hugging Face Spaces');
  assert.deepEqual(health.bases, ['sto-3g', '6-31g*', 'def2-svp']);
});

test('requestPyscfFiguresPdf injects Bearer auth, validates %PDF- bytes, and handles unconfigured', async () => {
  const unconf = await requestPyscfFiguresPdf(
    SAMPLE_PAYLOAD,
    { baseUrl: null, token: '', timeoutMs: 5000, allowFallback: true }
  );
  assert.equal(unconf.ok, false);
  if (!unconf.ok) assert.equal(unconf.status, 503);

  let seenAuth: string | undefined;
  let seenUrl = '';
  const fakePdfFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(input);
    seenAuth = (init?.headers as Record<string, string>)?.Authorization;
    return new Response(new TextEncoder().encode('%PDF-1.4\n%fake\n%%EOF\n'), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="water_hf_sto-3g_figures.pdf"',
      },
    });
  }) as typeof fetch;

  const res = await requestPyscfFiguresPdf(
    SAMPLE_PAYLOAD,
    { baseUrl: 'https://ripiece-suksma-pyscf.hf.space', token: 'tok99', timeoutMs: 5000, allowFallback: true },
    fakePdfFetch
  );
  assert.equal(seenUrl, 'https://ripiece-suksma-pyscf.hf.space/figures/pdf');
  assert.equal(seenAuth, 'Bearer tok99');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.filename, 'water_hf_sto-3g_figures.pdf');
    assert.ok(res.pdfBuffer.subarray(0, 5).toString('ascii') === '%PDF-');
  }

  const badMimeFetch = (async () =>
    new Response('not a pdf', { status: 200, headers: { 'Content-Type': 'text/plain' } })) as typeof fetch;
  const badRes = await requestPyscfFiguresPdf(
    SAMPLE_PAYLOAD,
    { baseUrl: 'https://ripiece-suksma-pyscf.hf.space', token: '', timeoutMs: 5000, allowFallback: true },
    badMimeFetch
  );
  assert.equal(badRes.ok, false);
  if (!badRes.ok) assert.equal(badRes.status, 502);
});
