import type { BasisFunction } from './basis';
import type { AtomSpec } from './constants';
import { LEBEDEV_50 } from './lebedev50';

export interface GridPoint {
  x: number;
  y: number;
  z: number;
  weight: number;
}

interface CachedGridPoint {
  weight: number;
  active: Uint16Array;
  phi: Float64Array;
  dphix: Float64Array;
  dphiy: Float64Array;
  dphiz: Float64Array;
}

interface CachedGridAO {
  nBasis: number;
  points: CachedGridPoint[];
}

const GRID_AO_CACHE = new WeakMap<GridPoint[], CachedGridAO>();

function getOrBuildGridAOCache(basis: BasisFunction[], grid: GridPoint[]): CachedGridAO {
  const existing = GRID_AO_CACHE.get(grid);
  if (existing && existing.nBasis === basis.length) return existing;

  const N = basis.length;
  const tmpPhi = new Float64Array(N);
  const tmpDx = new Float64Array(N);
  const tmpDy = new Float64Array(N);
  const tmpDz = new Float64Array(N);
  const tmpIdx = new Uint16Array(N);
  const points: CachedGridPoint[] = [];

  for (let g = 0; g < grid.length; g++) {
    const pt = grid[g];
    let nActive = 0;

    for (let i = 0; i < N; i++) {
      const bi = basis[i];
      const dx = pt.x - bi.center[0];
      const dy = pt.y - bi.center[1];
      const dz = pt.z - bi.center[2];
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > 100) continue;

      let rad = 0;
      let drad = 0;
      const prims = bi.primitives;
      for (let p = 0; p < prims.length; p++) {
        const prim = prims[p];
        const arg = prim.exponent * r2;
        if (arg > 38) continue;
        const e = prim.normCoeff * Math.exp(-arg);
        rad += e;
        drad -= 2 * prim.exponent * e;
      }
      if (Math.abs(rad) < 1e-12 && Math.abs(drad) < 1e-12) continue;

      const [lx, ly, lz] = bi.angular;
      const px = lx === 0 ? 1 : lx === 1 ? dx : dx * dx;
      const py = ly === 0 ? 1 : ly === 1 ? dy : dy * dy;
      const pz = lz === 0 ? 1 : lz === 1 ? dz : dz * dz;
      const poly = px * py * pz;

      const dpx = (lx === 0 ? 0 : lx === 1 ? 1 : 2 * dx) * py * pz;
      const dpy = px * (ly === 0 ? 0 : ly === 1 ? 1 : 2 * dy) * pz;
      const dpz = px * py * (lz === 0 ? 0 : lz === 1 ? 1 : 2 * dz);

      tmpIdx[nActive] = i;
      tmpPhi[nActive] = poly * rad;
      tmpDx[nActive] = dpx * rad + poly * dx * drad;
      tmpDy[nActive] = dpy * rad + poly * dy * drad;
      tmpDz[nActive] = dpz * rad + poly * dz * drad;
      nActive++;
    }

    if (nActive > 0) {
      points.push({
        weight: pt.weight,
        active: tmpIdx.slice(0, nActive),
        phi: tmpPhi.slice(0, nActive),
        dphix: tmpDx.slice(0, nActive),
        dphiy: tmpDy.slice(0, nActive),
        dphiz: tmpDz.slice(0, nActive),
      });
    }
  }

  const built: CachedGridAO = { nBasis: N, points };
  GRID_AO_CACHE.set(grid, built);
  return built;
}

/**
 * Build a Becke fuzzy-Voronoi molecular quadrature grid (50-pt Lebedev order 11) for any element H..Og.
 */
