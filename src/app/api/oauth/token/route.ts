import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { OAuthError } from '@/services/oauth';
import { errorJson, oauthJson, preflight } from '@/services/oauth/errors';

const isForm = (request: NextRequest) =>
  (request.headers.get('content-type') ?? '')
    .toLowerCase()
    .startsWith('application/x-www-form-urlencoded');

/** The token endpoint (R12): form bodies only; RFC 6749 errors. */
export async function POST(request: NextRequest) {
  try {
    if (!isForm(request)) {
      throw new OAuthError('invalid_request', 'the body must be application/x-www-form-urlencoded');
    }
    const form = new URLSearchParams(await request.text());
    return oauthJson(await ServiceFactory.getInstance().getOAuthService().token(form));
  } catch (e) {
    if (e instanceof OAuthError) return errorJson(e);
    throw e;
  }
}

export const OPTIONS = preflight;
