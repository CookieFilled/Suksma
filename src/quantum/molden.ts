import { ANG_TO_BOHR } from './constants';
import type { InternalScfData } from './scf';

export interface ParsedMoldenData {
  atomsCount: number;
  moEnergiesHa: number[];
  moOccupations: number[];
  totalElectrons: number;
}

/**
 * Serialize SCF wavefunction into standard Molden format ([Molden Format]).
 * Handles both restricted (Alpha occ=2) and unrestricted (Alpha + Beta occ=1) wavefunctions.
 */
export function serializeMolden(internal: InternalScfData): string {
  const {
    atoms,
    basis,
    isUnrestricted,
    moEnergiesHa,
    moOccupations,
    moCoeffs,
    moEnergiesBetaHa,
    moOccupationsBeta,
    moCoeffsBeta,
  } = internal;
  const N = basis.length;
  const lines: string[] = [];

  lines.push('[Molden Format]');
  lines.push('[Atoms] Angs');
  atoms.forEach((atom, idx) => {
    const [x, y, z] = atom.coordsAng;
    lines.push(
      `${atom.element.padEnd(2)} ${String(idx + 1).padStart(3)} ${String(atom.effectiveCharge).padStart(3)} ` +
        `${x.toFixed(8).padStart(14)} ${y.toFixed(8).padStart(14)} ${z.toFixed(8).padStart(14)}`
    );
  });

  lines.push('[GTO]');
  atoms.forEach((_, atomIdx) => {
    lines.push(`  ${atomIdx + 1} 0`);
    const atomBasis = basis.filter((b) => b.atomIndex === atomIdx);
    let i = 0;
    while (i < atomBasis.length) {
      const b = atomBasis[i];
      const label = b.shellType.toLowerCase();
      lines.push(` ${label}    ${b.primitives.length} 1.00`);
      for (const p of b.primitives) {
        lines.push(`  ${p.exponent.toExponential(8).padStart(16)}  ${p.coeff.toExponential(8).padStart(16)}`);
      }
      if (b.shellType === 'S') i += 1;
      else if (b.shellType === 'P') i += 3;
      else i += 6;
    }
    lines.push('');
  });

  lines.push('[MO]');
  for (let mo = 0; mo < N; mo++) {
    lines.push(` Sym= ${mo + 1}a`);
    lines.push(` Ene= ${moEnergiesHa[mo].toFixed(8)}`);
    lines.push(' Spin= Alpha');
    lines.push(` Occup= ${moOccupations[mo].toFixed(6)}`);
    for (let ao = 0; ao < N; ao++) {
      lines.push(`${String(ao + 1).padStart(4)}  ${moCoeffs[ao * N + mo].toFixed(8)}`);
    }
  }

  if (isUnrestricted && moEnergiesBetaHa && moOccupationsBeta && moCoeffsBeta) {
    for (let mo = 0; mo < N; mo++) {
      lines.push(` Sym= ${mo + 1}b`);
      lines.push(` Ene= ${moEnergiesBetaHa[mo].toFixed(8)}`);
      lines.push(' Spin= Beta');
      lines.push(` Occup= ${moOccupationsBeta[mo].toFixed(6)}`);
      for (let ao = 0; ao < N; ao++) {
        lines.push(`${String(ao + 1).padStart(4)}  ${moCoeffsBeta[ao * N + mo].toFixed(8)}`);
      }
    }
  }

  void ANG_TO_BOHR;
  return lines.join('\n') + '\n';
}

/**
 * Independent Molden [GTO]/[MO] parser for wavefunction round-trip verification.
 * Extracts atom count, MO energies (Hartree), and MO occupations.
 */
export function parseMolden(moldenText: string): ParsedMoldenData {
  const lines = moldenText.split(/\r?\n/);
  let section = '';
  let atomsCount = 0;
  const moEnergiesHa: number[] = [];
  const moOccupations: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('[')) {
      const upper = line.toUpperCase();
      if (upper.startsWith('[ATOMS]')) section = 'ATOMS';
      else if (upper.startsWith('[GTO]')) section = 'GTO';
      else if (upper.startsWith('[MO]')) section = 'MO';
      else section = 'OTHER';
      continue;
    }

    if (section === 'ATOMS') {
      const parts = line.split(/\s+/);
      if (parts.length >= 6) atomsCount += 1;
    } else if (section === 'MO') {
      if (line.startsWith('Ene=')) {
        moEnergiesHa.push(Number(line.slice(4).trim()));
      } else if (line.startsWith('Occup=')) {
        moOccupations.push(Number(line.slice(6).trim()));
      }
    }
  }

  const totalElectrons = moOccupations.reduce((acc, v) => acc + v, 0);
  return {
    atomsCount,
    moEnergiesHa,
    moOccupations,
    totalElectrons,
  };
}
