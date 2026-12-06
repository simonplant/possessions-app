import { appUrl } from '@/mcp/present';

/** The one protected resource (RFC 8707): the MCP endpoint. */
export const mcpResource = () => `${appUrl()}/api/mcp`;

/**
 * Scheme and host lowercased and the default port dropped (URL parsing does all three), one trailing
 * slash dropped; null for anything with a fragment, query or userinfo, or not an absolute URL.
 */
function canonical(value: string): string | null {
  if (value.includes('#') || value.includes('?')) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const path = url.pathname.endsWith('/') ? url.pathname.slice(0, -1) : url.pathname;
  return `${url.origin}${path}`;
}

/** Whether a `resource` parameter names the MCP resource. */
export function matchesResource(value: string): boolean {
  // canonical(mcpResource()) is never null, so a null `c` never matches.
  return canonical(value) === canonical(mcpResource());
}
