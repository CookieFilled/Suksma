// Read-only actions shared with peer agentic websites through the cross-origin action bridge.
// Any calling site can query capabilities, PubChem 3D coordinates, and deterministic SCF/DFT properties.

import {
  BASES,
  METHODS,
  executeCalculationWithAutoPubchem,
  resolvePubchemByName,
  summarizeCalculation,
} from '../site-actions.js';

const EVERY_SITE = ['*'];

async function fetchCapabilities() {
  const resp = await fetch('/api/capabilities');
  if (!resp.ok) {
    throw new Error(`Capabilities request failed (${resp.status})`);
  }
  return await resp.json();
}

export function registerActions(actions) {
  actions.register({
    name: 'get_quantum_capabilities',
    description:
      'Read-only discovery of सूक्ष्म · Sūkṣma deterministic quantum chemistry capabilities, supported molecules, methods, validation contract, and output schema.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: EVERY_SITE,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: fetchCapabilities,
  });

  actions.register({
    name: 'get_supported_molecules',
    description:
      'Read the curated preset molecules and 118-element periodic table range (Z=1..118) supported by सूक्ष्म · Sūkṣma.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: EVERY_SITE,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const data = await fetchCapabilities();
      return {
        supported_elements_count: data.supported_elements_count,
        element_range: data.element_range,
        supported_molecules: data.supported_molecules,
      };
    },
  });

  actions.register({
    name: 'get_supported_methods',
    description:
      'Read the supported quantum chemistry methods (HF, B3LYP, PBE, PBE0), basis sets (sto-3g through cc-pvdz / def2-tzvp), and validation checks.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: EVERY_SITE,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const data = await fetchCapabilities();
      return {
        supported_methods: data.supported_methods,
        validation_checks: data.validation_checks,
      };
    },
  });

  actions.register({
    name: 'resolve_molecule_geometry',
    description:
      'Cross-origin read-only lookup of verified 3D Cartesian XYZ coordinates, molecular formula, formal charge, and PubChem CID for any named compound (e.g. glycine, aspirin, ethanol) up to 25 atoms.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: EVERY_SITE,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          description: 'Compound name or PubChem CID (e.g. "glycine", "aspirin", "caffeine").',
        },
      },
    },
    execute: async (args) => {
      const query = String(args?.name || '').trim();
      if (!query) {
        return { ok: false, status: 422, reason: 'Provide a non-empty molecule name or CID.' };
      }
      return await resolvePubchemByName(query);
    },
  });

  actions.register({
    name: 'verify_molecule_properties',
    description:
      'Cross-origin read-only deterministic quantum chemistry oracle. Computes verified SCF/DFT total energy (Hartree), HOMO/LUMO gap (eV), dipole moment (Debye), Mulliken charges, and validation checks for any preset molecule, periodic element (H..Og), PubChem compound name (<=25 atoms), or custom XYZ geometry without altering page state.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: EVERY_SITE,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        molecule: {
          type: 'string',
          description:
            'Preset molecule id (water, benzene, co2, ...), element symbol (H..Og), or named PubChem compound (e.g. glycine, aspirin, ethanol).',
        },
        element: {
          type: 'string',
          description: 'Optional periodic element symbol (H through Og, Z=1..118).',
        },
        xyz: {
          type: 'string',
          description: 'Optional raw Cartesian XYZ lines ("Symbol x y z" in Angstroms, max 25 atoms).',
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
          description: 'Optional spin 2S (multiplicity = 2S + 1).',
        },
        method: {
          type: 'string',
          enum: METHODS,
          description: 'Electronic structure method (default B3LYP).',
        },
        basis: {
          type: 'string',
          enum: BASES,
          description: 'Gaussian basis set (default 6-31g*; use def2-svp/def2-tzvp for Z=37..86).',
        },
      },
    },
    execute: async (args) => {
      const hasTarget =
        (typeof args?.molecule === 'string' && args.molecule.trim().length > 0) ||
        (typeof args?.element === 'string' && args.element.trim().length > 0) ||
        (typeof args?.xyz === 'string' && args.xyz.trim().length > 0);
      if (!hasTarget) {
        return {
          ok: false,
          status: 422,
          reason: 'Provide at least one of molecule, element, or xyz.',
        };
      }
      const outcome = await executeCalculationWithAutoPubchem({
        ...args,
        method: args?.method || 'B3LYP',
        basis: args?.basis || '6-31g*',
      });
      if (!outcome.ok) {
        return outcome.error;
      }
      return {
        ...summarizeCalculation(outcome.result, outcome.pubchemMeta),
        dipole_vector_debye: outcome.result.dipole_vector_debye,
        mulliken_charges: outcome.result.mulliken_charges,
      };
    },
  });
}
