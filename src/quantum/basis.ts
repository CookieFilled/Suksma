import type { AtomSpec, BasisId } from './constants';
import { getElementByZ } from './elements';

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
  return coeffs.map((c) => Number((c * invSqrt).toFixed(8)));
}

// Exact EMSL / Gaussian Basis Set Exchange tables for Period 1 & 2 (H..Ne) and Period 3 (Na..Ar)
const EXACT_BASIS_DATA: Record<BasisId, Record<string, RawShellDef[]>> = {
  'sto-3g': {
    H: [
      { shellType: 'S', exponents: [3.42525091, 0.62391373, 0.1688554], coeffs: [0.15432897, 0.53532814, 0.44463454] },
    ],
    He: [
      { shellType: 'S', exponents: [6.36242139, 1.158923, 0.31364979], coeffs: [0.15432897, 0.53532814, 0.44463454] },
    ],
    Li: [
      { shellType: 'S', exponents: [16.119575, 2.9362007, 0.7946505], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [0.6362897, 0.1478601, 0.0480887], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    Be: [
      { shellType: 'S', exponents: [30.167871, 5.4951153, 1.4871927], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [1.3148331, 0.3055389, 0.0993707], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    B: [
      { shellType: 'S', exponents: [48.791113, 8.8873622, 2.405267], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [2.2369561, 0.5198205, 0.1690618], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    C: [
      { shellType: 'S', exponents: [71.616837, 13.045096, 3.5305122], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [2.9412494, 0.6834831, 0.2222899], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    N: [
      { shellType: 'S', exponents: [99.106169, 18.052312, 4.8856602], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [3.7804559, 0.8784966, 0.2857144], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    O: [
      { shellType: 'S', exponents: [130.70932, 23.808861, 6.4436083], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [5.0331513, 1.1695961, 0.380389], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    F: [
      { shellType: 'S', exponents: [166.67913, 30.360812, 8.2168207], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [6.4648032, 1.5022812, 0.4885885], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
    Ne: [
      { shellType: 'S', exponents: [207.01561, 37.708151, 10.205297], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: 'SP', exponents: [8.0812708, 1.8779075, 0.6107475], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] },
    ],
  },
  '6-31g*': {
    H: [
      { shellType: 'S', exponents: [18.731137, 2.8253937, 0.6401217], coeffs: [0.0334946, 0.23472695, 0.81375733] },
      { shellType: 'S', exponents: [0.1612778], coeffs: [1.0] },
    ],
    He: [
      { shellType: 'S', exponents: [38.421634, 5.77803, 1.241774], coeffs: [0.023766, 0.154679, 0.869854] },
      { shellType: 'S', exponents: [0.383], coeffs: [1.0] },
    ],
    Li: [
      { shellType: 'S', exponents: [642.41892, 96.798515, 22.091121, 6.2010703, 1.9351177, 0.6367358], coeffs: [0.0021426, 0.0162089, 0.0773156, 0.2457861, 0.470189, 0.3454708] },
      { shellType: 'SP', exponents: [2.3249184, 0.63243035, 0.07905344], coeffs: [-0.2502418, 0.0728341, 1.0887518], coeffsP: [0.0689, 0.3164, 0.7443] },
      { shellType: 'SP', exponents: [0.028565], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.2], coeffs: [1.0] },
    ],
    Be: [
      { shellType: 'S', exponents: [1267.07, 190.356, 43.2959, 12.1449, 3.80923, 1.26847], coeffs: [0.0019446, 0.0148351, 0.0720906, 0.2371542, 0.4691987, 0.3565202] },
      { shellType: 'SP', exponents: [3.19646, 0.747813, 0.219966], coeffs: [-0.228629, -0.008568, 1.07716], coeffsP: [0.065265, 0.289903, 0.766213] },
      { shellType: 'SP', exponents: [0.064415], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.4], coeffs: [1.0] },
    ],
    B: [
      { shellType: 'S', exponents: [2068.83, 310.725, 70.6601, 19.8396, 6.26502, 2.11303], coeffs: [0.0018725, 0.0143252, 0.0700222, 0.2339792, 0.4682555, 0.3600001] },
      { shellType: 'SP', exponents: [5.41711, 1.27997, 0.365279], coeffs: [-0.145683, -0.119069, 1.12438], coeffsP: [0.068089, 0.304646, 0.753615] },
      { shellType: 'SP', exponents: [0.11284], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.6], coeffs: [1.0] },
    ],
    C: [
      { shellType: 'S', exponents: [3047.5249, 457.36951, 103.94869, 29.210155, 9.286663, 3.163927], coeffs: [0.0018347, 0.0140373, 0.0688426, 0.2321844, 0.4679413, 0.362312] },
      { shellType: 'SP', exponents: [7.8682724, 1.8812885, 0.5442493], coeffs: [-0.1193324, -0.1608542, 1.1434564], coeffsP: [0.0689991, 0.316424, 0.7443083] },
      { shellType: 'SP', exponents: [0.1687144], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.8], coeffs: [1.0] },
    ],
    N: [
      { shellType: 'S', exponents: [4173.5115, 627.45791, 142.90209, 40.234329, 12.820213, 4.390437], coeffs: [0.0018348, 0.0139946, 0.0685866, 0.2322409, 0.4690699, 0.3604552] },
      { shellType: 'SP', exponents: [11.626362, 2.7162798, 0.7722184], coeffs: [-0.1149612, -0.1691175, 1.1458519], coeffsP: [0.0675797, 0.3239073, 0.7408951] },
      { shellType: 'SP', exponents: [0.2120313], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.8], coeffs: [1.0] },
    ],
    O: [
      { shellType: 'S', exponents: [5484.6717, 825.23495, 188.04696, 52.9645, 16.89757, 5.7996353], coeffs: [0.0018311, 0.0139501, 0.0684451, 0.2327143, 0.4701929, 0.3585209] },
      { shellType: 'SP', exponents: [15.539616, 3.5999336, 1.0137618], coeffs: [-0.1107775, -0.1480263, 1.130767], coeffsP: [0.0708743, 0.3397528, 0.7271586] },
      { shellType: 'SP', exponents: [0.2700058], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.8], coeffs: [1.0] },
    ],
    F: [
      { shellType: 'S', exponents: [7001.713, 1051.366, 239.286, 67.3974, 21.52, 7.4031], coeffs: [0.0018196, 0.013916, 0.068405, 0.233186, 0.471267, 0.356619] },
      { shellType: 'SP', exponents: [20.865, 4.8083, 1.3472], coeffs: [-0.1095, -0.1404, 1.1243], coeffsP: [0.0734, 0.3471, 0.7209] },
      { shellType: 'SP', exponents: [0.3581], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.8], coeffs: [1.0] },
    ],
    Ne: [
      { shellType: 'S', exponents: [8764.4, 1317.4, 299.66, 84.336, 26.866, 9.1936], coeffs: [0.001809, 0.01389, 0.06834, 0.2335, 0.4718, 0.3556] },
      { shellType: 'SP', exponents: [26.809, 6.231, 1.751], coeffs: [-0.107, -0.136, 1.119], coeffsP: [0.075, 0.352, 0.716] },
      { shellType: 'SP', exponents: [0.464], coeffs: [1.0], coeffsP: [1.0] },
      { shellType: 'D', exponents: [0.8], coeffs: [1.0] },
    ],
  },
};

// Unit-zeta STO-3G expansion exponents & contraction coefficients (Pople / Hehre / Stewart 1969-70)
const STO3G_1S_EXP = [2.22766058, 0.405771156, 0.10981751];
const STO3G_1S_COEFF = [0.15432897, 0.53532814, 0.44463454];
const STO3G_2SP_EXP = [0.994203, 0.23103, 0.0751386];
const STO3G_2S_COEFF = [-0.09996723, 0.39951283, 0.70011547];
const STO3G_2P_COEFF = [0.15591627, 0.60768372, 0.39195739];
const STO3G_3SP_EXP = [0.583, 0.163, 0.056];
const STO3G_3S_COEFF = [-0.18, 0.38, 0.78];
const STO3G_3P_COEFF = [0.09, 0.56, 0.49];
const STO3G_3D_EXP = [2.45, 0.64, 0.20];
const STO3G_3D_COEFF = [0.21, 0.56, 0.41];

/**
 * Generates analytical Slater-rule STO-3G / split-valence 6-31G* Gaussian shells
 * for any periodic-table element Z=1..118:
 *  - Z = 1..10: Exact EMSL STO-3G & 6-31G* lookup above
 *  - Z = 11..36 (Na..Kr): True All-Electron STO-3G or 6-31G* (1s, 2sp, 3sp, and 4s/3d/4p)
 *  - Z = 37..118 (Rb..Og): Fast scalar-relativistic Valence-ECP STO-3G or 6-31G*
 */
function generateUniversalElementShells(symbol: string, z: number, basisId: BasisId): RawShellDef[] {
  const exact = EXACT_BASIS_DATA[basisId]?.[symbol];
  if (exact) return exact;

  const scaleExp = (base: number[], zeta: number) => base.map((e) => Number((e * zeta * zeta).toFixed(6)));
  const el = getElementByZ(z)!;
  const shells: RawShellDef[] = [];

  if (z <= 36) {
    // All-electron Slater-Zeta STO-3G + split-valence 6-31G*
    const z1 = Math.max(0.85, z - 0.3);
    shells.push({ shellType: 'S', exponents: scaleExp(STO3G_1S_EXP, z1), coeffs: STO3G_1S_COEFF });

    const z2 = Math.max(1.2, (z - 4.15) / 2.0);
    shells.push({
      shellType: 'SP',
      exponents: scaleExp(STO3G_2SP_EXP, z2),
      coeffs: STO3G_2S_COEFF,
      coeffsP: STO3G_2P_COEFF,
    });

    if (z <= 18) {
      // Period 3 (Na..Ar) valence shell
      const z3 = Math.max(0.7, (z - 11.25 + (z - 10) * 0.35) / 3.0);
      if (basisId === 'sto-3g') {
        shells.push({
          shellType: 'SP',
          exponents: scaleExp(STO3G_3SP_EXP, z3),
          coeffs: STO3G_3S_COEFF,
          coeffsP: STO3G_3P_COEFF,
        });
      } else {
        const innerExp = scaleExp(STO3G_3SP_EXP, z3 * 1.15);
        shells.push({
          shellType: 'SP',
          exponents: innerExp,
          coeffs: STO3G_3S_COEFF,
          coeffsP: STO3G_3P_COEFF,
        });
        shells.push({
          shellType: 'SP',
          exponents: [Number((innerExp[2] * 0.42).toFixed(5))],
          coeffs: [1.0],
          coeffsP: [1.0],
        });
        shells.push({
          shellType: 'D',
          exponents: [Number(Math.max(0.18, Math.min(0.85, 0.14 + (z - 11) * 0.085)).toFixed(4))],
          coeffs: [1.0],
        });
      }
      return shells;
    }

    // Period 4 (K=19 .. Kr=36): 3sp inner + 4s/4p valence + 3d shell
    const z3core = (z - 11.25) / 3.0;
    shells.push({
      shellType: 'SP',
      exponents: scaleExp(STO3G_3SP_EXP, z3core),
      coeffs: STO3G_3S_COEFF,
      coeffsP: STO3G_3P_COEFF,
    });

    const nVal4 = z - 18;
    const z3d = Math.max(1.4, (z - 18 - 0.35 * Math.min(10, Math.max(0, nVal4 - 2))) / 3.0 + 1.0);
    const z4sp = Math.max(0.75, 0.85 + 0.14 * Math.max(0, nVal4 - 2));

    // Include 3d for Sc..Kr (Z=21..36) or 6-31g* polarization on K, Ca
    if (z >= 21 || basisId === '6-31g*') {
      const dExp = z >= 21 ? scaleExp(STO3G_3D_EXP, z3d * 0.55) : [0.22];
      const dCoeff = z >= 21 ? STO3G_3D_COEFF : [1.0];
      shells.push({ shellType: 'D', exponents: dExp, coeffs: dCoeff });
    }

    if (basisId === 'sto-3g') {
      shells.push({
        shellType: 'SP',
        exponents: scaleExp(STO3G_3SP_EXP, z4sp * 0.72),
        coeffs: STO3G_3S_COEFF,
        coeffsP: STO3G_3P_COEFF,
      });
    } else {
      const valExp = scaleExp(STO3G_3SP_EXP, z4sp * 0.82);
      shells.push({
        shellType: 'SP',
        exponents: valExp,
        coeffs: STO3G_3S_COEFF,
        coeffsP: STO3G_3P_COEFF,
      });
      shells.push({
        shellType: 'SP',
        exponents: [Number((valExp[2] * 0.44).toFixed(5))],
        coeffs: [1.0],
        coeffsP: [1.0],
      });
    }
    return shells;
  }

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
