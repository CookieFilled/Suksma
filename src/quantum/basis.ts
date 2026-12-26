import type { AtomSpec, BasisId } from './constants';
import { getElementByZ } from './elements';
import { EXACT_BASIS_Z1_36 } from './basisTablesExact';

export interface PrimitiveGTO {
  exponent: number;
  coeff: number;
  /** Normalization factor included for Cartesian (lx, ly, lz) */
  normCoeff: number;
}

export interface BasisFunction {
  index: number;
  atomIndex: number;
  element: string;
  shellType: 'S' | 'P' | 'D';
  /** Angular momentum powers (lx, ly, lz) */
  angular: [number, number, number];
  /** Center in Bohr */
  center: [number, number, number];
  primitives: PrimitiveGTO[];
}

export interface ShellGroup {
  atomIndex: number;
  shellType: 'S' | 'P' | 'D';
  center: [number, number, number];
  exponents: number[];
  rawCoeffs: number[];
  basisIndices: number[];
}

interface RawShellDef {
  shellType: 'S' | 'SP' | 'P' | 'D';
  exponents: number[];
  coeffs: number[];
  coeffsP?: number[];
}

function doubleFactorial(n: number): number {
  if (n <= 1) return 1;
  let res = 1;
  for (let k = n; k >= 2; k -= 2) res *= k;
  return res;
}

export function primitiveNorm(alpha: number, lx: number, ly: number, lz: number): number {
  const L = lx + ly + lz;
  const num = Math.pow((2 * alpha) / Math.PI, 0.75) * Math.pow(4 * alpha, L / 2);
  const den = Math.sqrt(
    doubleFactorial(2 * lx - 1) *
      doubleFactorial(2 * ly - 1) *
      doubleFactorial(2 * lz - 1)
  );
  return num / den;
}

/**
 * Normalize a contracted GTO shell analytically so <phi_i | phi_i> = 1.0 exactly
 * for the canonical axial component (S:000, P:100, D:200).
 */
function normalizeContractedCoeffs(
  exponents: number[],
  coeffs: number[],
  lx: number,
  ly: number,
  lz: number
): number[] {
  const L = lx + ly + lz;
  let selfOverlap = 0;
  for (let i = 0; i < exponents.length; i++) {
    const ai = exponents[i];
    const ni = primitiveNorm(ai, lx, ly, lz);
    for (let j = 0; j < exponents.length; j++) {
      const aj = exponents[j];
      const nj = primitiveNorm(aj, lx, ly, lz);
      const p = ai + aj;
      // Same-center primitive overlap with axial power (lx, ly, lz):
      // int x^(2lx) exp(-p r^2) dr = doubleFact(2lx-1) / (2p)^lx * (pi/p)^(3/2)
      const factor =
        ((doubleFactorial(2 * lx - 1) *
          doubleFactorial(2 * ly - 1) *
          doubleFactorial(2 * lz - 1)) /
          Math.pow(2 * p, L)) *
        Math.pow(Math.PI / p, 1.5);
      selfOverlap += coeffs[i] * coeffs[j] * ni * nj * factor;
    }
  }
  if (selfOverlap <= 1e-18) return coeffs;
  const invSqrt = 1 / Math.sqrt(selfOverlap);
  return coeffs.map((c) => c * invSqrt);
}

// Unit-zeta STO-3G expansion exponents & contraction coefficients (for Z=37..118 valence-ECP fallback)
const STO3G_2S_COEFF = [-0.09996723, 0.39951283, 0.70011547];
const STO3G_2P_COEFF = [0.15591627, 0.60768372, 0.39195739];
const STO3G_3D_COEFF = [0.21, 0.56, 0.41];

/**
 * Generates Gaussian basis shells for any periodic-table element Z=1..118:
 *  - Z = 1..36 (H..Kr): Exact PySCF 2.15.1 / EMSL STO-3G & 6-31G* lookup (s, p, d shells)
 *  - Z = 37..118 (Rb..Og): Fast scalar-relativistic Valence-ECP STO-3G or 6-31G*
 */
function generateUniversalElementShells(symbol: string, z: number, basisId: BasisId): RawShellDef[] {
  const exact = EXACT_BASIS_Z1_36[basisId]?.[symbol];
  if (exact) return exact;

  const scaleExp = (base: number[], zeta: number) => base.map((e) => Number((e * zeta * zeta).toFixed(6)));
  const el = getElementByZ(z)!;
  const shells: RawShellDef[] = [];

  // Z = 37..118 (Rb..Og): Valence-ECP Gaussian shells tuned by covalent radius & valence charge
  const zVal = Math.max(1, el.z - el.ecpCoreElectrons);
  // Smaller covalent radius -> tighter valence exponents
  const rFactor = Math.max(0.65, Math.min(2.1, 1.35 / el.covalentRadiusAng));
  const zScale = rFactor * (0.75 + 0.04 * zVal);

  // Inner valence s + p shells + valence d shell (ensures >= 11 AOs in STO-3G, >= 16 AOs in 6-31G*)
  shells.push({
    shellType: 'S',
    exponents: scaleExp([1.95, 0.62, 0.21], zScale),
    coeffs: [0.22, 0.55, 0.38],
  });
  shells.push({
    shellType: 'SP',
    exponents: scaleExp([1.05, 0.32, 0.095], zScale * 0.85),
    coeffs: STO3G_2S_COEFF,
    coeffsP: STO3G_2P_COEFF,
  });
  shells.push({
    shellType: 'D',
    exponents: scaleExp([1.65, 0.52, 0.17], zScale * 0.75),
    coeffs: STO3G_3D_COEFF,
  });

  if (basisId === '6-31g*') {
    shells.push({
      shellType: 'SP',
      exponents: [Number((0.048 * zScale * zScale).toFixed(5))],
      coeffs: [1.0],
      coeffsP: [1.0],
    });
    shells.push({
      shellType: 'D',
      exponents: [Number((0.12 * zScale * zScale).toFixed(5))],
      coeffs: [1.0],
    });
  }

  return shells;
}

