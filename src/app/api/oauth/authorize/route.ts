import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { OAUTH_COOKIE } from '@/services/oauth';
import { REQUEST_TTL_MS } from '@/services/oauth/authorize';
import { errorPage } from '@/services/oauth/errors';

/** The authorization endpoint (R12): no session needed; consent happens on /oauth/consent. */
export async function GET(request: NextRequest) {
  const outcome = await ServiceFactory.getInstance()
    .getOAuthService()
    .authorize(request.nextUrl.searchParams);
  if (outcome.kind === 'page') return errorPage(400, outcome.message);
  const headers = new Headers({ location: outcome.location, 'cache-control': 'no-store' });
  if (outcome.kind === 'consent') {
    headers.append(
      'set-cookie',
      `${OAUTH_COOKIE}=${outcome.csrf}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${REQUEST_TTL_MS / 1000}`
    );
  }
  return new Response(null, { status: 302, headers });
}
