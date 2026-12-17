import { buildBasis, type BasisFunction } from './basis';
import {
  DEBYE_PER_AU,
  HA_TO_EV,
  resolveSystemSpec,
  type AtomSpec,
  type BasisId,
  type MethodId,
  type ResolvedSystemSpec,
} from './constants';
import {
  computeOneElectronIntegrals,
  computeSparseTwoElectronIntegrals,
} from './integrals';
import { buildMolecularGrid, computeB3lypXC, computeSpinB3lypXC } from './xc';
import type {
  CalculationOutput,
  CalculationRequest,
  ScfIteration,
} from '../types/quantum';

export type { CalculationOutput, ScfIteration };

export interface InternalScfData {
  atoms: AtomSpec[];
  basis: BasisFunction[];
  nelectron: number;
  nAlpha: number;
  nBeta: number;
  isUnrestricted: boolean;
  moEnergiesHa: Float64Array;
  moOccupations: Float64Array;
  moCoeffs: Float64Array; // column-major: moCoeffs[ao * N + mo]
  moEnergiesBetaHa?: Float64Array;
  moOccupationsBeta?: Float64Array;
  moCoeffsBeta?: Float64Array;
}

/**
 * Symmetric Jacobi eigenvalue decomposition for N x N real symmetric matrix.
 * Returns ascending eigenvalues and column-major eigenvectors V[row * N + col].
 */
export function jacobiEigensolver(
  A_in: Float64Array,
  N: number,
  maxSweeps = 80
): { eigenvalues: Float64Array; eigenvectors: Float64Array } {
  const A = new Float64Array(A_in);
  const V = new Float64Array(N * N);
  for (let i = 0; i < N; i++) V[i * N + i] = 1;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let offDiagSq = 0;
    for (let p = 0; p < N; p++) {
      for (let q = p + 1; q < N; q++) {
        const val = A[p * N + q];
        offDiagSq += val * val;
      }
    }
    if (offDiagSq < 1e-24) break;

    for (let p = 0; p < N; p++) {
      for (let q = p + 1; q < N; q++) {
        const apq = A[p * N + q];
        if (Math.abs(apq) < 1e-14) continue;
        const app = A[p * N + p];
        const aqq = A[q * N + q];
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        A[p * N + p] = app - t * apq;
        A[q * N + q] = aqq + t * apq;
        A[p * N + q] = A[q * N + p] = 0;

        for (let r = 0; r < N; r++) {
          if (r === p || r === q) continue;
          const arp = A[r * N + p];
          const arq = A[r * N + q];
          A[r * N + p] = A[p * N + r] = c * arp - s * arq;
          A[r * N + q] = A[q * N + r] = s * arp + c * arq;
        }
        for (let r = 0; r < N; r++) {
          const vrp = V[r * N + p];
          const vrq = V[r * N + q];
          V[r * N + p] = c * vrp - s * vrq;
          V[r * N + q] = s * vrp + c * vrq;
        }
      }
    }
  }

  const evals = new Float64Array(N);
  for (let i = 0; i < N; i++) evals[i] = A[i * N + i];

  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => evals[a] - evals[b]);
  const sortedVals = new Float64Array(N);
  const sortedVecs = new Float64Array(N * N);
  for (let col = 0; col < N; col++) {
    const srcCol = order[col];
    sortedVals[col] = evals[srcCol];
    for (let row = 0; row < N; row++) {
      sortedVecs[row * N + col] = V[row * N + srcCol];
    }
  }
  return { eigenvalues: sortedVals, eigenvectors: sortedVecs };
}

function matMul(A: Float64Array, B: Float64Array, N: number): Float64Array {
  const C = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    const rowA = i * N;
    for (let k = 0; k < N; k++) {
      const aik = A[rowA + k];
      if (aik === 0) continue;
      const rowB = k * N;
      for (let j = 0; j < N; j++) {
        C[rowA + j] += aik * B[rowB + j];
      }
    }
  }
  return C;
}

