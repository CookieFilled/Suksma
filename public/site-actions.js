// Registers deterministic quantum chemistry site actions with the nsDeploy browser runtime.
// Every action wraps real backend API routes (/api/*) and updates the React workbench cleanly.

export const BENCHMARK_MOLECULES = ['water', 'methane', 'ethylene', 'formaldehyde', 'benzene'];
export const METHODS = ['HF', 'B3LYP', 'PBE', 'PBE0'];
export const BASES = ['sto-3g', '3-21g', '6-31g*', 'def2-svp', 'def2-tzvp', 'cc-pvdz'];

const ROUTING_PREFIX_RE =
  /^\s*(?:\[(?:user\s+request|from\s+user)\s*[·•\-—]\s*relayed\s+by\s+ka[nṇ]a\]|\[via\s+ka[nṇ]a\]|via\s+ka[nṇ]a\s*:)\s*/i;

export function stripRoutingPrefix(value) {
  let out = String(value ?? '').trim();
  while (ROUTING_PREFIX_RE.test(out)) {
    out = out.replace(ROUTING_PREFIX_RE, '').trim();
  }
  return out;
}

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
      error: data.error || '',
      reason: data.detail || data.error || `HTTP ${resp.status}`,
    };
  }
  return data;
}

export async function resolvePubchemByName(query) {
  const cleanQuery = stripRoutingPrefix(query);
  const resp = await fetch(`/api/resolve-molecule?name=${encodeURIComponent(cleanQuery)}`);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      reason: data.detail || data.error || `HTTP ${resp.status}`,
    };
  }
  return {
    ok: true,
    query: data.query,
    name: data.name,
    cid: data.cid,
    formula: data.formula,
    atom_count: data.atom_count,
    charge: data.charge,
    xyz: data.xyz,
    source: data.source,
  };
}

export function summarizeCalculation(result, pubchemMeta = null) {
  return {
    molecule: result.molecule,
    name: result.name,
    formula: result.formula,
    point_group: result.point_group,
    engine: result.engine,
    engine_mode: result.engine_mode,
    ...(pubchemMeta || {}),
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
}

async function requestCalculate(payload) {
  if (typeof window !== 'undefined' && window.__qchemWorkbench?.hasByoCompute?.()) {
    return window.__qchemWorkbench.runByoCalculation(payload);
  }
  const params = new URLSearchParams();
  if (payload?.molecule) params.set('molecule', String(payload.molecule));
  if (payload?.element) params.set('element', String(payload.element));
  if (payload?.name) params.set('name', String(payload.name));
  if (payload?.xyz) params.set('xyz', String(payload.xyz));
  if (payload?.charge !== undefined && payload?.charge !== null && payload?.charge !== '') {
    params.set('charge', String(payload.charge));
  }
  if (payload?.spin !== undefined && payload?.spin !== null && payload?.spin !== '') {
    params.set('spin', String(payload.spin));
  }
  if (payload?.method) params.set('method', String(payload.method));
  if (payload?.basis) params.set('basis', String(payload.basis));
  const qs = params.toString();
  if (qs.length <= 3500) {
    const resp = await fetch(`/api/calculate?${qs}`, { method: 'GET' });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        error: data.error || '',
        reason: data.detail || data.error || `HTTP ${resp.status}`,
      };
    }
    return data;
  }
  return postJson('/api/calculate', payload);
}

