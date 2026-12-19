import type { CalculationOutput } from '../types/quantum';
import { formatBenchmarkCsv } from '../quantum/benchmark';

const FORMULA_LIKE_RE = /^[=+\-@\t\r]/;
const PLAIN_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export function neutralizeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (FORMULA_LIKE_RE.test(str) && !PLAIN_NUMBER_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

function csvCell(val: unknown): string {
  const str = neutralizeCsvCell(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: unknown[]): string {
  return cells.map(csvCell).join(',');
}

/**
 * Generates a structured CSV report for a single quantum chemistry calculation.
 */
export function buildMoleculeCsv(calc: CalculationOutput): string {
  const lines: string[] = [];

  lines.push(csvRow(['सूक्ष्म · Sūkṣma Calculation Report']));
  lines.push(csvRow(['Section', 'Field', 'Value', 'Unit']));
  lines.push(csvRow(['Summary', 'System ID', calc.molecule, '']));
  lines.push(csvRow(['Summary', 'Display Name', calc.name || calc.molecule, '']));
  lines.push(csvRow(['Summary', 'Formula', calc.formula, '']));
  lines.push(csvRow(['Summary', 'Point Group', calc.point_group, '']));
  lines.push(csvRow(['Summary', 'Method', calc.method, '']));
  lines.push(csvRow(['Summary', 'Spin Treatment', calc.spin_treatment || 'RHF', '']));
  lines.push(csvRow(['Summary', 'Basis Set', calc.basis, '']));
  lines.push(csvRow(['Summary', 'Basis Model', calc.basis_model || 'All-Electron', '']));
  lines.push(csvRow(['Summary', 'Solver Engine', calc.engine || 'Built-in TS Solver', '']));
  lines.push(csvRow(['Summary', 'Net Charge', calc.charge, 'e']));
  lines.push(csvRow(['Summary', 'Spin (2S)', calc.spin, '']));
  lines.push(csvRow(['Summary', 'Multiplicity (2S+1)', calc.multiplicity, '']));
  lines.push(csvRow(['Summary', 'Cartesian Basis Functions', calc.n_basis, '']));
  lines.push(csvRow(['Summary', 'Active Electrons', calc.n_electrons, 'e']));
  lines.push(csvRow(['Summary', 'Alpha / Beta Electrons', `${calc.n_alpha} / ${calc.n_beta}`, 'e']));
  lines.push(csvRow(['Summary', 'SCF Converged', calc.converged, '']));
  lines.push(csvRow(['Summary', 'SCF Iterations', calc.iterations, 'cycles']));
  lines.push(csvRow(['Energetics', 'Total SCF Energy', calc.energy_hartree.toFixed(8), 'Ha']));
  lines.push(
    csvRow(['Energetics', 'Nuclear Repulsion Energy', calc.nuclear_repulsion_hartree.toFixed(8), 'Ha'])
  );
  lines.push(csvRow(['Energetics', 'HOMO Energy', calc.homo_ev.toFixed(4), 'eV']));
  lines.push(csvRow(['Energetics', 'LUMO Energy', calc.lumo_ev.toFixed(4), 'eV']));
  lines.push(csvRow(['Energetics', 'HOMO-LUMO Gap', calc.gap_ev.toFixed(4), 'eV']));
  lines.push(csvRow(['Dipole', 'Dipole Magnitude', calc.dipole_debye.toFixed(4), 'Debye']));
  lines.push(
    csvRow([
      'Dipole',
      'Dipole Vector (X Y Z)',
      calc.dipole_vector_debye.map((v) => v.toFixed(4)).join(' '),
      'Debye',
    ])
  );
  if (calc.s2_expectation !== undefined) {
    lines.push(
      csvRow([
        'Spin',
        '<S^2> Expectation / Exact',
        `${calc.s2_expectation.toFixed(4)} / ${(calc.s2_exact ?? 0).toFixed(4)}`,
        '',
      ])
    );
  }
  lines.push(csvRow(['Performance', 'Wall-Clock Compute Time', calc.time_seconds.toFixed(4), 's']));
  lines.push(csvRow(['Validation', 'Overall Status', calc.validation.status.toUpperCase(), '']));
  lines.push(
    csvRow([
      'Validation',
      'Molden Round-Trip Audit',
      (calc.validation.checks.molden_roundtrip ?? calc.validation.checks.iodata_roundtrip)
        ? 'PASS'
        : 'FAIL',
      '',
    ])
  );
  if (calc.validation.checks.symmetry_zero_dipole !== undefined) {
    lines.push(
      csvRow([
        'Validation',
        'Symmetry Zero Dipole Check',
        calc.validation.checks.symmetry_zero_dipole ? 'PASS' : 'FAIL',
        '',
      ])
    );
  }
  for (let i = 0; i < calc.validation.notes.length; i++) {
    lines.push(csvRow(['Validation', `Note ${i + 1}`, calc.validation.notes[i], '']));
  }

  lines.push('');
  lines.push(
    csvRow([
      'Atom Index',
      'Element',
      'Atomic Number (Z)',
      'Effective Z',
      'X (Angstrom)',
      'Y (Angstrom)',
      'Z (Angstrom)',
      'Mulliken Charge (e)',
    ])
  );
  for (let i = 0; i < calc.atoms.length; i++) {
    const atom = calc.atoms[i];
    const q = calc.mulliken_charges[i]?.charge ?? 0;
    lines.push(
      csvRow([
        i + 1,
        atom.element,
        atom.atomicNumber,
        atom.effectiveCharge,
        atom.coordsAng[0].toFixed(5),
        atom.coordsAng[1].toFixed(5),
        atom.coordsAng[2].toFixed(5),
        q.toFixed(5),
      ])
    );
  }

  lines.push('');
  lines.push(csvRow(['Spin Channel', 'MO Index', 'Energy (eV)', 'Occupation']));
  for (let i = 0; i < calc.mo_energies_ev.length; i++) {
    lines.push(
      csvRow([
        calc.mo_energies_beta_ev ? 'Alpha' : 'Spatial',
        i + 1,
        calc.mo_energies_ev[i].toFixed(4),
        calc.mo_occupations[i] ?? 0,
      ])
    );
  }
  if (calc.mo_energies_beta_ev && calc.mo_occupations_beta) {
    for (let i = 0; i < calc.mo_energies_beta_ev.length; i++) {
      lines.push(
        csvRow([
          'Beta',
          i + 1,
          calc.mo_energies_beta_ev[i].toFixed(4),
          calc.mo_occupations_beta[i] ?? 0,
        ])
      );
    }
  }

  lines.push('');
  lines.push(csvRow(['SCF Iteration', 'Total Energy (Ha)', 'Delta E (Ha)', 'RMS Density']));
  for (const step of calc.scf_history) {
    lines.push(
      csvRow([
        step.iteration,
        step.energy_hartree.toFixed(8),
        step.delta_e.toExponential(4),
        step.rms_density.toExponential(4),
      ])
    );
  }

  return `${lines.join('\n')}\n`;
}

// --- Pure TypeScript PDF 1.4 Writer (Zero external dependencies, valid xref byte offsets) ---

function escapePdfString(text: string): string {
  // Strip non-ASCII chars for PDF Type1 standard encoding safety
  const ascii = text
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/₆/g, '6')
    .replace(/⁺/g, '+')
    .replace(/⁻/g, '-')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₅/g, '5')
    .replace(/₇/g, '7')
    .replace(/₈/g, '8')
    .replace(/₉/g, '9')
    .replace(/ū/g, 'u')
    .replace(/Ū/g, 'U')
    .replace(/ṣ/g, 's')
    .replace(/Ṣ/g, 'S')
    .replace(/Δ/g, 'Delta ')
    .replace(/μ/g, 'mu')
    .replace(/⟨/g, '<')
    .replace(/⟩/g, '>')
    .replace(/·/g, '-')
    .replace(/Å/g, 'A')
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

interface PdfLine {
  text: string;
  font: 'F1' | 'F2' | 'F3'; // F1=Helvetica, F2=Helvetica-Bold, F3=Courier
  size: number;
  spaceBefore?: number;
  ruleAfter?: boolean;
}

function buildReportLines(calc: CalculationOutput): PdfLine[] {
  const lines: PdfLine[] = [];
  const label = `${calc.name || calc.molecule} (${calc.formula})`;

  lines.push({
    text: `Suksma Electronic Structure Report`,
    font: 'F2',
    size: 16,
  });
  lines.push({
    text: `${label}  |  ${calc.spin_treatment || calc.method}/${calc.basis}  |  Point Group: ${calc.point_group}`,
    font: 'F1',
    size: 10,
    ruleAfter: true,
  });

  lines.push({
    text: '1. System & Energetic Summary',
    font: 'F2',
    size: 11,
    spaceBefore: 8,
  });

  const kv: Array<[string, string]> = [
    ['System / Formula', `${calc.name || calc.molecule} (${calc.formula})`],
    ['Level of Theory', `${calc.method} (${calc.spin_treatment || 'RHF'}) / ${calc.basis}`],
    ['Basis Model', calc.basis_model || 'All-Electron'],
    ['Solver Engine', calc.engine || 'Built-in TS Solver'],
    ['Charge / Spin (2S) / Mult', `${calc.charge} / ${calc.spin} / ${calc.multiplicity}`],
    ['Active Electrons (a / b)', `${calc.n_electrons} (${calc.n_alpha} alpha, ${calc.n_beta} beta)`],
    ['Cartesian AOs / Iterations', `${calc.n_basis} functions / ${calc.iterations} cycles (converged=${calc.converged})`],
    ['Total SCF Energy', `${calc.energy_hartree.toFixed(8)} Hartree`],
    ['Nuclear Repulsion Energy', `${calc.nuclear_repulsion_hartree.toFixed(8)} Hartree`],
    ['HOMO / LUMO / Gap', `${calc.homo_ev.toFixed(3)} / ${calc.lumo_ev.toFixed(3)} / ${calc.gap_ev.toFixed(3)} eV`],
    ['Dipole Moment', `${calc.dipole_debye.toFixed(4)} Debye  [${calc.dipole_vector_debye.map((v) => v.toFixed(3)).join(', ')}]`],
  ];
  if (calc.s2_expectation !== undefined) {
    kv.push([
      'Spin Expectation <S^2>',
      `${calc.s2_expectation.toFixed(4)} (exact ${(calc.s2_exact ?? 0).toFixed(4)})`,
    ]);
  }
  kv.push(['Wall-Clock Runtime', `${calc.time_seconds.toFixed(4)} s`]);
  const moldenOk = calc.validation.checks.molden_roundtrip ?? calc.validation.checks.iodata_roundtrip;
  kv.push([
    'Validation Audit',
    `${calc.validation.status.toUpperCase()} (SCF=${calc.validation.checks.scf_converged}, Molden=${moldenOk})`,
  ]);

  for (const [k, v] of kv) {
    lines.push({
      text: `${k.padEnd(28, ' ')} : ${v}`,
      font: 'F3',
      size: 9,
    });
  }

  if (calc.validation.notes.length > 0) {
    lines.push({
      text: 'Validation Notes',
      font: 'F2',
      size: 10,
      spaceBefore: 8,
    });
    for (const note of calc.validation.notes) {
      const full = `- ${note}`;
      const words = full.split(/\s+/);
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (candidate.length > 94 && line) {
          lines.push({ text: line, font: 'F1', size: 9 });
          line = `  ${word}`;
        } else {
          line = candidate;
        }
      }
      if (line) {
        lines.push({ text: line, font: 'F1', size: 9 });
      }
    }
  }

  lines.push({
    text: '2. Cartesian Geometry & Mulliken Partial Charges (Angstrom / e)',
    font: 'F2',
    size: 11,
    spaceBefore: 10,
  });
  lines.push({
    text: 'Idx  Sym   Z    Z_eff       X (A)       Y (A)       Z (A)    Mulliken q',
    font: 'F3',
    size: 9,
  });
  for (let i = 0; i < calc.atoms.length; i++) {
    const a = calc.atoms[i];
    const q = calc.mulliken_charges[i]?.charge ?? 0;
    const row = [
      String(i + 1).padStart(3, ' '),
      a.element.padStart(4, ' '),
      String(a.atomicNumber).padStart(4, ' '),
      String(a.effectiveCharge).padStart(7, ' '),
      a.coordsAng[0].toFixed(4).padStart(11, ' '),
      a.coordsAng[1].toFixed(4).padStart(11, ' '),
      a.coordsAng[2].toFixed(4).padStart(11, ' '),
      (q >= 0 ? `+${q.toFixed(4)}` : q.toFixed(4)).padStart(13, ' '),
    ].join(' ');
    lines.push({ text: row, font: 'F3', size: 8.5 });
  }

  lines.push({
    text: '3. Frontier Molecular Orbitals (Alpha / Spatial Window)',
    font: 'F2',
    size: 11,
    spaceBefore: 10,
  });
  lines.push({
    text: 'MO Index     Occ        Energy (eV)        Energy (Hartree)',
    font: 'F3',
    size: 9,
  });
  const nOccAlpha = calc.n_alpha;
  const startMo = Math.max(0, nOccAlpha - 5);
  const endMo = Math.min(calc.mo_energies_ev.length, nOccAlpha + 5);
  for (let i = startMo; i < endMo; i++) {
    const eEv = calc.mo_energies_ev[i];
    const eHa = eEv / 27.211386245988;
    const occ = calc.mo_occupations[i] ?? 0;
    const tag =
      i === nOccAlpha - 1 ? ' (HOMO)' : i === nOccAlpha ? ' (LUMO)' : '';
    const row = `${String(i + 1).padStart(5, ' ')}    ${String(occ).padStart(5, ' ')}    ${eEv.toFixed(4).padStart(14, ' ')}    ${eHa.toFixed(6).padStart(16, ' ')}${tag}`;
    lines.push({ text: row, font: 'F3', size: 8.5 });
  }

  if (calc.mo_energies_beta_ev?.length && calc.mo_occupations_beta?.length) {
    lines.push({
      text: '3b. Frontier Molecular Orbitals (Beta Channel Window)',
      font: 'F2',
      size: 11,
      spaceBefore: 10,
    });
    lines.push({
      text: 'MO Index     Occ        Energy (eV)        Energy (Hartree)',
      font: 'F3',
      size: 9,
    });
    const nOccBeta = calc.n_beta;
    const startBeta = Math.max(0, nOccBeta - 5);
    const endBeta = Math.min(calc.mo_energies_beta_ev.length, nOccBeta + 5);
    for (let i = startBeta; i < endBeta; i++) {
      const eEv = calc.mo_energies_beta_ev[i];
      const eHa = eEv / 27.211386245988;
      const occ = calc.mo_occupations_beta[i] ?? 0;
      const tag =
        i === nOccBeta - 1 ? ' (HOMO)' : i === nOccBeta ? ' (LUMO)' : '';
      const row = `${String(i + 1).padStart(5, ' ')}    ${String(occ).padStart(5, ' ')}    ${eEv.toFixed(4).padStart(14, ' ')}    ${eHa.toFixed(6).padStart(16, ' ')}${tag}`;
      lines.push({ text: row, font: 'F3', size: 8.5 });
    }
  }

  lines.push({
    text: '4. SCF Convergence History (First & Final Cycles)',
    font: 'F2',
    size: 11,
    spaceBefore: 10,
  });
  lines.push({
    text: 'Iter     Total Energy (Ha)         Delta E (Ha)         RMS Density',
    font: 'F3',
    size: 9,
  });
  const hist = calc.scf_history;
  const shownSteps =
    hist.length <= 14
      ? hist
      : [...hist.slice(0, 6), ...hist.slice(hist.length - 6)];
  for (let i = 0; i < shownSteps.length; i++) {
    if (hist.length > 14 && i === 6) {
      lines.push({ text: '  ... intermediate DIIS cycles omitted ...', font: 'F3', size: 8.5 });
    }
    const h = shownSteps[i];
    lines.push({
      text: `${String(h.iteration).padStart(4, ' ')}   ${h.energy_hartree.toFixed(8).padStart(19, ' ')}   ${h.delta_e.toExponential(3).padStart(16, ' ')}   ${h.rms_density.toExponential(3).padStart(16, ' ')}`,
      font: 'F3',
      size: 8.5,
    });
  }

  return lines;
}

