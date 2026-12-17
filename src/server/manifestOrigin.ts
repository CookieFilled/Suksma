export interface ManifestOriginHeaders {
  forwardedHost?: string;
  forwardedProto?: string;
  host?: string;
  protocol?: string;
  origin?: string;
  referer?: string;
  secFetchSite?: string;
}

const LOOPBACK_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\]|::1)(:\d+)?$/i;

function firstHeaderValue(value: string | undefined): string {
  if (!value) return '';
  return value.split(',')[0]?.trim() || '';
}

function parseHttpOrigin(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // ignore malformed Origin/Referer values
  }
  return '';
}

export function isLoopbackHostOrOrigin(hostOrUrl: string): boolean {
  if (!hostOrUrl) return true;
  if (LOOPBACK_HOST_RE.test(hostOrUrl)) return true;
  try {
    const parsed = new URL(hostOrUrl.includes('://') ? hostOrUrl : `http://${hostOrUrl}`);
    return LOOPBACK_HOST_RE.test(parsed.host) || LOOPBACK_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Resolves the OpenAI-compatible router `base_url` advertised in `/agent-manifest.json`.
 * Behind reverse proxies (such as Cloud Run), `Host` is often rewritten to `localhost:3000`;
 * this inspects forwarded/origin headers first and falls back to relative `/api/llm/v1` for
 * same-origin browser requests so browsers on remote HTTPS origins never attempt localhost calls.
 */
export function resolveManifestRouterBaseUrl(headers: ManifestOriginHeaders): string {
  const forwardedHost = firstHeaderValue(headers.forwardedHost);
  const host = firstHeaderValue(headers.host);
  const effectiveHost = forwardedHost || host;
  const proto = firstHeaderValue(headers.forwardedProto) || headers.protocol || 'http';

  if (effectiveHost && !isLoopbackHostOrOrigin(effectiveHost)) {
    return `${proto}://${effectiveHost}/api/llm/v1`;
  }

  const callerOrigin = parseHttpOrigin(headers.origin) || parseHttpOrigin(headers.referer);
  if (callerOrigin && !isLoopbackHostOrOrigin(callerOrigin)) {
    return `${callerOrigin}/api/llm/v1`;
  }

  // Same-origin browser requests resolve relative `/api/llm/v1` cleanly against window.location.origin
  if (headers.secFetchSite === 'same-origin' || headers.secFetchSite === 'same-site') {
    return '/api/llm/v1';
  }

  if (effectiveHost) {
    return `${proto}://${effectiveHost}/api/llm/v1`;
  }

  return '/api/llm/v1';
}
