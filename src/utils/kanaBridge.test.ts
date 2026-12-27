import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditKanaReplyForUnverifiedNumbers,
  parseDelegationToken,
  scrubSecrets,
  shouldDelegateToSutra,
} from './kanaBridge';

test('shouldDelegateToSutra routes calculations, property lookups, and actions to Sūtra while keeping tutoring with Kaṇa', () => {
  // Must delegate to Sūtra
  assert.equal(shouldDelegateToSutra('calculate HF for water').delegate, true);
  assert.equal(shouldDelegateToSutra('what is the energy of benzene?').delegate, true);
  assert.equal(shouldDelegateToSutra("what's glycine's dipole?").delegate, true);
  assert.equal(shouldDelegateToSutra('Calculate aspirin at CCSD(T)').delegate, true);
  assert.equal(shouldDelegateToSutra('run a benchmark for water and methane').delegate, true);
  assert.equal(shouldDelegateToSutra('download the report pdf').delegate, true);
  assert.equal(shouldDelegateToSutra('verify gold at B3LYP/def2-svp').delegate, true);
  assert.equal(shouldDelegateToSutra('ask sutra to check water').delegate, true);

  // Must stay with Kaṇa
  assert.equal(shouldDelegateToSutra('hii').delegate, false);
  assert.equal(shouldDelegateToSutra('who are you').delegate, false);
  assert.equal(shouldDelegateToSutra('what is a HOMO-LUMO gap?').delegate, false);
  assert.equal(shouldDelegateToSutra('explain what sutra just got').delegate, false);
  assert.equal(shouldDelegateToSutra('break down that dipole moment simply').delegate, false);
});

test('parseDelegationToken extracts ASK_SUTRA payload cleanly', () => {
  assert.equal(
    parseDelegationToken('[[ASK_SUTRA: calculate glycine at B3LYP/6-31G*]]'),
    'calculate glycine at B3LYP/6-31G*'
  );
  assert.equal(parseDelegationToken('Just explaining orbitals calmly!'), null);
});

test('auditKanaReplyForUnverifiedNumbers blocks hallucinated chemistry values and allows verified or prose numbers', () => {
  const verified = 'energy_hartree=-74.962947 Ha; gap_ev=27.125 eV; dipole_debye=1.726 D; CID 750';

  // Hallucinations must be BLOCKED
  const bad1 = auditKanaReplyForUnverifiedNumbers('Water has energy -76.42 Ha and dipole 1.85 D.', verified);
  assert.equal(bad1.safe, false);
  assert.ok(bad1.flaggedTokens.length >= 2);

  const bad2 = auditKanaReplyForUnverifiedNumbers('Glycine is PubChem CID 9999.', verified);
  assert.equal(bad2.safe, false);

  const bad3 = auditKanaReplyForUnverifiedNumbers('The value is -75.12345.', verified);
  assert.equal(bad3.safe, false);

  // Exact or safely rounded verified values must PASS
  const ok1 = auditKanaReplyForUnverifiedNumbers('Sūtra got -74.9629 Ha, a gap of 27.125 eV, and dipole 1.726 D.', verified);
  assert.equal(ok1.safe, true);

  // Ordinary non-unit prose numbers must PASS
  const ok2 = auditKanaReplyForUnverifiedNumbers('A covalent bond shares 2 electrons across 3 simple ideas!', '');
  assert.equal(ok2.safe, true);

  // Empty evidence blocks any unit-attached chemistry claim
  const badEmpty = auditKanaReplyForUnverifiedNumbers('It is roughly 1.85 D.', '');
  assert.equal(badEmpty.safe, false);
});

test('scrubSecrets redacts pasted API keys before storing shared lab log', () => {
  const out = scrubSecrets('my key is AIzaSyFakeKey123456 and Bearer secretToken12345');
  assert.ok(!out.includes('AIzaSyFakeKey123456'));
  assert.ok(!out.includes('secretToken12345'));
  assert.ok(out.includes('[redacted-key]'));
});
