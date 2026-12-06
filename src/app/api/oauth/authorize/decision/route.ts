import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { appUrl } from '@/mcp/present';
import { WRITE_SCOPE } from '@/mcp/scopes';
import { OAUTH_COOKIE } from '@/services/oauth';
import { errorPage } from '@/services/oauth/errors';

const REFUSED =
  'This authorization request is invalid, expired or already used. Start again from the app.';

/**
 * The consent form's target (R12): a signed-in, same-origin post whose csrf field equals the
 * `__Host-` cookie set by the authorization endpoint consumes the pending request and redirects (303).
 */
export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return errorPage(401, 'Sign in to approve or deny this request.');

  const oauth = ServiceFactory.getInstance().getOAuthService();
  const origin = request.headers.get('origin');
  const form = new URLSearchParams(await request.text());
  const csrf = form.get('csrf') ?? '';
  const cookie = request.cookies.get(OAUTH_COOKIE)?.value ?? '';
  if ((origin !== null && origin !== new URL(appUrl()).origin) || !csrf || csrf !== cookie) {
    await oauth.refused(form.get('request') ?? '');
    return errorPage(400, REFUSED);
  }

  const outcome = await oauth.decide({
      userId,
      handle: form.get('request') ?? '',
      csrf,
      approve: form.get('decision') === 'approve',
      write: form.getAll('scope').includes(WRITE_SCOPE),
    });
  if (!outcome) return errorPage(400, REFUSED);

  return new Response(null, {
    status: 303,
    headers: new Headers([
      ['location', outcome.location],
      ['cache-control', 'no-store'],
      ['set-cookie', `${OAUTH_COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`],
    ]),
  });
}
