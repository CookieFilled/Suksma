export interface DosPoint {
  energy: number;
  occupied: number;
  virtual: number;
  total: number;
}

export interface DosSpectrum {
  minE: number;
  maxE: number;
  maxDos: number;
  points: DosPoint[];
  omittedCoreCount: number;
}

/**
 * Computes a Gaussian-broadened electronic Density of States (DOS) spectrum
 * from discrete MO eigenvalues (eV) and occupations.
 */
export function computeDosSpectrum(
  energiesEv: number[],
  occupations: number[],
  options: {
    sigmaEv?: number;
    numPoints?: number;
    virtualWeight?: number;
    homoEv?: number;
    lumoEv?: number;
    rangeMode?: 'frontier' | 'full';
  } = {}
): DosSpectrum {
  const sigma = Math.max(0.2, options.sigmaEv ?? 0.8);
  const numPoints = Math.max(24, options.numPoints ?? 140);
  const virtualWeight = options.virtualWeight ?? 1;
  const rangeMode = options.rangeMode ?? 'frontier';

  if (!energiesEv.length) {
    return {
      minE: -15,
      maxE: 15,
      maxDos: 1,
      points: [],
      omittedCoreCount: 0,
    };
  }

  const rawMin = Math.min(...energiesEv);
  const rawMax = Math.max(...energiesEv);
  const pad = sigma * 3.5;

  let minE = rawMin - pad;
  let maxE = rawMax + pad;

  if (rangeMode === 'frontier') {
    const homo = options.homoEv ?? rawMin;
    const lumo = options.lumoEv ?? rawMax;
    const frontierMin = Math.min(homo - 26, lumo - 30);
    const frontierMax = Math.max(lumo + 20, homo + 24);
    minE = Math.max(minE, frontierMin);
    maxE = Math.min(maxE, frontierMax);
    if (maxE - minE < 8) {
      const center = (minE + maxE) * 0.5;
      minE = center - 10;
      maxE = center + 10;
    }
  }

  const omittedCoreCount = energiesEv.filter((e) => e < minE).length;
  const invNorm = 1 / (sigma * Math.sqrt(2 * Math.PI));
  const inv2SigmaSq = 1 / (2 * sigma * sigma);
  const step = (maxE - minE) / Math.max(1, numPoints - 1);

  const points: DosPoint[] = [];
  let maxDos = 0;

  for (let i = 0; i < numPoints; i++) {
    const e = minE + i * step;
    let occSum = 0;
    let virtSum = 0;

    for (let m = 0; m < energiesEv.length; m++) {
      const de = e - energiesEv[m];
      if (Math.abs(de) > sigma * 5) continue;
      const g = invNorm * Math.exp(-(de * de) * inv2SigmaSq);
      const occ = occupations[m] ?? 0;
      if (occ > 0) {
        occSum += occ * g;
      } else {
        virtSum += virtualWeight * g;
      }
    }

    const total = occSum + virtSum;
    if (total > maxDos) maxDos = total;
    points.push({ energy: e, occupied: occSum, virtual: virtSum, total });
  }

  return {
    minE,
    maxE,
    maxDos: Math.max(maxDos, 0.05),
    points,
    omittedCoreCount,
  };
}

/**
 * Computes a symmetric visual scale for diverging Mulliken partial charge bars
 * so numerically zero nonpolar systems never inflate floating-point noise.
 */
export function computeChargeScale(charges: Array<{ charge: number }>): number {
  const maxMag = charges.reduce((acc, item) => Math.max(acc, Math.abs(item.charge)), 0);
  return Math.max(0.15, maxMag) * 1.18;
}
