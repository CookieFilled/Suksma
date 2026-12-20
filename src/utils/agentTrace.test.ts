import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanChemistryText,
  createInitialTraceState,
  deriveRosterStatuses,
  reduceTraceEvent,
  stripMarkdownForPreview,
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

test('note:agent_result routes child summary to specialist lane and cleans LaTeX/markdown', () => {
  let state = createInitialTraceState();
  state = reduceTraceEvent(state, {
    seq: 1,
    phase: 'start',
    id: 'coord',
    kind: 'agent',
    parent: null,
    agent: 'quantum_coordinator',
    isTopFrontMan: true,
  });
  state = reduceTraceEvent(state, {
    seq: 2,
    phase: 'start',
    id: 't_calc',
    kind: 'tool',
    parent: 'coord',
    tool: 'calculation_specialist',
    toolKind: 'agent',
  });
  state = reduceTraceEvent(state, {
    seq: 3,
    phase: 'start',
    id: 'calc_span',
    kind: 'agent',
    parent: 't_calc',
    agent: 'calculation_specialist',
  });
  state = reduceTraceEvent(state, {
    seq: 4,
    phase: 'end',
    id: 'calc_span',
    kind: 'agent',
    status: 'ok',
    durationMs: 8930,
  });
  state = reduceTraceEvent(state, {
    seq: 5,
    phase: 'note',
    kind: 'agent_result',
    parent: 't_calc',
    agent: 'calculation_specialist',
    text: 'Here are the results for **glycine** ($\\text{C}_2\\text{H}_5\\text{NO}_2$, PubChem CID: 750) at **B3LYP/6-31G\\*** ### **Summary** Energy: $-284.413885\\text{ Ha}$',
  });
  state = reduceTraceEvent(state, {
    seq: 6,
    phase: 'end',
    id: 't_calc',
    kind: 'tool',
    status: 'ok',
    durationMs: 8944,
  });

  const coordLane = state.turns[0].lanes[0];
  const calcLane = state.turns[0].lanes[1];
  assert.equal(coordLane.summaryText, null);
  assert.ok(calcLane.summaryText);
  assert.match(calcLane.summaryText!, /glycine \(C₂H₅NO₂, PubChem CID: 750\)/);
  assert.match(calcLane.summaryText!, /B3LYP\/6-31G\*/);
  assert.match(calcLane.summaryText!, /-284\.413885 Ha/);
  assert.doesNotMatch(calcLane.summaryText!, /\$|\\text|\*\*|###|\\\*/);
});

test('cleanChemistryText preserves currency and normal prose while fixing formulas', () => {
  assert.equal(cleanChemistryText('Cost is $100 today.'), 'Cost is $100 today.');
  assert.equal(
    cleanChemistryText('Glycine ($\\text{C}_2\\text{H}_5\\text{NO}_2$) at B3LYP/6-31G\\* gives $-284.413885\\text{ Ha}$ and $+0.0966\\text{ eV}$.'),
    'Glycine (C₂H₅NO₂) at B3LYP/6-31G* gives -284.413885 Ha and +0.0966 eV.'
  );
  assert.equal(
    stripMarkdownForPreview('### **Gap**: $6.6137\\text{ eV}$'),
    'Gap: 6.6137 eV'
  );
});
