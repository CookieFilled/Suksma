/**
 * Pure, stateless MCP Streamable HTTP (JSON-RPC 2.0) protocol handler.
 * Exposes read-only deterministic quantum chemistry tools over POST /api/mcp (and /mcp)
 * with zero extra runtime dependencies.
 */

export const MCP_PROTOCOL_VERSION = '2025-06-18';
export const SUPPORTED_MCP_VERSIONS = new Set(['2025-06-18', '2025-03-26', '2024-11-05']);

export const MCP_METHODS = ['HF', 'B3LYP', 'PBE', 'PBE0'] as const;
export const MCP_BASES = ['sto-3g', '3-21g', '6-31g*', 'def2-svp', 'def2-tzvp', 'cc-pvdz'] as const;

export interface McpToolDefinition {
  name: string;
  description: string;
  annotations?: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
}

export interface McpToolDependencies {
  getCapabilities: () => Promise<Record<string, unknown>>;
  listSupportedElements: (args: {
    period?: number;
    category?: string;
    ecpOnly?: boolean;
  }) => Record<string, unknown>;
  resolveMoleculeGeometry: (
    name: string
  ) => Promise<{ ok: boolean; status?: number; [key: string]: unknown }>;
  verifyMoleculeProperties: (
    args: Record<string, unknown>
  ) => Promise<{ ok: boolean; status?: number; data?: unknown; error?: Record<string, unknown> }>;
  compareMolecules: (args: {
    molecules: string[];
    methods: Array<{ type: string; basis: string }>;
  }) => Promise<{ ok: boolean; status?: number; data?: unknown; error?: Record<string, unknown> }>;
  verifyReceipt: (receipt: unknown) => {
    valid: boolean;
    signed: boolean;
    reason: string;
    key_id?: string;
    receipt_id?: string;
  };
}

export interface McpDispatchResult {
  httpStatus: number;
  body: Record<string, unknown> | null;
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'get_quantum_capabilities',
    description:
      'Read-only discovery of सूक्ष्म · Sūkṣma deterministic quantum chemistry capabilities, active solver engine (PySCF vs builtin-ts), supported molecules, methods, basis sets, and validation contract.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        supported_methods: { type: 'array' },
        supported_bases: { type: 'array' },
        max_atoms: { type: 'integer' },
      },
    },
  },
  {
    name: 'list_supported_elements',
    description:
      'Read-only periodic table catalog across all 118 elements (Z=1..118). Returns atomic number, symbol, name, category, neutral ground-state spin (2S), and ECP basis guidance (def2-svp / def2-tzvp for Z=37..86). Supports optional filters by period, category, or ecp_only.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        period: {
          type: 'integer',
          minimum: 1,
          maximum: 7,
          description: 'Optional IUPAC period filter (1..7).',
        },
        category: {
          type: 'string',
          description:
            'Optional category filter (e.g. "transition-metal", "noble-gas", "halogen", "lanthanide", "actinide").',
        },
        ecp_only: {
          type: 'boolean',
          description: 'When true, returns only heavy elements (Z>36) using scalar/Stuttgart-Dresden valence ECPs.',
        },
      },
    },
  },
  {
    name: 'resolve_molecule_geometry',
    description:
      'Read-only lookup of verified 3D Cartesian XYZ coordinates (Angstroms), molecular formula, formal charge, and PubChem CID for any named compound (e.g. glycine, aspirin, caffeine) up to 25 atoms.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          description: 'Compound name or PubChem CID (e.g. "glycine", "caffeine", "aspirin").',
        },
      },
    },
  },
  {
    name: 'verify_molecule_properties',
    description:
      'Deterministic read-only quantum chemistry oracle. Computes verified SCF/DFT total energy (Hartree), HOMO/LUMO gap (eV), dipole moment (Debye), Mulliken charges, and validation checks for any preset molecule, periodic element (H..Og), PubChem compound name (<=25 atoms, auto-resolved), or custom XYZ geometry.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        molecule: {
          type: 'string',
          description:
            'Preset molecule id (water, methane, ethylene, formaldehyde, benzene, ammonia, co2), periodic element symbol/name (H..Og), or named PubChem 3D compound (e.g. glycine, caffeine).',
        },
        element: {
          type: 'string',
          description: 'Optional periodic element symbol (H through Og, Z=1..118).',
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
          description: 'Optional spin 2S (unpaired electrons; multiplicity = 2S + 1).',
        },
        method: {
          type: 'string',
          enum: [...MCP_METHODS],
          description: 'Electronic structure method (default B3LYP; PySCF supports HF, B3LYP, PBE, PBE0).',
        },
        basis: {
          type: 'string',
          enum: [...MCP_BASES],
          description: 'Gaussian basis set (default 6-31g*; use def2-svp/def2-tzvp for Z=37..86 ECPs on PySCF).',
        },
      },
    },
  },
  {
    name: 'compare_molecules',
    description:
      'Strictly capped read-only comparison matrix (max 3 molecules × 2 method/basis pairs = 6 runs total) computing deterministic energies (Ha), HOMO/LUMO gaps (eV), dipoles (D), and validation statuses side by side.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['molecules', 'methods'],
      properties: {
        molecules: {
          type: 'array',
          minItems: 1,
          maxItems: 3,
          items: { type: 'string' },
          description: '1 to 3 preset molecule IDs, element symbols (H..Og), or PubChem 3D names (<=25 atoms).',
        },
        methods: {
          type: 'array',
          minItems: 1,
          maxItems: 2,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['type', 'basis'],
            properties: {
              type: { type: 'string', enum: [...MCP_METHODS] },
              basis: { type: 'string', enum: [...MCP_BASES] },
            },
          },
          description: '1 to 2 method/basis pairs (capped at 6 total calculations).',
        },
      },
    },
  },
  {
    name: 'verify_receipt',
    description:
      'Read-only cryptographic verification of a Sūkṣma calculation receipt (.suksma-receipt.json) using the active Ed25519 oracle public key published at /.well-known/suksma-oracle-key.json.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    outputSchema: {
      type: 'object',
      properties: {
        valid: { type: 'boolean' },
        signed: { type: 'boolean' },
        reason: { type: 'string' },
      },
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['receipt'],
      properties: {
        receipt: {
          type: 'object',
          description: 'The calculation receipt object returned by verify_molecule_properties or downloaded from the workbench.',
        },
      },
    },
  },
];

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string
): McpDispatchResult {
  return {
    httpStatus: 200,
    body: {
      jsonrpc: '2.0',
      id,
      error: { code, message },
    },
  };
}

