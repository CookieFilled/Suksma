/**
 * Shared canonical JSON serialization, receipt types, download helper, and
 * pure Web Crypto Ed25519 receipt verification (runs in browsers & Node 22+).
 */

export const ORACLE_KEY_ID = 'suksma-ed25519-v1';
export const ORACLE_KEY_URL = '/.well-known/suksma-oracle-key.json';

export interface OracleReceiptPayload {
  version: 1;
  receipt_id: string;
  timestamp: string;
  key_id: string;
  input_sha256: string;
  xyz_sha256: string;
  molden_sha256: string;
  molden_digest_scope?: 'full' | 'preview';
  molecule: string;
  formula: string;
  engine: string;
  engine_mode: 'pyscf' | 'builtin-ts';
  iodata_auditor: string | null;
  method: string;
  basis: string;
  charge: number;
  spin: number;
  energy_hartree: number;
  gap_ev: number;
  dipole_debye: number;
  validation_status: 'pass' | 'warn' | 'fail';
}

export interface SignedOracleReceipt extends OracleReceiptPayload {
  signature_alg: 'Ed25519';
  signed: boolean;
  public_key_url: typeof ORACLE_KEY_URL;
  signature_b64: string | null;
  unsigned_reason?: string;
}

export interface OraclePublicKeyDocument {
  key_id: string;
  algorithm: 'Ed25519';
  configured: boolean;
  public_key_jwk: JsonWebKey | null;
  public_key_pem: string | null;
  fingerprint_sha256: string | null;
  note: string;
}

export interface ReceiptVerifyResult {
  valid: boolean;
  signed: boolean;
  reason: string;
  key_id?: string;
  receipt_id?: string;
}

const PAYLOAD_KEYS: Array<keyof OracleReceiptPayload> = [
  'basis',
  'charge',
  'dipole_debye',
  'energy_hartree',
  'engine',
  'engine_mode',
  'formula',
  'gap_ev',
  'input_sha256',
  'iodata_auditor',
  'key_id',
  'method',
  'molden_digest_scope',
  'molden_sha256',
  'molecule',
  'receipt_id',
  'spin',
  'timestamp',
  'validation_status',
  'version',
  'xyz_sha256',
];

/**
 * Produces deterministic, alphabetically sorted JSON bytes identical across Node & browsers.
 */
export function canonicalizeReceiptPayload(payload: OracleReceiptPayload): string {
  const ordered: Record<string, unknown> = {};
  for (const key of PAYLOAD_KEYS) {
    ordered[key] = payload[key] ?? null;
  }
  return JSON.stringify(ordered);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const clean = b64.trim();
  const binary =
    typeof atob === 'function'
      ? atob(clean)
      : Buffer.from(clean, 'base64').toString('binary');
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Verifies an Ed25519 calculation receipt strictly client-side via Web Crypto API.
 */
export async function verifyReceiptInBrowser(
  receipt: SignedOracleReceipt | null | undefined,
  publicKeyJwk: JsonWebKey | null | undefined
): Promise<ReceiptVerifyResult> {
  if (!receipt || typeof receipt !== 'object') {
    return { valid: false, signed: false, reason: 'Missing receipt object.' };
  }
  if (!receipt.signed || !receipt.signature_b64) {
    return {
      valid: false,
      signed: false,
      receipt_id: receipt.receipt_id,
      key_id: receipt.key_id,
      reason: receipt.unsigned_reason || 'Receipt contains SHA-256 hashes only (unsigned).',
    };
  }
  if (receipt.version !== 1) {
    return {
      valid: false,
      signed: true,
      receipt_id: receipt.receipt_id,
      key_id: receipt.key_id,
      reason: `Unsupported receipt version "${String(receipt.version)}".`,
    };
  }
  if (receipt.signature_alg !== 'Ed25519') {
    return {
      valid: false,
      signed: true,
      receipt_id: receipt.receipt_id,
      reason: `Unsupported signature algorithm "${String(receipt.signature_alg)}".`,
    };
  }
  if (!publicKeyJwk || publicKeyJwk.kty !== 'OKP' || publicKeyJwk.crv !== 'Ed25519') {
    return {
      valid: false,
      signed: true,
      receipt_id: receipt.receipt_id,
      key_id: receipt.key_id,
      reason: 'Oracle public key is unavailable or not Ed25519.',
    };
  }
  if (typeof globalThis.crypto?.subtle?.importKey !== 'function') {
    return {
      valid: false,
      signed: true,
      receipt_id: receipt.receipt_id,
      key_id: receipt.key_id,
      reason: 'Web Crypto Ed25519 verification is unavailable in this browser.',
    };
  }

  try {
    const key = await globalThis.crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    const sigBytes = base64ToBytes(receipt.signature_b64);
    const msgBytes = new TextEncoder().encode(canonicalizeReceiptPayload(receipt));
    const ok = await globalThis.crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      sigBytes,
      msgBytes
    );
    return {
      valid: ok,
      signed: true,
      receipt_id: receipt.receipt_id,
      key_id: receipt.key_id,
      reason: ok
        ? 'Ed25519 signature verified cleanly via Web Crypto.'
        : 'Signature mismatch — receipt payload may have been modified.',
    };
  } catch (err) {
    return {
      valid: false,
      signed: true,
      receipt_id: receipt.receipt_id,
      key_id: receipt.key_id,
      reason: `Verification error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function downloadReceiptJson(receipt: SignedOracleReceipt): void {
  const safe = (s: string) =>
    s.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'molecule';
  const filename = `${safe(receipt.molecule)}_${safe(receipt.method)}_${safe(receipt.basis)}.suksma-receipt.json`;
  const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}
