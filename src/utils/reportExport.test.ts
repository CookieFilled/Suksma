import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoleculeCsv, buildMoleculePdfBytes } from './reportExport';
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
  assert.ok(pdfText.includes('%%EOF\n'), 'PDF should end with %%EOF marker');
  assert.ok(pdfText.includes('xref\n'), 'PDF should include valid xref table');
});