function toolTextResult(
  id: string | number | null,
  payload: unknown,
  isError = false
): McpDispatchResult {
  return {
    httpStatus: 200,
    body: {
      jsonrpc: '2.0',
      id,
      result: {
        content: [
          {
            type: 'text',
            text: JSON.stringify(payload, null, 2),
          },
        ],
        structuredContent:
          payload && typeof payload === 'object' && !Array.isArray(payload)
            ? payload
            : { value: payload },
        isError,
      },
    },
  };
}

function isValidId(id: unknown): id is string | number | null {
  return id === null || typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export async function handleMcpJsonRpc(
  rawBody: unknown,
  deps: McpToolDependencies
): Promise<McpDispatchResult> {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return jsonRpcError(null, -32600, 'Invalid Request: expected a JSON-RPC 2.0 object.');
  }

  const msg = rawBody as Record<string, unknown>;
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return jsonRpcError(isValidId(msg.id) ? msg.id : null, -32600, 'Invalid Request.');
  }

  const isNotification = !Object.prototype.hasOwnProperty.call(msg, 'id');
  const id = isNotification ? null : isValidId(msg.id) ? msg.id : null;
  if (!isNotification && !isValidId(msg.id)) {
    return jsonRpcError(null, -32600, 'Invalid Request: invalid id.');
  }

  // Reject notifications carrying an id per JSON-RPC 2.0 / MCP rules.
  if (msg.method.startsWith('notifications/')) {
    if (!isNotification) {
      return jsonRpcError(id, -32600, 'Invalid Request: notifications must not include an id.');
    }
    return { httpStatus: 202, body: null };
  }
  if (isNotification) {
    return { httpStatus: 202, body: null };
  }

  if (
    Object.prototype.hasOwnProperty.call(msg, 'params') &&
    msg.params !== undefined &&
    !isPlainObject(msg.params)
  ) {
    return jsonRpcError(id, -32602, 'Invalid params: expected an object.');
  }
  const params = isPlainObject(msg.params) ? msg.params : {};

  switch (msg.method) {
    case 'initialize': {
      const requested =
        typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      const protocolVersion = SUPPORTED_MCP_VERSIONS.has(requested)
        ? requested
        : MCP_PROTOCOL_VERSION;
      return {
        httpStatus: 200,
        body: {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: 'suksma-quantum-chem',
              version: '0.3.0',
            },
            instructions:
              'Read-only deterministic quantum chemistry MCP server for सूक्ष्म · Sūkṣma. Supports HF, B3LYP, PBE, and PBE0 across all 118 elements (H..Og), curated molecules, PubChem 3D lookups (<=25 atoms), and custom XYZ geometries.',
          },
        },
      };
    }

    case 'ping':
      return {
        httpStatus: 200,
        body: { jsonrpc: '2.0', id, result: {} },
      };

    case 'tools/list':
      return {
        httpStatus: 200,
        body: {
          jsonrpc: '2.0',
          id,
          result: { tools: MCP_TOOLS },
        },
      };

    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name.trim() : '';
      if (
        Object.prototype.hasOwnProperty.call(params, 'arguments') &&
        params.arguments !== undefined &&
        !isPlainObject(params.arguments)
      ) {
        return jsonRpcError(id, -32602, 'Invalid params: "arguments" must be an object.');
      }
      const args = isPlainObject(params.arguments) ? params.arguments : {};

      if (!name) {
        return jsonRpcError(id, -32602, 'Invalid params: tool "name" is required.');
      }

      if (name === 'get_quantum_capabilities') {
        try {
          const caps = await deps.getCapabilities();
          return toolTextResult(id, caps, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: 'Capabilities lookup failed', detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }

      if (name === 'list_supported_elements') {
        const periodRaw = args.period;
        const period =
          typeof periodRaw === 'number' && Number.isInteger(periodRaw) && periodRaw >= 1 && periodRaw <= 7
            ? periodRaw
            : undefined;
        if (periodRaw !== undefined && period === undefined) {
          return jsonRpcError(id, -32602, 'Invalid params: "period" must be an integer between 1 and 7.');
        }
        const category = typeof args.category === 'string' && args.category.trim() ? args.category.trim() : undefined;
        const ecpOnly = typeof args.ecp_only === 'boolean' ? args.ecp_only : undefined;
        try {
          const listing = deps.listSupportedElements({ period, category, ecpOnly });
          return toolTextResult(id, listing, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: 'Element catalog lookup failed', detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }

      if (name === 'resolve_molecule_geometry') {
        const query = typeof args.name === 'string' ? args.name.trim() : '';
        if (!query) {
          return jsonRpcError(id, -32602, 'Invalid params: "name" must be a non-empty string.');
        }
        try {
          const resolved = await deps.resolveMoleculeGeometry(query);
          return toolTextResult(id, resolved, !resolved.ok);
        } catch (err) {
          return toolTextResult(
            id,
            { error: 'PubChem lookup failed', detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }

      if (name === 'verify_molecule_properties') {
        const molecule = typeof args.molecule === 'string' ? args.molecule.trim() : '';
        const element = typeof args.element === 'string' ? args.element.trim() : '';
        const xyz = typeof args.xyz === 'string' ? args.xyz.trim() : '';
        if (!molecule && !element && !xyz) {
          return jsonRpcError(
            id,
            -32602,
            'Invalid params: provide at least one of "molecule", "element", or "xyz".'
          );
        }
        try {
          const outcome = await deps.verifyMoleculeProperties({
            ...args,
            method: typeof args.method === 'string' && args.method.trim() ? args.method : 'B3LYP',
            basis: typeof args.basis === 'string' && args.basis.trim() ? args.basis : '6-31g*',
          });
          if (!outcome.ok) {
            return toolTextResult(id, outcome.error ?? { error: 'Calculation failed' }, true);
          }
          return toolTextResult(id, outcome.data, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: 'Calculation failed', detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }

      if (name === 'compare_molecules') {
        const mols = Array.isArray(args.molecules)
          ? args.molecules.filter((m): m is string => typeof m === 'string' && Boolean(m.trim())).map((m) => m.trim())
          : [];
        const rawMethods = Array.isArray(args.methods) ? args.methods : [];
        const methods: Array<{ type: string; basis: string }> = [];
        for (const item of rawMethods) {
          if (isPlainObject(item) && typeof item.type === 'string' && typeof item.basis === 'string') {
            methods.push({ type: item.type.trim().toUpperCase(), basis: item.basis.trim().toLowerCase() });
          }
        }
        if (mols.length < 1 || mols.length > 3) {
          return jsonRpcError(id, -32602, 'Invalid params: "molecules" must contain 1 to 3 entries.');
        }
        if (methods.length < 1 || methods.length > 2) {
          return jsonRpcError(id, -32602, 'Invalid params: "methods" must contain 1 to 2 entries.');
        }
        for (const m of methods) {
          if (!(MCP_METHODS as readonly string[]).includes(m.type) || !(MCP_BASES as readonly string[]).includes(m.basis)) {
            return jsonRpcError(id, -32602, `Invalid params: unsupported method/basis pair "${m.type}/${m.basis}".`);
          }
        }
        try {
          const outcome = await deps.compareMolecules({ molecules: mols, methods });
          if (!outcome.ok) {
            return toolTextResult(id, outcome.error ?? { error: 'Comparison failed' }, true);
          }
          return toolTextResult(id, outcome.data, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: 'Comparison failed', detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }

      if (name === 'verify_receipt') {
        if (!isPlainObject(args.receipt)) {
          return jsonRpcError(id, -32602, 'Invalid params: "receipt" must be a JSON object.');
        }
        return toolTextResult(id, deps.verifyReceipt(args.receipt), false);
      }

      return jsonRpcError(id, -32602, `Unknown tool: "${name}".`);
    }

    default:
      return jsonRpcError(id, -32601, `Method not found: "${msg.method}".`);
  }
}
