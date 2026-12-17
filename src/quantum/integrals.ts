import type { BasisFunction } from './basis';
import type { AtomSpec } from './constants';

// Precomputed Boys function Taylor lookup table for T in [0, 32) with step 0.1
// F_m(T0 + d) = sum_{k=0..6} (-d)^k / k! * F_{m+k}(T0) -> accuracy < 1e-14 with zero exp() calls!
const BOYS_MAX_M = 12;
const BOYS_TAYLOR_ORDER = 7;
const BOYS_STEP = 0.1;
const BOYS_N_BINS = 320; // covers T in [0, 32)
const BOYS_TABLE = new Float64Array(BOYS_N_BINS * (BOYS_MAX_M + BOYS_TAYLOR_ORDER + 1));

function boysExact(m: number, T: number): number {
  if (T < 1e-12) return 1 / (2 * m + 1);
  if (T < 35) {
    let term = 1 / (2 * m + 1);
    let sum = term;
    for (let k = 1; k < 70; k++) {
      term *= (2 * T) / (2 * m + 2 * k + 1);
      sum += term;
      if (term < 1e-16 * sum) break;
    }
    return Math.exp(-T) * sum;
  }
  let f = 0.5 * Math.sqrt(Math.PI / T);
  for (let k = 1; k <= m; k++) f = ((2 * k - 1) * f) / (2 * T);
  return f;
}

const BOYS_ROW_LEN = BOYS_MAX_M + BOYS_TAYLOR_ORDER + 1;
for (let b = 0; b < BOYS_N_BINS; b++) {
  const T0 = b * BOYS_STEP;
  const off = b * BOYS_ROW_LEN;
  for (let m = 0; m < BOYS_ROW_LEN; m++) {
    BOYS_TABLE[off + m] = boysExact(m, T0);
  }
}

export function boys(m: number, T: number): number {
  if (T < 1e-12) return 1 / (2 * m + 1);
  if (T < 31.9) {
    const bin = Math.round(T * 10);
    const d = T - bin * BOYS_STEP;
    const off = bin * BOYS_ROW_LEN + m;
    // Horner's method for sum_{k=0..6} (-d)^k / k! * F_{m+k}(T0)
    const md = -d;
    return (
      BOYS_TABLE[off] +
      md *
        (BOYS_TABLE[off + 1] +
          md *
            0.5 *
            (BOYS_TABLE[off + 2] +
              (md / 3) *
                (BOYS_TABLE[off + 3] +
                  (md / 4) *
                    (BOYS_TABLE[off + 4] +
                      (md / 5) * (BOYS_TABLE[off + 5] + (md / 6) * BOYS_TABLE[off + 6])))))
    );
  }
  let f = 0.5 * Math.sqrt(Math.PI / T);
  for (let k = 1; k <= m; k++) f = ((2 * k - 1) * f) / (2 * T);
  return f;
}

function fillBoysArray(nMax: number, T: number, out: Float64Array, neg2p: number): void {
  if (T < 1e-12) {
    let factor = 1;
    for (let n = 0; n <= nMax; n++) {
      out[n] = factor / (2 * n + 1);
      factor *= neg2p;
    }
    return;
  }
  if (T < 31.9) {
    const bin = Math.round(T * 10);
    const md = -(T - bin * BOYS_STEP);
    const base = bin * BOYS_ROW_LEN;
    let factor = 1;
    for (let n = 0; n <= nMax; n++) {
      const off = base + n;
      const fn =
        BOYS_TABLE[off] +
        md *
          (BOYS_TABLE[off + 1] +
            md *
              0.5 *
              (BOYS_TABLE[off + 2] +
                (md / 3) *
                  (BOYS_TABLE[off + 3] +
                    (md / 4) *
                      (BOYS_TABLE[off + 4] +
                        (md / 5) * (BOYS_TABLE[off + 5] + (md / 6) * BOYS_TABLE[off + 6])))));
      out[n] = factor * fn;
      factor *= neg2p;
    }
    return;
  }
  // Downward/upward asymptotic for large T: F_0(T) = 0.5 * sqrt(pi/T)
  let f = 0.5 * Math.sqrt(Math.PI / T);
  const inv2T = 0.5 / T;
  out[0] = f;
  let factor = neg2p;
  for (let n = 1; n <= nMax; n++) {
    f *= (2 * n - 1) * inv2T;
    out[n] = factor * f;
    factor *= neg2p;
  }
}

