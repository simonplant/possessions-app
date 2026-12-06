import { cookies } from 'next/headers';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { READ_SCOPE, WRITE_SCOPE } from '@/mcp/scopes';
import { OAUTH_COOKIE } from '@/services/oauth';
import { LOOPBACK_HOSTS } from '@/services/oauth/redirect';

export const dynamic = 'force-dynamic';

/**
 * R12/R13 consent: who is asking (with how far its name can be trusted), where the access goes, and
 * which scopes. The form posts to the decision route with the request handle and the csrf cookie value.
 */
export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ request?: string | string[] }>;
}) {
  const { request } = await searchParams;
  const handle = typeof request === 'string' ? request : '';
  const pending = handle
    ? await ServiceFactory.getInstance().getOAuthService().pendingRequest(handle)
    : null;

  if (!pending) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold">This authorization request is not valid</h1>
        <p className="text-muted-foreground">
          It is unknown, expired or already used. Start the connection again from the app that sent
          you here.
        </p>
      </Shell>
    );
  }

  const session = await auth();
  const csrf = (await cookies()).get(OAUTH_COOKIE)?.value ?? '';
  const redirect = new URL(pending.redirectUri);
  const loopback = LOOPBACK_HOSTS.includes(redirect.hostname);
  const provenance =
    pending.clientKind === 'cimd'
      ? `identity published by ${new URL(pending.clientId).host}`
      : 'self-registered; Possessions has not verified this name';
  const wantsWrite = pending.scopes.includes(WRITE_SCOPE);

  return (
    <Shell>
      <h1 className="text-xl font-semibold">
        <strong>{pending.clientName}</strong> wants to access your inventory
      </h1>
      <p className="text-sm text-muted-foreground">{provenance}</p>
      <p className="text-sm">
        Signed in as <strong>{session?.user?.email}</strong>
      </p>
      <p className="text-sm">
        Access will be sent to <strong>{loopback ? redirect.host : redirect.hostname}</strong>
      </p>
      {loopback && (
        <p
          className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          role="alert"
        >
          This access goes to a program on your own computer. Any program running on it can claim
          that address, so approve only if you just started this connection yourself.
        </p>
      )}
      <form method="post" action="/api/oauth/authorize/decision" className="space-y-4">
        <input type="hidden" name="request" value={handle} />
        <input type="hidden" name="csrf" value={csrf} />
        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium">Permissions</legend>
          <p>
            <code>{READ_SCOPE}</code>: read your places, items and history (always granted)
          </p>
          {wantsWrite && (
            <label className="flex items-center gap-2">
              <input type="checkbox" name="scope" value={WRITE_SCOPE} defaultChecked />
              <span>
                <code>{WRITE_SCOPE}</code>: add, change, move and delete; every change can be undone
              </span>
            </label>
          )}
        </fieldset>
        <div className="flex gap-3">
          <button
            type="submit"
            name="decision"
            value="approve"
            className="rounded bg-primary px-4 py-2 text-primary-foreground"
          >
            Approve
          </button>
          <button type="submit" name="decision" value="deny" className="rounded border px-4 py-2">
            Deny
          </button>
        </div>
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md space-y-4 rounded-lg border p-6 shadow-sm">{children}</div>
    </main>
  );
}
