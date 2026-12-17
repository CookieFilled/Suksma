import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  lerp,
  dampedLerpAlpha,
  computeMagneticOffset,
  progressToStageIndex,
  splitWords,
} from './physics.ts';

test('clamp constrains values to bounds', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-4, 0, 10), 0);
  assert.equal(clamp(42, 0, 10), 10);
});

test('lerp interpolates and clamps alpha', () => {
  assert.equal(lerp(0, 100, 0.25), 25);
  assert.equal(lerp(10, 20, -1), 10);
  assert.equal(lerp(10, 20, 2), 20);
});

test('dampedLerpAlpha is bounded and monotonic with delta time', () => {
  assert.equal(dampedLerpAlpha(10, 0), 0);
  assert.equal(dampedLerpAlpha(0, 0.016), 0);
  const frame60 = dampedLerpAlpha(11.5, 1 / 60);
  const frame30 = dampedLerpAlpha(11.5, 1 / 30);
  assert.ok(frame60 > 0 && frame60 < frame30 && frame30 < 1);
  // Clamps large frame stalls at 100ms
  assert.equal(dampedLerpAlpha(10, 1.5), dampedLerpAlpha(10, 0.1));
});

test('computeMagneticOffset centers at zero and respects maxOffset clamp', () => {
  const box = { left: 100, top: 200, width: 100, height: 40 };
  assert.deepEqual(computeMagneticOffset(150, 220, box, 0.25, 8), { x: 0, y: 0 });
  assert.deepEqual(computeMagneticOffset(170, 230, box, 0.25, 8), { x: 5, y: 2.5 });
  assert.deepEqual(computeMagneticOffset(500, -100, box, 0.5, 6), { x: 6, y: -6 });
  assert.deepEqual(computeMagneticOffset(150, 220, { left: 0, top: 0, width: 0, height: 40 }, 0.2, 6), {
    x: 0,
    y: 0,
  });
});

test('progressToStageIndex maps normalized scroll range across stages cleanly', () => {
  assert.equal(progressToStageIndex(-0.2, 4), 0);
  assert.equal(progressToStageIndex(0, 4), 0);
  assert.equal(progressToStageIndex(0.24, 4), 0);
  assert.equal(progressToStageIndex(0.26, 4), 1);
  assert.equal(progressToStageIndex(0.55, 4), 2);
  assert.equal(progressToStageIndex(0.99, 4), 3);
  assert.equal(progressToStageIndex(1.0, 4), 3);
});

test('splitWords normalizes whitespace without dropping punctuation', () => {
  assert.deepEqual(splitWords('  Deterministic  quantum\nworkbench. '), [
    'Deterministic',
    'quantum',
    'workbench.',
  ]);
  assert.deepEqual(splitWords('   '), []);
});
