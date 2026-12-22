import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign as cryptoSign,
  verify as cryptoVerify,
  type KeyObject,
} from 'node:crypto';
import {
  ORACLE_KEY_ID,
  ORACLE_KEY_URL,
  canonicalizeReceiptPayload,
  type OraclePublicKeyDocument,
  type OracleReceiptPayload,
  type ReceiptVerifyResult,
  type SignedOracleReceipt,
} from '../utils/oracleReceipt';

interface LoadedOracleKeys {
  keyId: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
  publicKeyJwk: JsonWebKey;
  publicKeyPem: string;
  fingerprintSha256: string;
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function decodeConfiguredPem(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (trimmed.includes('BEGIN PRIVATE KEY')) {
    return trimmed.replace(/\\n/g, '\n');
  }
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (decoded.includes('BEGIN PRIVATE KEY')) {
      return decoded;
    }
  } catch {
    /* invalid base64 */
  }
  return null;
}

let cachedRawEnv: string | undefined;
let cachedKeys: LoadedOracleKeys | null = null;

function loadOracleKeys(env: NodeJS.ProcessEnv = process.env): LoadedOracleKeys | null {
  const raw = env.SUKSMA_ORACLE_PRIVATE_KEY;
  if (raw === cachedRawEnv) return cachedKeys;
  cachedRawEnv = raw;
  cachedKeys = null;

  const pem = decodeConfiguredPem(raw);
  if (!pem) return null;
  try {
    const privateKey = createPrivateKey({ key: pem, format: 'pem' });
    if (privateKey.asymmetricKeyType !== 'ed25519') {
      return null;
    }
    const publicKey = createPublicKey(privateKey);
    const publicKeyPem = publicKey.export({ format: 'pem', type: 'spki' }).toString();
    const publicKeyJwk = publicKey.export({ format: 'jwk' }) as JsonWebKey;
    const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
    const fingerprintSha256 = createHash('sha256').update(spkiDer).digest('hex');
    cachedKeys = {
      keyId: (env.SUKSMA_ORACLE_KEY_ID || ORACLE_KEY_ID).trim() || ORACLE_KEY_ID,
      privateKey,
      publicKey,
      publicKeyJwk,
      publicKeyPem,
      fingerprintSha256,
    };
    return cachedKeys;
  } catch {
    return null;
  }
}

export function getOraclePublicKeyDocument(
  env: NodeJS.ProcessEnv = process.env
): OraclePublicKeyDocument {
  const keys = loadOracleKeys(env);
  if (!keys) {
    return {
      key_id: ORACLE_KEY_ID,
      algorithm: 'Ed25519',
      configured: false,
      public_key_jwk: null,
      public_key_pem: null,
      fingerprint_sha256: null,
      note: 'No Ed25519 signing key configured (SUKSMA_ORACLE_PRIVATE_KEY unset). Receipts include canonical SHA-256 digests without signature.',
    };
  }
  return {
    key_id: keys.keyId,
    algorithm: 'Ed25519',
    configured: true,
    public_key_jwk: keys.publicKeyJwk,
    public_key_pem: keys.publicKeyPem,
    fingerprint_sha256: keys.fingerprintSha256,
    note: 'Verify receipts client-side using Web Crypto Ed25519 over canonical alphabetically-sorted payload fields.',
  };
}

export function buildCanonicalXyzString(
  atoms: Array<{ element: string; coordsAng: [number, number, number] }>
): string {
  return atoms
    .map(
      (a) =>
        `${a.element.trim()} ${a.coordsAng[0].toFixed(6)} ${a.coordsAng[1].toFixed(6)} ${a.coordsAng[2].toFixed(6)}`
    )
    .join('\n');
}

export function computeCalcCacheKey(params: {
  molecule?: string;
  isSymmetricNonpolar?: boolean;
  experimentalDipoleD?: number | null;
  atoms: Array<{ element: string; coordsAng: [number, number, number] }>;
  charge: number;
  spin: number;
  method: string;
  basis: string;
  engineTag: string;
}): string {
  const xyz = buildCanonicalXyzString(params.atoms);
  const molTag = (params.molecule || '').trim().toLowerCase();
  const symTag = params.isSymmetricNonpolar ? '1' : '0';
  const expTag =
    typeof params.experimentalDipoleD === 'number' && Number.isFinite(params.experimentalDipoleD)
      ? params.experimentalDipoleD.toFixed(4)
      : '';
  return sha256Hex(
    `${params.engineTag}|mol=${molTag}|sym=${symTag}|exp=${expTag}|${params.method.toUpperCase()}|${params.basis.toLowerCase()}|q=${params.charge}|s=${params.spin}|${xyz}`
  );
}

