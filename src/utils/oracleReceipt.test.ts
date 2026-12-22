import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import {
  getOraclePublicKeyDocument,
  signCalculationReceipt,
  verifyReceiptServerSide,
} from '../server/oracleSigner.ts';
import { verifyReceiptInBrowser } from './oracleReceipt.ts';

const SAMPLE_CALC = {
  molecule: 'water',
  formula: 'H₂O',
  engine: 'PySCF 2.9.0',
  engine_mode: 'pyscf',
  iodata_auditor: 'qc-iodata 1.0.1',
  method: 'HF',
  basis: 'sto-3g',
  charge: 0,
  spin: 0,
  energy_hartree: -74.96294665,
  gap_ev: 27.125,
  dipole_debye: 1.726,
  atoms: [
    { element: 'O', coordsAng: [0, 0, 0.117] as [number, number, number] },
    { element: 'H', coordsAng: [0, 0.757, -0.469] as [number, number, number] },
    { element: 'H', coordsAng: [0, -0.757, -0.469] as [number, number, number] },
  ],
  molden_preview: '[Molden Format]\n[GTO]\n',
  validation: { status: 'pass' },
};

test('unsigned receipt reports honest status when SUKSMA_ORACLE_PRIVATE_KEY is unset', () => {
  const env = {} as NodeJS.ProcessEnv;
  const pubDoc = getOraclePublicKeyDocument(env);
  assert.equal(pubDoc.configured, false);
  const receipt = signCalculationReceipt(SAMPLE_CALC, env);
  assert.equal(receipt.signed, false);
  assert.equal(receipt.signature_b64, null);
  assert.match(receipt.receipt_id, /^skm_[a-f0-9]{16}$/);
});

test('Ed25519 receipt signs on server, verifies in both Node and Web Crypto, and rejects tampering', async () => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const env = { SUKSMA_ORACLE_PRIVATE_KEY: pem } as NodeJS.ProcessEnv;

  const pubDoc = getOraclePublicKeyDocument(env);
  assert.equal(pubDoc.configured, true);
  assert.ok(pubDoc.public_key_jwk);

  const receipt = signCalculationReceipt(SAMPLE_CALC, env);
  assert.equal(receipt.signed, true);
  assert.ok(receipt.signature_b64);

  const nodeRes = verifyReceiptServerSide(receipt, env);
  assert.equal(nodeRes.valid, true);

  const webRes = await verifyReceiptInBrowser(receipt, pubDoc.public_key_jwk);
  assert.equal(webRes.valid, true);

  const tampered = { ...receipt, energy_hartree: -70.0 };
  const badNode = verifyReceiptServerSide(tampered, env);
  const badWeb = await verifyReceiptInBrowser(tampered, pubDoc.public_key_jwk);
  assert.equal(badNode.valid, false);
  assert.equal(badWeb.valid, false);
});

test('prefers full server molden_sha256 and enforces version, signature_alg, and key_id', async () => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const env = { SUKSMA_ORACLE_PRIVATE_KEY: pem, SUKSMA_ORACLE_KEY_ID: 'suksma-test-v2' } as NodeJS.ProcessEnv;
  const pubDoc = getOraclePublicKeyDocument(env);

  const fullHash = 'a'.repeat(64);
  const fullReceipt = signCalculationReceipt({ ...SAMPLE_CALC, molden_sha256: fullHash }, env);
  assert.equal(fullReceipt.molden_sha256, fullHash);
  assert.equal(fullReceipt.molden_digest_scope, 'full');
  assert.equal(verifyReceiptServerSide(fullReceipt, env).valid, true);

  const previewReceipt = signCalculationReceipt({ ...SAMPLE_CALC, molden_truncated: true }, env);
  assert.equal(previewReceipt.molden_digest_scope, 'preview');

  const wrongKey = { ...fullReceipt, key_id: 'other-key' };
  assert.equal(verifyReceiptServerSide(wrongKey, env).valid, false);
  const wrongAlg = { ...fullReceipt, signature_alg: 'RS256' as unknown as 'Ed25519' };
  assert.equal(verifyReceiptServerSide(wrongAlg, env).valid, false);
  assert.equal((await verifyReceiptInBrowser(wrongAlg, pubDoc.public_key_jwk)).valid, false);
  const wrongVersion = { ...fullReceipt, version: 2 as unknown as 1 };
  assert.equal(verifyReceiptServerSide(wrongVersion, env).valid, false);
  assert.equal((await verifyReceiptInBrowser(wrongVersion, pubDoc.public_key_jwk)).valid, false);
});
