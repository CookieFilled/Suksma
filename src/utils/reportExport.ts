import type { CalculationOutput } from '../types/quantum';
import { formatBenchmarkCsv } from '../quantum/benchmark';
import { computeChargeScale, computeDosSpectrum } from './chartMath';
import { buildCenteredMoleculeGeometry, type MoleculeRenderMode } from './molecule3d';
import { getDefaultSvgAngles, projectSceneToSvg } from './moleculeSvg';
import { loadByoCompute } from './byoCompute';

const PRESET_MOLECULE_IDS = new Set([
  'water',
  'methane',
  'ethylene',
  'formaldehyde',
  'benzene',
  'ammonia',
  'co2',
]);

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

function pdfText(
  x: number,
  y: number,
  text: string,
  font: 'F1' | 'F2' | 'F3' = 'F1',
  size = 8,
  color = '0.06 0.09 0.16'
): string {
  return `q ${color} rg BT /${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapePdfString(text)}) Tj ET Q`;
}

function pdfLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke = '0.80 0.84 0.88',
  width = 0.7,
  dash = ''
): string {
  const dashOp = dash ? `[${dash}] 0 d ` : '';
  return `q ${dashOp}${width} w ${stroke} RG ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S Q`;
}

function pdfRect(
  x: number,
  y: number,
  w: number,
  h: number,
  fill?: string,
  stroke?: string,
  width = 0.6
): string {
  const parts = ['q'];
  if (fill) parts.push(`${fill} rg`);
  if (stroke) parts.push(`${width} w ${stroke} RG`);
  parts.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re`);
  if (fill && stroke) parts.push('B');
  else if (fill) parts.push('f');
  else parts.push('S');
  parts.push('Q');
  return parts.join(' ');
}

function buildVectorChartsPageStream(calc: CalculationOutput, pageNum: number): string {
  const cmds: string[] = [];
  const label = `${calc.name || calc.molecule} (${calc.formula})`;
  const theory = `${calc.spin_treatment || calc.method}/${calc.basis}`;

  // Accent header strip
  cmds.push(pdfRect(0, 768, 612, 24, '0.06 0.09 0.16'));
  cmds.push(pdfRect(0, 765, 153, 3, '0.26 0.52 0.96'));
  cmds.push(pdfRect(153, 765, 153, 3, '0.92 0.26 0.21'));
  cmds.push(pdfRect(306, 765, 153, 3, '0.98 0.74 0.02'));
  cmds.push(pdfRect(459, 765, 153, 3, '0.20 0.66 0.33'));
  cmds.push(pdfText(42, 777, 'Suksma Scientific Charts  |  Vector PDF Report', 'F2', 9.5, '1 1 1'));
  cmds.push(pdfText(412, 777, `${theory}`, 'F3', 8.5, '0.58 0.88 0.76'));
  cmds.push(pdfText(42, 738, `${label}  -  Electronic Structure Diagnostics`, 'F2', 13, '0.06 0.09 0.16'));
  cmds.push(pdfText(42, 722, `Point Group: ${calc.point_group}  |  E_tot = ${calc.energy_hartree.toFixed(6)} Ha  |  Gap = ${calc.gap_ev.toFixed(3)} eV  |  Dipole = ${calc.dipole_debye.toFixed(3)} D`, 'F1', 8.2, '0.35 0.40 0.48'));

  // Helper to draw a framed panel
  const drawPanelFrame = (x: number, y: number, w: number, h: number, title: string, subtitle: string) => {
    cmds.push(pdfRect(x, y, w, h, '0.99 0.995 1', '0.84 0.87 0.91', 0.7));
    cmds.push(pdfText(x + 10, y + h - 16, title, 'F2', 9.2, '0.06 0.09 0.16'));
    cmds.push(pdfText(x + 10, y + h - 27, subtitle, 'F3', 6.7, '0.40 0.45 0.53'));
  };

  // --- Panel 1 (Top-Left): Frontier MO Energy Ladder ---
  const p1 = { x: 42, y: 420, w: 256, h: 274 };
  drawPanelFrame(p1.x, p1.y, p1.w, p1.h, '1. Frontier Molecular Orbitals', `Gap = ${calc.gap_ev.toFixed(3)} eV  (${calc.mo_energies_beta_ev?.length ? 'Alpha channel' : 'Restricted'})`);
  const nOcc = calc.n_alpha;
  const energies = calc.mo_energies_ev;
  const occs = calc.mo_occupations;
  const startMo = Math.max(0, nOcc - 3);
  const endMo = Math.min(energies.length, Math.max(nOcc + 3, 2));
  const mos = energies.slice(startMo, endMo).map((e, off) => {
    const idx = startMo + off;
    const isHomo = nOcc > 0 && idx === nOcc - 1;
    const isLumo = idx === nOcc;
    const lbl = isHomo ? 'HOMO' : isLumo ? 'LUMO' : idx === nOcc - 2 ? 'HOMO-1' : idx === nOcc + 1 ? 'LUMO+1' : `MO ${idx + 1}`;
    return { idx, e, occ: occs[idx] ?? 0, isHomo, isLumo, lbl };
  });
  const moMin = Math.min(...mos.map((m) => m.e), -15);
  const moMax = Math.max(...mos.map((m) => m.e), 10);
  const moSpan = Math.max(moMax - moMin, 1);
  const moY0 = p1.y + 32;
  const moY1 = p1.y + p1.h - 48;
  const mapMoY = (e: number) => moY0 + ((e - moMin) / moSpan) * (moY1 - moY0);

  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const ev = moMin + frac * moSpan;
    const gy = mapMoY(ev);
    cmds.push(pdfLine(p1.x + 36, gy, p1.x + 152, gy, '0.90 0.92 0.95', 0.5, i === 0 || i === 4 ? '' : '2 2'));
    cmds.push(pdfText(p1.x + 10, gy - 2.2, `${ev.toFixed(0)}`, 'F3', 6.5, '0.45 0.50 0.57'));
  }
  cmds.push(pdfLine(p1.x + 36, moY0, p1.x + 36, moY1, '0.60 0.65 0.72', 0.7));

  const homoItem = mos.find((m) => m.isHomo);
  const lumoItem = mos.find((m) => m.isLumo);
  if (homoItem && lumoItem && lumoItem.e > homoItem.e) {
    const hy = mapMoY(homoItem.e);
    const ly = mapMoY(lumoItem.e);
    cmds.push(pdfRect(p1.x + 50, hy, 88, Math.max(1, ly - hy), '0.91 0.95 1.00'));
  }

  // Stagger labels vertically in PDF coordinates (bottom -> top)
  const placedMos = mos
    .map((m) => ({ ...m, y: mapMoY(m.e), ly: mapMoY(m.e) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < placedMos.length; i++) {
    if (placedMos[i].ly - placedMos[i - 1].ly < 11) {
      placedMos[i].ly = placedMos[i - 1].ly + 11;
    }
  }
  for (let i = placedMos.length - 1; i >= 0; i--) {
    const cap = i === placedMos.length - 1 ? moY1 + 2 : placedMos[i + 1].ly - 11;
    if (placedMos[i].ly > cap) placedMos[i].ly = Math.max(moY0, cap);
  }
  for (const m of placedMos) {
    const col = m.isHomo ? '0.00 0.44 0.89' : m.isLumo ? '0.85 0.47 0.02' : m.occ > 0 ? '0.12 0.16 0.23' : '0.58 0.64 0.72';
    cmds.push(pdfLine(p1.x + 50, m.y, p1.x + 138, m.y, col, m.isHomo || m.isLumo ? 1.8 : 1.1, m.occ > 0 ? '' : '3 2'));
    if (Math.abs(m.ly - m.y) > 1.2) {
      cmds.push(pdfLine(p1.x + 138, m.y, p1.x + 148, m.ly, col, 0.5));
    }
    if (m.occ > 0) {
      cmds.push(pdfText(p1.x + 86, m.y + 2.5, `${calc.mo_energies_beta_ev?.length ? 'a' : 'occ'} ${m.occ}`, 'F3', 5.8, col));
    }
    cmds.push(pdfText(p1.x + 151, m.ly - 2.3, `${m.lbl} ${m.e.toFixed(2)}`, 'F3', 6.0, col));
  }
  cmds.push(pdfText(p1.x + 10, p1.y + 12, 'Energy (eV)  |  Solid = occupied, dashed = virtual', 'F1', 6.3, '0.45 0.50 0.57'));

  // --- Panel 2 (Top-Right): SCF Convergence ---
  const p2 = { x: 314, y: 420, w: 256, h: 274 };
  drawPanelFrame(p2.x, p2.y, p2.w, p2.h, '2. SCF Convergence', `${calc.iterations} cycles  |  ${calc.time_seconds.toFixed(3)} s  |  log10 |dE (Ha)|`);
  const hist = calc.scf_history;
  const scfX0 = p2.x + 40;
  const scfX1 = p2.x + p2.w - 16;
  const scfY0 = p2.y + 38;
  const scfY1 = p2.y + p2.h - 46;
  const logs = hist.map((h) => Math.log10(Math.max(Math.abs(h.delta_e), 1e-10)));
  const minLog = Math.min(...logs, -8);
  const maxLog = Math.max(...logs, 2);
  const logSpan = Math.max(maxLog - minLog, 1);
  const scfX = (idx: number) => scfX0 + (idx / Math.max(hist.length - 1, 1)) * (scfX1 - scfX0);
  const scfY = (ld: number) => scfY0 + ((ld - minLog) / logSpan) * (scfY1 - scfY0);

  for (let exp = Math.ceil(minLog); exp <= Math.floor(maxLog); exp += 2) {
    const gy = scfY(exp);
    cmds.push(pdfLine(scfX0, gy, scfX1, gy, '0.90 0.92 0.95', 0.5, '2 2'));
    cmds.push(pdfText(p2.x + 8, gy - 2.2, `1e${exp}`, 'F3', 6.1, '0.45 0.50 0.57'));
  }
  if (-7 >= minLog && -7 <= maxLog) {
    const ty = scfY(-7);
    cmds.push(pdfLine(scfX0, ty, scfX1, ty, '0.02 0.59 0.41', 0.8, '3 2'));
    cmds.push(pdfText(scfX0 + 3, ty + 3, 'conv 1e-7 Ha', 'F3', 5.8, '0.02 0.50 0.35'));
  }
  cmds.push(pdfLine(scfX0, scfY0, scfX0, scfY1, '0.60 0.65 0.72', 0.7));
  cmds.push(pdfLine(scfX0, scfY0, scfX1, scfY0, '0.60 0.65 0.72', 0.7));

  if (hist.length > 1) {
    const polyPts = hist.map((h, i) => `${scfX(i).toFixed(1)} ${scfY(Math.log10(Math.max(Math.abs(h.delta_e), 1e-10))).toFixed(1)}`);
    cmds.push(
      `q 0.88 0.94 1.00 rg ${scfX0.toFixed(1)} ${scfY0.toFixed(1)} m ${polyPts.map((pt) => `${pt} l`).join(' ')} ${scfX(hist.length - 1).toFixed(1)} ${scfY0.toFixed(1)} l h f Q`
    );
    cmds.push(
      `q 1.5 w 0.00 0.44 0.89 RG ${polyPts.map((pt, i) => `${pt} ${i === 0 ? 'm' : 'l'}`).join(' ')} S Q`
    );
  }
  for (let i = 0; i < hist.length; i++) {
    const cx = scfX(i);
    const cy = scfY(Math.log10(Math.max(Math.abs(hist[i].delta_e), 1e-10)));
    cmds.push(pdfRect(cx - 2, cy - 2, 4, 4, '0.00 0.44 0.89'));
  }
  cmds.push(pdfText(scfX0, p2.y + 24, '1', 'F3', 6.2, '0.45 0.50 0.57'));
  cmds.push(pdfText(scfX1 - 8, p2.y + 24, `${Math.max(hist.length, 1)}`, 'F3', 6.2, '0.45 0.50 0.57'));
  cmds.push(pdfText(p2.x + 84, p2.y + 12, 'SCF Iteration (Pulay DIIS)', 'F1', 6.3, '0.45 0.50 0.57'));

  // --- Panel 3 (Bottom-Left): Gaussian-Broadened DOS ---
  const p3 = { x: 42, y: 108, w: 256, h: 274 };
  const isOpen = Boolean(calc.mo_energies_beta_ev?.length);
  const dos = computeDosSpectrum(calc.mo_energies_ev, calc.mo_occupations, {
    sigmaEv: 0.8,
    numPoints: 100,
    virtualWeight: isOpen ? 1 : 2,
    homoEv: calc.homo_ev,
    lumoEv: calc.lumo_ev,
    rangeMode: 'frontier',
  });
  drawPanelFrame(p3.x, p3.y, p3.w, p3.h, '3. Electronic Density of States', `Gaussian sigma = 0.8 eV  |  Frontier window`);
  const dX0 = p3.x + 34;
  const dX1 = p3.x + p3.w - 14;
  const dY0 = p3.y + 38;
  const dY1 = p3.y + p3.h - 46;
  const mapDosX = (e: number) => dX0 + ((e - dos.minE) / Math.max(dos.maxE - dos.minE, 1e-6)) * (dX1 - dX0);
  const mapDosY = (d: number) => dY0 + (d / dos.maxDos) * (dY1 - dY0);

  for (let i = 1; i <= 4; i++) {
    const gy = dY0 + (i / 4) * (dY1 - dY0);
    cmds.push(pdfLine(dX0, gy, dX1, gy, '0.90 0.92 0.95', 0.5, '2 2'));
  }
  if (calc.homo_ev >= dos.minE && calc.lumo_ev <= dos.maxE && calc.lumo_ev > calc.homo_ev) {
    const hx = mapDosX(calc.homo_ev);
    const lx = mapDosX(calc.lumo_ev);
    cmds.push(pdfRect(hx, dY0, Math.max(1, lx - hx), dY1 - dY0, '0.92 0.98 0.95'));
  }
  if (dos.points.length > 1) {
    const occPts = dos.points.map((pt) => `${mapDosX(pt.energy).toFixed(1)} ${mapDosY(pt.occupied).toFixed(1)}`);
    const virtPts = dos.points.map((pt) => `${mapDosX(pt.energy).toFixed(1)} ${mapDosY(pt.virtual).toFixed(1)}`);
    cmds.push(
      `q 0.82 0.91 1.00 rg ${dX0.toFixed(1)} ${dY0.toFixed(1)} m ${occPts.map((pt) => `${pt} l`).join(' ')} ${dX1.toFixed(1)} ${dY0.toFixed(1)} l h f Q`
    );
    cmds.push(
      `q 1.2 w 0.00 0.44 0.89 RG ${occPts.map((pt, i) => `${pt} ${i === 0 ? 'm' : 'l'}`).join(' ')} S Q`
    );
    cmds.push(
      `q [3 2] 0 d 1.1 w 0.85 0.47 0.02 RG ${virtPts.map((pt, i) => `${pt} ${i === 0 ? 'm' : 'l'}`).join(' ')} S Q`
    );
  }
  for (let m = 0; m < calc.mo_energies_ev.length; m++) {
    const ev = calc.mo_energies_ev[m];
    if (ev < dos.minE || ev > dos.maxE) continue;
    const tx = mapDosX(ev);
    const isOcc = (calc.mo_occupations[m] ?? 0) > 0;
    cmds.push(pdfLine(tx, dY0, tx, dY0 + (isOcc ? 9 : 6), isOcc ? '0.00 0.44 0.89' : '0.85 0.47 0.02', 0.7));
  }
  cmds.push(pdfLine(dX0, dY0, dX0, dY1, '0.60 0.65 0.72', 0.7));
  cmds.push(pdfLine(dX0, dY0, dX1, dY0, '0.60 0.65 0.72', 0.7));
  cmds.push(pdfText(p3.x + 8, dY1 - 4, dos.maxDos.toFixed(1), 'F3', 6.1, '0.45 0.50 0.57'));
  cmds.push(pdfText(p3.x + 18, dY0 - 1, '0', 'F3', 6.1, '0.45 0.50 0.57'));
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const ev = dos.minE + frac * (dos.maxE - dos.minE);
    cmds.push(pdfText(dX0 + frac * (dX1 - dX0) - 8, p3.y + 24, `${ev.toFixed(0)}`, 'F3', 6.0, '0.45 0.50 0.57'));
  }
  cmds.push(pdfText(p3.x + 48, p3.y + 12, 'Energy (eV)  |  Blue = occupied, amber = virtual', 'F1', 6.2, '0.45 0.50 0.57'));

  // --- Panel 4 (Bottom-Right): Mulliken Partial Charges ---
  const p4 = { x: 314, y: 108, w: 256, h: 274 };
  drawPanelFrame(p4.x, p4.y, p4.w, p4.h, '4. Mulliken Partial Charges', `Dipole mu = ${calc.dipole_debye.toFixed(3)} D  |  ${calc.atoms.length} atoms`);
  const charges = calc.mulliken_charges;
  const qScale = computeChargeScale(charges);
  const qX0 = p4.x + 38;
  const qX1 = p4.x + p4.w - 14;
  const qY0 = p4.y + 38;
  const qY1 = p4.y + p4.h - 46;
  const qMidY = (qY0 + qY1) / 2;
  const qHalfH = (qY1 - qY0) / 2;

  for (const frac of [-1, -0.5, 0, 0.5, 1]) {
    const gy = qMidY + frac * qHalfH;
    cmds.push(pdfLine(qX0, gy, qX1, gy, frac === 0 ? '0.35 0.40 0.48' : '0.90 0.92 0.95', frac === 0 ? 0.9 : 0.5, frac === 0 ? '' : '2 2'));
    const qv = frac * qScale;
    cmds.push(pdfText(p4.x + 8, gy - 2.2, `${qv > 0 ? '+' : ''}${qv.toFixed(2)}`, 'F3', 6.0, '0.45 0.50 0.57'));
  }
  const shownCharges = charges.slice(0, 18);
  const slotW = (qX1 - qX0) / Math.max(shownCharges.length, 1);
  const barW = Math.min(20, Math.max(5, slotW * 0.62));
  for (let i = 0; i < shownCharges.length; i++) {
    const c = shownCharges[i];
    const cx = qX0 + i * slotW + slotW / 2;
    const bh = Math.max(1.2, (Math.abs(c.charge) / qScale) * qHalfH);
    const isPos = c.charge >= 0;
    const by = isPos ? qMidY : qMidY - bh;
    cmds.push(pdfRect(cx - barW / 2, by, barW, bh, isPos ? '0.00 0.44 0.89' : '0.86 0.21 0.18'));
    if (shownCharges.length <= 12) {
      cmds.push(pdfText(cx - 7, isPos ? by + bh + 3 : by - 7.5, `${c.charge >= 0 ? '+' : ''}${c.charge.toFixed(2)}`, 'F3', 5.2, isPos ? '0.00 0.40 0.80' : '0.72 0.13 0.11'));
    }
    cmds.push(pdfText(cx - 4.5, p4.y + 24, `${c.element}${shownCharges.length <= 12 ? c.atomIndex + 1 : ''}`, 'F3', 5.6, '0.20 0.24 0.31'));
  }
  if (charges.length > 18) {
    cmds.push(pdfText(p4.x + 12, p4.y + 12, `Showing first 18 of ${charges.length} atoms (full table on Page 1)`, 'F1', 6.1, '0.45 0.50 0.57'));
  } else {
    cmds.push(pdfText(p4.x + 56, p4.y + 12, 'Blue = +d (electron-poor), coral = -d (electron-rich)', 'F1', 6.1, '0.45 0.50 0.57'));
  }

  // Page footer
  cmds.push(pdfText(42, 42, `Generated locally as pure PDF 1.4 vector backup (${calc.engine || 'Built-in TS Solver'}). For PySCF 2D orbital contours, run with HF PySCF online.`, 'F1', 6.8, '0.45 0.50 0.57'));
  cmds.push(pdfText(535, 42, `Page ${pageNum}`, 'F1', 7.2, '0.45 0.50 0.57'));
  return cmds.join('\n');
}

function hexToPdfRgb(hex: string, fallback = '0.39 0.45 0.55'): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return fallback;
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)}`;
}