export function buildMolecularGrid(atoms: AtomSpec[], nRadial = 30): GridPoint[] {
  const points: GridPoint[] = [];
  const nAtoms = atoms.length;

  // Precompute pairwise atom distances and Bragg-Slater heteronuclear adjustments
  const distMat: number[][] = Array.from({ length: nAtoms }, () => new Array(nAtoms).fill(0));
  const aijMat: number[][] = Array.from({ length: nAtoms }, () => new Array(nAtoms).fill(0));
  for (let i = 0; i < nAtoms; i++) {
    const ri = atoms[i].braggSlaterBohr || 1.2;
    for (let j = i + 1; j < nAtoms; j++) {
      const rj = atoms[j].braggSlaterBohr || 1.2;
      const dx = atoms[i].coordsBohr[0] - atoms[j].coordsBohr[0];
      const dy = atoms[i].coordsBohr[1] - atoms[j].coordsBohr[1];
      const dz = atoms[i].coordsBohr[2] - atoms[j].coordsBohr[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      distMat[i][j] = distMat[j][i] = d;
      const chi = ri / rj;
      const u = (chi - 1) / (chi + 1);
      const a = Math.max(-0.5, Math.min(0.5, u / (u * u - 1)));
      aijMat[i][j] = a;
      aijMat[j][i] = -a;
    }
  }

  const beckeStep = (mu: number) => {
    let p = mu;
    for (let k = 0; k < 3; k++) {
      p = 1.5 * p - 0.5 * p * p * p;
    }
    return 0.5 * (1 - p);
  };

  for (let iAtom = 0; iAtom < nAtoms; iAtom++) {
    const atom = atoms[iAtom];
    const Rm = atom.atomicNumber <= 2 ? 0.8 : Math.max(0.95, Math.min(2.0, atom.braggSlaterBohr * 0.85));

    // Gauss-Chebyshev 2nd kind radial mapping x_k in (-1, 1) -> r in (0, inf)
    for (let k = 1; k <= nRadial; k++) {
      const theta = (k * Math.PI) / (nRadial + 1);
      const x = Math.cos(theta);
      const sinTheta = Math.sin(theta);
      const r = (Rm * (1 + x)) / (1 - x);
      const drdx = (2 * Rm) / ((1 - x) * (1 - x));
      const wr = ((Math.PI / (nRadial + 1)) * sinTheta * drdx) * r * r;

      for (const [lx, ly, lz, lw] of LEBEDEV_50) {
        const px = atom.coordsBohr[0] + r * lx;
        const py = atom.coordsBohr[1] + r * ly;
        const pz = atom.coordsBohr[2] + r * lz;

        // Compute Becke partitioning weight
        const dists = new Float64Array(nAtoms);
        for (let a = 0; a < nAtoms; a++) {
          const dx = px - atoms[a].coordsBohr[0];
          const dy = py - atoms[a].coordsBohr[1];
          const dz = pz - atoms[a].coordsBohr[2];
          dists[a] = Math.sqrt(dx * dx + dy * dy + dz * dz);
        }

        const P = new Float64Array(nAtoms);
        let sumP = 0;
        for (let a = 0; a < nAtoms; a++) {
          let pa = 1;
          for (let b = 0; b < nAtoms; b++) {
            if (a === b) continue;
            const mu = (dists[a] - dists[b]) / distMat[a][b];
            const nu = mu + aijMat[a][b] * (1 - mu * mu);
            pa *= beckeStep(nu);
          }
          P[a] = pa;
          sumP += pa;
        }

        const wBecke = sumP > 1e-18 ? P[iAtom] / sumP : 0;
        const totalW = 4 * Math.PI * lw * wr * wBecke;
        if (totalW > 1e-14) {
          points.push({ x: px, y: py, z: pz, weight: totalW });
        }
      }
    }
  }
  return points;
}

const CX_SLATER = 0.75 * Math.pow(3 / Math.PI, 1 / 3);
const B88_BETA = 0.0042;
const LYP_A = 0.04918;
const LYP_B = 0.132;
const LYP_C = 0.2533;
const LYP_D = 0.349;
const CF_TF = 0.3 * Math.pow(3 * Math.PI * Math.PI, 2 / 3);

// VWN_RPA (VWN3) Paramagnetic (zeta = 0) constants — matches PySCF / Gaussian B3LYP exactly
const VWN_A = 0.0310907;
const VWN_X0 = -0.409286;
const VWN_B = 13.072;
const VWN_C = 42.7198;
const VWN_Q = Math.sqrt(4 * VWN_C - VWN_B * VWN_B);
const VWN_XX0 = VWN_X0 * VWN_X0 + VWN_B * VWN_X0 + VWN_C;

// VWN_RPA (VWN3) Ferromagnetic (zeta = 1) constants
const VWN_AF = 0.01554535;
const VWN_X0F = -0.743294;
const VWN_BF = 20.1231;
const VWN_CF = 101.578;
const VWN_QF = Math.sqrt(4 * VWN_CF - VWN_BF * VWN_BF);
const VWN_XX0F = VWN_X0F * VWN_X0F + VWN_BF * VWN_X0F + VWN_CF;

/**
 * B3LYP energy density f_xc(rho, gamma) where E_xc = \int f_xc(rho, gamma) dr
 * (closed shell: rho = total density, gamma = |grad rho|^2).
 */
function b3lypEnergyDensity(rho: number, gamma: number): number {
  if (rho < 1e-14) return 0;

  // 1. Slater exchange
  const rho13 = Math.cbrt(rho);
  const rho43 = rho * rho13;
  const exSlater = -CX_SLATER * rho43;

  // 2. Becke 88 gradient correction (applied to spin density rho_s = rho/2)
  const rhoS = 0.5 * rho;
  const rhoS43 = rhoS * Math.cbrt(rhoS);
  const gradS = 0.5 * Math.sqrt(Math.max(0, gamma));
  const x = gradS / Math.max(rhoS43, 1e-20);
  const x2 = x * x;
  const denom = 1 + 6 * B88_BETA * x * Math.asinh(x);
  const dexB88 = -2 * rhoS43 * ((B88_BETA * x2) / denom);

  // 3. VWN5 LDA correlation
  const rs = Math.cbrt(3 / (4 * Math.PI * rho));
  const xV = Math.sqrt(rs);
  const Xx = xV * xV + VWN_B * xV + VWN_C;
  const atanTerm = Math.atan(VWN_Q / (2 * xV + VWN_B));
  const epsVWN =
    VWN_A *
    (Math.log((xV * xV) / Xx) +
      ((2 * VWN_B) / VWN_Q) * atanTerm -
      ((VWN_B * VWN_X0) / VWN_XX0) *
        (Math.log(((xV - VWN_X0) * (xV - VWN_X0)) / Xx) +
          ((2 * (VWN_B + 2 * VWN_X0)) / VWN_Q) * atanTerm));
  const ecVWN = rho * epsVWN;

  // 4. LYP GGA correlation (Miehlich-Savin-Stoll-Preuss closed-shell form)
  const rm13 = 1 / rho13;
  const denomD = 1 + LYP_D * rm13;
  const omega = (Math.exp(-LYP_C * rm13) / denomD) * Math.pow(rho, -11 / 3);
  const delta = LYP_C * rm13 + (LYP_D * rm13) / denomD;
  const ecLYP =
    -LYP_A * (rho / denomD) -
    LYP_A * LYP_B * omega * rho * rho * (CF_TF * Math.pow(rho, 8 / 3) - (1 / 24 + (7 / 72) * delta) * gamma);

  // B3LYP weights: 0.20*Ex_HF + 0.80*Ex_Slater + 0.72*dEx_B88 + 0.19*Ec_VWN_RPA + 0.81*Ec_LYP
  return 0.80 * exSlater + 0.72 * dexB88 + 0.19 * ecVWN + 0.81 * ecLYP;
}

function evalB3lypPoint(rho: number, gamma: number): {
  fxc: number;
  vrho: number;
  vgamma: number;
} {
  if (rho < 1e-12) {
    return { fxc: 0, vrho: 0, vgamma: 0 };
  }
  const fxc = b3lypEnergyDensity(rho, gamma);
  const hRho = Math.max(1e-7 * rho, 1e-11);
  const vrho =
    (b3lypEnergyDensity(rho + hRho, gamma) - b3lypEnergyDensity(Math.max(1e-15, rho - hRho), gamma)) /
    (2 * hRho);

  const hGamma = Math.max(1e-7 * gamma, 1e-11);
  const gMinus = Math.max(0, gamma - hGamma);
  const vgamma =
    (b3lypEnergyDensity(rho, gamma + hGamma) - b3lypEnergyDensity(rho, gMinus)) /
    (gamma + hGamma - gMinus);

  return { fxc, vrho, vgamma };
}

/**
 * Evaluate B3LYP exchange-correlation energy and Kohn-Sham V_xc matrix on the grid.
 */
export function computeB3lypXC(
  basis: BasisFunction[],
  grid: GridPoint[],
  D: Float64Array
): { exc: number; Vxc: Float64Array } {
  const N = basis.length;
  const Vxc = new Float64Array(N * N);
  let exc = 0;

  const cache = getOrBuildGridAOCache(basis, grid);
  const pts = cache.points;

  for (let g = 0; g < pts.length; g++) {
    const pt = pts[g];
    const active = pt.active;
    const phi = pt.phi;
    const dphix = pt.dphix;
    const dphiy = pt.dphiy;
    const dphiz = pt.dphiz;
    const nActive = active.length;

    // 1. Contract with Density matrix D over active AOs only (cached arrays, tight loops)
    let rho = 0;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let ai = 0; ai < nActive; ai++) {
      const row = active[ai] * N;
      let s0 = 0;
      for (let aj = 0; aj < nActive; aj++) {
        s0 += D[row + active[aj]] * phi[aj];
      }
      rho += phi[ai] * s0;
      gx += 2 * dphix[ai] * s0;
      gy += 2 * dphiy[ai] * s0;
      gz += 2 * dphiz[ai] * s0;
    }

    if (rho < 1e-11) continue;
    const gamma = gx * gx + gy * gy + gz * gz;
    const { fxc, vrho, vgamma } = evalB3lypPoint(rho, gamma);

    const w = pt.weight;
    exc += w * fxc;

    const wRho = w * vrho;
    const wG2 = 2 * w * vgamma;
    const wGx = wG2 * gx;
    const wGy = wG2 * gy;
    const wGz = wG2 * gz;

    for (let ai = 0; ai < nActive; ai++) {
      const i = active[ai];
      const pi = phi[ai];
      const gradDotI = wGx * dphix[ai] + wGy * dphiy[ai] + wGz * dphiz[ai];
      const row = i * N;
      for (let aj = ai; aj < nActive; aj++) {
        const j = active[aj];
        const pj = phi[aj];
        const gradDotJ = wGx * dphix[aj] + wGy * dphiy[aj] + wGz * dphiz[aj];
        const contrib = wRho * pi * pj + pi * gradDotJ + pj * gradDotI;
        Vxc[row + j] += contrib;
        if (i !== j) Vxc[j * N + i] += contrib;
      }
    }
  }

  return { exc, Vxc };
}