export function hermiteE(
  i: number,
  j: number,
  t: number,
  PAx: number,
  PBx: number,
  oneOver2p: number
): number {
  if (t < 0 || t > i + j) return 0;
  if (i === 0 && j === 0) return t === 0 ? 1 : 0;
  if (j === 0) {
    return (
      oneOver2p * hermiteE(i - 1, 0, t - 1, PAx, PBx, oneOver2p) +
      PAx * hermiteE(i - 1, 0, t, PAx, PBx, oneOver2p) +
      (t + 1) * hermiteE(i - 1, 0, t + 1, PAx, PBx, oneOver2p)
    );
  }
  return (
    oneOver2p * hermiteE(i, j - 1, t - 1, PAx, PBx, oneOver2p) +
    PBx * hermiteE(i, j - 1, t, PAx, PBx, oneOver2p) +
    (t + 1) * hermiteE(i, j - 1, t + 1, PAx, PBx, oneOver2p)
  );
}

function buildEArray(iMax: number, jMax: number, PAx: number, PBx: number, oneOver2p: number): Float64Array {
  const maxT = iMax + jMax;
  const arr = new Float64Array(maxT + 1);
  for (let t = 0; t <= maxT; t++) {
    arr[t] = hermiteE(iMax, jMax, t, PAx, PBx, oneOver2p);
  }
  return arr;
}

const R_SCRATCH = new Float64Array(2048);

function fillRTable(
  tMax: number,
  uMax: number,
  vMax: number,
  p: number,
  PCx: number,
  PCy: number,
  PCz: number
): { strideT: number; strideU: number; strideV: number } {
  const nMax = tMax + uMax + vMax;
  const strideV = nMax + 1;
  const strideU = (vMax + 1) * strideV;
  const strideT = (uMax + 1) * strideU;

  const T = p * (PCx * PCx + PCy * PCy + PCz * PCz);
  fillBoysArray(nMax, T, R_SCRATCH, -2 * p);

  for (let t = 0; t <= tMax; t++) {
    for (let u = 0; u <= uMax; u++) {
      for (let v = 0; v <= vMax; v++) {
        if (t === 0 && u === 0 && v === 0) continue;
        const limitN = nMax - (t + u + v);
        const baseIdx = t * strideT + u * strideU + v * strideV;
        if (t > 0) {
          const m1 = (t - 1) * strideT + u * strideU + v * strideV + 1;
          const m2 = t > 1 ? (t - 2) * strideT + u * strideU + v * strideV + 1 : 0;
          for (let n = 0; n <= limitN; n++) {
            R_SCRATCH[baseIdx + n] = PCx * R_SCRATCH[m1 + n] + (t > 1 ? (t - 1) * R_SCRATCH[m2 + n] : 0);
          }
        } else if (u > 0) {
          const m1 = (u - 1) * strideU + v * strideV + 1;
          const m2 = u > 1 ? (u - 2) * strideU + v * strideV + 1 : 0;
          for (let n = 0; n <= limitN; n++) {
            R_SCRATCH[baseIdx + n] = PCy * R_SCRATCH[m1 + n] + (u > 1 ? (u - 1) * R_SCRATCH[m2 + n] : 0);
          }
        } else {
          const m1 = (v - 1) * strideV + 1;
          const m2 = v > 1 ? (v - 2) * strideV + 1 : 0;
          for (let n = 0; n <= limitN; n++) {
            R_SCRATCH[baseIdx + n] = PCz * R_SCRATCH[m1 + n] + (v > 1 ? (v - 1) * R_SCRATCH[m2 + n] : 0);
          }
        }
      }
    }
  }
  return { strideT, strideU, strideV };
}

function overlap1D(i: number, j: number, PAx: number, PBx: number, p: number): number {
  return hermiteE(i, j, 0, PAx, PBx, 0.5 / p) * Math.sqrt(Math.PI / p);
}

function overlapPrim(
  a: [number, number, number],
  b: [number, number, number],
  alpha: number,
  beta: number,
  A: [number, number, number],
  B: [number, number, number]
): number {
  const p = alpha + beta;
  const mu = (alpha * beta) / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  return (
    K *
    overlap1D(a[0], b[0], Px - A[0], Px - B[0], p) *
    overlap1D(a[1], b[1], Py - A[1], Py - B[1], p) *
    overlap1D(a[2], b[2], Pz - A[2], Pz - B[2], p)
  );
}

