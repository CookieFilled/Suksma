import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialTraceState,
  deriveRosterStatuses,
  reduceTraceEvent,
} from './agentTrace.ts';

test('reduceTraceEvent builds parent-child multi-agent lanes with tool previews and timing', () => {
  let state = createInitialTraceState();
  state = reduceTraceEvent(state, {
    seq: 1,
    wall: 1000,
    phase: 'start',
    id: 's1',
    kind: 'agent',
    parent: null,
    agent: 'quantum_coordinator',
    network: 'quantum_chem',
    isTopFrontMan: true,
  });
  state = reduceTraceEvent(state, {
    seq: 2,
    phase: 'start',
    id: 's2',
    kind: 'tool',
    parent: 's1',
    tool: 'calculation_specialist',
    toolKind: 'agent',
    args: { request: 'Solve glycine B3LYP/6-31g*' },
  });
  state = reduceTraceEvent(state, {
    seq: 3,
    phase: 'start',
    id: 's3',
    kind: 'agent',
    parent: 's2',
    agent: 'calculation_specialist',
    network: 'quantum_chem',
  });
  state = reduceTraceEvent(state, {
    seq: 4,
    phase: 'start',
    id: 's4',
    kind: 'tool',
    parent: 's3',
    tool: 'website_run_calculation',
    toolKind: 'action',
    args: { molecule: 'glycine', method: 'B3LYP', basis: '6-31g*' },
  });
  state = reduceTraceEvent(state, {
    seq: 5,
    phase: 'end',
    id: 's4',
    kind: 'tool',
    status: 'ok',
    durationMs: 480,
    resultPreview: '{"energy_hartree":-279.1115}',
  });
  state = reduceTraceEvent(state, {
    seq: 6,
    phase: 'end',
    id: 's3',
    kind: 'agent',
    status: 'ok',
    durationMs: 920,
    answerChars: 140,
  });
  state = reduceTraceEvent(state, {
    seq: 7,
    phase: 'end',
    id: 's2',
    kind: 'tool',
    status: 'ok',
    durationMs: 930,
  });
  state = reduceTraceEvent(state, {
    seq: 8,
    phase: 'end',
    id: 's1',
    kind: 'agent',
    status: 'ok',
    durationMs: 1450,
    answerChars: 260,
  });

  assert.equal(state.turns.length, 1);
  assert.equal(state.turns[0].lanes.length, 2);
  assert.equal(state.turns[0].lanes[0].displayName, 'Quantum Coordinator');
  assert.equal(state.turns[0].lanes[1].displayName, 'Calculation Specialist');
  assert.equal(state.turns[0].lanes[1].calledBy, 'Quantum Coordinator');
  assert.equal(state.turns[0].lanes[1].tools[0].tool, 'website_run_calculation');
  assert.equal(state.turns[0].lanes[1].tools[0].durationMs, 480);
  assert.equal(state.hasRunning, false);

  const roster = deriveRosterStatuses(state);
  const coord = roster.find((r) => r.id === 'quantum_coordinator')!;
  const calc = roster.find((r) => r.id === 'calculation_specialist')!;
  assert.equal(coord.callCount, 1);
  assert.equal(coord.status, 'ok');
  assert.equal(calc.callCount, 1);
  assert.equal(calc.lastDetail, 'website_run_calculation');
});

test('reduceTraceEvent marks declined CiteGuard Desk partner calls clearly', () => {
  let state = createInitialTraceState();
  state = reduceTraceEvent(state, {
    seq: 1,
    phase: 'start',
    id: 'a1',
    kind: 'agent',
    agent: 'quantum_coordinator',
    isTopFrontMan: true,
  });
  state = reduceTraceEvent(state, {
    seq: 2,
    phase: 'start',
    id: 't1',
    kind: 'tool',
    parent: 'a1',
    tool: 'citeguard_desk',
    toolKind: 'partner network',
  });
  state = reduceTraceEvent(state, {
    seq: 3,
    phase: 'note',
    kind: 'consent',
    parent: 't1',
    peerOrigin: 'citeguard-desk.netlify.app',
    decision: 'declined',
  });
  state = reduceTraceEvent(state, {
    seq: 4,
    phase: 'end',
    id: 't1',
    kind: 'tool',
    status: 'ok',
    resultPreview: 'The user declined to contact CiteGuard Desk.',
  });

  assert.equal(state.turns[0].lanes[0].tools[0].status, 'declined');
  assert.equal(state.turns[0].lanes[0].notes[0].tone, 'warn');
});
