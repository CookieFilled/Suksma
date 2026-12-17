import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTaper,
  createTrailPoints,
  measureTrailLength,
  resolveCursorTailAnchor,
  stepTrailPoints,
} from './trail.ts';

test('resolveCursorTailAnchor offsets emission point to the pointer rear tail stem', () => {
  const anchor = resolveCursorTailAnchor(200, 150, 11, 17);
  assert.deepEqual(anchor, { x: 211, y: 167 });
});

test('createTrailPoints seeds all spine nodes identically with zero length', () => {
  const pts = createTrailPoints(20, 120, 240);
  assert.equal(pts.length, 20);
  assert.equal(measureTrailLength(pts), 0);
});

test('stepTrailPoints extends into a smooth arc on motion and collapses back at rest', () => {
  const pts = createTrailPoints(18, 0, 0);
  for (let i = 1; i <= 10; i++) {
    stepTrailPoints(pts, i * 40, i * 15, 1 / 60, 30, 18.5);
  }
  const activeLen = measureTrailLength(pts);
  assert.ok(activeLen > 80, `expected stretched trail while sweeping, got ${activeLen}`);
  assert.ok(pts[0].x > pts[pts.length - 1].x);

  // Hold pointer stationary and verify graceful retraction to near-zero length
  for (let i = 0; i < 200; i++) {
    stepTrailPoints(pts, 400, 150, 1 / 60, 30, 18.5);
  }
  const restLen = measureTrailLength(pts);
  assert.ok(restLen < 0.2, `expected trail to collapse cleanly at rest, got ${restLen}`);
});

test('computeTaper starts at zero behind the pointer tail, crests softly near pointer, and fades very dim at the end', () => {
  const join = computeTaper(0);
  const crest = computeTaper(0.11);
  const mid = computeTaper(0.5);
  const nearEnd = computeTaper(0.75);
  const tail = computeTaper(1);
  assert.equal(join.widthFactor, 0);
  assert.equal(join.alphaFactor, 0);
  assert.ok(crest.widthFactor > 0.9 && crest.alphaFactor > 0.9);
  assert.ok(mid.widthFactor > 0 && mid.widthFactor < crest.widthFactor);
  assert.ok(mid.alphaFactor > 0 && mid.alphaFactor < mid.widthFactor);
  assert.ok(nearEnd.alphaFactor < 0.04, `expected very dim tail end, got ${nearEnd.alphaFactor}`);
  assert.equal(tail.widthFactor, 0);
  assert.equal(tail.alphaFactor, 0);
});