export async function executeCalculationWithAutoPubchem(args) {
  const rawArgs = args || {};
  let calcArgs = {
    ...rawArgs,
    ...(typeof rawArgs.molecule === 'string' ? { molecule: stripRoutingPrefix(rawArgs.molecule) } : {}),
    ...(typeof rawArgs.element === 'string' ? { element: stripRoutingPrefix(rawArgs.element) } : {}),
    ...(typeof rawArgs.name === 'string' ? { name: stripRoutingPrefix(rawArgs.name) } : {}),
  };
  let pubchemMeta = null;
  let result = await requestCalculate(calcArgs);
  if (
    result.ok === false &&
    result.error === 'Unsupported or invalid chemical system' &&
    !calcArgs.xyz &&
    calcArgs.molecule
  ) {
    const resolved = await resolvePubchemByName(calcArgs.molecule);
    if (!resolved.ok) {
      return { ok: false, error: resolved };
    }
    pubchemMeta = {
      pubchem_cid: resolved.cid,
      pubchem_formula: resolved.formula,
      pubchem_source: resolved.source,
    };
    calcArgs = {
      ...calcArgs,
      xyz: resolved.xyz,
      charge:
        calcArgs.charge !== undefined && calcArgs.charge !== null
          ? calcArgs.charge
          : resolved.charge,
    };
    result = await requestCalculate(calcArgs);
  }
  if (result.ok === false) {
    return { ok: false, error: result };
  }
  return { ok: true, result, pubchemMeta };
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
        note: 'All 118 periodic table elements (Z=1..118), curated molecules, PubChem 3D compounds via resolve_molecule_geometry (up to 25 atoms, e.g. glycine, aspirin, ethanol), diatomics/hydrides, and custom XYZ (<=25 atoms) are supported. Post-HF methods like MP2/CCSD(T) and geometry optimization are rejected fail-closed.',
      };
    },
  });

  actions.register({
    name: 'get_supported_methods',
    description:
      'Read supported electronic structure methods (HF, B3LYP, PBE, PBE0), basis sets (sto-3g, 3-21g, 6-31g*, def2-svp, def2-tzvp, cc-pvdz), and validation checks. Changes nothing.',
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
        solver_engine: data.solver_engine,
        supported_methods: data.supported_methods,
        basis_models: data.basis_models,
        validation_checks: data.validation_checks,
      };
    },
  });

  actions.register({
    name: 'resolve_molecule_geometry',
    description:
      'Look up verified 3D Cartesian XYZ coordinates, molecular formula, formal charge, and PubChem CID for any named compound (e.g. glycine, aspirin, ethanol, acetone, alanine, caffeine) up to 25 atoms via PubChem PUG REST 3D. Read-only lookup.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          description: 'Compound name or PubChem CID (e.g. "glycine", "aspirin", "ethanol", "2244").',
        },
      },
    },
    execute: async (args) => {
      const query = String(args?.name || '').trim();
      return await resolvePubchemByName(query);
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
      'Run a deterministic ab-initio SCF/DFT calculation on PySCF or the built-in solver for any element (H..Og, Z=1..118), curated preset, PubChem 3D compound name (e.g. glycine, aspirin, ethanol — auto-resolved without passing xyz), or custom Cartesian XYZ geometry, and update the workbench.',
    effect: 'write',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['molecule', 'method', 'basis'],
      properties: {
        molecule: {
          type: 'string',
          description:
            'Preset molecule id (water, methane, ethylene, formaldehyde, benzene, ammonia, co2), periodic element symbol/name (H, Fe, Au, Og), diatomic/hydride (N2, HCl), or named PubChem compound (e.g. glycine, aspirin, ethanol, acetone — auto-resolved if xyz is omitted).',
        },
        element: {
          type: 'string',
          description: 'Optional periodic element symbol (H through Og, Z=1..118).',
        },
        name: {
          type: 'string',
          description: 'Optional display label for custom XYZ or named geometry.',
        },
        xyz: {
          type: 'string',
          description: 'Optional Cartesian XYZ lines ("Symbol x y z" in Angstroms, up to 25 atoms).',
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
          description: 'Electronic structure method (HF, B3LYP, PBE, or PBE0; HF/B3LYP also work in builtin-ts fallback).',
        },
        basis: {
          type: 'string',
          enum: BASES,
          description: 'Gaussian basis set (sto-3g, 3-21g, 6-31g*, def2-svp, def2-tzvp, cc-pvdz; use def2-svp/def2-tzvp for Z=37..86 like Ag/Au on PySCF ECPs).',
        },
      },
    },
    execute: async (args) => {
      const outcome = await executeCalculationWithAutoPubchem(args);
      if (!outcome.ok) {
        return outcome.error;
      }
      if (typeof window !== 'undefined' && window.__qchemWorkbench?.setCalculationResult) {
        window.__qchemWorkbench.setCalculationResult(outcome.result);
      }
      return summarizeCalculation(outcome.result, outcome.pubchemMeta);
    },
  });

  actions.register({
    name: 'benchmark_molecules',
    description:
      'Run a multi-molecule, multi-method deterministic benchmark suite (up to 7 preset IDs, periodic elements H..Og, or PubChem 3D compounds up to 25 atoms like caffeine, glycine, or aspirin across HF, B3LYP, PBE, PBE0) on the backend, update the comparison table and charts, and return CSV/JSON export links. Asks the visitor to confirm before starting.',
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
          description: `List of preset IDs (e.g. ${BENCHMARK_MOLECULES.join(', ')}), periodic element symbols (H..Og), or named PubChem 3D compounds up to 25 atoms (e.g. caffeine, glycine, ethanol).`,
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
      const cleanArgs = {
        ...(args || {}),
        ...(Array.isArray(args?.molecules)
          ? { molecules: args.molecules.map((m) => (typeof m === 'string' ? stripRoutingPrefix(m) : m)) }
          : {}),
      };
      const bench =
        typeof window !== 'undefined' && window.__qchemWorkbench?.hasByoCompute?.()
          ? await window.__qchemWorkbench.runByoBenchmark(cleanArgs)
          : await postJson('/api/benchmark', cleanArgs);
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
    name: 'prepare_report_pdf',
    description:
      'Surface a one-click Download Report PDF button right in the chat for the latest active calculation (Matplotlib figures + real 2D HOMO/LUMO contours when PySCF is active, or vector PDF backup offline). Changes no backend state.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const state =
        typeof window !== 'undefined' && window.__qchemWorkbench?.getState
          ? window.__qchemWorkbench.getState()
          : null;
      const calc = state?.latestCalculation;
      if (!calc) {
        return {
          ok: false,
          reason: 'No calculation is currently loaded. Run a calculation first, then ask for the Report PDF.',
        };
      }
      if (typeof window !== 'undefined' && window.__qchemWorkbench?.offerReportPdf) {
        window.__qchemWorkbench.offerReportPdf({
          molecule: calc.name || calc.molecule,
          formula: calc.formula,
          method: calc.method,
          basis: calc.basis,
          engineMode: calc.engine_mode,
        });
      }
      return {
        ok: true,
        download_ready: true,
        molecule: calc.molecule,
        name: calc.name || calc.molecule,
        formula: calc.formula,
        method: calc.method,
        basis: calc.basis,
        engine_mode: calc.engine_mode,
        includes_2d_contours: calc.engine_mode === 'pyscf',
        message: 'A Download PDF button is now displayed right below the chat so the visitor can save the Report PDF in one click.',
      };
    },
  });

  actions.register({
    name: 'control_workbench_view',
    description:
      'Update live UI controls in the सूक्ष्म · Sūkṣma browser interface: switch between landing and /workbench routes, workspace tabs, bottom inspector tabs (orbitals, scf, dos, charges, wavefunction), molecule render mode (ball-stick, space-fill, homo, lumo), viewer engine (3d WebGL or svg vector diagram), or open/close the 118-element Periodic Table modal.',
    effect: 'write',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        route: {
          type: 'string',
          enum: ['landing', 'workbench'],
          description: 'Switch between the landing story page and the full /workbench IDE.',
        },
        workspace_tab: {
          type: 'string',
          enum: ['workbench', 'benchmarks', 'pipeline', 'protocol'],
          description: 'Switch the active workbench tab.',
        },
        inspector_tab: {
          type: 'string',
          enum: ['orbitals', 'scf', 'dos', 'charges', 'wavefunction'],
          description: 'Open and switch the bottom analysis inspector tab.',
        },
        render_mode: {
          type: 'string',
          enum: ['ball-stick', 'space-fill', 'homo', 'lumo'],
          description: 'Change the molecular visualization style (e.g. HOMO or LUMO orbital lobes).',
        },
        view_engine: {
          type: 'string',
          enum: ['3d', 'svg'],
          description: 'Switch between interactive WebGL 3D viewing and crisp vector SVG diagram mode (recommended before PDF export).',
        },
        periodic_table: {
          type: 'boolean',
          description: 'Open (true) or close (false) the 118-element Periodic Table modal.',
        },
      },
    },
    execute: async (args) => {
      if (typeof window === 'undefined' || !window.__qchemWorkbench?.setUiView) {
        return {
          ok: false,
          reason: 'Live workbench UI controls are not available in this context.',
        };
      }
      return window.__qchemWorkbench.setUiView(args || {});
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