function kineticPrim(
  a: [number, number, number],
  b: [number, number, number],
  alpha: number,
  beta: number,
  A: [number, number, number],
  B: [number, number, number]
): number {
  const p = alpha + beta;
  const mu = (alpha * beta) / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const PAx = Px - A[0], PBx = Px - B[0];
  const PAy = Py - A[1], PBy = Py - B[1];
  const PAz = Pz - A[2], PBz = Pz - B[2];

  const Sx = overlap1D(a[0], b[0], PAx, PBx, p);
  const Sy = overlap1D(a[1], b[1], PAy, PBy, p);
  const Sz = overlap1D(a[2], b[2], PAz, PBz, p);

  const term1D = (i: number, j: number, PAc: number, PBc: number) => {
    let t = beta * (2 * j + 1) * overlap1D(i, j, PAc, PBc, p);
    t -= 2 * beta * beta * overlap1D(i, j + 2, PAc, PBc, p);
    if (j >= 2) t -= 0.5 * j * (j - 1) * overlap1D(i, j - 2, PAc, PBc, p);
    return t;
  };

  return (
    K *
    (term1D(a[0], b[0], PAx, PBx) * Sy * Sz +
      Sx * term1D(a[1], b[1], PAy, PBy) * Sz +
      Sx * Sy * term1D(a[2], b[2], PAz, PBz))
  );
}

function nuclearPrim(
  a: [number, number, number],
  b: [number, number, number],
  alpha: number,
  beta: number,
  A: [number, number, number],
  B: [number, number, number],
  C: [number, number, number]
): number {
  const p = alpha + beta;
  const mu = (alpha * beta) / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  if (K < 1e-15) return 0;

  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const oneOver2p = 0.5 / p;

  const Ex = buildEArray(a[0], b[0], Px - A[0], Px - B[0], oneOver2p);
  const Ey = buildEArray(a[1], b[1], Py - A[1], Py - B[1], oneOver2p);
  const Ez = buildEArray(a[2], b[2], Pz - A[2], Pz - B[2], oneOver2p);

  const tMax = a[0] + b[0], uMax = a[1] + b[1], vMax = a[2] + b[2];
  const { strideT, strideU, strideV } = fillRTable(tMax, uMax, vMax, p, Px - C[0], Py - C[1], Pz - C[2]);

  let val = 0;
  for (let t = 0; t <= tMax; t++) {
    for (let u = 0; u <= uMax; u++) {
      for (let v = 0; v <= vMax; v++) {
        val += Ex[t] * Ey[u] * Ez[v] * R_SCRATCH[t * strideT + u * strideU + v * strideV];
      }
    }
  }
  return ((2 * Math.PI) / p) * K * val;
}

function dipolePrim(
  a: [number, number, number],
  b: [number, number, number],
  alpha: number,
  beta: number,
  A: [number, number, number],
  B: [number, number, number]
): [number, number, number] {
  const p = alpha + beta;
  const mu = (alpha * beta) / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;

  const Sx = overlap1D(a[0], b[0], Px - A[0], Px - B[0], p);
  const Sy = overlap1D(a[1], b[1], Py - A[1], Py - B[1], p);
  const Sz = overlap1D(a[2], b[2], Pz - A[2], Pz - B[2], p);

  const Xx = overlap1D(a[0], b[0] + 1, Px - A[0], Px - B[0], p) + B[0] * Sx;
  const Yy = overlap1D(a[1], b[1] + 1, Py - A[1], Py - B[1], p) + B[1] * Sy;
  const Zz = overlap1D(a[2], b[2] + 1, Pz - A[2], Pz - B[2], p) + B[2] * Sz;

  return [K * Xx * Sy * Sz, K * Sx * Yy * Sz, K * Sx * Sy * Zz];
}

