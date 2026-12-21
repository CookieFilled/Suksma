import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectProviderForKey,
  extractModelIds,
  findProviderByRouter,
  testAndFetchProviderModels,
} from './byokProviders.ts';

test('detectProviderForKey picks longest matching prefix across supported providers', () => {
  assert.equal(detectProviderForKey('otk_v1_eu_abc123')?.id, 'otari-eu');
  assert.equal(detectProviderForKey('otk_us_abc123')?.id, 'otari');
  assert.equal(detectProviderForKey('sk-proj-xyz')?.id, 'openai');
  assert.equal(detectProviderForKey('sk-svcacct-xyz')?.id, 'openai');
  assert.equal(detectProviderForKey('sk-or-v1-xyz')?.id, 'openrouter');
  assert.equal(detectProviderForKey('sk-ant-api03-xyz')?.id, 'anthropic');
  assert.equal(detectProviderForKey('AIzaSyFakeKey')?.id, 'gemini');
  assert.equal(detectProviderForKey('AQ.AbcFake')?.id, 'gemini');
  assert.equal(detectProviderForKey('gsk_1234')?.id, 'groq');
  assert.equal(detectProviderForKey('xai-1234')?.id, 'xai');
  assert.equal(detectProviderForKey('fw_1234')?.id, 'fireworks');
  assert.equal(detectProviderForKey('csk-1234')?.id, 'cerebras');
  assert.equal(detectProviderForKey('hf_1234')?.id, 'huggingface');
  assert.equal(detectProviderForKey('sk-ambiguous-deepseek'), null);
});

test('findProviderByRouter resolves canonical and localhost endpoints', () => {
  assert.equal(findProviderByRouter('https://api.openai.com/v1/')?.id, 'openai');
  assert.equal(findProviderByRouter('https://api.deepseek.com/v1')?.id, 'deepseek');
  assert.equal(findProviderByRouter('http://localhost:11434/v1')?.id, 'custom');
  assert.equal(findProviderByRouter('https://unknown.example.com/v1'), null);
});

test('extractModelIds strips models/ prefix, deduplicates, and sorts', () => {
  const ids = extractModelIds({
    data: [
      { id: 'models/gemini-2.5-flash' },
      { id: 'gpt-4.1-mini' },
      { id: 'gemini-2.5-flash' },
      { id: 'claude-sonnet-4-6' },
    ],
  });
  assert.deepEqual(ids, ['claude-sonnet-4-6', 'gemini-2.5-flash', 'gpt-4.1-mini']);
});

test('testAndFetchProviderModels rejects insecure remote HTTP and parses valid /models replies', async () => {
  const bad = await testAndFetchProviderModels('http://api.openai.com/v1', 'sk-test');
  assert.equal(bad.ok, false);

  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(url), 'https://api.openai.com/v1/models');
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer sk-proj-demo');
    return new Response(
      JSON.stringify({ data: [{ id: 'gpt-4.1-mini' }, { id: 'o4-mini' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const ok = await testAndFetchProviderModels(
    'https://api.openai.com/v1',
    'sk-proj-demo',
    null,
    fakeFetch
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.models, ['gpt-4.1-mini', 'o4-mini']);
  }
});
