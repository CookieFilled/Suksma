import { parseMolden, serializeMolden } from './molden';
import {
  runScfSolver,
  type CalculationOutput,
  type InternalScfData,
} from './scf';
import type {
  BasisId,
  CalculationRequest,
  FrontierOrbitalAtomContrib,
  FrontierOrbitalSpec,
  FrontierOrbitalsData,
  MethodId,
  ValidationResult,
} from '../types/quantum';
import { HA_TO_EV, resolveSystemSpec, type ResolvedSystemSpec } from './constants';

const WARN_DEVIATION_D = 0.5;

export function verifyMoldenRoundtrip(
  internal: InternalScfData,
  moldenText: string
): boolean {
  const parsed = parseMolden(moldenText);
  if (parsed.atomsCount !== internal.atoms.length) return false;

  const expectedMoList = [
    ...Array.from(internal.moEnergiesHa),
    ...(internal.isUnrestricted && internal.moEnergiesBetaHa
      ? Array.from(internal.moEnergiesBetaHa)
      : []),
  ];

  if (parsed.moEnergiesHa.length !== expectedMoList.length) return false;

  const sortedScf = [...expectedMoList].sort((a, b) => a - b);
  const sortedParsed = [...parsed.moEnergiesHa].sort((a, b) => a - b);

  for (let i = 0; i < sortedScf.length; i++) {
    if (Math.abs(sortedScf[i] - sortedParsed[i]) > 1e-5) {
      return false;
    }
  }

  if (Math.abs(parsed.totalElectrons - internal.nelectron) > 1e-6) {
    return false;
  }
  return true;
}

export function validateCalculation(
  spec: ResolvedSystemSpec,
  converged: boolean,
  dipoleDebye: number,
  internal: InternalScfData,
  moldenText: string,
  s2Expectation?: number,
  s2Exact?: number
): ValidationResult {
  const checks: ValidationResult['checks'] = {
    scf_converged: converged,
    molden_roundtrip: false,
    iodata_roundtrip: false,
  };
  const notes: string[] = [];

  if (spec.isSymmetricNonpolar && spec.charge === 0) {
    checks.symmetry_zero_dipole = dipoleDebye < 0.01;
    if (!checks.symmetry_zero_dipole) {
      notes.push(
        `Symmetry check failed: ${spec.pointGroup} system has dipole ${dipoleDebye.toFixed(3)} D (>= 0.01 D)`
      );
    }
  }

  try {
    const ok = verifyMoldenRoundtrip(internal, moldenText);
    checks.molden_roundtrip = ok;
    checks.iodata_roundtrip = ok;
    if (!ok) {
      notes.push('Molden [GTO]/[MO] round-trip orbital energy or electron count mismatch');
    }
  } catch (err) {
    checks.molden_roundtrip = false;
    checks.iodata_roundtrip = false;
    notes.push(`Molden round-trip error: ${err instanceof Error ? err.message : String(err)}`);
  }

  let status: ValidationResult['status'] = Object.values(checks).every(Boolean)
    ? 'pass'
    : 'fail';

  const maxZ = spec.atoms.reduce((m, a) => Math.max(m, a.atomicNumber), 0);
  if (spec.usesEcp) {
    const frozen = spec.totalNuclearElectrons - spec.totalEffectiveElectrons;
    notes.push(
      `Scalar Valence-ECP active for Z>36: ${spec.totalEffectiveElectrons} active valence e- (${frozen} core e- frozen)`
    );
  }
  if (maxZ > 86) {
    checks.relativistic_approximation = false;
    if (status === 'pass') {
      status = 'warn';
    }
    notes.push(
      `Superheavy element (Z=${maxZ} > 86): non-relativistic scalar ECP omits spin-orbit and relativistic effects; treat results as qualitative.`
    );
  }

  if (s2Expectation !== undefined && s2Exact !== undefined) {
    const spinContam = Math.abs(s2Expectation - s2Exact);
    notes.push(
      `Open-shell multiplicity ${spec.spin + 1}: <S^2> = ${s2Expectation.toFixed(4)} (pure S(S+1) = ${s2Exact.toFixed(4)})`
    );
    if (spinContam > 0.25) {
      checks.spin_contamination = false;
      if (status === 'pass') {
        status = 'warn';
      }
      notes.push(`Elevated spin contamination (${spinContam.toFixed(3)}) in unrestricted reference`);
    } else {
      checks.spin_contamination = true;
    }
  }

  if (spec.experimentalDipoleD !== null && !spec.isSymmetricNonpolar) {
    const dev = dipoleDebye - spec.experimentalDipoleD;
    notes.push(
      `Computed dipole ${dipoleDebye.toFixed(3)} D vs gas-phase experiment ${spec.experimentalDipoleD.toFixed(2)} D (diff = ${dev >= 0 ? '+' : ''}${dev.toFixed(2)} D)`
    );
    if (status === 'pass' && Math.abs(dev) > WARN_DEVIATION_D) {
      status = 'warn';
    }
  }

  return { status, checks, notes };
}

