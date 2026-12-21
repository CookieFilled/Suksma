import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPermalinkSearch, parsePermalinkParams } from './permalinks.ts';

test('parsePermalinkParams extracts valid workbench state and ignores unsafe fields', () => {
  const parsed = parsePermalinkParams(
    '?m=glycine&method=b3lyp&basis=6-31G*&tab=wavefunction&workspace=workbench&render=homo&view=svg&key=sk-evil&xyz=H%200%200%200'
  );
  assert.deepEqual(parsed, {
    molecule: 'glycine',
    method: 'B3LYP',
    basis: '6-31g*',
    inspectorTab: 'wavefunction',
    workspaceTab: 'workbench',
    renderMode: 'homo',
    viewEngine: 'svg',
  });
});

test('parsePermalinkParams rejects invalid enum values and unsafe molecule names', () => {
  const parsed = parsePermalinkParams(
    '?m=<script>alert(1)</script>&method=CCSDT&basis=cc-pvqz&tab=hack&render=wire&view=vulkan'
  );
  assert.deepEqual(parsed, {});
});

test('buildPermalinkSearch omits defaults and round-trips cleanly', () => {
  const qs = buildPermalinkSearch({
    molecule: 'benzene',
    method: 'B3LYP',
    basis: '6-31g*',
    workspaceTab: 'workbench',
    inspectorTab: 'orbitals',
    renderMode: 'ball-stick',
    viewEngine: '3d',
  });
  assert.equal(qs, '?m=benzene&method=B3LYP&basis=6-31g*');
  const reparsed = parsePermalinkParams(qs);
  assert.equal(reparsed.molecule, 'benzene');
  assert.equal(reparsed.method, 'B3LYP');
  assert.equal(reparsed.basis, '6-31g*');
});
