import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSystemSpec } from '../quantum/constants';
import { buildCenteredMoleculeGeometry } from './molecule3d';
import {
  buildTeardropPath,
  getDefaultSvgAngles,
  projectPointToSvg,
  projectSceneToSvg,
} from './moleculeSvg';

test('getDefaultSvgAngles matches positive framing and projects origin to viewport center', () => {
  const atoms = resolveSystemSpec({ molecule: 'water' }).atoms;
  const geom = buildCenteredMoleculeGeometry(atoms, 'ball-stick');
  const angles = getDefaultSvgAngles('water', geom.boundingRadius, atoms.length, 'ball-stick');
  assert.ok(Number.isFinite(angles.yaw) && Number.isFinite(angles.pitch));

  const pt = projectPointToSvg([0, 0, 0], angles.yaw, angles.pitch, 60, 280, 140, 8);
  assert.equal(pt.x, 280);
  assert.equal(pt.y, 140);
  assert.ok(Math.abs(pt.persp - 1) < 1e-6);
});

test('projectSceneToSvg depth-sorts water bonds/atoms and emits dipole arrow when polar', () => {
  const atoms = resolveSystemSpec({ molecule: 'water' }).atoms;
  const scene = projectSceneToSvg({
    atoms,
    mode: 'ball-stick',
    dipoleVector: [0, 0, 1.726],
    dipoleMagnitude: 1.726,
    frontierOrbital: null,
    yaw: 0.9,
    pitch: 0.3,
    zoom: 1,
    width: 600,
    height: 300,
  });

  assert.equal(scene.atomCount, 3);
  assert.equal(scene.bondCount, 2);
  assert.ok(scene.dipole !== null);
  assert.equal(scene.dipole?.magnitude, 1.726);
  for (let i = 1; i < scene.items.length; i++) {
    assert.ok(scene.items[i].depth >= scene.items[i - 1].depth);
  }
});

test('projectSceneToSvg renders aromatic ring dashes for benzene and omits bonds in space-fill', () => {
  const atoms = resolveSystemSpec({ molecule: 'benzene' }).atoms;
  const bs = projectSceneToSvg({
    atoms,
    mode: 'ball-stick',
    dipoleVector: [0, 0, 0],
    dipoleMagnitude: 0,
    frontierOrbital: null,
    yaw: 0.4,
    pitch: 0.6,
    zoom: 1,
    width: 560,
    height: 280,
  });
  const aromaticBonds = bs.items.filter((i) => i.kind === 'bond' && i.order === 1.5 && i.aromaticDash !== null);
  assert.equal(aromaticBonds.length, 6);
  assert.equal(bs.dipole, null);

  const sf = projectSceneToSvg({
    atoms,
    mode: 'space-fill',
    dipoleVector: [0, 0, 0],
    dipoleMagnitude: 0,
    frontierOrbital: null,
    yaw: 0.4,
    pitch: 0.6,
    zoom: 1,
    width: 560,
    height: 280,
  });
  assert.equal(sf.items.filter((i) => i.kind === 'bond').length, 0);
  assert.equal(sf.items.filter((i) => i.kind === 'atom').length, 12);
});

test('projectSceneToSvg generates HOMO/LUMO teardrop lobes, d-lobes, and single-atom rings', () => {
  const eth = resolveSystemSpec({ molecule: 'ethylene' }).atoms;
  const homo = {
    label: 'HOMO' as const,
    index: 7,
    spin: 'restricted' as const,
    energy_ev: -8.84,
    occupation: 2,
    contributions: eth.map((a, idx) => ({
      atomIndex: idx,
      element: a.element,
      s: 0,
      p: a.element === 'C' ? ([0, 0, idx === 0 ? 0.65 : 0.65] as [number, number, number]) : ([0, 0, 0] as [number, number, number]),
      dNorm: 0,
      weight: a.element === 'C' ? 0.65 : 0.01,
    })),
  };

  const orbScene = projectSceneToSvg({
    atoms: eth,
    mode: 'homo',
    dipoleVector: [0, 0, 0],
    dipoleMagnitude: 0,
    frontierOrbital: homo,
    yaw: 0.7,
    pitch: 0.35,
    zoom: 1,
    width: 560,
    height: 280,
  });
  const lobes = orbScene.items.filter((i) => i.kind === 'lobe');
  assert.equal(lobes.length, 4);
  assert.ok(lobes.every((l) => l.shape === 'teardrop'));
  assert.ok(buildTeardropPath(48).startsWith('M 0 0 C '));

  const fe = resolveSystemSpec({ molecule: 'Fe' }).atoms;
  const dScene = projectSceneToSvg({
    atoms: fe,
    mode: 'homo',
    dipoleVector: [0, 0, 0],
    dipoleMagnitude: 0,
    frontierOrbital: {
      label: 'HOMO',
      index: 12,
      spin: 'alpha',
      energy_ev: -5.1,
      occupation: 1,
      contributions: [{ atomIndex: 0, element: 'Fe', s: 0, p: [0, 0, 0], dNorm: 0.9, weight: 0.9 }],
    },
    yaw: 0.55,
    pitch: 0.35,
    zoom: 1,
    width: 480,
    height: 260,
  });
  assert.equal(dScene.items.filter((i) => i.kind === 'lobe').length, 4);
  assert.ok(dScene.items.filter((i) => i.kind === 'ring').length >= 2);
});
