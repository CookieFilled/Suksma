import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMoleculeCsv,
  buildMoleculePdfBytes,
  downloadMoleculePdfSmart,
  neutralizeCsvCell,
} from './reportExport';
import { formatBenchmarkCsv } from '../quantum/benchmark';
import { runSingleCalculation } from '../quantum/validator';

test('Molecule report generator builds structured CSV and valid PDF 1.4 binary', () => {
  const calc = runSingleCalculation({
    molecule: 'water',
    method: 'HF',
    basis: 'sto-3g',
  });

  const csv = buildMoleculeCsv(calc);
  assert.ok(csv.includes('सूक्ष्म · Sūkṣma Calculation Report'));
  assert.ok(csv.includes('-74.96294'));
  assert.ok(csv.includes('Mulliken Charge (e)'));
  assert.ok(csv.includes('Spatial'));

  const pdfBytes = buildMoleculePdfBytes(calc);
  const pdfText = new TextDecoder().decode(pdfBytes);
  assert.ok(pdfText.startsWith('%PDF-1.4\n'), 'PDF should start with %PDF-1.4 header');
  assert.ok(pdfText.includes('Suksma Electronic Structure Report'));
  assert.ok(pdfText.includes('Molecular Structure Diagram \\(Vector 3D Projection\\)'));
  assert.ok(pdfText.includes('1. Frontier Molecular Orbitals'));
  assert.ok(pdfText.includes('2. SCF Convergence'));
  assert.ok(pdfText.includes('3. Electronic Density of States'));
  assert.ok(pdfText.includes('4. Mulliken Partial Charges'));
  assert.ok(pdfText.includes('%%EOF\n'), 'PDF should end with %%EOF marker');
  assert.ok(pdfText.includes('xref\n'), 'PDF should include valid xref table');
});

test('CSV export neutralizes formula injection while preserving signed numeric values', () => {
  assert.equal(neutralizeCsvCell('=HYPERLINK("http://evil")'), `'=HYPERLINK("http://evil")`);
  assert.equal(neutralizeCsvCell('+cmd|"/c calc"!A0'), `'+cmd|"/c calc"!A0`);
  assert.equal(neutralizeCsvCell('@SUM(1+1)'), `'@SUM(1+1)`);
  assert.equal(neutralizeCsvCell('-74.96294665'), '-74.96294665');
  assert.equal(neutralizeCsvCell('-1.2e-4'), '-1.2e-4');

  const calc = runSingleCalculation({
    molecule: 'water',
    method: 'HF',
    basis: 'sto-3g',
  });
  const poisoned = { ...calc, molecule: '=CMD()', formula: '+H2O' };
  const benchCsv = formatBenchmarkCsv([poisoned]);
  assert.ok(benchCsv.includes(`"'=CMD()"`));
  assert.ok(benchCsv.includes(`"'+H2O"`));
  assert.ok(benchCsv.includes('-74.96294'));
});

test('Open-shell PDF report includes Beta molecular orbitals section and transliterates symbols', () => {
  const o2 = runSingleCalculation({
    molecule: 'O2',
    method: 'HF',
    basis: 'sto-3g',
  });
  assert.ok(o2.mo_energies_beta_ev?.length);
  const pdfText = new TextDecoder().decode(buildMoleculePdfBytes(o2));
  assert.ok(pdfText.includes('3b. Frontier Molecular Orbitals \\(Beta Channel Window\\)'));
  assert.ok(pdfText.includes('<S^2>'));
});

test('downloadMoleculePdfSmart retries without PNG when PNG-carrying request fails and surfaces source metadata', async () => {
  const calc = {
    ...runSingleCalculation({ molecule: 'water', method: 'HF', basis: 'sto-3g' }),
    engine_mode: 'pyscf' as const,
  };
  const calls: Array<{ hasPng: boolean }> = [];
  const origFetch = globalThis.fetch;
  const origCreateObj = URL.createObjectURL;
  const origRevokeObj = URL.revokeObjectURL;
  const origDocument = (globalThis as { document?: unknown }).document;
  let downloadedName = '';

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const hasPng = Boolean(body.structure_png_b64);
    calls.push({ hasPng });
    if (hasPng) {
      return new Response(JSON.stringify({ detail: 'bad snapshot' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'X-Suksma-Pdf-Engine': 'matplotlib',
      },
    });
  }) as typeof fetch;
  URL.createObjectURL = () => 'blob:mock-pdf';
  URL.revokeObjectURL = () => {};
  (globalThis as { document?: unknown }).document = {
    createElement: () => {
      const el = {
        href: '',
        download: '',
        style: { display: '' },
        click() {
          downloadedName = el.download;
        },
        remove() {},
      };
      return el;
    },
    body: { appendChild: () => {} },
  };

  try {
    const res = await downloadMoleculePdfSmart(calc, {
      pngDataUrl: 'data:image/png;base64,AAAA',
      renderMode: 'ball-stick',
    });
    assert.deepEqual(calls, [{ hasPng: true }, { hasPng: false }]);
    assert.equal(res.source, 'pyscf-matplotlib');
    assert.equal(res.usedPng, false);
    assert.equal(downloadedName, 'water_hf_sto-3g_figures.pdf');
  } finally {
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateObj;
    URL.revokeObjectURL = origRevokeObj;
    (globalThis as { document?: unknown }).document = origDocument;
  }
});