/**
 * Spin-polarized B3LYP energy density f_xc(rhoA, rhoB, gammaAA, gammaBB, gammaAB)
 * for unrestricted open-shell Kohn-Sham DFT (UB3LYP).
 */
function spinB3lypEnergyDensity(
  rhoA: number,
  rhoB: number,
  gammaAA: number,
  gammaBB: number,
  gammaAB: number
): number {
  const rho = rhoA + rhoB;
  if (rho < 1e-14) return 0;

  // 1. Spin-resolved Slater exchange + Becke 88 gradient correction
  const spinEx = (rhoS: number, gSS: number) => {
    if (rhoS < 1e-15) return { slater: 0, b88: 0 };
    const r43 = rhoS * Math.cbrt(rhoS);
    const slater = -CX_SLATER * Math.cbrt(2) * r43;
    const x = Math.sqrt(Math.max(0, gSS)) / Math.max(r43, 1e-20);
    const b88 = -r43 * ((B88_BETA * x * x) / (1 + 6 * B88_BETA * x * Math.asinh(x)));
    return { slater, b88 };
  };
  const exA = spinEx(rhoA, gammaAA);
  const exB = spinEx(rhoB, gammaBB);
  const exSlater = exA.slater + exB.slater;
  const dexB88 = exA.b88 + exB.b88;

  // 2. VWN_RPA (VWN3) spin-interpolated LDA correlation (exact match to libxc lda_c_vwn_rpa)
  const rs = Math.cbrt(3 / (4 * Math.PI * rho));
  const xV = Math.sqrt(rs);
  const epsP =
    VWN_A *
    (Math.log((xV * xV) / (xV * xV + VWN_B * xV + VWN_C)) +
      ((2 * VWN_B) / VWN_Q) * Math.atan(VWN_Q / (2 * xV + VWN_B)) -
      ((VWN_B * VWN_X0) / VWN_XX0) *
        (Math.log(((xV - VWN_X0) * (xV - VWN_X0)) / (xV * xV + VWN_B * xV + VWN_C)) +
          ((2 * (VWN_B + 2 * VWN_X0)) / VWN_Q) * Math.atan(VWN_Q / (2 * xV + VWN_B))));
  const epsF =
    VWN_AF *
    (Math.log((xV * xV) / (xV * xV + VWN_BF * xV + VWN_CF)) +
      ((2 * VWN_BF) / VWN_QF) * Math.atan(VWN_QF / (2 * xV + VWN_BF)) -
      ((VWN_BF * VWN_X0F) / VWN_XX0F) *
        (Math.log(((xV - VWN_X0F) * (xV - VWN_X0F)) / (xV * xV + VWN_BF * xV + VWN_CF)) +
          ((2 * (VWN_BF + 2 * VWN_X0F)) / VWN_QF) * Math.atan(VWN_QF / (2 * xV + VWN_BF))));

  const zeta = Math.max(-1, Math.min(1, (rhoA - rhoB) / rho));
  const fZeta =
    (Math.pow(1 + zeta, 4 / 3) + Math.pow(1 - zeta, 4 / 3) - 2) / (2 * (Math.cbrt(2) - 1));
  const epsVWN = epsP + fZeta * (epsF - epsP);
  const ecVWN = rho * epsVWN;

  // 3. Spin-polarized LYP correlation (exact Miehlich-Savin-Stoll-Preuss / libxc gga_c_lyp form)
  const rho13 = Math.cbrt(rho);
  const rm13 = 1 / rho13;
  const denomD = 1 + LYP_D * rm13;
  const omega = (Math.exp(-LYP_C * rm13) / denomD) * Math.pow(rho, -11 / 3);
  const delta = LYP_C * rm13 + (LYP_D * rm13) / denomD;
  const spinProd = rhoA * rhoB;
  const kinTerm =
    Math.pow(2, 11 / 3) * CF_TF * (Math.pow(rhoA, 8 / 3) + Math.pow(rhoB, 8 / 3));
  const cAA = (1 / 9) * spinProd * (1 - 3 * delta - (delta - 11) * (rhoA / rho)) - rhoB * rhoB;
  const cBB = (1 / 9) * spinProd * (1 - 3 * delta - (delta - 11) * (rhoB / rho)) - rhoA * rhoA;
  const cAB = (1 / 9) * spinProd * (47 - 7 * delta) - (4 / 3) * rho * rho;
  const ecLYP =
    -LYP_A * ((4 * spinProd) / (rho * denomD)) -
    LYP_A * LYP_B * omega * (spinProd * kinTerm + cAA * gammaAA + cBB * gammaBB + cAB * gammaAB);

  return 0.80 * exSlater + 0.72 * dexB88 + 0.19 * ecVWN + 0.81 * ecLYP;
}

