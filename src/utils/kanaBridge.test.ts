import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditKanaReplyForUnverifiedNumbers,
  extractBubbleText,
  matchLocalUiGuide,
  parseDelegationToken,
  parseUiGuideToken,
  resolveForwardedSutraTask,
  scrubSecrets,
  shouldDelegateToSutra,
  stripRoutingPrefix,
  stripUiGuideToken,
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

test('matchLocalUiGuide handles how/where questions without triggering Sūtra compute', () => {
  const howBench = matchLocalUiGuide('yo how do I do a benchmark run?');
  assert.equal(howBench?.action.highlight, 'run-benchmark');
  assert.equal(howBench?.action.tab, 'workbench');

  const seeBench = matchLocalUiGuide('where can I see that benchmark I ran?');
  assert.equal(seeBench?.action.tab, 'benchmarks');
  assert.equal(seeBench?.action.highlight, 'benchmarks-tab');

  const byok = matchLocalUiGuide("where's BYOK?");
  assert.equal(byok?.action.highlight, 'byok-settings');

  const scf = matchLocalUiGuide('show me the scf curve');
  assert.equal(scf?.action.inspector, 'scf');

  // Imperative compute commands must NOT be intercepted by local UI guide
  assert.equal(matchLocalUiGuide('run a benchmark for water and methane'), null);
  assert.equal(matchLocalUiGuide('calculate benzene at B3LYP/6-31G*'), null);
  assert.equal(matchLocalUiGuide('download the report pdf'), null);
});

test('parseUiGuideToken strictly enforces allowlist and strips tokens cleanly', () => {
  const good = parseUiGuideToken(
    'Right here! [[UI_GUIDE: {"tab":"benchmarks","highlight":"benchmarks-tab","route":"landing","selector":"script","label":"Benchmarks"}]]'
  );
  assert.deepEqual(good, { tab: 'benchmarks', highlight: 'benchmarks-tab', label: 'Benchmarks' });
  assert.equal(
    stripUiGuideToken('Check this out. [[UI_GUIDE: {"tab":"protocol"}]]'),
    'Check this out.'
  );
  // Malformed / truncated / multi-line / duplicate control tokens must NEVER leak
  assert.equal(
    stripUiGuideToken(
      'Take a look at the benchmarks tab! [[UI_GUIDE: {"tab":"benchmarks","inspector":"scf","systemMode":"presets"... tab","label":"View benchmarks"}]]'
    ),
    'Take a look at the benchmarks tab!'
  );
  assert.equal(
    stripUiGuideToken('Done! [[UI_GUIDE: {"tab":"bench'),
    'Done!'
  );
  assert.equal(
    stripUiGuideToken('A [[UI_GUIDE: {"tab":"scf"}]] B [[ASK_SUTRA: water]] C'),
    'A B C'
  );

  // Invalid JSON or non-allowlisted route/selector yields null
  assert.equal(parseUiGuideToken('[[UI_GUIDE: {"route":"landing"}]]'), null);
  assert.equal(parseUiGuideToken('[[UI_GUIDE: {"selector":".evil"}]]'), null);
  assert.equal(parseUiGuideToken('[[UI_GUIDE: {bad json}]]'), null);
});

test('stripRoutingPrefix removes relay tags and resolveForwardedSutraTask preserves user wording', () => {
  assert.equal(stripRoutingPrefix('[via Kaṇa] water'), 'water');
  assert.equal(stripRoutingPrefix('[via Kana] [via Kaṇa] glycine'), 'glycine');
  assert.equal(stripRoutingPrefix('[user request · relayed by Kaṇa] add ethane'), 'add ethane');
  assert.equal(stripRoutingPrefix('[from user - relayed by Kana] water'), 'water');
  assert.equal(stripRoutingPrefix('via Kaṇa: Au'), 'Au');
  assert.equal(stripRoutingPrefix('benzene'), 'benzene');

  // Substantive user request must NOT be rewritten to a worse basis by Kaṇa's LLM
  assert.equal(
    resolveForwardedSutraTask('check gold', 'calculate gold at HF/sto-3g'),
    'check gold'
  );
  // Short deictic follow-up keeps Kaṇa's resolved context cleanly stripped of routing tags
  assert.equal(
    resolveForwardedSutraTask('do that', '[user request · relayed by Kaṇa] calculate gold at B3LYP/def2-svp'),
    'calculate gold at B3LYP/def2-svp'
  );
});

test('extractBubbleText preserves paragraph spacing and falls back cleanly', () => {
  const fakeEl = {
    innerText: 'First line.\r\n\r\n\r\nSecond line.   \nThird line.',
    textContent: 'First line.Second line.Third line.',
  } as unknown as HTMLElement;
  assert.equal(extractBubbleText(fakeEl), 'First line.\n\nSecond line.\nThird line.');
  assert.equal(
    extractBubbleText({ innerText: '', textContent: 'Fallback text' } as unknown as HTMLElement),
    'Fallback text'
  );
  assert.equal(extractBubbleText(null), '');
});
