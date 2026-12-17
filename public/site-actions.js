// Registers deterministic quantum chemistry site actions with the nsDeploy browser runtime.
// Every action wraps real backend API routes (/api/*) and updates the React workbench cleanly.

const BENCHMARK_MOLECULES = ['water', 'methane', 'ethylene', 'formaldehyde', 'benzene'];
const METHODS = ['HF', 'B3LYP'];
const BASES = ['sto-3g', '6-31g*'];

async function postJson(url, payload) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      reason: data.detail || data.error || `HTTP ${resp.status}`,
    };
  }
  return data;
}

export function registerActions(actions) {
  actions.register({
    name: 'get_supported_molecules',
    description:
      'Read curated reference molecules, periodic table support (all 118 elements H..Og), custom XYZ rules, and fail-closed limits. Changes nothing.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const resp = await fetch('/api/capabilities');
      if (!resp.ok) {
        throw new Error(`Failed to fetch capabilities (HTTP ${resp.status})`);
      }
      const data = await resp.json();
      return {
        supported_elements_count: data.supported_elements_count,
        element_range: data.element_range,
        basis_models: data.basis_models,
        custom_geometry: data.custom_geometry,
        supported_molecules: data.supported_molecules,
        note: 'All 118 periodic table elements (Z=1..118), curated molecules, diatomics/hydrides, and custom XYZ (<=20 atoms) are supported. Unparametrized complex drugs without XYZ and MP2/CCSD(T) are rejected fail-closed.',
      };
    },
  });

  actions.register({
    name: 'get_supported_methods',
    description:
      'Read supported electronic structure methods (HF RHF/UHF and B3LYP RKS/UKS), basis sets (sto-3g, 6-31g*), and validation checks. Changes nothing.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const resp = await fetch('/api/capabilities');
      if (!resp.ok) {
        throw new Error(`Failed to fetch capabilities (HTTP ${resp.status})`);
      }
      const data = await resp.json();
      return {
        supported_methods: data.supported_methods,
        spin_treatments: data.spin_treatments,
        validation_checks: data.validation_checks,
      };
    },
  });

  actions.register({
    name: 'get_workbench_state',
    description:
      'Read the current selected system, method, basis, latest calculation result, and benchmark summary currently shown in सूक्ष्म · Sūkṣma. Changes nothing.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      if (typeof window !== 'undefined' && window.__qchemWorkbench?.getState) {
        return window.__qchemWorkbench.getState();
      }
      return {
        selected: { molecule: 'water', method: 'HF', basis: 'sto-3g', charge: 0 },
        latestCalculation: null,
        benchmarkCount: 0,
      };
    },
  });

  actions.register({
    name: 'run_calculation',
    description:
      'Run a single deterministic ab-initio SCF/DFT calculation on the backend for any periodic table element (H..Og, Z=1..118), curated molecule (water, methane, ethylene, formaldehyde, benzene, ammonia, co2), diatomic/hydride (e.g. N2, HCl), or custom XYZ geometry with optional charge and spin (2S), and display the result in the workbench.',
    effect: 'write',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['molecule', 'method', 'basis'],
      properties: {
        molecule: {
          type: 'string',
          description:
            'Preset molecule id (water, methane, ethylene, formaldehyde, benzene, ammonia, co2), periodic element symbol or name (e.g. H, Fe, Au, Og, Iron), diatomic/hydride (e.g. N2, HCl), or custom name when xyz is supplied.',
        },
        xyz: {
          type: 'string',
          description: 'Optional Cartesian XYZ lines ("Symbol x y z" in Angstroms, up to 20 atoms).',
        },
        charge: {
          type: 'integer',
          minimum: -6,
          maximum: 6,
          description: 'Optional net integer charge (-6 to +6, default 0).',
        },
        spin: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          description: 'Optional spin 2S (number of unpaired electrons; multiplicity = 2S + 1).',
        },
        method: {
          type: 'string',
          enum: METHODS,
          description: 'Electronic structure method (HF or B3LYP).',
        },
        basis: {
          type: 'string',
          enum: BASES,
          description: 'Gaussian basis set (sto-3g or 6-31g*).',
        },
      },
    },
    execute: async (args) => {
      const result = await postJson('/api/calculate', args);
      if (result.ok === false) {
        return result;
      }
      if (typeof window !== 'undefined' && window.__qchemWorkbench?.setCalculationResult) {
        window.__qchemWorkbench.setCalculationResult(result);
      }
      return {
        molecule: result.molecule,
        name: result.name,
        formula: result.formula,
        point_group: result.point_group,
        method: result.method,
        spin_treatment: result.spin_treatment,
        basis: result.basis,
        basis_model: result.basis_model,
        charge: result.charge,
        spin: result.spin,
        multiplicity: result.multiplicity,
        n_basis: result.n_basis,
        n_electrons: result.n_electrons,
        converged: result.converged,
        iterations: result.iterations,
        energy_hartree: result.energy_hartree,
        homo_ev: result.homo_ev,
        lumo_ev: result.lumo_ev,
        gap_ev: result.gap_ev,
        s2_expectation: result.s2_expectation,
        dipole_debye: result.dipole_debye,
        time_seconds: result.time_seconds,
        validation: result.validation,
      };
    },
  });

  actions.register({
    name: 'benchmark_molecules',
    description:
      'Run a multi-molecule, multi-method deterministic benchmark suite (up to 7 molecules/elements across HF and B3LYP) on the backend, update the comparison table and charts, and return CSV/JSON export links. Asks the visitor to confirm before starting.',
    effect: 'irreversible',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['molecules', 'methods'],
      properties: {
        molecules: {
          type: 'array',
          minItems: 1,
          maxItems: 7,
          items: {
            type: 'string',
          },
          description: `List of supported molecule IDs (e.g. ${BENCHMARK_MOLECULES.join(', ')}) or element symbols.`,
        },
        methods: {
          type: 'array',
          minItems: 1,
          maxItems: 4,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['type', 'basis'],
            properties: {
              type: { type: 'string', enum: METHODS },
              basis: { type: 'string', enum: BASES },
            },
          },
          description: 'Method and basis set pairs.',
        },
      },
    },
    execute: async (args) => {
      const bench = await postJson('/api/benchmark', args);
      if (bench.ok === false) {
        return bench;
      }
      if (typeof window !== 'undefined' && window.__qchemWorkbench?.setBenchmarkResult) {
        window.__qchemWorkbench.setBenchmarkResult(bench);
      }
      return {
        summary: bench.summary,
        csv_url: bench.csv_url,
        json_url: bench.json_url,
        results: bench.results.map((r) => ({
          molecule: r.molecule,
          formula: r.formula,
          method: r.method,
          basis: r.basis,
          energy_hartree: r.energy_hartree,
          homo_ev: r.homo_ev,
          lumo_ev: r.lumo_ev,
          gap_ev: r.gap_ev,
          dipole_debye: r.dipole_debye,
          time_seconds: r.time_seconds,
          validation_status: r.validation.status,
          notes: r.validation.notes,
        })),
      };
    },
  });

  actions.register({
    name: 'get_quantum_capabilities',
    description:
      'Peer-callable read-only discovery action returning full सूक्ष्म · Sūkṣma capabilities across all 118 elements, methods, output JSON schema, and validation rules. Changes nothing.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const resp = await fetch('/api/capabilities');
      if (!resp.ok) {
        throw new Error(`Failed to fetch capabilities (HTTP ${resp.status})`);
      }
      return await resp.json();
    },
  });
}
