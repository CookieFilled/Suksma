// Read-only actions shared with peer agentic websites through the cross-origin action bridge.
// Any calling site can query supported molecules, methods, and deterministic capability schema.

const EVERY_SITE = ['*'];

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
    execute: async () => {
      const resp = await fetch('/api/capabilities');
      if (!resp.ok) {
        throw new Error(`Capabilities request failed (${resp.status})`);
      }
      return await resp.json();
    },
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
      const resp = await fetch('/api/capabilities');
      if (!resp.ok) {
        throw new Error(`Capabilities request failed (${resp.status})`);
      }
      const data = await resp.json();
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
      const resp = await fetch('/api/capabilities');
      if (!resp.ok) {
        throw new Error(`Capabilities request failed (${resp.status})`);
      }
      const data = await resp.json();
      return {
        supported_methods: data.supported_methods,
        validation_checks: data.validation_checks,
      };
    },
  });
}
