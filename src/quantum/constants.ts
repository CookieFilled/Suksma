import {
  buildElementFormula,
  defaultSpinForSystem,
  getElementBySymbol,
  type ElementRecord,
} from './elements';
import type { BasisId, CalculationRequest, MethodId, PresetMoleculeId } from '../types/quantum';

export const HA_TO_EV = 27.211386245988; // CODATA 2018
export const ANG_TO_BOHR = 1.8897261246257702; // 1 Angstrom in Bohr
export const DEBYE_PER_AU = 2.541746473; // 1 e*a0 in Debye

export type { BasisId, MethodId, PresetMoleculeId };
export type MoleculeId = string;

export interface AtomSpec {
  element: string;
  atomicNumber: number;
  effectiveCharge: number;
  ecpCoreElectrons: number;
  braggSlaterBohr: number;
  covalentRadiusAng: number;
  /** Coordinates in Bohr */
  coordsBohr: [number, number, number];
  /** Coordinates in Angstrom */
  coordsAng: [number, number, number];
}

export interface MoleculeMetadata {
  id: string;
  name: string;
  formula: string;
  smiles: string;
  pointGroup: string;
  isSymmetricNonpolar: boolean;
  experimentalDipoleD: number | null;
  keyFeature: string;
  xyz: string;
  charge?: number;
  spin?: number;
}

export const MOLECULES: Record<PresetMoleculeId, MoleculeMetadata> = {
  water: {
    id: 'water',
    name: 'Water',
    formula: 'H₂O',
    smiles: 'O',
    pointGroup: 'C₂v',
    isSymmetricNonpolar: false,
    experimentalDipoleD: 1.85,
    keyFeature: 'Oxygen lone pairs, bent polar geometry (104.5 deg)',
    xyz: `O  0.000  0.000  0.117
H  0.000  0.757 -0.469
H  0.000 -0.757 -0.469`,
  },
  methane: {
    id: 'methane',
    name: 'Methane',
    formula: 'CH₄',
    smiles: 'C',
    pointGroup: 'T_d',
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0.0,
    keyFeature: 'Tetrahedral symmetry enforces zero dipole moment',
    xyz: `C  0.000  0.000  0.000
H  0.629  0.629  0.629
H -0.629 -0.629  0.629
H -0.629  0.629 -0.629
H  0.629 -0.629 -0.629`,
  },
  ethylene: {
    id: 'ethylene',
    name: 'Ethylene',
    formula: 'C₂H₄',
    smiles: 'C=C',
    pointGroup: 'D₂h',
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0.0,
    keyFeature: 'Planar sp2 C=C pi bond (HOMO = pi, LUMO = pi*)',
    xyz: `C  0.000  0.000  0.667
C  0.000  0.000 -0.667
H  0.000  0.928  1.232
H  0.000 -0.928  1.232
H  0.000  0.928 -1.232
H  0.000 -0.928 -1.232`,
  },
  formaldehyde: {
    id: 'formaldehyde',
    name: 'Formaldehyde',
    formula: 'CH₂O',
    smiles: 'C=O',
    pointGroup: 'C₂v',
    isSymmetricNonpolar: false,
    experimentalDipoleD: 2.33,
    keyFeature: 'Polar carbonyl C=O double bond (n -> pi* frontier)',
    xyz: `C  0.000  0.000  0.000
O  0.000  0.000  1.208
H  0.000  0.944 -0.547
H  0.000 -0.944 -0.547`,
  },
  benzene: {
    id: 'benzene',
    name: 'Benzene',
    formula: 'C₆H₆',
    smiles: 'c1ccccc1',
    pointGroup: 'D₆h',
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0.0,
    keyFeature: 'Delocalized aromatic pi sextet, degenerate frontier MOs',
    xyz: `C  0.000  0.000  1.396
C  1.209  0.000  0.698
C  1.209  0.000 -0.698
C  0.000  0.000 -1.396
C -1.209  0.000 -0.698
C -1.209  0.000  0.698
H  0.000  0.000  2.479
H  2.145  0.000  1.240
H  2.145  0.000 -1.240
H  0.000  0.000 -2.479
H -2.145  0.000 -1.240
H -2.145  0.000  1.240`,
  },
  ammonia: {
    id: 'ammonia',
    name: 'Ammonia',
    formula: 'NH₃',
    smiles: 'N',
    pointGroup: 'C₃v',
    isSymmetricNonpolar: false,
    experimentalDipoleD: 1.47,
    keyFeature: 'Pyramidal sp3 nitrogen with lone-pair HOMO',
    xyz: `N  0.000  0.000  0.116
H  0.000  0.938 -0.270
H  0.812 -0.469 -0.270
H -0.812 -0.469 -0.270`,
  },
  co2: {
    id: 'co2',
    name: 'Carbon Dioxide',
    formula: 'CO₂',
    smiles: 'O=C=O',
    pointGroup: 'D_inf_h',
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0.0,
    keyFeature: 'Linear centrosymmetric double-bonded oxide (0 D dipole)',
    xyz: `C  0.000  0.000  0.000
O  0.000  0.000  1.162
O  0.000  0.000 -1.162`,
  },
};