/**
 * Generates a valid binary PDF 1.4 byte array for a single calculation report.
 */
export function buildMoleculePdfBytes(calc: CalculationOutput): Uint8Array {
  const reportLines = buildReportLines(calc);
  const pagesCmds: string[] = [];
  let cmds: string[] = [];
  let y = 748;
  const minY = 54;

  const flushPage = () => {
    if (cmds.length > 0) {
      pagesCmds.push(cmds.join('\n'));
      cmds = [];
    }
    y = 748;
  };

  for (const item of reportLines) {
    const gap = (item.spaceBefore || 0) + item.size * 1.42;
    if (y - gap < minY) {
      flushPage();
    }
    y -= item.spaceBefore || 0;
    cmds.push(
      `BT /${item.font} ${item.size} Tf 48 ${y.toFixed(1)} Td (${escapePdfString(item.text)}) Tj ET`
    );
    y -= item.size * 1.42;
    if (item.ruleAfter) {
      cmds.push(`0.75 w 0.65 0.72 0.80 RG 48 ${(y + 4).toFixed(1)} m 564 ${(y + 4).toFixed(1)} l S 0 0 0 RG`);
      y -= 6;
    }
  }
  flushPage();

  if (pagesCmds.length === 0) {
    pagesCmds.push('BT /F1 11 Tf 48 740 Td (Empty Report) Tj ET');
  }

  // Assemble PDF objects:
  // 1: Catalog
  // 2: Pages
  // 3: Font F1 (Helvetica)
  // 4: Font F2 (Helvetica-Bold)
  // 5: Font F3 (Courier)
  // 6..5+2N: Pairs of [PageObj, ContentStreamObj]
  const objects: string[] = [];
  const pageObjNums: number[] = [];
  const firstPageObjNum = 6;
  for (let p = 0; p < pagesCmds.length; p++) {
    pageObjNums.push(firstPageObjNum + p * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n');

  for (let p = 0; p < pagesCmds.length; p++) {
    const pageId = firstPageObjNum + p * 2;
    const contentId = pageId + 1;
    const stream = pagesCmds[p];
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    bytePos += bytes.length;
  };

  pushStr('%PDF-1.4\n');
  for (const obj of objects) {
    offsets.push(bytePos);
    pushStr(obj);
  }

  const xrefOffset = bytePos;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return out;
}

function sanitizeFilename(s: string): string {
  return s.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'molecule';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

export function downloadMoleculeCsv(calc: CalculationOutput): void {
  const csv = buildMoleculeCsv(calc);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const filename = `${sanitizeFilename(calc.molecule)}_${calc.method.toLowerCase()}_${sanitizeFilename(calc.basis)}_report.csv`;
  triggerBlobDownload(blob, filename);
}

export function downloadMoleculePdf(calc: CalculationOutput): void {
  const bytes = buildMoleculePdfBytes(calc);
  const pdfCopy = new Uint8Array(bytes.byteLength);
  pdfCopy.set(bytes);
  const blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
  const filename = `${sanitizeFilename(calc.molecule)}_${calc.method.toLowerCase()}_${sanitizeFilename(calc.basis)}_report.pdf`;
  triggerBlobDownload(blob, filename);
}

/**
 * Exports the currently displayed benchmark matrix as CSV directly from client state.
 */
export function downloadBenchmarkCsv(results: CalculationOutput[]): void {
  const csv = formatBenchmarkCsv(results);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, 'quantum_chem_benchmark.csv');
}

/**
 * Exports the currently displayed benchmark matrix as JSON directly from client state.
 */
export function downloadBenchmarkJson(results: CalculationOutput[]): void {
  const blob = new Blob([JSON.stringify(results, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, 'quantum_chem_benchmark.json');
}
