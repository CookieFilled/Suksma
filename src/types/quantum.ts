export type PresetMoleculeId =
  | 'water'
  | 'methane'
  | 'ethylene'
  | 'formaldehyde'
  | 'benzene'
  | 'ammonia'
  | 'co2';

export type MoleculeId = string;
export type MethodId = 'HF' | 'B3LYP';
export type BasisId = 'sto-3g' | '6-31g*';
export type SolverMethodId = MethodId | 'PBE' | 'PBE0';
export type SolverBasisId = BasisId | '3-21g' | 'def2-svp' | 'def2-tzvp' | 'cc-pvdz';

export interface ScfIteration {
  iteration: number;
  energy_hartree: number;
  delta_e: number;
  rms_density: number;
}

export interface ValidationResult {
  status: 'pass' | 'warn' | 'fail';
  checks: {
    scf_converged: boolean;
    symmetry_zero_dipole?: boolean;
    iodata_roundtrip: boolean;
  };
  notes: string[];
}

export interface AtomCoordinate {
  element: string;
  atomicNumber: number;
  effectiveCharge: number;
  coordsAng: [number, number, number];
}

export interface CalculationRequest {
  molecule?: string;
  name?: string;
  element?: string;
  xyz?: string;
  charge?: number;
  spin?: number;
  method: SolverMethodId;
  basis: SolverBasisId;
}

export interface CalculationOutput {
  molecule: string;
  name?: string;
  formula: string;
  point_group: string;
  method: SolverMethodId;
  spin_treatment?: 'RHF' | 'UHF' | 'RKS' | 'UKS';
  basis: SolverBasisId;
  basis_model?: string;
  engine?: string;
  engine_version?: string;
  engine_mode?: 'pyscf' | 'builtin-ts';
  charge: number;
  spin: number;
  multiplicity: number;
  n_basis: number;
  n_electrons: number;
  n_alpha: number;
  n_beta: number;
  converged: boolean;
  iterations: number;
  energy_hartree: number;
  nuclear_repulsion_hartree: number;
  homo_ev: number;
  lumo_ev: number;
  gap_ev: number;
  s2_expectation?: number;
  s2_exact?: number;
  dipole_debye: number;
  dipole_vector_debye: [number, number, number];
  mo_energies_ev: number[];
  mo_occupations: number[];
  mo_energies_beta_ev?: number[];
  mo_occupations_beta?: number[];
  atoms: AtomCoordinate[];
  mulliken_charges: Array<{ atomIndex: number; element: string; charge: number }>;
  scf_history: ScfIteration[];
  molden_preview: string;
  time_seconds: number;
  validation: ValidationResult;
}

export interface BenchmarkResponse {
  results: CalculationOutput[];
  csv_url: string;
  json_url: string;
  summary: {
    total_calculations: number;
    passed: number;
    warned: number;
    failed: number;
    total_time_seconds: number;
  };
}
