import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveManifestRouterBaseUrl } from './manifestOrigin';

test('uses x-forwarded-host and x-forwarded-proto when proxy forwards public Cloud Run host', () => {
  const url = resolveManifestRouterBaseUrl({
    forwardedHost: 'suksma-demo.asia-southeast1.run.app',
    forwardedProto: 'https',
    host: 'localhost:3000',
    protocol: 'http',
  });
  assert.equal(url, 'https://suksma-demo.asia-southeast1.run.app/api/llm/v1');
});

test('recovers public origin from referer when proxy rewrites Host to localhost:3000', () => {
  const url = resolveManifestRouterBaseUrl({
    host: 'localhost:3000',
    protocol: 'http',
    referer: 'https://suksma-demo.asia-southeast1.run.app/',
    secFetchSite: 'same-origin',
  });
  assert.equal(url, 'https://suksma-demo.asia-southeast1.run.app/api/llm/v1');
});

test('returns relative /api/llm/v1 for same-origin browser request lacking public forwarded headers', () => {
  const url = resolveManifestRouterBaseUrl({
    host: 'localhost:3000',
    protocol: 'http',
    secFetchSite: 'same-origin',
  });
  assert.equal(url, '/api/llm/v1');
});

test('preserves localhost base URL for direct local API/CLI callers', () => {
  const url = resolveManifestRouterBaseUrl({
    host: 'localhost:3000',
    protocol: 'http',
  });
  assert.equal(url, 'http://localhost:3000/api/llm/v1');
});

test('sanitizes invalid x-forwarded-proto and malformed x-forwarded-host values', () => {
  const badProto = resolveManifestRouterBaseUrl({
    forwardedHost: 'suksma-alpha.vercel.app',
    forwardedProto: 'javascript',
    protocol: 'https',
  });
  assert.equal(badProto, 'https://suksma-alpha.vercel.app/api/llm/v1');

  const badHost = resolveManifestRouterBaseUrl({
    forwardedHost: 'evil.example/inject?x=1',
    forwardedProto: 'https',
    host: 'localhost:3000',
    protocol: 'http',
    secFetchSite: 'same-origin',
  });
  assert.equal(badHost, '/api/llm/v1');
});