export function signCalculationReceipt(
  calc: Record<string, unknown>,
  env: NodeJS.ProcessEnv = process.env
): SignedOracleReceipt {
  const atoms = Array.isArray(calc.atoms)
    ? (calc.atoms as Array<{ element: string; coordsAng: [number, number, number] }>)
    : [];
  const xyzStr = buildCanonicalXyzString(atoms);
  const moldenStr = typeof calc.molden_preview === 'string' ? calc.molden_preview : '';
  const serverFullHash =
    typeof calc.molden_sha256 === 'string' && /^[a-f0-9]{64}$/i.test(calc.molden_sha256.trim())
      ? calc.molden_sha256.trim().toLowerCase()
      : null;
  const method = String(calc.method ?? '');
  const basis = String(calc.basis ?? '');
  const charge = Number(calc.charge ?? 0);
  const spin = Number(calc.spin ?? 0);
  const energyHartree = Number(calc.energy_hartree ?? 0);
  const inputSha = sha256Hex(`${method}|${basis}|q=${charge}|s=${spin}|${xyzStr}`);
  const xyzSha = sha256Hex(xyzStr);
  const moldenSha = serverFullHash ?? sha256Hex(moldenStr);
  const moldenDigestScope: 'full' | 'preview' = serverFullHash
    ? 'full'
    : calc.molden_truncated === false
      ? 'full'
      : 'preview';
  const receiptId = `skm_${sha256Hex(`${inputSha}|${moldenSha}|${energyHartree.toFixed(10)}`).slice(0, 16)}`;

  const keys = loadOracleKeys(env);
  const valStatusRaw = (calc.validation as { status?: string } | undefined)?.status;
  const validationStatus: 'pass' | 'warn' | 'fail' =
    valStatusRaw === 'fail' ? 'fail' : valStatusRaw === 'warn' ? 'warn' : 'pass';

  const payload: OracleReceiptPayload = {
    version: 1,
    receipt_id: receiptId,
    timestamp: new Date().toISOString(),
    key_id: keys?.keyId ?? ORACLE_KEY_ID,
    input_sha256: inputSha,
    xyz_sha256: xyzSha,
    molden_sha256: moldenSha,
    molden_digest_scope: moldenDigestScope,
    molecule: String(calc.molecule ?? ''),
    formula: String(calc.formula ?? ''),
    engine: String(calc.engine ?? (calc.engine_mode === 'pyscf' ? 'PySCF' : 'Built-in TS Solver')),
    engine_mode: calc.engine_mode === 'pyscf' ? 'pyscf' : 'builtin-ts',
    iodata_auditor: typeof calc.iodata_auditor === 'string' ? calc.iodata_auditor : null,
    method,
    basis,
    charge,
    spin,
    energy_hartree: energyHartree,
    gap_ev: Number(calc.gap_ev ?? 0),
    dipole_debye: Number(calc.dipole_debye ?? 0),
    validation_status: validationStatus,
  };

  if (!keys) {
    return {
      ...payload,
      signature_alg: 'Ed25519',
      signed: false,
      public_key_url: ORACLE_KEY_URL,
      signature_b64: null,
      unsigned_reason: 'Server signing key (SUKSMA_ORACLE_PRIVATE_KEY) not configured on this deployment.',
    };
  }

  const canonical = canonicalizeReceiptPayload(payload);
  const sig = cryptoSign(null, Buffer.from(canonical, 'utf8'), keys.privateKey);
  return {
    ...payload,
    signature_alg: 'Ed25519',
    signed: true,
    public_key_url: ORACLE_KEY_URL,
    signature_b64: sig.toString('base64'),
  };
}

export function verifyReceiptServerSide(
  receipt: unknown,
  env: NodeJS.ProcessEnv = process.env
): ReceiptVerifyResult {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) {
    return { valid: false, signed: false, reason: 'Invalid receipt payload: expected JSON object.' };
  }
  const r = receipt as SignedOracleReceipt;
  if (!r.signed || typeof r.signature_b64 !== 'string' || !r.signature_b64.trim()) {
    return {
      valid: false,
      signed: false,
      receipt_id: typeof r.receipt_id === 'string' ? r.receipt_id : undefined,
      key_id: typeof r.key_id === 'string' ? r.key_id : undefined,
      reason: r.unsigned_reason || 'Receipt is unsigned (SHA-256 digests only).',
    };
  }
  const keys = loadOracleKeys(env);
  if (!keys) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: 'Server has no Ed25519 key configured to verify this receipt.',
    };
  }
  if (r.version !== 1) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Unsupported receipt version "${String(r.version)}".`,
    };
  }
  if (r.signature_alg !== 'Ed25519') {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Unsupported signature algorithm "${String(r.signature_alg)}".`,
    };
  }
  if (r.key_id !== keys.keyId) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Key ID mismatch: receipt references "${String(r.key_id)}", active key is "${keys.keyId}".`,
    };
  }
  try {
    const canonical = canonicalizeReceiptPayload(r);
    const sigBuf = Buffer.from(r.signature_b64.trim(), 'base64');
    const ok = cryptoVerify(null, Buffer.from(canonical, 'utf8'), keys.publicKey, sigBuf);
    return {
      valid: ok,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: ok
        ? 'Ed25519 signature verified against active oracle public key.'
        : 'Signature mismatch — receipt payload was altered or signed with a different key.',
    };
  } catch (err) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Verification error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
