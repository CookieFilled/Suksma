import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ByoComputeError,
  extractByoErrorDetail,
  normalizeByoComputeUrl,
  requestByoComputeBenchmark,
  requestByoComputeCalculation,
  testByoComputeHealth,
} from './byoCompute';

test('normalizeByoComputeUrl accepts HTTPS and loopback HTTP, rejects unsafe schemes/hosts', () => {
  assert.deepEqual(normalizeByoComputeUrl('http://127.0.0.1:8000/'), { ok: true, url: 'http://127.0.0.1:8000' });
  assert.deepEqual(normalizeByoComputeUrl('http://localhost:7860/api/'), { ok: true, url: 'http://localhost:7860/api' });
  assert.deepEqual(normalizeByoComputeUrl('https://my-pyscf.hf.space/'), { ok: true, url: 'https://my-pyscf.hf.space' });

  assert.equal(normalizeByoComputeUrl('http://evil.example.com:8000').ok, false);
  assert.equal(normalizeByoComputeUrl('https://user:pass@my-pyscf.hf.space').ok, false);
  assert.equal(normalizeByoComputeUrl('https://my-pyscf.hf.space?foo=bar').ok, false);
  assert.equal(normalizeByoComputeUrl('file:///etc/passwd').ok, false);
});

test('extractByoErrorDetail formats both string and FastAPI validation array details', () => {
  assert.equal(extractByoErrorDetail({ detail: 'Invalid token' }, 401), 'Invalid token');
  assert.equal(
    extractByoErrorDetail({ detail: [{ loc: ['body', 'charge'], msg: 'Input should be <= 6' }] }, 422),
    'charge: Input should be <= 6'
  );
  assert.equal(extractByoErrorDetail(null, 500), 'BYO PySCF HTTP 500');
});

test('testByoComputeHealth enforces required token and passes Bearer header', async () => {
  const seen: Array<{ url: string; auth: string | null }> = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    seen.push({ url: String(input), auth: headers.get('authorization') });
    if (String(input).endsWith('/health')) {
      return new Response(
        JSON.stringify({ version: '2.15.1', auth_enforced: true, methods: ['HF', 'B3LYP'], bases: ['sto-3g'] }),
        { status: 200 }
      );
    }
    if (String(input).endsWith('/benchmark')) {
      const body = JSON.parse(String(init?.body || '{}')) as { items: Array<{ molecule: string }> };
      assert.equal(body.items.length, 2);
      return new Response(
        JSON.stringify({
          results: body.items.map((it) => ({
            molecule: it.molecule,
            formula: 'H₂O',
            method: 'HF',
            basis: 'sto-3g',
            engine: 'PySCF 2.15.1',
            energy_hartree: -74.962947,
            gap_ev: 27.125,
            dipole_debye: 1.726,
            validation: { status: 'pass', checks: { scf_converged: true, iodata_roundtrip: true }, notes: [] },
          })),
          summary: { total_calculations: 2, passed: 2, warned: 0, failed: 0, total_time_seconds: 0.4 },
          csv_url: '/api/results/csv',
          json_url: '/api/results/json',
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({
      molecule: 'water',
      formula: 'H₂O',
      method: 'HF',
      basis: 'sto-3g',
      engine: 'PySCF 2.15.1',
      energy_hartree: -74.962947,
      gap_ev: 27.125,
      dipole_debye: 1.726,
      validation: { status: 'pass', checks: { scf_converged: true, iodata_roundtrip: true }, notes: [] },
    }), { status: 200 });
  }) as typeof fetch;

  try {
    const missingTok = await testByoComputeHealth('http://127.0.0.1:8000', '');
    assert.equal(missingTok.ok, false);
    assert.equal(missingTok.authEnforced, true);

    const h = await testByoComputeHealth('http://127.0.0.1:8000', 'secret-tok');
    assert.equal(h.ok, true);
    assert.equal(h.version, '2.15.1');

    const res = await requestByoComputeCalculation(
      { enabled: true, url: 'http://127.0.0.1:8000', token: 'secret-tok' },
      { molecule: 'water', method: 'HF', basis: 'sto-3g' }
    );
    assert.equal(res.engine_mode, 'pyscf');
    assert.equal(res.engine, 'PySCF 2.15.1 (BYO)');
    assert.equal(seen[1].auth, 'Bearer secret-tok');
    assert.equal(seen[2].url, 'http://127.0.0.1:8000/calculate');

    const bench = await requestByoComputeBenchmark(
      { enabled: true, url: 'http://127.0.0.1:8000', token: 'secret-tok' },
      ['water', 'methane'],
      [{ type: 'HF', basis: 'sto-3g' }]
    );
    assert.equal(bench.results.length, 2);
    assert.equal(bench.results[0].engine, 'PySCF 2.15.1 (BYO)');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('requestByoComputeCalculation throws ByoComputeError preserving status and Pydantic array detail', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ detail: [{ loc: ['body', 'spin'], msg: 'Input should be >= 0' }] }),
      { status: 422 }
    )) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        requestByoComputeCalculation(
          { enabled: true, url: 'http://127.0.0.1:8000', token: '' },
          { molecule: 'water', method: 'HF', basis: 'sto-3g', spin: -1 }
        ),
      (err: unknown) =>
        err instanceof ByoComputeError && err.status === 422 && err.message === 'spin: Input should be >= 0'
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
