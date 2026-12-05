import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { OAuthError } from '@/services/oauth';
import { CORS, errorJson, preflight } from '@/services/oauth/errors';

/** RFC 7009 revocation (R12): either token of a grant revokes the grant; unknown tokens are 200. */
export async function POST(request: NextRequest) {
  try {
    const form = new URLSearchParams(await request.text());
    await ServiceFactory.getInstance().getOAuthService().revoke(form);
    return new Response(null, { status: 200, headers: { 'cache-control': 'no-store', ...CORS } });
  } catch (e) {
    if (e instanceof OAuthError) return errorJson(e);
    throw e;
  }
}

export const OPTIONS = preflight;
