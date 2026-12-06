import { NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { OAuthError } from '@/services/oauth';
import { errorJson, oauthJson, preflight } from '@/services/oauth/errors';

const BODY_MAX = 16_384;

/** RFC 7591 Dynamic Client Registration, public clients only (R12). */
export async function POST(request: NextRequest) {
  const notJson = new OAuthError('invalid_client_metadata', 'the body must be a JSON object');
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return errorJson(notJson);
  }
  const text = await request.text();
  if (text.length > BODY_MAX) {
    return errorJson(new OAuthError('invalid_client_metadata', 'the body is over 16 KB'));
  }
  let meta: unknown;
  try {
    meta = JSON.parse(text);
  } catch {
    return errorJson(notJson);
  }
  try {
    return oauthJson(await ServiceFactory.getInstance().getOAuthService().register(meta), 201);
  } catch (e) {
    if (e instanceof OAuthError) return errorJson(e);
    throw e;
  }
}

export const OPTIONS = preflight;