export function computeSpinB3lypXC(
  basis: BasisFunction[],
  grid: GridPoint[],
  Da: Float64Array,
  Db: Float64Array
): { exc: number; VxcA: Float64Array; VxcB: Float64Array } {
  const N = basis.length;
  const VxcA = new Float64Array(N * N);
  const VxcB = new Float64Array(N * N);
  let exc = 0;

  const cache = getOrBuildGridAOCache(basis, grid);
  const pts = cache.points;

  for (let g = 0; g < pts.length; g++) {
    const pt = pts[g];
    const active = pt.active;
    const phi = pt.phi;
    const dphix = pt.dphix;
    const dphiy = pt.dphiy;
    const dphiz = pt.dphiz;
    const nActive = active.length;

    let rhoA = 0, gAx = 0, gAy = 0, gAz = 0;
    let rhoB = 0, gBx = 0, gBy = 0, gBz = 0;
    for (let ai = 0; ai < nActive; ai++) {
      const row = active[ai] * N;
      let sA = 0, sB = 0;
      for (let aj = 0; aj < nActive; aj++) {
        const j = active[aj];
        const pj = phi[aj];
        sA += Da[row + j] * pj;
        sB += Db[row + j] * pj;
      }
      rhoA += phi[ai] * sA;
      gAx += 2 * dphix[ai] * sA;
      gAy += 2 * dphiy[ai] * sA;
      gAz += 2 * dphiz[ai] * sA;

      rhoB += phi[ai] * sB;
      gBx += 2 * dphix[ai] * sB;
      gBy += 2 * dphiy[ai] * sB;
      gBz += 2 * dphiz[ai] * sB;
    }

    if (rhoA + rhoB < 1e-11) continue;
    const gAA = gAx * gAx + gAy * gAy + gAz * gAz;
    const gBB = gBx * gBx + gBy * gBy + gBz * gBz;
    const gAB = gAx * gBx + gAy * gBy + gAz * gBz;

    const fxc = spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB, gAB);
    const w = pt.weight;
    exc += w * fxc;

    const hA = Math.max(1e-7 * rhoA, 1e-11);
    const vRhoA =
      (spinB3lypEnergyDensity(rhoA + hA, rhoB, gAA, gBB, gAB) -
        spinB3lypEnergyDensity(Math.max(0, rhoA - hA), rhoB, gAA, gBB, gAB)) /
      (rhoA + hA - Math.max(0, rhoA - hA));
    const hB = Math.max(1e-7 * rhoB, 1e-11);
    const vRhoB =
      (spinB3lypEnergyDensity(rhoA, rhoB + hB, gAA, gBB, gAB) -
        spinB3lypEnergyDensity(rhoA, Math.max(0, rhoB - hB), gAA, gBB, gAB)) /
      (rhoB + hB - Math.max(0, rhoB - hB));

    const hgA = Math.max(1e-7 * gAA, 1e-11);
    const vgAA =
      (spinB3lypEnergyDensity(rhoA, rhoB, gAA + hgA, gBB, gAB) -
        spinB3lypEnergyDensity(rhoA, rhoB, Math.max(0, gAA - hgA), gBB, gAB)) /
      (gAA + hgA - Math.max(0, gAA - hgA));
    const hgB = Math.max(1e-7 * gBB, 1e-11);
    const vgBB =
      (spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB + hgB, gAB) -
        spinB3lypEnergyDensity(rhoA, rhoB, gAA, Math.max(0, gBB - hgB), gAB)) /
      (gBB + hgB - Math.max(0, gBB - hgB));
    const hgAB = Math.max(1e-7 * Math.abs(gAB), 1e-11);
    const vgAB =
      (spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB, gAB + hgAB) -
        spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB, gAB - hgAB)) /
      (2 * hgAB);

    const wA = w * vRhoA;
    const wB = w * vRhoB;
    const gxA = w * (2 * vgAA * gAx + vgAB * gBx);
    const gyA = w * (2 * vgAA * gAy + vgAB * gBy);
    const gzA = w * (2 * vgAA * gAz + vgAB * gBz);
    const gxB = w * (2 * vgBB * gBx + vgAB * gAx);
    const gyB = w * (2 * vgBB * gBy + vgAB * gAy);
    const gzB = w * (2 * vgBB * gBz + vgAB * gAz);

    for (let ai = 0; ai < nActive; ai++) {
      const i = active[ai];
      const pi = phi[ai];
      const gdotAI = gxA * dphix[ai] + gyA * dphiy[ai] + gzA * dphiz[ai];
      const gdotBI = gxB * dphix[ai] + gyB * dphiy[ai] + gzB * dphiz[ai];
      const row = i * N;
      for (let aj = ai; aj < nActive; aj++) {
        const j = active[aj];
        const pj = phi[aj];
        const gdotAJ = gxA * dphix[aj] + gyA * dphiy[aj] + gzA * dphiz[aj];
        const gdotBJ = gxB * dphix[aj] + gyB * dphiy[aj] + gzB * dphiz[aj];
        const cA = wA * pi * pj + pi * gdotAJ + pj * gdotAI;
        const cB = wB * pi * pj + pi * gdotBJ + pj * gdotBI;
        VxcA[row + j] += cA;
        VxcB[row + j] += cB;
        if (i !== j) {
          VxcA[j * N + i] += cA;
          VxcB[j * N + i] += cB;
        }
      }
    }
  }

  return { exc, VxcA, VxcB };
}