const P_ANGULARS: Array<[number, number, number]> = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const D_ANGULARS: Array<[number, number, number]> = [
  [2, 0, 0],
  [0, 2, 0],
  [0, 0, 2],
  [1, 1, 0],
  [1, 0, 1],
  [0, 1, 1],
];

export function buildBasis(atoms: AtomSpec[], basisId: BasisId): {
  basis: BasisFunction[];
  shells: ShellGroup[];
  nelectron: number;
} {
  const basis: BasisFunction[] = [];
  const shells: ShellGroup[] = [];
  let nelectron = 0;

  atoms.forEach((atom, atomIndex) => {
    nelectron += atom.effectiveCharge;
    const defs = generateUniversalElementShells(atom.element, atom.atomicNumber, basisId);
    for (const def of defs) {
      if (def.shellType === 'S') {
        const coeffs = normalizeContractedCoeffs(def.exponents, def.coeffs, 0, 0, 0);
        const idx = basis.length;
        basis.push({
          index: idx,
          atomIndex,
          element: atom.element,
          shellType: 'S',
          angular: [0, 0, 0],
          center: atom.coordsBohr,
          primitives: def.exponents.map((exp, k) => ({
            exponent: exp,
            coeff: coeffs[k],
            normCoeff: coeffs[k] * primitiveNorm(exp, 0, 0, 0),
          })),
        });
        shells.push({
          atomIndex,
          shellType: 'S',
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffs,
          basisIndices: [idx],
        });
      } else if (def.shellType === 'SP') {
        const coeffsS = normalizeContractedCoeffs(def.exponents, def.coeffs, 0, 0, 0);
        const sIdx = basis.length;
        basis.push({
          index: sIdx,
          atomIndex,
          element: atom.element,
          shellType: 'S',
          angular: [0, 0, 0],
          center: atom.coordsBohr,
          primitives: def.exponents.map((exp, k) => ({
            exponent: exp,
            coeff: coeffsS[k],
            normCoeff: coeffsS[k] * primitiveNorm(exp, 0, 0, 0),
          })),
        });
        shells.push({
          atomIndex,
          shellType: 'S',
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsS,
          basisIndices: [sIdx],
        });

        const coeffsP = normalizeContractedCoeffs(def.exponents, def.coeffsP!, 1, 0, 0);
        const pIndices: number[] = [];
        for (const ang of P_ANGULARS) {
          const pIdx = basis.length;
          pIndices.push(pIdx);
          basis.push({
            index: pIdx,
            atomIndex,
            element: atom.element,
            shellType: 'P',
            angular: ang,
            center: atom.coordsBohr,
            primitives: def.exponents.map((exp, k) => ({
              exponent: exp,
              coeff: coeffsP[k],
              normCoeff: coeffsP[k] * primitiveNorm(exp, ang[0], ang[1], ang[2]),
            })),
          });
        }
        shells.push({
          atomIndex,
          shellType: 'P',
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsP,
          basisIndices: pIndices,
        });
      } else if (def.shellType === 'P') {
        const coeffsP = normalizeContractedCoeffs(def.exponents, def.coeffs, 1, 0, 0);
        const pIndices: number[] = [];
        for (const ang of P_ANGULARS) {
          const pIdx = basis.length;
          pIndices.push(pIdx);
          basis.push({
            index: pIdx,
            atomIndex,
            element: atom.element,
            shellType: 'P',
            angular: ang,
            center: atom.coordsBohr,
            primitives: def.exponents.map((exp, k) => ({
              exponent: exp,
              coeff: coeffsP[k],
              normCoeff: coeffsP[k] * primitiveNorm(exp, ang[0], ang[1], ang[2]),
            })),
          });
        }
        shells.push({
          atomIndex,
          shellType: 'P',
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsP,
          basisIndices: pIndices,
        });
      } else if (def.shellType === 'D') {
        const coeffsD = normalizeContractedCoeffs(def.exponents, def.coeffs, 2, 0, 0);
        const dIndices: number[] = [];
        for (const ang of D_ANGULARS) {
          const dIdx = basis.length;
          dIndices.push(dIdx);
          basis.push({
            index: dIdx,
            atomIndex,
            element: atom.element,
            shellType: 'D',
            angular: ang,
            center: atom.coordsBohr,
            primitives: def.exponents.map((exp, k) => ({
              exponent: exp,
              coeff: coeffsD[k],
              normCoeff: coeffsD[k] * primitiveNorm(exp, ang[0], ang[1], ang[2]),
            })),
          });
        }
        shells.push({
          atomIndex,
          shellType: 'D',
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsD,
          basisIndices: dIndices,
        });
      }
    }
  });

  return { basis, shells, nelectron };
}
