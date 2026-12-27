import test from 'node:test';
import assert from 'node:assert/strict';
import { callSuksmaMcp, parseMcpPromptIntent } from './mcpClient';

test('parseMcpPromptIntent routes single-point calcs, heavy ECP defaults, comparisons, lookups, and refusals', () => {
  const water = parseMcpPromptIntent('calculate water at HF/sto-3g');
  assert.equal(water?.tool, 'verify_molecule_properties');
  assert.deepEqual(water?.args, { molecule: 'water', method: 'HF', basis: 'sto-3g' });

  // Heavy atom Z=37..86 defaults to def2-svp when basis omitted
  const gold = parseMcpPromptIntent('verify gold');
  assert.equal(gold?.tool, 'verify_molecule_properties');
  assert.equal(gold?.args.molecule, 'Au');
  assert.equal(gold?.args.basis, 'def2-svp');

  // PubChem compound name extraction
  const glycine = parseMcpPromptIntent('calculate glycine at B3LYP/6-31G*');
  assert.equal(glycine?.tool, 'verify_molecule_properties');
  assert.equal(glycine?.args.molecule, 'glycine');
  assert.equal(glycine?.args.method, 'B3LYP');
  assert.equal(glycine?.args.basis, '6-31g*');

  // Quick comparison
  const cmp = parseMcpPromptIntent('compare water and methane at B3LYP/6-31G*');
  assert.equal(cmp?.tool, 'compare_molecules');
  assert.deepEqual(cmp?.args.molecules, ['water', 'methane']);

  // Unsupported method still routes to MCP for fail-closed proof
  const ccsd = parseMcpPromptIntent('calculate aspirin at CCSD(T)');
  assert.equal(ccsd?.tool, 'verify_molecule_properties');
  assert.equal(ccsd?.args.method, 'CCSD(T)');

  // Capabilities & ECP elements
  assert.equal(parseMcpPromptIntent('what methods are supported?')?.tool, 'get_quantum_capabilities');
  assert.equal(parseMcpPromptIntent('list ECP elements')?.tool, 'list_supported_elements');

  // PubChem geometry lookup only
  const lookup = parseMcpPromptIntent('what is the pubchem cid for caffeine?');
  assert.equal(lookup?.tool, 'resolve_molecule_geometry');
  assert.equal(lookup?.args.name, 'caffeine');

  // UI/state-mutating/partner workflows MUST fall back to nsDeploy pane (null)
  assert.equal(parseMcpPromptIntent('download the report pdf'), null);
  assert.equal(parseMcpPromptIntent('run the full 5x2 benchmark'), null);
  assert.equal(parseMcpPromptIntent('check DOI via CiteGuard'), null);
  assert.equal(parseMcpPromptIntent('open the periodic table'), null);
});

test('callSuksmaMcp handles JSON-RPC success and fail-closed refusal cleanly', async () => {
  const refusalFetch = (async () =>
    new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: '1',
        result: {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ error: 'Unsupported method', detail: 'CCSD(T) is not supported.' }) }],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as unknown as typeof fetch;

  const bad = await callSuksmaMcp(
    { tool: 'verify_molecule_properties', args: { molecule: 'aspirin', method: 'CCSD(T)', basis: '6-31g*' }, displayLabel: 'test' },
    refusalFetch
  );
  assert.equal(bad.ok, false);
  assert.equal(bad.mood, 'unimpressed');
  assert.match(bad.summaryText, /CCSD\(T\)/);

  const okCapFetch = (async () =>
    new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: '2',
        result: {
          content: [{ type: 'text', text: JSON.stringify({ solver_engine: { active: 'pyscf', pyscf_version: '2.9.0' }, supported_methods: ['HF', 'B3LYP'] }) }],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as unknown as typeof fetch;

  const cap = await callSuksmaMcp(
    { tool: 'get_quantum_capabilities', args: {}, displayLabel: 'caps' },
    okCapFetch
  );
  assert.equal(cap.ok, true);
  assert.match(cap.summaryText, /PySCF 2\.9\.0/);
});
