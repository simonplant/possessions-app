import { createMcpHandler } from '@modelcontextprotocol/server';
import { MAX_BODY_BYTES } from '@/lib/upload-limits';
import { appUrl } from '@/mcp/present';
import {
  bearerToken,
  principalFromAuthInfo,
  principalFromToken,
  toAuthInfo,
} from '@/mcp/principal';
import { unauthorizedChallenge } from '@/mcp/scopes';
import { createMcpServer } from '@/mcp/server';

export const dynamic = 'force-dynamic';

const handler = createMcpHandler(
  ({ authInfo }) => {
    const principal = principalFromAuthInfo(authInfo);
    if (!principal) throw new Error('MCP request reached the handler without a principal');
    return createMcpServer(principal);
  },
  { maxRequestBodySize: MAX_BODY_BYTES }
);

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** R19: no Origin passes; otherwise its host must be APP_URL's (or, outside production, localhost). */
function originAllowed(origin: string | null): boolean {
  if (origin === null) return true;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.host === new URL(appUrl()).host) return true;
  return process.env.NODE_ENV !== 'production' && LOCAL_HOSTS.includes(url.hostname);
}

/** Origin → bearer (R1) → the MCP handler with the principal as authInfo. */
async function handle(request: Request): Promise<Response> {
  if (!originAllowed(request.headers.get('origin'))) {
    return Response.json({ error: 'origin not allowed' }, { status: 403 });
  }
  const token = bearerToken(request.headers.get('authorization'));
  const principal = token ? await principalFromToken(token) : null;
  if (!token || !principal) {
    return Response.json(
      { error: 'a valid bearer token is required' },
      { status: 401, headers: { 'www-authenticate': unauthorizedChallenge() } }
    );
  }
  return handler.fetch(request, { authInfo: toAuthInfo(token, principal) });
}

export { handle as GET, handle as POST, handle as DELETE };
