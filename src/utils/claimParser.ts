import type { SolverBasisId, SolverMethodId } from '../types/quantum';

export interface ParsedChemistryClaim {
  molecule: string;
  method: SolverMethodId;
  basis: SolverBasisId;
  claimedEnergyHa: number | null;
  claimedDipoleD: number | null;
  claimedGapEv: number | null;
}

export interface ClaimComparisonItem {
  label: string;
  unit: string;
  claimed: number;
  computed: number;
  delta: number;
  tolerance: number;
  verdict: 'verified' | 'close' | 'refuted';
}

const KNOWN_TARGETS = [
  'water',
  'methane',
  'ethylene',
  'formaldehyde',
  'benzene',
  'ammonia',
  'co2',
  'glycine',
  'aspirin',
  'caffeine',
  'ethanol',
  'acetone',
  'glucose',
];

const BASIS_PATTERNS: Array<{ re: RegExp; id: SolverBasisId }> = [
  { re: /def2-?tzvp/i, id: 'def2-tzvp' },
  { re: /def2-?svp/i, id: 'def2-svp' },
  { re: /cc-?pvdz/i, id: 'cc-pvdz' },
  { re: /6-31g\*?/i, id: '6-31g*' },
  { re: /3-21g/i, id: '3-21g' },
  { re: /sto-?3g/i, id: 'sto-3g' },
];

/**
 * Extracts molecule, theory level, and numeric quantum claims from plain-text AI responses.
 */
export function parseChemistryClaim(rawText: string): ParsedChemistryClaim {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  let molecule = 'water';
  for (const name of KNOWN_TARGETS) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(lower)) {
      molecule = name;
      break;
    }
  }

  let method: SolverMethodId = 'HF';
  if (/\bb3lyp\b/i.test(text)) method = 'B3LYP';
  else if (/\bpbe0\b/i.test(text)) method = 'PBE0';
  else if (/\bpbe\b/i.test(text)) method = 'PBE';
  else if (/\b(?:rhf|uhf|hf|hartree[- ]fock)\b/i.test(text)) method = 'HF';

  let basis: SolverBasisId = method === 'HF' ? 'sto-3g' : '6-31g*';
  for (const bp of BASIS_PATTERNS) {
    if (bp.re.test(text)) {
      basis = bp.id;
      break;
    }
  }

  const energyMatch = text.match(/(?:energy|e_tot|total)[^0-9\-+]{0,20}([-+]?\d+(?:\.\d+)?)\s*(?:ha|hartree)/i)
    ?? text.match(/([-+]?\d+\.\d+)\s*(?:ha|hartree)/i);
  const dipoleMatch = text.match(/(?:dipole|μ|mu)[^0-9\-+]{0,20}([-+]?\d+(?:\.\d+)?)\s*(?:d|debye)/i)
    ?? text.match(/([-+]?\d+(?:\.\d+)?)\s*debye\b/i);
  const gapMatch = text.match(/(?:gap|homo[- ]?lumo)[^0-9\-+]{0,20}([-+]?\d+(?:\.\d+)?)\s*ev\b/i);

  return {
    molecule,
    method,
    basis,
    claimedEnergyHa: energyMatch ? Number(energyMatch[1]) : null,
    claimedDipoleD: dipoleMatch ? Number(dipoleMatch[1]) : null,
    claimedGapEv: gapMatch ? Number(gapMatch[1]) : null,
  };
}

/**
 * Evaluates claimed values against deterministic solver results using explicit tolerances.
 */
export function evaluateClaimComparisons(
  claim: ParsedChemistryClaim,
  computed: { energy_hartree: number; dipole_debye: number; gap_ev: number }
): {
  overall: 'verified' | 'close' | 'refuted' | 'no-numeric-claim';
  items: ClaimComparisonItem[];
} {
  const items: ClaimComparisonItem[] = [];

  if (claim.claimedEnergyHa !== null && Number.isFinite(claim.claimedEnergyHa)) {
    const delta = claim.claimedEnergyHa - computed.energy_hartree;
    const absD = Math.abs(delta);
    items.push({
      label: 'Total Energy',
      unit: 'Ha',
      claimed: claim.claimedEnergyHa,
      computed: computed.energy_hartree,
      delta,
      tolerance: 0.01,
      verdict: absD <= 0.01 ? 'verified' : absD <= 0.15 ? 'close' : 'refuted',
    });
  }

  if (claim.claimedDipoleD !== null && Number.isFinite(claim.claimedDipoleD)) {
    const delta = claim.claimedDipoleD - computed.dipole_debye;
    const absD = Math.abs(delta);
    items.push({
      label: 'Dipole Moment',
      unit: 'D',
      claimed: claim.claimedDipoleD,
      computed: computed.dipole_debye,
      delta,
      tolerance: 0.1,
      verdict: absD <= 0.1 ? 'verified' : absD <= 0.35 ? 'close' : 'refuted',
    });
  }

  if (claim.claimedGapEv !== null && Number.isFinite(claim.claimedGapEv)) {
    const delta = claim.claimedGapEv - computed.gap_ev;
    const absD = Math.abs(delta);
    items.push({
      label: 'HOMO–LUMO Gap',
      unit: 'eV',
      claimed: claim.claimedGapEv,
      computed: computed.gap_ev,
      delta,
      tolerance: 0.25,
      verdict: absD <= 0.25 ? 'verified' : absD <= 1.0 ? 'close' : 'refuted',
    });
  }

  if (items.length === 0) {
    return { overall: 'no-numeric-claim', items };
  }
  if (items.some((i) => i.verdict === 'refuted')) return { overall: 'refuted', items };
  if (items.some((i) => i.verdict === 'close')) return { overall: 'close', items };
  return { overall: 'verified', items };
}
