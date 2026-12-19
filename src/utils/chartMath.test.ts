import test from 'node:test';
import assert from 'node:assert/strict';
import { computeChargeScale, computeDosSpectrum } from './chartMath';

test('computeDosSpectrum produces occupied and virtual Gaussian peaks and omits deep core in frontier mode', () => {
  const energies = [-530.0, -32.0, -14.0, -12.0, 6.0, 12.0];
  const occs = [2, 2, 2, 2, 0, 0];

  const frontier = computeDosSpectrum(energies, occs, {
    sigmaEv: 0.8,
    numPoints: 100,
    virtualWeight: 2,
    homoEv: -12.0,
    lumoEv: 6.0,
    rangeMode: 'frontier',
  });
  assert.equal(frontier.omittedCoreCount, 1);
  assert.ok(frontier.minE > -100, 'Frontier mode should zoom past deep 1s core levels');
  assert.ok(frontier.maxDos > 0.2);
  assert.ok(frontier.points.some((p) => p.occupied > 0.1));
  assert.ok(frontier.points.some((p) => p.virtual > 0.1));

  const full = computeDosSpectrum(energies, occs, {
    sigmaEv: 0.8,
    numPoints: 100,
    virtualWeight: 2,
    homoEv: -12.0,
    lumoEv: 6.0,
    rangeMode: 'full',
  });
  assert.equal(full.omittedCoreCount, 0);
  assert.ok(full.minE < -525);
});

test('computeChargeScale keeps neutral systems bounded and pads polar maxima', () => {
  assert.ok(computeChargeScale([{ charge: 0.0001 }, { charge: -0.0001 }]) >= 0.17);
  const polar = computeChargeScale([{ charge: -0.37 }, { charge: 0.185 }, { charge: 0.185 }]);
  assert.ok(polar > 0.37 && polar < 0.5);
});
