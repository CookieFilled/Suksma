import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiRequestFromOpenAI,
  buildOpenAICompletionFromResponse,
  extractOpenAIDeltaFromParts,
  formatOpenAISseChunk,
  getCandidateModels,
} from './geminiProxy';
import type { GenerateContentResponse } from '@google/genai';

test('buildGeminiRequestFromOpenAI maps system, user, assistant tool_calls with thoughtSignature, and tool replies', () => {
  const mapped = buildGeminiRequestFromOpenAI({
    model: 'gemini-4-hydrogen',
    messages: [
      { role: 'system', content: 'You are Sūkṣma.' },
      { role: 'user', content: 'Calculate water at HF/STO-3G' },
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: {
              name: 'website_run_calculation',
              arguments: '{"molecule":"water","method":"HF","basis":"sto-3g"}',
            },
            extra_content: {
              google: { thought_signature: 'sig_abc123' },
            },
          },
        ],
      },
      {
        role: 'tool',
        tool_call_id: 'call_1',
        name: 'website_run_calculation',
        content: '{"energy_hartree":-74.96294}',
      },
    ],
    tools: [
      {
        type: 'function',
        function: {
          name: 'website_run_calculation',
          description: 'Run quantum calculation',
          parameters: {
            type: 'object',
            required: ['molecule'],
            properties: { molecule: { type: 'string' } },
          },
        },
      },
    ],
  });

  assert.equal(mapped.model, 'gemini-4-hydrogen');
  assert.equal(mapped.systemInstruction, 'You are Sūkṣma.');
  assert.equal(mapped.contents.length, 3);
  assert.equal(mapped.contents[0].role, 'user');
  assert.equal(mapped.contents[1].role, 'model');
  assert.equal(mapped.contents[1].parts?.[0].functionCall?.name, 'website_run_calculation');
  assert.equal(mapped.contents[1].parts?.[0].thoughtSignature, 'sig_abc123');
  assert.equal(mapped.contents[2].role, 'user');
  assert.deepEqual(mapped.contents[2].parts?.[0].functionResponse, {
    id: 'call_1',
    name: 'website_run_calculation',
    response: { energy_hartree: -74.96294 },
  });
  assert.equal(mapped.tools?.[0].functionDeclarations[0].name, 'website_run_calculation');
});

test('extractOpenAIDeltaFromParts skips internal thoughts and preserves thoughtSignature on function calls', () => {
  const extracted = extractOpenAIDeltaFromParts(
    [
      { text: 'internal reasoning', thought: true },
      { text: 'Running water now.' },
      {
        functionCall: {
          id: 'call_42',
          name: 'website_run_calculation',
          args: { molecule: 'water' },
        },
        thoughtSignature: 'sig_xyz',
      },
    ],
    0,
    1
  );

  assert.equal(extracted.contentText, 'Running water now.');
  assert.equal(extracted.toolCalls.length, 1);
  assert.equal(extracted.toolCalls[0].index, 0);
  assert.equal(extracted.toolCalls[0].id, 'call_42');
  assert.equal(extracted.toolCalls[0].extra_content?.google?.thought_signature, 'sig_xyz');
});

test('buildOpenAICompletionFromResponse sets finish_reason=tool_calls when functionCall is present', () => {
  const fakeResp = {
    candidates: [
      {
        content: {
          parts: [
            {
              functionCall: {
                id: 'call_9',
                name: 'website_get_workbench_state',
                args: {},
              },
            },
          ],
        },
      },
    ],
    usageMetadata: {
      promptTokenCount: 12,
      candidatesTokenCount: 8,
      totalTokenCount: 20,
    },
  } as unknown as GenerateContentResponse;

  const out = buildOpenAICompletionFromResponse(fakeResp, 'gemini-4-hydrogen', 'chatcmpl_1');
  const choices = out.choices as Array<{ finish_reason: string; message: { tool_calls?: unknown[] } }>;
  assert.equal(choices[0].finish_reason, 'tool_calls');
  assert.equal(choices[0].message.tool_calls?.length, 1);
});

test('formatOpenAISseChunk emits standard OpenAI data frame and candidate list includes fallback', () => {
  const sse = formatOpenAISseChunk({
    id: 'chatcmpl_sse',
    model: 'gemini-4-hydrogen',
    delta: { content: 'Hello' },
    finishReason: null,
  });
  assert.ok(sse.startsWith('data: '));
  assert.ok(sse.endsWith('\n\n'));
  const parsed = JSON.parse(sse.slice(6).trim());
  assert.equal(parsed.choices[0].delta.content, 'Hello');

  assert.deepEqual(getCandidateModels('gemini-4-hydrogen'), [
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
  ]);
  assert.deepEqual(getCandidateModels('gemini-3.5-flash-lite'), [
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
  ]);
});