export const BENCHMARK_MOLECULES: PresetMoleculeId[] = [
  'water',
  'methane',
  'ethylene',
  'formaldehyde',
  'benzene',
];

export const SUPPORTED_MOLECULES: PresetMoleculeId[] = [
  'water',
  'methane',
  'ethylene',
  'formaldehyde',
  'benzene',
  'ammonia',
  'co2',
];

export const SUPPORTED_METHODS: Array<{
  type: MethodId;
  basis: BasisId;
  label: string;
  description: string;
}> = [
  {
    type: 'HF',
    basis: 'sto-3g',
    label: 'HF / STO-3G',
    description: 'Hartree-Fock (RHF/UHF) with minimal STO-3G contraction',
  },
  {
    type: 'B3LYP',
    basis: '6-31g*',
    label: 'B3LYP / 6-31G*',
    description: 'Hybrid DFT (20% HF + B88/LYP/VWN5) with polarized split-valence basis',
  },
];

// Explicit fail-closed blocklist for named multi-atom complex pharmaceuticals/polymers without explicit XYZ
const UNSUPPORTED_NAMED_SYSTEMS = new Set([
  'aspirin',
  'caffeine',
  'glucose',
  'ibuprofen',
  'penicillin',
  'taxol',
  'protein',
  'dna',
  'insulin',
]);

export interface ResolvedSystemSpec {
  id: string;
  name: string;
  formula: string;
  pointGroup: string;
  isSymmetricNonpolar: boolean;
  experimentalDipoleD: number | null;
  charge: number;
  spin: number;
  atoms: AtomSpec[];
  totalNuclearElectrons: number;
  totalEffectiveElectrons: number;
  usesEcp: boolean;
  cacheKey: string;
}

function makeAtomSpec(el: ElementRecord, x: number, y: number, z: number): AtomSpec {
  return {
    element: el.symbol,
    atomicNumber: el.z,
    effectiveCharge: el.z - el.ecpCoreElectrons,
    ecpCoreElectrons: el.ecpCoreElectrons,
    braggSlaterBohr: el.braggSlaterBohr,
    covalentRadiusAng: el.covalentRadiusAng,
    coordsAng: [x, y, z],
    coordsBohr: [x * ANG_TO_BOHR, y * ANG_TO_BOHR, z * ANG_TO_BOHR],
  };
}

export function parseRawXyzLines(xyzText: string): AtomSpec[] {
  const rawLines = xyzText
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) {
    throw new Error('Empty XYZ geometry input.');
  }

  let dataLines = rawLines;
  // Standard XYZ header check: line 1 is integer atom count
  if (rawLines.length >= 3 && /^\d+$/.test(rawLines[0])) {
    const declaredCount = Number(rawLines[0]);
    if (rawLines.length >= declaredCount + 2) {
      dataLines = rawLines.slice(2, 2 + declaredCount);
    }
  }

  if (dataLines.length > 25) {
    throw new Error(
      `Geometry contains ${dataLines.length} atoms (max 25 atoms per calculation for interactive SCF bounds).`
    );
  }

  const atoms: AtomSpec[] = [];
  for (let i = 0; i < dataLines.length; i++) {
    const parts = dataLines[i].split(/\s+/);
    if (parts.length < 4) {
      throw new Error(
        `Invalid XYZ line ${i + 1}: "${dataLines[i]}". Expected "Symbol x y z" in Angstroms.`
      );
    }
    const el = getElementBySymbol(parts[0]);
    if (!el) {
      throw new Error(`Unknown chemical element "${parts[0]}" on line ${i + 1}. Supported: Z=1..118 (H through Og).`);
    }
    const x = Number(parts[1]);
    const y = Number(parts[2]);
    const z = Number(parts[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error(`Non-finite Cartesian coordinates on line ${i + 1}.`);
    }
    atoms.push(makeAtomSpec(el, x, y, z));
  }

  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const dx = atoms[i].coordsBohr[0] - atoms[j].coordsBohr[0];
      const dy = atoms[i].coordsBohr[1] - atoms[j].coordsBohr[1];
      const dz = atoms[i].coordsBohr[2] - atoms[j].coordsBohr[2];
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r < 0.35) {
        throw new Error(
          `Atoms #${i + 1} (${atoms[i].element}) and #${j + 1} (${atoms[j].element}) overlap too closely (${r.toFixed(3)} Bohr).`
        );
      }
    }
  }

  return atoms;
}