function gaussianCorePrim(
  a: [number, number, number],
  b: [number, number, number],
  alpha: number,
  beta: number,
  A: [number, number, number],
  B: [number, number, number],
  C: [number, number, number],
  gammaCore: number
): number {
  const p = alpha + beta;
  const q = p + gammaCore;
  const mu = (alpha * beta) / p;
  const dxAB = A[0] - B[0], dyAB = A[1] - B[1], dzAB = A[2] - B[2];
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const dxPC = Px - C[0], dyPC = Py - C[1], dzPC = Pz - C[2];
  const K = Math.exp(-mu * (dxAB * dxAB + dyAB * dyAB + dzAB * dzAB) - ((p * gammaCore) / q) * (dxPC * dxPC + dyPC * dyPC + dzPC * dzPC));
  if (K < 1e-16) return 0;

  const Qx = (p * Px + gammaCore * C[0]) / q;
  const Qy = (p * Py + gammaCore * C[1]) / q;
  const Qz = (p * Pz + gammaCore * C[2]) / q;

  // Approximate Hermite overlap centered at Q using effective center Q relative to A and B
  return (
    K *
    overlap1D(a[0], b[0], Qx - A[0], Qx - B[0], q) *
    overlap1D(a[1], b[1], Qy - A[1], Qy - B[1], q) *
    overlap1D(a[2], b[2], Qz - A[2], Qz - B[2], q)
  );
}

export interface OneElectronIntegrals {
  S: Float64Array;
  T: Float64Array;
  V: Float64Array;
  Dx: Float64Array;
  Dy: Float64Array;
  Dz: Float64Array;
  nuclearRepulsion: number;
}

export function computeOneElectronIntegrals(
  basis: BasisFunction[],
  atoms: AtomSpec[]
): OneElectronIntegrals {
  const N = basis.length;
  const S = new Float64Array(N * N);
  const T = new Float64Array(N * N);
  const V = new Float64Array(N * N);
  const Dx = new Float64Array(N * N);
  const Dy = new Float64Array(N * N);
  const Dz = new Float64Array(N * N);

  for (let i = 0; i < N; i++) {
    const bi = basis[i];
    for (let j = i; j < N; j++) {
      const bj = basis[j];
      let sij = 0, tij = 0, vij = 0, dx = 0, dy = 0, dz = 0;

      for (const pi of bi.primitives) {
        for (const pj of bj.primitives) {
          const w = pi.normCoeff * pj.normCoeff;
          sij += w * overlapPrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center);
          tij += w * kineticPrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center);
          const dip = dipolePrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center);
          dx += w * dip[0];
          dy += w * dip[1];
          dz += w * dip[2];
          for (const atom of atoms) {
            vij -=
              w *
              atom.effectiveCharge *
              nuclearPrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center, atom.coordsBohr);
            if (atom.ecpCoreElectrons > 0) {
              // Scalar-relativistic Gaussian core-repulsion projector prevents valence collapse into frozen core
              const rCore = Math.max(0.55, atom.covalentRadiusAng * 0.8);
              const gammaCore = 1.6 / (rCore * rCore);
              const aCore = 0.85 * Math.sqrt(atom.effectiveCharge) * gammaCore;
              vij +=
                w *
                aCore *
                gaussianCorePrim(
                  bi.angular,
                  bj.angular,
                  pi.exponent,
                  pj.exponent,
                  bi.center,
                  bj.center,
                  atom.coordsBohr,
                  gammaCore
                );
            }
          }
        }
      }

      S[i * N + j] = S[j * N + i] = sij;
      T[i * N + j] = T[j * N + i] = tij;
      V[i * N + j] = V[j * N + i] = vij;
      Dx[i * N + j] = Dx[j * N + i] = dx;
      Dy[i * N + j] = Dy[j * N + i] = dy;
      Dz[i * N + j] = Dz[j * N + i] = dz;
    }
  }

  let nuclearRepulsion = 0;
  for (let a = 0; a < atoms.length; a++) {
    for (let b = a + 1; b < atoms.length; b++) {
      const dx = atoms[a].coordsBohr[0] - atoms[b].coordsBohr[0];
      const dy = atoms[a].coordsBohr[1] - atoms[b].coordsBohr[1];
      const dz = atoms[a].coordsBohr[2] - atoms[b].coordsBohr[2];
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      nuclearRepulsion += (atoms[a].effectiveCharge * atoms[b].effectiveCharge) / r;
    }
  }

  return { S, T, V, Dx, Dy, Dz, nuclearRepulsion };
}

interface HermiteTerm {
  t: number;
  u: number;
  v: number;
  coeff: number;
}