function pdfCircle(
  cx: number,
  cy: number,
  r: number,
  fill?: string,
  stroke?: string,
  width = 0.6
): string {
  const k = 0.5522847498 * r;
  const parts = ['q'];
  if (fill) parts.push(`${fill} rg`);
  if (stroke) parts.push(`${width} w ${stroke} RG`);
  parts.push(
    `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m`,
    `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c`,
    `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c`,
    `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c`,
    `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c`
  );
  if (fill && stroke) parts.push('B');
  else if (fill) parts.push('f');
  else parts.push('S');
  parts.push('Q');
  return parts.join(' ');
}

function buildVectorStructureCardStream(
  calc: CalculationOutput,
  renderMode: MoleculeRenderMode = 'ball-stick'
): string {
  const card = { x: 48, y: 562, w: 516, h: 138 };
  const cmds: string[] = [];
  cmds.push(pdfRect(card.x, card.y, card.w, card.h, '0.985 0.99 1', '0.80 0.84 0.89', 0.8));
  cmds.push(pdfText(card.x + 12, card.y + card.h - 15, 'Molecular Structure Diagram (Vector 3D Projection)', 'F2', 8.5, '0.06 0.09 0.16'));
  const modeLabel =
    renderMode === 'space-fill'
      ? 'Space-Fill'
      : renderMode === 'homo'
        ? 'HOMO View'
        : renderMode === 'lumo'
          ? 'LUMO View'
          : 'Ball & Stick';
  cmds.push(pdfText(card.x + card.w - 72, card.y + card.h - 15, modeLabel, 'F3', 7.0, '0.35 0.42 0.52'));

  if (!calc.atoms.length) return cmds.join('\n');

  const boxW = 240;
  const boxH = 104;
  const boxLeft = card.x + (card.w - boxW) / 2;
  const boxTop = card.y + card.h - 22;
  const geom = buildCenteredMoleculeGeometry(calc.atoms, renderMode);
  const angles = getDefaultSvgAngles(calc.molecule, geom.boundingRadius, calc.atoms.length, renderMode);
  const frontierOrbital =
    renderMode === 'homo'
      ? calc.frontier_orbitals?.homo ?? null
      : renderMode === 'lumo'
        ? calc.frontier_orbitals?.lumo ?? null
        : null;
  const proj = projectSceneToSvg({
    atoms: calc.atoms,
    mode: renderMode,
    dipoleVector: calc.dipole_vector_debye,
    dipoleMagnitude: calc.dipole_debye,
    frontierOrbital,
    yaw: angles.yaw,
    pitch: angles.pitch,
    zoom: 1,
    width: boxW,
    height: boxH,
  });

  // Convert SVG top-left coords into PDF bottom-left coords cleanly inside the card.
  const sx = (px: number) => boxLeft + px;
  const sy = (py: number) => boxTop - py;

  for (const item of proj.items) {
    if (item.kind === 'ring') {
      // Single-atom orbital guide ring: draw simplified faint circle + beads
      const cx = boxLeft + boxW / 2;
      const cy = boxTop - boxH / 2;
      const r = 24;
      cmds.push(pdfCircle(cx, cy, r, undefined, '0.62 0.72 0.84', 0.6));
      for (const bead of item.beads) {
        cmds.push(pdfCircle(sx(bead.x), sy(bead.y), Math.max(1.8, bead.r * 0.65), '0.01 0.52 0.78'));
      }
    } else if (item.kind === 'bond') {
      const colA = hexToPdfRgb(item.colorA);
      const colB = hexToPdfRgb(item.colorB);
      const lw = Math.max(1.0, Math.min(3.2, item.strokeWidth * 0.45));
      for (const seg of item.segmentsA) {
        cmds.push(`q 1 J ${seg.dashed ? '[2 2] 0 d ' : ''}${lw.toFixed(2)} w ${colA} RG ${sx(seg.x1).toFixed(1)} ${sy(seg.y1).toFixed(1)} m ${sx(seg.x2).toFixed(1)} ${sy(seg.y2).toFixed(1)} l S Q`);
      }
      for (const seg of item.segmentsB) {
        cmds.push(`q 1 J ${seg.dashed ? '[2 2] 0 d ' : ''}${lw.toFixed(2)} w ${colB} RG ${sx(seg.x1).toFixed(1)} ${sy(seg.y1).toFixed(1)} m ${sx(seg.x2).toFixed(1)} ${sy(seg.y2).toFixed(1)} l S Q`);
      }
      if (item.aromaticDash) {
        const d = item.aromaticDash;
        cmds.push(`q 1 J [2.5 2] 0 d 0.9 w 0.28 0.34 0.41 RG ${sx(d.x1).toFixed(1)} ${sy(d.y1).toFixed(1)} m ${sx(d.x2).toFixed(1)} ${sy(d.y2).toFixed(1)} l S Q`);
      }
    } else if (item.kind === 'lobe') {
      const fill = item.sign > 0 ? '0.00 0.44 0.89' : '0.86 0.21 0.18';
      const lx = sx((item.ox + item.tx) * 0.5);
      const ly = sy((item.oy + item.ty) * 0.5);
      cmds.push(pdfCircle(lx, ly, Math.max(3, Math.min(13, item.radius * 0.42)), fill));
    } else if (item.kind === 'atom') {
      const r = Math.max(4.5, Math.min(18, item.r * 0.62));
      const ax = sx(item.x);
      const ay = sy(item.y);
      cmds.push(pdfCircle(ax, ay, r, hexToPdfRgb(item.cpkColor), '0.18 0.22 0.28', 0.65));
      if (r >= 6.5) {
        const fs = Math.max(5.5, Math.min(8.5, r * 0.72));
        const dx = item.element.length > 1 ? fs * 0.55 : fs * 0.32;
        cmds.push(pdfText(ax - dx, ay - fs * 0.32, item.element, 'F2', fs, hexToPdfRgb(item.inkColor, '0 0 0')));
      }
    }
  }

  if (proj.dipole && proj.dipole.magnitude >= 0.05) {
    const x1 = sx(proj.dipole.x1);
    const y1 = sy(proj.dipole.y1);
    const x2 = sx(proj.dipole.x2);
    const y2 = sy(proj.dipole.y2);
    cmds.push(`q 1 J 1.4 w 0.01 0.52 0.78 RG ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S Q`);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const ah = 4.6;
    const lx = x2 - ah * Math.cos(ang - 0.5);
    const ly = y2 - ah * Math.sin(ang - 0.5);
    const rx = x2 - ah * Math.cos(ang + 0.5);
    const ry = y2 - ah * Math.sin(ang + 0.5);
    cmds.push(`q 0.01 0.52 0.78 rg ${x2.toFixed(1)} ${y2.toFixed(1)} m ${lx.toFixed(1)} ${ly.toFixed(1)} l ${rx.toFixed(1)} ${ry.toFixed(1)} l h f Q`);
    cmds.push(pdfText(x2 + 4, y2 - 2.5, `mu=${proj.dipole.magnitude.toFixed(2)} D`, 'F3', 6.1, '0.01 0.42 0.68'));
  }

  cmds.push(pdfText(card.x + 12, card.y + 8, `${calc.atoms.length} atoms  |  ${proj.bondCount} bonds  |  Point Group ${calc.point_group}`, 'F3', 6.5, '0.42 0.47 0.55'));
  return cmds.join('\n');
}

