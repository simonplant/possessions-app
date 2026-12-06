/**
 * RFC 6749 errors and the response shapes every OAuth endpoint shares: JSON with `Cache-Control:
 * no-store` and `Access-Control-Allow-Origin: *`, and the HTML page an untrusted client or redirect URI
 * gets instead of a redirect. Descriptions are fixed strings: never a token, code or client-supplied text.
 */
export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400
  ) {
    super(`${error}: ${description}`);
    this.name = 'OAuthError';
  }
}

export const CORS = { 'access-control-allow-origin': '*' } as const;
const NO_STORE = { 'cache-control': 'no-store' } as const;

export function oauthJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...CORS } });
}

export const errorJson = (e: OAuthError) =>
  oauthJson({ error: e.error, error_description: e.description }, e.status);

/** The CORS preflight answer of the discovery, registration, token and revocation endpoints. */
export const preflight = () =>
  new Response(null, {
    status: 204,
    headers: {
      ...CORS,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version',
      'access-control-max-age': '86400',
    },
  });

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A minimal HTML page: no redirect, nothing issued. */
export function errorPage(status: number, message: string): Response {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Authorization failed</title></head><body><h1>Authorization failed</h1><p>${escapeHtml(message)}</p></body></html>`;
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', ...NO_STORE },
  });
}
