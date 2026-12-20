import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoleculeCsv, buildMoleculePdfBytes, neutralizeCsvCell } from './reportExport';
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