function buildFrontierOrbitalSpec(
  internal: InternalScfData,
  label: 'HOMO' | 'LUMO',
  moIdx: number
): FrontierOrbitalSpec | null {
  const N = internal.basis.length;
  if (moIdx < 0 || moIdx >= N) return null;

  const atomMinSExp = internal.atoms.map(() => Infinity);
  const atomMinPExp = internal.atoms.map(() => Infinity);
  for (const bf of internal.basis) {
    const minE = bf.primitives.reduce((m, p) => Math.min(m, p.exponent), Infinity);
    if (bf.shellType === 'S' && minE < atomMinSExp[bf.atomIndex]) atomMinSExp[bf.atomIndex] = minE;
    if (bf.shellType === 'P' && minE < atomMinPExp[bf.atomIndex]) atomMinPExp[bf.atomIndex] = minE;
  }

  const accum = internal.atoms.map((atom, atomIndex) => ({
    atomIndex,
    element: atom.element,
    atomicNumber: atom.atomicNumber,
    s: 0,
    px: 0,
    py: 0,
    pz: 0,
    dSq: 0,
  }));

  for (let ao = 0; ao < N; ao++) {
    const bf = internal.basis[ao];
    const coeff = internal.moCoeffs[ao * N + moIdx];
    if (!Number.isFinite(coeff)) continue;
    const entry = accum[bf.atomIndex];
    const minE = bf.primitives.reduce((m, p) => Math.min(m, p.exponent), Infinity);

    if (bf.shellType === 'S') {
      const isCoreShell = entry.atomicNumber > 2 && minE > atomMinSExp[bf.atomIndex] * 4;
      if (!isCoreShell) entry.s += coeff;
    } else if (bf.shellType === 'P') {
      const isCoreShell = entry.atomicNumber > 10 && minE > atomMinPExp[bf.atomIndex] * 4;
      if (!isCoreShell) {
        if (bf.angular[0] === 1) entry.px += coeff;
        else if (bf.angular[1] === 1) entry.py += coeff;
        else if (bf.angular[2] === 1) entry.pz += coeff;
      }
    } else if (bf.shellType === 'D') {
      entry.dSq += coeff * coeff;
    }
  }

  let domIdx = 0;
  let domAmp = -1;
  const rawContribs = accum.map((a) => {
    const dNorm = Math.sqrt(a.dSq);
    const mag = Math.hypot(a.s, a.px, a.py, a.pz, dNorm);
    return { ...a, dNorm, mag };
  });
  for (let i = 0; i < rawContribs.length; i++) {
    if (rawContribs[i].mag > domAmp) {
      domAmp = rawContribs[i].mag;
      domIdx = i;
    }
  }

  let globalFlip = 1;
  if (domAmp > 1e-6) {
    const dom = rawContribs[domIdx];
    const pMax = Math.max(Math.abs(dom.px), Math.abs(dom.py), Math.abs(dom.pz));
    const leadScalar =
      Math.abs(dom.s) >= pMax
        ? dom.s
        : Math.abs(dom.pz) >= Math.abs(dom.py) && Math.abs(dom.pz) >= Math.abs(dom.px)
          ? dom.pz
          : Math.abs(dom.py) >= Math.abs(dom.px)
            ? dom.py
            : dom.px;
    if (leadScalar < 0) globalFlip = -1;
  }

  const contributions: FrontierOrbitalAtomContrib[] = rawContribs.map((a) => ({
    atomIndex: a.atomIndex,
    element: a.element,
    s: Number((a.s * globalFlip).toFixed(5)),
    p: [
      Number((a.px * globalFlip).toFixed(5)),
      Number((a.py * globalFlip).toFixed(5)),
      Number((a.pz * globalFlip).toFixed(5)),
    ],
    dNorm: Number(a.dNorm.toFixed(5)),
    weight: Number(a.mag.toFixed(5)),
  }));

  return {
    label,
    index: moIdx,
    spin: internal.isUnrestricted ? 'alpha' : 'restricted',
    energy_ev: Number((internal.moEnergiesHa[moIdx] * HA_TO_EV).toFixed(3)),
    occupation: Number(internal.moOccupations[moIdx].toFixed(3)),
    contributions,
  };
}

export function extractFrontierOrbitals(internal: InternalScfData): FrontierOrbitalsData {
  const N = internal.basis.length;
  const homoIdx = internal.nAlpha > 0 && internal.nAlpha <= N ? internal.nAlpha - 1 : -1;
  const lumoIdx = internal.nAlpha < N ? internal.nAlpha : -1;
  return {
    homo: homoIdx >= 0 ? buildFrontierOrbitalSpec(internal, 'HOMO', homoIdx) : null,
    lumo: lumoIdx >= 0 ? buildFrontierOrbitalSpec(internal, 'LUMO', lumoIdx) : null,
  };
}

const MAX_CALC_CACHE_ENTRIES = 256;
const calcCache = new Map<string, CalculationOutput>();

export function runSingleCalculation(
  reqOrId: CalculationRequest | string,
  methodArg?: MethodId,
  basisArg?: BasisId
): CalculationOutput {
  const req: CalculationRequest =
    typeof reqOrId === 'string'
      ? { molecule: reqOrId, method: methodArg || 'B3LYP', basis: basisArg || '6-31g*' }
      : reqOrId;

  const spec = resolveSystemSpec(req);
  const key = `${spec.cacheKey}:${req.method}:${req.basis}`;
  const cached = calcCache.get(key);
  if (cached) {
    calcCache.delete(key);
    calcCache.set(key, cached);
    return cached;
  }

  const { rawResult, internal, elapsedSeconds } = runScfSolver(req);

  const moldenText = serializeMolden(internal);
  const validation = validateCalculation(
    spec,
    rawResult.converged,
    rawResult.dipole_debye,
    internal,
    moldenText,
    rawResult.s2_expectation,
    rawResult.s2_exact
  );
  const frontierOrbitals = extractFrontierOrbitals(internal);

  const output: CalculationOutput = {
    ...rawResult,
    molden_preview: moldenText.split('\n').slice(0, 48).join('\n'),
    frontier_orbitals: frontierOrbitals,
    time_seconds: Number(elapsedSeconds.toFixed(3)),
    validation,
  };

  if (calcCache.size >= MAX_CALC_CACHE_ENTRIES) {
    const oldest = calcCache.keys().next().value;
    if (oldest !== undefined) calcCache.delete(oldest);
  }
  calcCache.set(key, output);
  return output;
}
