import { parseMolden, serializeMolden } from './molden';
import {
  runScfSolver,
  type CalculationOutput,
  type InternalScfData,
} from './scf';
import type { BasisId, CalculationRequest, MethodId, ValidationResult } from '../types/quantum';
import { resolveSystemSpec, type ResolvedSystemSpec } from './constants';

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
    checks.iodata_roundtrip = verifyMoldenRoundtrip(internal, moldenText);
    if (!checks.iodata_roundtrip) {
      notes.push('Molden wavefunction round-trip orbital energy or electron count mismatch');
    }
  } catch (err) {
    checks.iodata_roundtrip = false;
    notes.push(`Molden round-trip error: ${err instanceof Error ? err.message : String(err)}`);
  }

  let status: ValidationResult['status'] = Object.values(checks).every(Boolean)
    ? 'pass'
    : 'fail';

  if (spec.usesEcp) {
    const frozen = spec.totalNuclearElectrons - spec.totalEffectiveElectrons;
    notes.push(
      `Scalar Valence-ECP active for Z>36: ${spec.totalEffectiveElectrons} active valence e- (${frozen} core e- frozen)`
    );
  }

  if (s2Expectation !== undefined && s2Exact !== undefined) {
    const spinContam = Math.abs(s2Expectation - s2Exact);
    notes.push(
      `Open-shell multiplicity ${spec.spin + 1}: <S^2> = ${s2Expectation.toFixed(4)} (pure S(S+1) = ${s2Exact.toFixed(4)})`
    );
    if (status === 'pass' && spinContam > 0.25) {
      status = 'warn';
      notes.push(`Elevated spin contamination (${spinContam.toFixed(3)}) in unrestricted reference`);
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

  const output: CalculationOutput = {
    ...rawResult,
    molden_preview: moldenText.split('\n').slice(0, 48).join('\n'),
    time_seconds: Number(elapsedSeconds.toFixed(3)),
    validation,
  };

  calcCache.set(key, output);
  return output;
}