/**
 * Generates a valid binary PDF 1.4 byte array for a single calculation report,
 * including a vector molecular structure card on Page 1 and a vector scientific charts page.
 */
export function buildMoleculePdfBytes(
  calc: CalculationOutput,
  options: { renderMode?: MoleculeRenderMode } = {}
): Uint8Array {
  const reportLines = buildReportLines(calc);
  const pagesCmds: string[] = [];
  let cmds: string[] = [];
  let y = 748;
  const minY = 54;
  let pageIndex = 0;

  const flushPage = () => {
    if (cmds.length > 0) {
      pagesCmds.push(cmds.join('\n'));
      cmds = [];
      pageIndex += 1;
    }
    y = 748;
  };

  for (let i = 0; i < reportLines.length; i++) {
    const item = reportLines[i];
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
      if (pageIndex === 0 && i === 1) {
        cmds.push(buildVectorStructureCardStream(calc, options.renderMode ?? 'ball-stick'));
        y = 546;
      } else {
        y -= 6;
      }
    }
  }
  flushPage();

  if (pagesCmds.length === 0) {
    pagesCmds.push('BT /F1 11 Tf 48 740 Td (Empty Report) Tj ET');
  }

  // Append vector scientific charts page so backup PDFs include rich plots offline.
  pagesCmds.push(buildVectorChartsPageStream(calc, pagesCmds.length + 1));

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

