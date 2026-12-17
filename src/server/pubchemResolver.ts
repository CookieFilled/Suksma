import { ELEMENTS } from '../quantum/elements';

export const PUBCHEM_MAX_ATOMS = 25;
const PUBCHEM_TIMEOUT_MS = 10_000;
const SAFE_QUERY_RE = /^[a-zA-Z0-9\s\-.,()[\]+:]+$/;
const Z_TO_ELEMENT = new Map<number, string>(ELEMENTS.map((el) => [el.z, el.symbol]));

export interface ResolvedMoleculeGeometry {
  ok: true;
  query: string;
  name: string;
  cid: number | null;
  formula: string;
  atom_count: number;
  charge: number;
  xyz: string;
  source: string;
}

export interface FailedMoleculeResolution {
  ok: false;
  status: number;
  error: string;
  detail: string;
  cid?: number | null;
  formula?: string;
  atom_count?: number;
}

export type PubchemResolutionResult = ResolvedMoleculeGeometry | FailedMoleculeResolution;

interface PubchemPropEntry {
  urn?: { label?: string; name?: string };
  value?: { sval?: string };
}

interface PubchemCompoundRecord {
  id?: { id?: { cid?: number } };
  charge?: number;
  atoms?: {
    element?: number[];
    charge?: Array<{ aid?: number; value?: number }>;
  };
  coords?: Array<{
    conformers?: Array<{
      x?: number[];
      y?: number[];
      z?: number[];
    }>;
  }>;
  props?: PubchemPropEntry[];
}

function readProp(props: PubchemPropEntry[] | undefined, label: string, preferredName?: string): string {
  if (!Array.isArray(props)) return '';
  if (preferredName) {
    const exact = props.find((p) => p.urn?.label === label && p.urn?.name === preferredName && p.value?.sval);
    if (exact?.value?.sval) return exact.value.sval;
  }
  const anyMatch = props.find((p) => p.urn?.label === label && p.value?.sval);
  return anyMatch?.value?.sval || '';
}

function buildHillFormula(atomicNums: number[]): string {
  const counts = new Map<string, number>();
  for (const z of atomicNums) {
    const sym = Z_TO_ELEMENT.get(z);
    if (!sym) continue;
    counts.set(sym, (counts.get(sym) ?? 0) + 1);
  }
  const ordered: string[] = [];
  if (counts.has('C')) ordered.push('C');
  if (counts.has('C') && counts.has('H')) ordered.push('H');
  for (const sym of Array.from(counts.keys()).sort()) {
    if (sym === 'C' || (counts.has('C') && sym === 'H')) continue;
    ordered.push(sym);
  }
  return ordered.map((sym) => `${sym}${counts.get(sym)! > 1 ? counts.get(sym) : ''}`).join('');
}

function computeFormalCharge(compound: PubchemCompoundRecord): number {
  if (typeof compound.charge === 'number' && Number.isInteger(compound.charge)) {
    return compound.charge;
  }
  const atomCharges = compound.atoms?.charge;
  if (!Array.isArray(atomCharges)) return 0;
  let total = 0;
  for (const item of atomCharges) {
    if (typeof item?.value === 'number' && Number.isFinite(item.value)) {
      total += item.value;
    }
  }
  return Math.trunc(total);
}

/**
 * Fetches verified 3D Cartesian coordinates (in Angstroms) from PubChem PUG REST
 * for a named chemical compound or integer PubChem CID, enforcing the 25-atom cap.
 */