/**
 * Resolve any curated preset, any single element (Z=1..118 / H..Og),
 * any simple hydride/halide/homonuclear diatomic shorthand (e.g. H2, N2, O2, Cl2, HCl, HF, LiH),
 * or custom XYZ coordinates into a validated system specification.
 */
export function resolveSystemSpec(req: Omit<CalculationRequest, 'method' | 'basis'>): ResolvedSystemSpec {
  const charge = typeof req.charge === 'number' && Number.isInteger(req.charge) ? req.charge : 0;
  if (Math.abs(charge) > 6) {
    throw new Error(`Unsupported molecular charge ${charge}. Allowed range: -6 to +6.`);
  }

  let id = (req.molecule || req.element || req.name || '').trim();
  const idLower = id.toLowerCase();

  if (UNSUPPORTED_NAMED_SYSTEMS.has(idLower) && !req.xyz) {
    throw new Error(
      `Unsupported complex system "${id}". Provide explicit 3D XYZ coordinates (up to 25 atoms), use PubChem 3D lookup, select any of the 118 periodic table elements, or use a benchmark molecule.`
    );
  }

  let atoms: AtomSpec[];
  let name: string;
  let formula: string;
  let pointGroup: string;
  let isSymmetricNonpolar = false;
  let experimentalDipoleD: number | null = null;

  if (req.xyz && req.xyz.trim().length > 0) {
    atoms = parseRawXyzLines(req.xyz);
    const symbols = atoms.map((a) => a.element);
    formula = buildElementFormula(symbols, charge);
    name = (req.name || req.molecule || '').trim() || (atoms.length === 1 ? getElementBySymbol(atoms[0].element)!.name : formula);
    id = (req.molecule || '').trim().toLowerCase() || (atoms.length === 1 ? atoms[0].element.toLowerCase() : `custom_${formula}`);
    pointGroup = atoms.length === 1 ? 'SO(3)' : atoms.length === 2 ? (atoms[0].element === atoms[1].element ? 'D_inf_h' : 'C_inf_v') : 'C1 / Custom';
    isSymmetricNonpolar = atoms.length === 1 || (atoms.length === 2 && atoms[0].element === atoms[1].element);
  } else if (idLower && Object.prototype.hasOwnProperty.call(MOLECULES, idLower)) {
    const meta = MOLECULES[idLower as PresetMoleculeId];
    atoms = parseRawXyzLines(meta.xyz);
    id = meta.id;
    name = meta.name;
    formula = charge === 0 ? meta.formula : buildElementFormula(atoms.map((a) => a.element), charge);
    pointGroup = meta.pointGroup;
    isSymmetricNonpolar = charge === 0 ? meta.isSymmetricNonpolar : false;
    experimentalDipoleD = charge === 0 ? meta.experimentalDipoleD : null;
  } else {
    // Check single element by symbol or name (all 118 elements H..Og), preserving exact-case "HF" as Hydrogen Fluoride.
    const singleEl = id === 'HF' ? null : getElementBySymbol(id);
    if (singleEl) {
      atoms = [makeAtomSpec(singleEl, 0, 0, 0)];
      id = singleEl.symbol.toLowerCase();
      name = charge === 0 ? singleEl.name : `${singleEl.name} ion`;
      formula = buildElementFormula([singleEl.symbol], charge);
      pointGroup = 'SO(3)';
      isSymmetricNonpolar = true;
      experimentalDipoleD = 0.0;
    } else if (/^([A-Z][a-z]?)2$/i.test(id)) {
      // Homonuclear diatomic shorthand e.g. H2, N2, O2, F2, Cl2, Au2
      const sym = id.slice(0, -1);
      const el = getElementBySymbol(sym);
      if (!el) {
        throw new Error(`Unsupported molecule or element "${id}".`);
      }
      const bondAng = Math.max(0.74, Math.min(3.4, el.covalentRadiusAng * 1.85));
      const half = Number((bondAng / 2).toFixed(4));
      atoms = [makeAtomSpec(el, 0, 0, -half), makeAtomSpec(el, 0, 0, half)];
      id = `${el.symbol.toLowerCase()}2`;
      name = `${el.name} dimer (${el.symbol}2)`;
      formula = buildElementFormula([el.symbol, el.symbol], charge);
      pointGroup = 'D_inf_h';
      isSymmetricNonpolar = true;
      experimentalDipoleD = 0.0;
    } else if (/^H([A-Z][a-z]?)$/i.test(id) || /^([A-Z][a-z]?)H$/i.test(id)) {
      // Simple binary hydride/halide shorthand e.g. HCl, HF, HBr, HI, LiH, NaH
      const isHFirst = /^H([A-Z][a-z]?)$/i.test(id);
      const partnerSym = isHFirst ? id.slice(1) : id.slice(0, -1);
      const el = getElementBySymbol(partnerSym);
      if (!el || el.symbol === 'H') {
        throw new Error(
          `Unsupported molecule "${id}". Supported: preset molecules (${SUPPORTED_MOLECULES.join(', ')}), any element symbol H..Og (Z=1..118), homonuclear diatomics (e.g. N2, O2, Cl2), binary hydrides/halides (e.g. HCl, HF, LiH), or custom XYZ coordinates.`
        );
      }
      const bondAng = Math.max(0.85, Math.min(2.6, el.covalentRadiusAng + 0.35));
      const hEl = getElementBySymbol('H')!;
      atoms = [makeAtomSpec(hEl, 0, 0, 0), makeAtomSpec(el, 0, 0, Number(bondAng.toFixed(4)))];
      id = isHFirst ? `h${el.symbol.toLowerCase()}` : `${el.symbol.toLowerCase()}h`;
      const displayPair = isHFirst ? `H${el.symbol}` : `${el.symbol}H`;
      name = `${el.name} ${isHFirst ? 'halide/hydride' : 'hydride'} (${displayPair})`;
      formula = charge === 0 ? displayPair : buildElementFormula(isHFirst ? ['H', el.symbol] : [el.symbol, 'H'], charge);
      pointGroup = 'C_inf_v';
      isSymmetricNonpolar = false;
    } else {
      throw new Error(
        `Unsupported molecule "${id || '(empty)'}". Supported: preset molecules (${SUPPORTED_MOLECULES.join(', ')}), any element Z=1..118 (H..Og), or custom XYZ coordinates.`
      );
    }
  }

  const totalNuclearElectrons = atoms.reduce((s, a) => s + a.atomicNumber, 0) - charge;
  const totalEffectiveElectrons = atoms.reduce((s, a) => s + a.effectiveCharge, 0) - charge;
  if (totalEffectiveElectrons < 1) {
    throw new Error(
      `Invalid electron count (${totalEffectiveElectrons}) for ${formula} with charge ${charge}. At least 1 valence electron is required.`
    );
  }

  const spin = defaultSpinForSystem(
    atoms.map((a) => a.element),
    totalEffectiveElectrons,
    req.spin
  );
  if (spin < 0 || spin > 12) {
    throw new Error(`Invalid spin value ${spin}. Expected integer 2S between 0 and 12.`);
  }
  if ((totalEffectiveElectrons - spin) % 2 !== 0 || totalEffectiveElectrons - spin < 0) {
    throw new Error(
      `Electron/spin parity mismatch: ${totalEffectiveElectrons} active electrons cannot form spin 2S=${spin} (multiplicity ${spin + 1}).`
    );
  }

  const usesEcp = atoms.some((a) => a.ecpCoreElectrons > 0);
  const geomSig = atoms
    .map((a) => `${a.element}@${a.coordsAng.map((c) => c.toFixed(4)).join(',')}`)
    .join(';');

  return {
    id,
    name,
    formula,
    pointGroup,
    isSymmetricNonpolar,
    experimentalDipoleD,
    charge,
    spin,
    atoms,
    totalNuclearElectrons,
    totalEffectiveElectrons,
    usesEcp,
    cacheKey: `${id}|q=${charge}|s=${spin}|${geomSig}`,
  };
}

export function parseMoleculeAtoms(id: PresetMoleculeId): AtomSpec[] {
  return parseRawXyzLines(MOLECULES[id].xyz);
}