interface PrimPair {
  p: number;
  Px: number;
  Py: number;
  Pz: number;
  weightK: number;
  maxAbsWeight: number;
  terms: HermiteTerm[];
}

interface ContractedPair {
  i: number;
  j: number;
  tMax: number;
  uMax: number;
  vMax: number;
  isPureSS: boolean;
  prims: PrimPair[];
  schwarz: number;
}

export interface SparseEriList {
  count: number;
  iArr: Uint16Array;
  jArr: Uint16Array;
  kArr: Uint16Array;
  lArr: Uint16Array;
  valArr: Float64Array;
}

const TWO_PI_25 = 2 * Math.pow(Math.PI, 2.5);

function evalPairQuartet(pairAB: ContractedPair, pairCD: ContractedPair): number {
  const primsAB = pairAB.prims;
  const primsCD = pairCD.prims;
  const lenAB = primsAB.length;
  const lenCD = primsCD.length;

  if (pairAB.isPureSS && pairCD.isPureSS) {
    let sum = 0;
    for (let a = 0; a < lenAB; a++) {
      const pAB = primsAB[a];
      for (let c = 0; c < lenCD; c++) {
        const pCD = primsCD[c];
        const pq = pAB.p * pCD.p;
        const pPlusQ = pAB.p + pCD.p;
        const dx = pAB.Px - pCD.Px;
        const dy = pAB.Py - pCD.Py;
        const dz = pAB.Pz - pCD.Pz;
        const T = (pq / pPlusQ) * (dx * dx + dy * dy + dz * dz);
        sum += ((pAB.weightK * pCD.weightK) / (pq * Math.sqrt(pPlusQ))) * boys(0, T);
      }
    }
    return TWO_PI_25 * sum;
  }

  const rT = pairAB.tMax + pairCD.tMax;
  const rU = pairAB.uMax + pairCD.uMax;
  const rV = pairAB.vMax + pairCD.vMax;

  let total = 0;
  for (let a = 0; a < lenAB; a++) {
    const pAB = primsAB[a];
    const termsAB = pAB.terms;
    const nAB = termsAB.length;
    if (nAB === 0) continue;
    for (let c = 0; c < lenCD; c++) {
      const pCD = primsCD[c];
      const termsCD = pCD.terms;
      const nCD = termsCD.length;
      if (nCD === 0) continue;

      const pq = pAB.p * pCD.p;
      const pPlusQ = pAB.p + pCD.p;
      const pre = (pAB.weightK * pCD.weightK) / (pq * Math.sqrt(pPlusQ));
      if (Math.abs(pre) < 1e-13) continue;

      const rho = pq / pPlusQ;
      const { strideT, strideU, strideV } = fillRTable(
        rT,
        rU,
        rV,
        rho,
        pAB.Px - pCD.Px,
        pAB.Py - pCD.Py,
        pAB.Pz - pCD.Pz
      );

      let val = 0;
      for (let ia = 0; ia < nAB; ia++) {
        const ta = termsAB[ia];
        const cA = ta.coeff;
        for (let ic = 0; ic < nCD; ic++) {
          const tc = termsCD[ic];
          const sign = (tc.t + tc.u + tc.v) & 1 ? -1 : 1;
          val +=
            sign *
            cA *
            tc.coeff *
            R_SCRATCH[(ta.t + tc.t) * strideT + (ta.u + tc.u) * strideU + (ta.v + tc.v) * strideV];
        }
      }

      total += pre * val;
    }
  }
  return TWO_PI_25 * total;
}

