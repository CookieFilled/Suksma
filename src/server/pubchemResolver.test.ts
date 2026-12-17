import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMoleculeFromPubchem } from './pubchemResolver.ts';

test('resolveMoleculeFromPubchem parses valid 3D conformer coordinates and formula', async () => {
  let seenUrl = '';
  const fakeFetch = (async (input: string | URL | Request) => {
    seenUrl = String(input);
    return new Response(
      JSON.stringify({
        PC_Compounds: [
          {
            id: { id: { cid: 750 } },
            atoms: { element: [7, 6, 6, 8, 8, 1, 1, 1, 1, 1] },
            coords: [
              {
                conformers: [
                  {
                    x: [-1.4, -0.1, 1.1, 1.3, 2.1, -1.9, -1.9, -0.1, -0.1, 2.8],
                    y: [0.2, -0.5, 0.2, 1.4, -0.6, 0.9, -0.4, -1.2, -1.1, -0.1],
                    z: [0.0, 0.1, 0.0, 0.0, -0.1, 0.4, -0.7, 0.9, -0.8, -0.2],
                  },
                ],
              },
            ],
            props: [
              { urn: { label: 'Molecular Formula' }, value: { sval: 'C2H5NO2' } },
              { urn: { label: 'IUPAC Name', name: 'Preferred' }, value: { sval: '2-aminoacetic acid' } },
            ],
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const res = await resolveMoleculeFromPubchem('glycine', fakeFetch);
  assert.match(seenUrl, /\/compound\/name\/glycine\/record\/JSON\?record_type=3d$/);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.cid, 750);
    assert.equal(res.formula, 'C2H5NO2');
    assert.equal(res.atom_count, 10);
    assert.equal(res.charge, 0);
    assert.equal(res.xyz.split('\n').length, 10);
    assert.ok(res.xyz.startsWith('N '));
  }
});

test('resolveMoleculeFromPubchem enforces 25-atom limit and handles 404 fail-closed', async () => {
  const oversizedFetch = (async () =>
    new Response(
      JSON.stringify({
        PC_Compounds: [
          {
            id: { id: { cid: 999 } },
            atoms: { element: new Array(26).fill(6) },
            coords: [
              {
                conformers: [
                  {
                    x: new Array(26).fill(0),
                    y: new Array(26).fill(0),
                    z: new Array(26).fill(0),
                  },
                ],
              },
            ],
            props: [{ urn: { label: 'Molecular Formula' }, value: { sval: 'C26' } }],
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  const over = await resolveMoleculeFromPubchem('buckminster-fragment', oversizedFetch);
  assert.equal(over.ok, false);
  if (!over.ok) {
    assert.equal(over.status, 422);
    assert.match(over.detail, /26 atoms.*25-atom limit/);
  }

  const missingFetch = (async () => new Response('Not found', { status: 404 })) as typeof fetch;
  const missing = await resolveMoleculeFromPubchem('nonexistent_xyz_molecule', missingFetch);
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.status, 422);
  }
});