export function downloadMoleculePdf(
  calc: CalculationOutput,
  options: { renderMode?: MoleculeRenderMode } = {}
): void {
  const bytes = buildMoleculePdfBytes(calc, options);
  const pdfCopy = new Uint8Array(bytes.byteLength);
  pdfCopy.set(bytes);
  const blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
  const filename = `${sanitizeFilename(calc.molecule)}_${calc.method.toLowerCase()}_${sanitizeFilename(calc.basis)}_report.pdf`;
  triggerBlobDownload(blob, filename);
}

export interface SmartPdfDownloadResult {
  source: 'pyscf-matplotlib' | 'client-vector';
  usedPng: boolean;
  fallbackReason?: string;
}

function isValidPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

/**
 * Downloads the PySCF Matplotlib scientific figures PDF (with WebGL structure snapshot
 * when in 3D mode, or crisp Matplotlib vector projection when in SVG mode, plus real
 * 2D orbital contours) when the Hugging Face PySCF backend is active and reachable.
 * Retries once without the raster snapshot if the PNG-carrying request fails, and
 * falls back to the client-side pure-vector PDF report only when PySCF is unavailable.
 */
export async function downloadMoleculePdfSmart(
  calc: CalculationOutput,
  options: { pngDataUrl?: string | null; renderMode?: MoleculeRenderMode } = {}
): Promise<SmartPdfDownloadResult> {
  let fallbackReason: string | undefined;

  if (calc.engine_mode === 'pyscf') {
    const lowerId = calc.molecule.toLowerCase();
    const basePayload: Record<string, unknown> = {
      method: calc.method,
      basis: calc.basis,
      charge: calc.charge,
      spin: calc.spin,
    };
    if (PRESET_MOLECULE_IDS.has(lowerId)) {
      basePayload.molecule = lowerId;
    } else if (calc.atoms.length === 1) {
      basePayload.element = calc.atoms[0].element;
    } else if (calc.atoms.length > 1) {
      basePayload.name = calc.name || calc.molecule;
      basePayload.xyz = calc.atoms
        .map((a) => `${a.element} ${a.coordsAng[0]} ${a.coordsAng[1]} ${a.coordsAng[2]}`)
        .join('\n');
    } else {
      basePayload.molecule = calc.molecule;
    }

    const validPng =
      options.pngDataUrl &&
      options.pngDataUrl.startsWith('data:image/png;base64,') &&
      options.pngDataUrl.length <= 210_000
        ? options.pngDataUrl
        : null;

    // Try with the WebGL PNG first when present; if that fails non-abort, retry once
    // without the PNG so PySCF renders crisp vector 3D geometry and can hit its cache.
    const attempts: Array<{ withPng: boolean }> = validPng
      ? [{ withPng: true }, { withPng: false }]
      : [{ withPng: false }];

    const byo = loadByoCompute();
    const pdfUrl = byo?.enabled ? `${byo.url}/figures/pdf` : '/api/figures/pdf';
    const pdfHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (byo?.enabled && byo.token.trim()) {
      pdfHeaders.Authorization = `Bearer ${byo.token.trim()}`;
    }

    for (const attempt of attempts) {
      const payload = attempt.withPng
        ? { ...basePayload, structure_png_b64: validPng }
        : basePayload;
      try {
        const resp = await fetch(pdfUrl, {
          method: 'POST',
          headers: pdfHeaders,
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(90_000),
        });

        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && contentType.includes('application/pdf')) {
          const bytes = new Uint8Array(await resp.arrayBuffer());
          const pdfEngine = (resp.headers.get('x-suksma-pdf-engine') || '').toLowerCase();
          if (isValidPdfBytes(bytes) && (!pdfEngine || pdfEngine === 'matplotlib')) {
            const blob = new Blob([bytes], { type: 'application/pdf' });
            const filename = `${sanitizeFilename(calc.molecule)}_${calc.method.toLowerCase()}_${sanitizeFilename(calc.basis)}_figures.pdf`;
            triggerBlobDownload(blob, filename);
            return { source: 'pyscf-matplotlib', usedPng: attempt.withPng };
          }
          fallbackReason = 'Invalid PDF stream from PySCF backend';
        } else {
          const errJson = await resp.json().catch(() => null);
          const detail =
            (errJson && (errJson.detail || errJson.error)) || `HTTP ${resp.status}`;
          fallbackReason = `PySCF PDF unavailable (${String(detail).slice(0, 90)})`;
        }
      } catch (err) {
        if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          fallbackReason = 'PySCF PDF timed out on server';
          // Avoid waiting another full timeout after an abort.
          break;
        }
        fallbackReason =
          err instanceof Error ? `PySCF PDF error (${err.message.slice(0, 80)})` : 'PySCF PDF unreachable';
      }
    }
  } else {
    fallbackReason = 'Calculated with Built-in TS solver';
  }

  downloadMoleculePdf(calc, { renderMode: options.renderMode });
  return { source: 'client-vector', usedPng: false, fallbackReason };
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