export function computeSparseTwoElectronIntegrals(
  basis: BasisFunction[],
  thresh = 1e-7
): SparseEriList {
  const N = basis.length;
  const pairs: ContractedPair[] = [];

  for (let i = 0; i < N; i++) {
    const bi = basis[i];
    for (let j = 0; j <= i; j++) {
      const bj = basis[j];
      const dx = bi.center[0] - bj.center[0];
      const dy = bi.center[1] - bj.center[1];
      const dz = bi.center[2] - bj.center[2];
      const r2 = dx * dx + dy * dy + dz * dz;

      const tMax = bi.angular[0] + bj.angular[0];
      const uMax = bi.angular[1] + bj.angular[1];
      const vMax = bi.angular[2] + bj.angular[2];
      const isPureSS = tMax === 0 && uMax === 0 && vMax === 0;

      const prims: PrimPair[] = [];
      for (const pi of bi.primitives) {
        for (const pj of bj.primitives) {
          const p = pi.exponent + pj.exponent;
          const mu = (pi.exponent * pj.exponent) / p;
          const K = Math.exp(-mu * r2);
          const weightK = pi.normCoeff * pj.normCoeff * K;
          if (Math.abs(weightK) < 1e-13) continue;

          const Px = (pi.exponent * bi.center[0] + pj.exponent * bj.center[0]) / p;
          const Py = (pi.exponent * bi.center[1] + pj.exponent * bj.center[1]) / p;
          const Pz = (pi.exponent * bi.center[2] + pj.exponent * bj.center[2]) / p;
          const oneOver2p = 0.5 / p;

          const terms: HermiteTerm[] = [];
          if (isPureSS) {
            terms.push({ t: 0, u: 0, v: 0, coeff: 1 });
          } else {
            const Ex = buildEArray(bi.angular[0], bj.angular[0], Px - bi.center[0], Px - bj.center[0], oneOver2p);
            const Ey = buildEArray(bi.angular[1], bj.angular[1], Py - bi.center[1], Py - bj.center[1], oneOver2p);
            const Ez = buildEArray(bi.angular[2], bj.angular[2], Pz - bi.center[2], Pz - bj.center[2], oneOver2p);
            for (let t = 0; t <= tMax; t++) {
              if (Math.abs(Ex[t]) < 1e-14) continue;
              for (let u = 0; u <= uMax; u++) {
                const exy = Ex[t] * Ey[u];
                if (Math.abs(exy) < 1e-14) continue;
                for (let v = 0; v <= vMax; v++) {
                  const coeff = exy * Ez[v];
                  if (Math.abs(coeff) >= 1e-14) {
                    terms.push({ t, u, v, coeff });
                  }
                }
              }
            }
          }

          prims.push({
            p,
            Px,
            Py,
            Pz,
            weightK,
            maxAbsWeight: Math.abs(weightK),
            terms,
          });
        }
      }

      if (prims.length === 0) continue;

      const pair: ContractedPair = {
        i,
        j,
        tMax,
        uMax,
        vMax,
        isPureSS,
        prims,
        schwarz: 0,
      };
      const diag = evalPairQuartet(pair, pair);
      pair.schwarz = diag > 0 ? Math.sqrt(diag) : 0;
      if (pair.schwarz >= 1e-8) {
        pairs.push(pair);
      }
    }
  }

  let cap = Math.max(4096, pairs.length * 16);
  let iArr = new Uint16Array(cap);
  let jArr = new Uint16Array(cap);
  let kArr = new Uint16Array(cap);
  let lArr = new Uint16Array(cap);
  let valArr = new Float64Array(cap);
  let count = 0;

  const pushEri = (i: number, j: number, k: number, l: number, val: number) => {
    if (count === cap) {
      const newCap = cap * 2;
      const ni = new Uint16Array(newCap); ni.set(iArr); iArr = ni;
      const nj = new Uint16Array(newCap); nj.set(jArr); jArr = nj;
      const nk = new Uint16Array(newCap); nk.set(kArr); kArr = nk;
      const nl = new Uint16Array(newCap); nl.set(lArr); lArr = nl;
      const nv = new Float64Array(newCap); nv.set(valArr); valArr = nv;
      cap = newCap;
    }
    iArr[count] = i;
    jArr[count] = j;
    kArr[count] = k;
    lArr[count] = l;
    valArr[count] = val;
    count++;
  };

  for (let a = 0; a < pairs.length; a++) {
    const pAB = pairs[a];
    const sAB = pAB.schwarz;
    for (let b = 0; b <= a; b++) {
      const pCD = pairs[b];
      if (sAB * pCD.schwarz < thresh) continue;
      const val = a === b ? sAB * sAB : evalPairQuartet(pAB, pCD);
      if (Math.abs(val) < thresh) continue;
      pushEri(pAB.i, pAB.j, pCD.i, pCD.j, val);
    }
  }

  return {
    count,
    iArr: iArr.subarray(0, count),
    jArr: jArr.subarray(0, count),
    kArr: kArr.subarray(0, count),
    lArr: lArr.subarray(0, count),
    valArr: valArr.subarray(0, count),
  };
}
