import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSystemSpec } from '../quantum/constants';
import {
  buildCenteredMoleculeGeometry,
  computeAtomVisualRadius,
  computeDefaultCameraOffset,
  computePerpendicularAxis,
  getElementSurfaceFinish,
} from './molecule3d';

test('buildCenteredMoleculeGeometry centers water at origin with two single O-H bonds', () => {
  const geom = buildCenteredMoleculeGeometry(resolveSystemSpec({ molecule: 'water' }).atoms, 'ball-stick');
  assert.equal(geom.atoms.length, 3);
  assert.equal(geom.bonds.length, 2);
  assert.ok(geom.bonds.every((b) => b.order === 1));

  const avgX = geom.atoms.reduce((s, a) => s + a.position[0], 0) / geom.atoms.length;
  const avgY = geom.atoms.reduce((s, a) => s + a.position[1], 0) / geom.atoms.length;
  const avgZ = geom.atoms.reduce((s, a) => s + a.position[2], 0) / geom.atoms.length;
  assert.ok(Math.abs(avgX) < 1e-6 && Math.abs(avgY) < 1e-6 && Math.abs(avgZ) < 1e-6);
  assert.ok(geom.planeNormal !== null);
});

test('benzene ring C-C edges are detected as aromatic order 1.5 with centered ringCenter', () => {
  const geom = buildCenteredMoleculeGeometry(resolveSystemSpec({ molecule: 'benzene' }).atoms, 'ball-stick');
  const aromatic = geom.bonds.filter((b) => b.order === 1.5);
  const single = geom.bonds.filter((b) => b.order === 1);
  assert.equal(aromatic.length, 6);
  assert.equal(single.length, 6);
  for (const bond of aromatic) {
    assert.ok(bond.ringCenter !== null);
    assert.ok(Math.hypot(...bond.ringCenter!) < 0.05);
  }
});

test('ethylene and carbon dioxide detect double bonds while HCN detects a triple bond', () => {
  const eth = buildCenteredMoleculeGeometry(resolveSystemSpec({ molecule: 'ethylene' }).atoms, 'ball-stick');
  assert.equal(eth.bonds.filter((b) => b.order === 2).length, 1);

  const co2 = buildCenteredMoleculeGeometry(resolveSystemSpec({ molecule: 'co2' }).atoms, 'ball-stick');
  assert.equal(co2.bonds.filter((b) => b.order === 2).length, 2);

  const hcn = buildCenteredMoleculeGeometry(
    [
      { element: 'H', atomicNumber: 1, effectiveCharge: 1, coordsAng: [0, 0, -1.064] },
      { element: 'C', atomicNumber: 6, effectiveCharge: 6, coordsAng: [0, 0, 0] },
      { element: 'N', atomicNumber: 7, effectiveCharge: 7, coordsAng: [0, 0, 1.156] },
    ],
    'ball-stick'
  );
  assert.equal(hcn.bonds.filter((b) => b.order === 3).length, 1);
});

test('space-fill radii exceed ball-and-stick radii and metals return metallic PBR finish', () => {
  const bs = computeAtomVisualRadius(0.76, 'ball-stick', 6);
  const sf = computeAtomVisualRadius(0.76, 'space-fill', 6);
  assert.ok(sf > bs * 2);

  const fe = getElementSurfaceFinish('transition-metal');
  const ox = getElementSurfaceFinish('reactive-nonmetal');
  assert.ok(fe.isMetallic && fe.metalness >= 0.7);
  assert.ok(!ox.isMetallic && ox.clearcoat >= 0.8);
});

test('computePerpendicularAxis is orthogonal to bond vector and camera offset scales safely', () => {
  const dir: [number, number, number] = [0, 0, 1];
  const perp = computePerpendicularAxis(dir, [0, 1, 0]);
  const dot = dir[0] * perp[0] + dir[1] * perp[1] + dir[2] * perp[2];
  assert.ok(Math.abs(dot) < 1e-6);
  assert.ok(Math.abs(Math.hypot(...perp) - 1) < 1e-6);

  const cam = computeDefaultCameraOffset('water', 1.4, 3);
  assert.ok(Math.hypot(...cam) >= 3.6);
});