export async function resolveMoleculeFromPubchem(
  rawQuery: string,
  fetchImpl: typeof fetch = fetch,
  maxAtoms: number = PUBCHEM_MAX_ATOMS
): Promise<PubchemResolutionResult> {
  const query = String(rawQuery || '').trim();
  if (!query || query.length > 120 || !SAFE_QUERY_RE.test(query)) {
    return {
      ok: false,
      status: 422,
      error: 'Invalid molecule query',
      detail: 'Provide a compound name or PubChem CID (letters, numbers, spaces, -, (), [], +, :).',
    };
  }

  const cidMatch = query.match(/^(?:cid[:\s]*)?(\d{1,12})$/i);
  const endpoint = cidMatch
    ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cidMatch[1]}/record/JSON?record_type=3d`
    : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/record/JSON?record_type=3d`;

  let resp: Response;
  try {
    resp = await fetchImpl(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(PUBCHEM_TIMEOUT_MS),
    });
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: 'PubChem 3D service unreachable',
      detail: err instanceof Error ? err.message : 'Unable to reach PubChem PUG REST API.',
    };
  }

  if (resp.status === 404) {
    return {
      ok: false,
      status: 422,
      error: '3D structure unavailable in PubChem',
      detail: `No 3D conformer was found in PubChem for "${query}". Paste Cartesian XYZ lines directly for custom/inorganic systems.`,
    };
  }

  if (!resp.ok) {
    return {
      ok: false,
      status: 502,
      error: 'PubChem lookup failed',
      detail: `PubChem returned HTTP ${resp.status} while looking up "${query}".`,
    };
  }

  let body: { PC_Compounds?: PubchemCompoundRecord[] };
  try {
    body = (await resp.json()) as { PC_Compounds?: PubchemCompoundRecord[] };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Invalid PubChem response',
      detail: 'PubChem returned malformed JSON.',
    };
  }

  const compound = body.PC_Compounds?.[0];
  if (!compound) {
    return {
      ok: false,
      status: 422,
      error: 'Empty PubChem record',
      detail: `PubChem returned no compound record for "${query}".`,
    };
  }

  const cid = typeof compound.id?.id?.cid === 'number' ? compound.id.id.cid : null;
  const elements = compound.atoms?.element ?? [];
  const formula = readProp(compound.props, 'Molecular Formula') || buildHillFormula(elements) || query;
  const iupacName = readProp(compound.props, 'IUPAC Name', 'Preferred') || query;
  const conformer = compound.coords?.[0]?.conformers?.[0];
  const xs = conformer?.x ?? [];
  const ys = conformer?.y ?? [];
  const zs = conformer?.z ?? [];

  if (
    elements.length === 0 ||
    xs.length !== elements.length ||
    ys.length !== elements.length ||
    zs.length !== elements.length
  ) {
    return {
      ok: false,
      status: 422,
      error: 'Incomplete 3D coordinates',
      detail: `PubChem record for "${query}" lacks full 3D x/y/z coordinates.`,
      cid,
      formula,
    };
  }

  if (elements.length > maxAtoms) {
    return {
      ok: false,
      status: 422,
      error: 'Molecule exceeds atom limit',
      detail: `"${query}"${cid ? ` (PubChem CID ${cid}, ${formula})` : ''} has ${elements.length} atoms, exceeding the interactive ${maxAtoms}-atom limit.`,
      cid,
      formula,
      atom_count: elements.length,
    };
  }

  const lines: string[] = [];
  for (let i = 0; i < elements.length; i++) {
    const symbol = Z_TO_ELEMENT.get(elements[i]);
    const x = Number(xs[i]);
    const y = Number(ys[i]);
    const z = Number(zs[i]);
    if (!symbol || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      return {
        ok: false,
        status: 422,
        error: 'Invalid atomic data in PubChem 3D conformer',
        detail: `Encountered invalid atom Z=${String(elements[i])} or non-finite coordinates at index ${i + 1}.`,
      };
    }
    lines.push(`${symbol.padEnd(2)} ${x.toFixed(6).padStart(11)} ${y.toFixed(6).padStart(11)} ${z.toFixed(6).padStart(11)}`);
  }

  const rawCharge = computeFormalCharge(compound);
  if (Math.abs(rawCharge) > 6) {
    return {
      ok: false,
      status: 422,
      error: 'Charge exceeds supported range',
      detail: `PubChem compound charge ${rawCharge} is outside supported -6..+6 range.`,
    };
  }

  return {
    ok: true,
    query,
    name: iupacName,
    cid,
    formula,
    atom_count: elements.length,
    charge: rawCharge,
    xyz: lines.join('\n'),
    source: 'PubChem PUG REST 3D',
  };
}