function matMulATB(A: Float64Array, B: Float64Array, N: number): Float64Array {
  const C = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < N; k++) {
      const aki = A[k * N + i];
      if (aki === 0) continue;
      const rowB = k * N;
      for (let j = 0; j < N; j++) {
        C[i * N + j] += aki * B[rowB + j];
      }
    }
  }
  return C;
}

function solveLinearSystem(A_in: number[][], b_in: number[]): number[] | null {
  const n = b_in.length;
  const A = A_in.map((r) => [...r]);
  const b = [...b_in];

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [b[i], b[maxRow]] = [b[maxRow], b[i]];
    if (Math.abs(A[i][i]) < 1e-14) return null;

    for (let k = i + 1; k < n; k++) {
      const factor = A[k][i] / A[i][i];
      for (let j = i; j < n; j++) A[k][j] -= factor * A[i][j];
      b[k] -= factor * b[i];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) sum -= A[i][j] * x[j];
    x[i] = sum / A[i][i];
  }
  return x;
}

function buildSpinDensity(coeffs: Float64Array, N: number, nOcc: number, factor = 1): Float64Array {
  const dOut = new Float64Array(N * N);
  if (nOcc <= 0) return dOut;
  for (let u = 0; u < N; u++) {
    for (let v = u; v < N; v++) {
      let sum = 0;
      for (let occ = 0; occ < nOcc; occ++) {
        sum += coeffs[u * N + occ] * coeffs[v * N + occ];
      }
      dOut[u * N + v] = dOut[v * N + u] = factor * sum;
    }
  }
  return dOut;
}

function computeOrthogonalDiisError(F: Float64Array, D: Float64Array, S: Float64Array, X: Float64Array, N: number): Float64Array {
  const FD = matMul(F, D, N);
  const FDS = matMul(FD, S, N);
  const SD = matMul(S, D, N);
  const SDF = matMul(SD, F, N);
  const errAO = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) errAO[i] = FDS[i] - SDF[i];
  return matMul(matMulATB(X, errAO, N), X, N);
}

