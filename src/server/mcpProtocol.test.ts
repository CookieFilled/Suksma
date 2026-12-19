import test from 'node:test';
import assert from 'node:assert/strict';
import { MCP_PROTOCOL_VERSION, handleMcpJsonRpc, type McpToolDependencies } from './mcpProtocol';

const stubDeps: McpToolDependencies = {
  getCapabilities: async () => ({ name: 'quantum_chem_agent', supported_elements_count: 118 }),
  resolveMoleculeGeometry: async (name) => ({
    ok: name !== 'notreal',
    status: name === 'notreal' ? 404 : 200,
    name,
    cid: 750,
    xyz: 'N 0 0 0',
  }),
  verifyMoleculeProperties: async (args) => ({
    ok: true,
    data: { molecule: args.molecule, method: args.method, basis: args.basis, energy_hartree: -74.962947 },
  }),
};

test('handleMcpJsonRpc negotiates initialize, ping, notifications, and tools/list', async () => {
  const init = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } },
    stubDeps
  );
  assert.equal(init.httpStatus, 200);
  assert.equal((init.body?.result as Record<string, unknown>).protocolVersion, '2025-03-26');

  const fallbackInit = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '9999-01-01' } },
    stubDeps
  );
  assert.equal((fallbackInit.body?.result as Record<string, unknown>).protocolVersion, MCP_PROTOCOL_VERSION);

  const notif = await handleMcpJsonRpc(
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    stubDeps
  );
  assert.equal(notif.httpStatus, 202);
  assert.equal(notif.body, null);

  const ping = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 'p1', method: 'ping' }, stubDeps);
  assert.deepEqual(ping.body, { jsonrpc: '2.0', id: 'p1', result: {} });

  const list = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, stubDeps);
  const tools = ((list.body?.result as Record<string, unknown>).tools as Array<{ name: string }>).map(
    (t) => t.name
  );
  assert.deepEqual(tools, [
    'get_quantum_capabilities',
    'resolve_molecule_geometry',
    'verify_molecule_properties',
  ]);
});

test('handleMcpJsonRpc executes tools/call and fails closed on invalid requests', async () => {
  const caps = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_quantum_capabilities' } },
    stubDeps
  );
  assert.equal((caps.body?.result as Record<string, unknown>).isError, false);
  assert.equal(
    ((caps.body?.result as Record<string, unknown>).structuredContent as Record<string, unknown>)
      .supported_elements_count,
    118
  );

  const missingMol = await handleMcpJsonRpc(
    {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'resolve_molecule_geometry', arguments: { name: 'notreal' } },
    },
    stubDeps
  );
  assert.equal((missingMol.body?.result as Record<string, unknown>).isError, true);

  const verify = await handleMcpJsonRpc(
    {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'verify_molecule_properties', arguments: { molecule: 'water', method: 'HF', basis: 'sto-3g' } },
    },
    stubDeps
  );
  const verified = (verify.body?.result as Record<string, unknown>).structuredContent as Record<string, unknown>;
  assert.equal(verified.energy_hartree, -74.962947);

  const unknownTool = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'drop_database' } },
    stubDeps
  );
  assert.equal((unknownTool.body?.error as Record<string, unknown>).code, -32602);

  const unknownMethod = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 8, method: 'resources/list' },
    stubDeps
  );
  assert.equal((unknownMethod.body?.error as Record<string, unknown>).code, -32601);

  const badReq = await handleMcpJsonRpc({ method: 'ping' }, stubDeps);
  assert.equal((badReq.body?.error as Record<string, unknown>).code, -32600);

  const notifWithId = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 9, method: 'notifications/initialized' },
    stubDeps
  );
  assert.equal((notifWithId.body?.error as Record<string, unknown>).code, -32600);

  const badParams = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 10, method: 'tools/call', params: ['not', 'an', 'object'] },
    stubDeps
  );
  assert.equal((badParams.body?.error as Record<string, unknown>).code, -32602);

  const badArgs = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'verify_molecule_properties', arguments: 'water' } },
    stubDeps
  );
  assert.equal((badArgs.body?.error as Record<string, unknown>).code, -32602);

  const elementDefault = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'verify_molecule_properties', arguments: { element: 'Fe' } } },
    stubDeps
  );
  const elResult = (elementDefault.body?.result as Record<string, unknown>).structuredContent as Record<string, unknown>;
  assert.equal(elResult.method, 'B3LYP');
  assert.equal(elResult.basis, '6-31g*');

  const missingTarget = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'verify_molecule_properties', arguments: {} } },
    stubDeps
  );
  assert.equal((missingTarget.body?.error as Record<string, unknown>).code, -32602);
});
