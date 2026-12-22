import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateClaimComparisons, parseChemistryClaim } from './claimParser';

test('parseChemistryClaim extracts molecule, theory level, and numeric observables', () => {
  const claim = parseChemistryClaim(
    'Water at HF/STO-3G has a total energy of -76.42 Ha, dipole moment 2.95 D, and HOMO-LUMO gap of 12.1 eV.'
  );
  assert.equal(claim.molecule, 'water');
  assert.equal(claim.method, 'HF');
  assert.equal(claim.basis, 'sto-3g');
  assert.equal(claim.claimedEnergyHa, -76.42);
  assert.equal(claim.claimedDipoleD, 2.95);
  assert.equal(claim.claimedGapEv, 12.1);
});

test('evaluateClaimComparisons flags hallucinated values as refuted and exact values as verified', () => {
  const bad = evaluateClaimComparisons(
    {
      molecule: 'water',
      method: 'HF',
      basis: 'sto-3g',
      claimedEnergyHa: -76.42,
      claimedDipoleD: 2.95,
      claimedGapEv: null,
    },
    { energy_hartree: -74.962947, dipole_debye: 1.7257, gap_ev: 27.125 }
  );
  assert.equal(bad.overall, 'refuted');
  assert.equal(bad.items.length, 2);
  assert.equal(bad.items[0].verdict, 'refuted');

  const good = evaluateClaimComparisons(
    {
      molecule: 'water',
      method: 'HF',
      basis: 'sto-3g',
      claimedEnergyHa: -74.963,
      claimedDipoleD: 1.73,
      claimedGapEv: 27.1,
    },
    { energy_hartree: -74.962947, dipole_debye: 1.7257, gap_ev: 27.125 }
  );
  assert.equal(good.overall, 'verified');
});