export function runScfSolver(
  reqOrId: CalculationRequest | string,
  methodArg?: MethodId,
  basisArg?: BasisId
): {
  spec: ResolvedSystemSpec;
  rawResult: Omit<CalculationOutput, 'molden_preview' | 'validation' | 'time_seconds'>;
  internal: InternalScfData;
  elapsedSeconds: number;
} {
  const t0 = performance.now();
  const req: CalculationRequest =
    typeof reqOrId === 'string'
      ? { molecule: reqOrId, method: methodArg || 'B3LYP', basis: basisArg || '6-31g*' }
      : reqOrId;

  if (req.method !== 'HF' && req.method !== 'B3LYP') {
    throw new Error(
      `Method "${req.method}" requires the connected PySCF backend. Built-in solver supports HF and B3LYP.`
    );
  }
  if (req.basis !== 'sto-3g' && req.basis !== '6-31g*') {
    throw new Error(
      `Basis "${req.basis}" requires the connected PySCF backend. Built-in solver supports sto-3g and 6-31g*.`
    );
  }
  const method: MethodId = req.method;
  const basisId: BasisId = req.basis;
  const spec = resolveSystemSpec(req);
  const atoms = spec.atoms;
  const { basis } = buildBasis(atoms, basisId);
  const N = basis.length;

  const nelectron = spec.totalEffectiveElectrons;
  const spin = spec.spin;
  const nAlpha = (nelectron + spin) / 2;
  const nBeta = (nelectron - spin) / 2;
  const isUnrestricted = spin > 0;

  if (nAlpha > N) {
    throw new Error(
      `Basis "${basisId}" has ${N} Cartesian AOs, fewer than ${nAlpha} occupied alpha orbitals needed for ${spec.formula}.`
    );
  }
  if (N > 140) {
    throw new Error(
      `System requires ${N} Cartesian AOs (max 140 for interactive SCF). Use fewer atoms or STO-3G basis.`
    );
  }

  const { S, T, V, Dx, Dy, Dz, nuclearRepulsion } = computeOneElectronIntegrals(basis, atoms);
  const Hcore = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) Hcore[i] = T[i] + V[i];

  const sparseEri = computeSparseTwoElectronIntegrals(basis, 1e-9);

  // Symmetric orthogonalization X = S^(-1/2)
  const { eigenvalues: sVals, eigenvectors: sVecs } = jacobiEigensolver(S, N);
  const X = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      let sum = 0;
      for (let k = 0; k < N; k++) {
        if (sVals[k] > 1e-8) {
          sum += (sVecs[i * N + k] * sVecs[j * N + k]) / Math.sqrt(sVals[k]);
        }
      }
      X[i * N + j] = sum;
    }
  }

  const grid = method === 'B3LYP' ? buildMolecularGrid(atoms) : null;
  const hfExchangeFrac = method === 'B3LYP' ? 0.2 : 1.0;

  const MAX_DIIS = 6;
  const MAX_ITER = 80;
  const CONV_E = 1e-7;
  const CONV_D = 1e-6;

  let prevE = 0;
  let totalEnergy = 0;
  let converged = false;
  const scfHistory: ScfIteration[] = [];

  let moEnergiesA: Float64Array<ArrayBufferLike> = new Float64Array(N);
  let moEnergiesB: Float64Array<ArrayBufferLike> = new Float64Array(N);
  let C_A: Float64Array<ArrayBufferLike> = new Float64Array(N * N);
  let C_B: Float64Array<ArrayBufferLike> = new Float64Array(N * N);
  let D_tot: Float64Array<ArrayBufferLike> = new Float64Array(N * N);

  if (!isUnrestricted) {
    // --- CLOSED-SHELL RESTRICTED SCF (RHF / RB3LYP) ---
    const nocc = nelectron / 2;
    let F = new Float64Array(Hcore);
    let Fp = matMul(matMulATB(X, F, N), X, N);
    const initEig = jacobiEigensolver(Fp, N);
    moEnergiesA = initEig.eigenvalues;
    C_A = matMul(X, initEig.eigenvectors, N);
    let D = buildSpinDensity(C_A, N, nocc, 2);

    const diisFocks: Float64Array[] = [];
    const diisErrors: Float64Array[] = [];
    let prevF: Float64Array | null = null;

    for (let iter = 1; iter <= MAX_ITER; iter++) {
      const J = new Float64Array(N * N);
      const K = new Float64Array(N * N);
      const { count: eriCount, iArr, jArr, kArr, lArr, valArr } = sparseEri;
      const doK = hfExchangeFrac > 0;

      for (let idx = 0; idx < eriCount; idx++) {
        const i = iArr[idx];
        const j = jArr[idx];
        const k = kArr[idx];
        const l = lArr[idx];
        const val = valArr[idx];
        const samePair = i === k && j === l;

        J[i * N + j] += (k === l ? 1 : 2) * D[k * N + l] * val;
        if (!samePair) {
          J[k * N + l] += (i === j ? 1 : 2) * D[i * N + j] * val;
        }

        if (doK) {
          const halfVal = 0.5 * val;
          K[i * N + k] += halfVal * D[j * N + l];
          if (k !== l) K[i * N + l] += halfVal * D[j * N + k];
          if (i !== j) {
            K[j * N + k] += halfVal * D[i * N + l];
            if (k !== l) K[j * N + l] += halfVal * D[i * N + k];
          }
          if (!samePair) {
            K[k * N + i] += halfVal * D[l * N + j];
            if (i !== j) K[k * N + j] += halfVal * D[l * N + i];
            if (k !== l) {
              K[l * N + i] += halfVal * D[k * N + j];
              if (i !== j) K[l * N + j] += halfVal * D[k * N + i];
            }
          }
        }
      }

      for (let u = 0; u < N; u++) {
        for (let v = u + 1; v < N; v++) {
          J[u * N + v] = J[v * N + u];
        }
      }

      let exc = 0;
      let Vxc: Float64Array | null = null;
      if (method === 'B3LYP' && grid) {
        const xc = computeB3lypXC(basis, grid, D);
        exc = xc.exc;
        Vxc = xc.Vxc;
      }

      F = new Float64Array(N * N);
      let elecEnergy = 0;
      for (let i = 0; i < N * N; i++) {
        const fOnePlusTwo = Hcore[i] + J[i] - hfExchangeFrac * K[i];
        F[i] = fOnePlusTwo + (Vxc ? Vxc[i] : 0);
        elecEnergy += 0.5 * D[i] * (Hcore[i] + fOnePlusTwo);
      }
      totalEnergy = elecEnergy + exc + nuclearRepulsion;

      const errOrtho = computeOrthogonalDiisError(F, D, S, X, N);
      let maxErr = 0;
      for (let i = 0; i < N * N; i++) {
        if (Math.abs(errOrtho[i]) > maxErr) maxErr = Math.abs(errOrtho[i]);
      }

      diisFocks.push(new Float64Array(F));
      diisErrors.push(errOrtho);
      if (diisFocks.length > MAX_DIIS) {
        diisFocks.shift();
        diisErrors.shift();
      }

      let Fdiis = F;
      if (iter >= 2 && diisFocks.length >= 2) {
        const m = diisFocks.length;
        const B: number[][] = Array.from({ length: m + 1 }, () => new Array(m + 1).fill(0));
        const rhs = new Array<number>(m + 1).fill(0);
        for (let i = 0; i < m; i++) {
          B[i][m] = B[m][i] = -1;
          for (let j = i; j < m; j++) {
            let dot = 0;
            const ei = diisErrors[i];
            const ej = diisErrors[j];
            for (let k = 0; k < N * N; k++) dot += ei[k] * ej[k];
            B[i][j] = B[j][i] = dot;
          }
        }
        rhs[m] = -1;
        const weights = solveLinearSystem(B, rhs);
        if (weights) {
          Fdiis = new Float64Array(N * N);
          for (let i = 0; i < m; i++) {
            const wi = weights[i];
            const fi = diisFocks[i];
            for (let k = 0; k < N * N; k++) Fdiis[k] += wi * fi[k];
          }
        }
      }

      let prevRmsD = 1;
      // Compute DIIS + only damp when far from convergence
      if (iter > 16 && prevF && Math.abs(totalEnergy - prevE) > 1e-4) {
        for (let k = 0; k < N * N; k++) Fdiis[k] = 0.7 * Fdiis[k] + 0.3 * prevF[k];
      }
      prevF = new Float64Array(F);

      Fp = matMul(matMulATB(X, Fdiis, N), X, N);
      const eig = jacobiEigensolver(Fp, N);
      moEnergiesA = eig.eigenvalues;
      C_A = matMul(X, eig.eigenvectors, N);

      const Dnew = buildSpinDensity(C_A, N, nocc, 2);
      let rmsD = 0;
      for (let i = 0; i < N * N; i++) {
        const diff = Dnew[i] - D[i];
        rmsD += diff * diff;
      }
      rmsD = Math.sqrt(rmsD / (N * N));
      void prevRmsD;
      const deltaE = iter === 1 ? totalEnergy : totalEnergy - prevE;

      scfHistory.push({
        iteration: iter,
        energy_hartree: Number(totalEnergy.toFixed(7)),
        delta_e: Number(deltaE.toExponential(2)),
        rms_density: Number(rmsD.toExponential(2)),
      });

      D = Dnew;
      prevE = totalEnergy;

      if (iter >= 2 && Math.abs(deltaE) < CONV_E && (rmsD < CONV_D || (Math.abs(deltaE) < 1e-9 && rmsD < 1e-5)) && maxErr < 2e-4) {
        converged = true;
        break;
      }
    }
    D_tot = D;
    moEnergiesB = new Float64Array(moEnergiesA);
    C_B = new Float64Array(C_A);
  } else {
    // --- UNRESTRICTED OPEN-SHELL SCF (UHF / UB3LYP) ---
    let Fp = matMul(matMulATB(X, Hcore, N), X, N);
    const initEig = jacobiEigensolver(Fp, N);
    moEnergiesA = initEig.eigenvalues;
    moEnergiesB = new Float64Array(initEig.eigenvalues);
    C_A = matMul(X, initEig.eigenvectors, N);
    C_B = new Float64Array(C_A);

    let Da = buildSpinDensity(C_A, N, nAlpha, 1);
    let Db = buildSpinDensity(C_B, N, nBeta, 1);

    const diisFA: Float64Array[] = [];
    const diisFB: Float64Array[] = [];
    const diisErrs: Float64Array[] = [];
    let prevFA: Float64Array | null = null;
    let prevFB: Float64Array | null = null;

    for (let iter = 1; iter <= MAX_ITER; iter++) {
      const Dtot = new Float64Array(N * N);
      for (let i = 0; i < N * N; i++) Dtot[i] = Da[i] + Db[i];

      const J = new Float64Array(N * N);
      const Ka = new Float64Array(N * N);
      const Kb = new Float64Array(N * N);
      const { count: eriCount, iArr, jArr, kArr, lArr, valArr } = sparseEri;
      const doK = hfExchangeFrac > 0;

      for (let idx = 0; idx < eriCount; idx++) {
        const i = iArr[idx];
        const j = jArr[idx];
        const k = kArr[idx];
        const l = lArr[idx];
        const val = valArr[idx];
        const samePair = i === k && j === l;

        J[i * N + j] += (k === l ? 1 : 2) * Dtot[k * N + l] * val;
        if (!samePair) {
          J[k * N + l] += (i === j ? 1 : 2) * Dtot[i * N + j] * val;
        }

        if (doK) {
          // Exact unrestricted exchange K^sigma_{u,k} = sum_{v,l} D^sigma_{v,l} (u v | k l)
          Ka[i * N + k] += val * Da[j * N + l];
          Kb[i * N + k] += val * Db[j * N + l];
          if (k !== l) {
            Ka[i * N + l] += val * Da[j * N + k];
            Kb[i * N + l] += val * Db[j * N + k];
          }
          if (i !== j) {
            Ka[j * N + k] += val * Da[i * N + l];
            Kb[j * N + k] += val * Db[i * N + l];
            if (k !== l) {
              Ka[j * N + l] += val * Da[i * N + k];
              Kb[j * N + l] += val * Db[i * N + k];
            }
          }
          if (!samePair) {
            Ka[k * N + i] += val * Da[l * N + j];
            Kb[k * N + i] += val * Db[l * N + j];
            if (i !== j) {
              Ka[k * N + j] += val * Da[l * N + i];
              Kb[k * N + j] += val * Db[l * N + i];
            }
            if (k !== l) {
              Ka[l * N + i] += val * Da[k * N + j];
              Kb[l * N + i] += val * Db[k * N + j];
              if (i !== j) {
                Ka[l * N + j] += val * Da[k * N + i];
                Kb[l * N + j] += val * Db[k * N + i];
              }
            }
          }
        }
      }

      for (let u = 0; u < N; u++) {
        for (let v = u + 1; v < N; v++) {
          J[u * N + v] = J[v * N + u];
        }
      }

      let exc = 0;
      let VxcA: Float64Array | null = null;
      let VxcB: Float64Array | null = null;
      if (method === 'B3LYP' && grid) {
        const xc = computeSpinB3lypXC(basis, grid, Da, Db);
        exc = xc.exc;
        VxcA = xc.VxcA;
        VxcB = xc.VxcB;
      }

      const FA = new Float64Array(N * N);
      const FB = new Float64Array(N * N);
      let elecEnergy = 0;
      for (let i = 0; i < N * N; i++) {
        const fAOneTwo = Hcore[i] + J[i] - hfExchangeFrac * Ka[i];
        const fBOneTwo = Hcore[i] + J[i] - hfExchangeFrac * Kb[i];
        FA[i] = fAOneTwo + (VxcA ? VxcA[i] : 0);
        FB[i] = fBOneTwo + (VxcB ? VxcB[i] : 0);
        elecEnergy += 0.5 * (Da[i] * (Hcore[i] + fAOneTwo) + Db[i] * (Hcore[i] + fBOneTwo));
      }
      totalEnergy = elecEnergy + exc + nuclearRepulsion;

      const errA = computeOrthogonalDiisError(FA, Da, S, X, N);
      const errB = computeOrthogonalDiisError(FB, Db, S, X, N);
      const errCombined = new Float64Array(2 * N * N);
      errCombined.set(errA, 0);
      errCombined.set(errB, N * N);

      let maxErr = 0;
      for (let i = 0; i < errCombined.length; i++) {
        if (Math.abs(errCombined[i]) > maxErr) maxErr = Math.abs(errCombined[i]);
      }

      diisFA.push(new Float64Array(FA));
      diisFB.push(new Float64Array(FB));
      diisErrs.push(errCombined);
      if (diisFA.length > MAX_DIIS) {
        diisFA.shift();
        diisFB.shift();
        diisErrs.shift();
      }

      let FAdiis = FA;
      let FBdiis = FB;
      if (iter >= 2 && diisFA.length >= 2) {
        const m = diisFA.length;
        const B: number[][] = Array.from({ length: m + 1 }, () => new Array(m + 1).fill(0));
        const rhs = new Array<number>(m + 1).fill(0);
        for (let i = 0; i < m; i++) {
          B[i][m] = B[m][i] = -1;
          for (let j = i; j < m; j++) {
            let dot = 0;
            const ei = diisErrs[i];
            const ej = diisErrs[j];
            for (let k = 0; k < ei.length; k++) dot += ei[k] * ej[k];
            B[i][j] = B[j][i] = dot;
          }
        }
        rhs[m] = -1;
        const weights = solveLinearSystem(B, rhs);
        if (weights) {
          FAdiis = new Float64Array(N * N);
          FBdiis = new Float64Array(N * N);
          for (let i = 0; i < m; i++) {
            const wi = weights[i];
            const fa = diisFA[i];
            const fb = diisFB[i];
            for (let k = 0; k < N * N; k++) {
              FAdiis[k] += wi * fa[k];
              FBdiis[k] += wi * fb[k];
            }
          }
        }
      }

      if (iter > 16 && prevFA && prevFB && Math.abs(totalEnergy - prevE) > 1e-4) {
        for (let k = 0; k < N * N; k++) {
          FAdiis[k] = 0.65 * FAdiis[k] + 0.35 * prevFA[k];
          FBdiis[k] = 0.65 * FBdiis[k] + 0.35 * prevFB[k];
        }
      }
      prevFA = new Float64Array(FA);
      prevFB = new Float64Array(FB);

      const FpA = matMul(matMulATB(X, FAdiis, N), X, N);
      const FpB = matMul(matMulATB(X, FBdiis, N), X, N);
      const eigA = jacobiEigensolver(FpA, N);
      const eigB = jacobiEigensolver(FpB, N);
      moEnergiesA = eigA.eigenvalues;
      moEnergiesB = eigB.eigenvalues;
      C_A = matMul(X, eigA.eigenvectors, N);
      C_B = matMul(X, eigB.eigenvectors, N);

      const DaNew = buildSpinDensity(C_A, N, nAlpha, 1);
      const DbNew = buildSpinDensity(C_B, N, nBeta, 1);
      let rmsD = 0;
      for (let i = 0; i < N * N; i++) {
        const dA = DaNew[i] - Da[i];
        const dB = DbNew[i] - Db[i];
        rmsD += dA * dA + dB * dB;
      }
      rmsD = Math.sqrt(rmsD / (2 * N * N));
      const deltaE = iter === 1 ? totalEnergy : totalEnergy - prevE;

      scfHistory.push({
        iteration: iter,
        energy_hartree: Number(totalEnergy.toFixed(7)),
        delta_e: Number(deltaE.toExponential(2)),
        rms_density: Number(rmsD.toExponential(2)),
      });

      Da = DaNew;
      Db = DbNew;
      prevE = totalEnergy;

      if (iter >= 2 && Math.abs(deltaE) < CONV_E && (rmsD < CONV_D || (Math.abs(deltaE) < 1e-9 && rmsD < 1e-5)) && maxErr < 2e-4) {
        converged = true;
        break;
      }
    }

    D_tot = new Float64Array(N * N);
    for (let i = 0; i < N * N; i++) D_tot[i] = Da[i] + Db[i];
  }

  // Frontier orbital energies (Alpha/Beta-aware for open-shell systems)
  let homoHa: number;
  let lumoHa: number;
  if (!isUnrestricted) {
    const nocc = nelectron / 2;
    homoHa = moEnergiesA[nocc - 1];
    lumoHa = nocc < N ? moEnergiesA[nocc] : homoHa;
  } else {
    const homoA = nAlpha > 0 ? moEnergiesA[nAlpha - 1] : -999;
    const homoB = nBeta > 0 ? moEnergiesB[nBeta - 1] : -999;
    homoHa = Math.max(homoA, homoB);

    const virtCandidates: number[] = [];
    if (nAlpha < N) virtCandidates.push(moEnergiesA[nAlpha]);
    if (nBeta < N) virtCandidates.push(moEnergiesB[nBeta]);
    lumoHa = virtCandidates.length > 0 ? Math.min(...virtCandidates) : homoHa;
  }

  const homoEv = homoHa * HA_TO_EV;
  const lumoEv = lumoHa * HA_TO_EV;
  const gapEv = Math.max(0, lumoEv - homoEv);

  // Spin expectation <S^2> for unrestricted calculations
  const S_val = spin / 2;
  const s2Exact = S_val * (S_val + 1);
  let s2Expectation = s2Exact;
  if (isUnrestricted && nBeta > 0) {
    // <S^2> = S(S+1) + N_beta - Tr(D_alpha S D_beta S)
    const DaTmp = buildSpinDensity(C_A, N, nAlpha, 1);
    const DbTmp = buildSpinDensity(C_B, N, nBeta, 1);
    const DaS = matMul(DaTmp, S, N);
    const DbS = matMul(DbTmp, S, N);
    let tr = 0;
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < N; k++) {
        tr += DaS[i * N + k] * DbS[k * N + i];
      }
    }
    s2Expectation = Math.max(s2Exact, s2Exact + nBeta - tr);
  }

  // Dipole moment (effective nuclear charges align with active electrons for neutral ECP neutrality)
  let dipElecX = 0, dipElecY = 0, dipElecZ = 0;
  for (let i = 0; i < N * N; i++) {
    dipElecX += D_tot[i] * Dx[i];
    dipElecY += D_tot[i] * Dy[i];
    dipElecZ += D_tot[i] * Dz[i];
  }
  let dipNucX = 0, dipNucY = 0, dipNucZ = 0;
  for (const atom of atoms) {
    dipNucX += atom.effectiveCharge * atom.coordsBohr[0];
    dipNucY += atom.effectiveCharge * atom.coordsBohr[1];
    dipNucZ += atom.effectiveCharge * atom.coordsBohr[2];
  }
  const dipVecDebye: [number, number, number] = [
    Number(((dipNucX - dipElecX) * DEBYE_PER_AU).toFixed(4)),
    Number(((dipNucY - dipElecY) * DEBYE_PER_AU).toFixed(4)),
    Number(((dipNucZ - dipElecZ) * DEBYE_PER_AU).toFixed(4)),
  ];
  const dipoleDebye = Math.sqrt(
    dipVecDebye[0] ** 2 + dipVecDebye[1] ** 2 + dipVecDebye[2] ** 2
  );

  // Mulliken atomic charges: q_A = Z_eff,A - sum_{u on A} (D_tot * S)_{uu}
  const DS = matMul(D_tot, S, N);
  const popByAtom = new Float64Array(atoms.length);
  for (let i = 0; i < N; i++) {
    popByAtom[basis[i].atomIndex] += DS[i * N + i];
  }
  const mullikenCharges = atoms.map((atom, idx) => ({
    atomIndex: idx,
    element: atom.element,
    charge: Number((atom.effectiveCharge - popByAtom[idx]).toFixed(3)),
  }));

  const moOccupationsA = new Float64Array(N);
  const moOccupationsB = new Float64Array(N);
  if (!isUnrestricted) {
    for (let i = 0; i < nAlpha; i++) moOccupationsA[i] = 2.0;
  } else {
    for (let i = 0; i < nAlpha; i++) moOccupationsA[i] = 1.0;
    for (let i = 0; i < nBeta; i++) moOccupationsB[i] = 1.0;
  }

  const spinTreatment = isUnrestricted
    ? method === 'B3LYP'
      ? 'UKS'
      : 'UHF'
    : method === 'B3LYP'
      ? 'RKS'
      : 'RHF';

  const elapsedSeconds = (performance.now() - t0) / 1000;

  return {
    spec,
    rawResult: {
      molecule: spec.id,
      name: spec.name,
      formula: spec.formula,
      point_group: spec.pointGroup,
      method,
      spin_treatment: spinTreatment,
      basis: basisId,
      basis_model: spec.usesEcp
        ? `${basisId.toUpperCase()} + Scalar Valence ECP (Z>36)`
        : `${basisId.toUpperCase()} All-Electron`,
      charge: spec.charge,
      spin: spec.spin,
      multiplicity: spec.spin + 1,
      n_basis: N,
      n_electrons: nelectron,
      n_alpha: nAlpha,
      n_beta: nBeta,
      converged,
      iterations: scfHistory.length,
      energy_hartree: Number(totalEnergy.toFixed(6)),
      nuclear_repulsion_hartree: Number(nuclearRepulsion.toFixed(6)),
      homo_ev: Number(homoEv.toFixed(3)),
      lumo_ev: Number(lumoEv.toFixed(3)),
      gap_ev: Number(gapEv.toFixed(3)),
      ...(isUnrestricted
        ? {
            s2_expectation: Number(s2Expectation.toFixed(4)),
            s2_exact: Number(s2Exact.toFixed(4)),
          }
        : {}),
      dipole_debye: Number(dipoleDebye.toFixed(3)),
      dipole_vector_debye: [
        Number(dipVecDebye[0].toFixed(3)),
        Number(dipVecDebye[1].toFixed(3)),
        Number(dipVecDebye[2].toFixed(3)),
      ],
      mo_energies_ev: Array.from(moEnergiesA, (e) => Number((e * HA_TO_EV).toFixed(3))),
      mo_occupations: Array.from(moOccupationsA),
      ...(isUnrestricted
        ? {
            mo_energies_beta_ev: Array.from(moEnergiesB, (e) => Number((e * HA_TO_EV).toFixed(3))),
            mo_occupations_beta: Array.from(moOccupationsB),
          }
        : {}),
      atoms: atoms.map((a) => ({
        element: a.element,
        atomicNumber: a.atomicNumber,
        effectiveCharge: a.effectiveCharge,
        coordsAng: a.coordsAng,
      })),
      mulliken_charges: mullikenCharges,
      scf_history: scfHistory,
    },
    internal: {
      atoms,
      basis,
      nelectron,
      nAlpha,
      nBeta,
      isUnrestricted,
      moEnergiesHa: moEnergiesA,
      moOccupations: moOccupationsA,
      moCoeffs: C_A,
      ...(isUnrestricted
        ? {
            moEnergiesBetaHa: moEnergiesB,
            moOccupationsBeta: moOccupationsB,
            moCoeffsBeta: C_B,
          }
        : {}),
    },
    elapsedSeconds,
  };
}
