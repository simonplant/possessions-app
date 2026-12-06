import { formatDate } from '@/lib/screen';
import { RevokeButton } from './RevokeButton';
import { CreateApiKey } from './CreateApiKey';

export type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scope: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
};

const SCOPE = { read: 'read', write: 'write', read_write: 'read and write' } as Record<
  string,
  string
>;

/** Live API keys (never their secret); create one, revoke one. */
export function ApiKeys({ keys }: { keys: KeyRow[] }) {
  return (
    <div className="space-y-4">
      {keys.length ? (
        <ul className="divide-y rounded-lg border">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium break-words">{k.name}</p>
                <p className="text-xs text-muted-foreground">
                  <code className="font-mono">{k.keyPrefix}…</code> · {SCOPE[k.scope] ?? k.scope} ·
                  created {formatDate(k.createdAt)} ·{' '}
                  {k.lastUsedAt ? `last used ${formatDate(k.lastUsedAt)}` : 'never used'}
                  {k.expiresAt && ` · expires ${formatDate(k.expiresAt)}`}
                </p>
              </div>
              <RevokeButton url={`/api/api-keys/${k.id}`} what={`key ${k.name}`} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No API keys.</p>
      )}
      <CreateApiKey />
    </div>
  );
}
