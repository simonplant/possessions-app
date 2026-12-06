import { formatDate } from '@/lib/screen';
import { RevokeButton } from './RevokeButton';

export type GrantRow = {
  id: string;
  clientName: string;
  scopes: string[];
  createdAt: Date;
  lastUsedAt: Date | null;
};

/** Assistants connected over OAuth: client name, scopes, connected date; revoke ends their access. */
export function Grants({ grants }: { grants: GrantRow[] }) {
  if (!grants.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No assistants connected. Add Possessions as a connector in your assistant; it asks you to
        approve it here.
      </p>
    );
  }
  return (
    <ul className="divide-y rounded-lg border">
      {grants.map((g) => (
        <li key={g.id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium break-words">{g.clientName}</p>
            <p className="text-xs text-muted-foreground">
              {g.scopes.join(', ')} · connected {formatDate(g.createdAt)}
              {g.lastUsedAt && <> · last used {formatDate(g.lastUsedAt)}</>}
            </p>
          </div>
          <RevokeButton url={`/api/oauth/grants/${g.id}`} what={g.clientName} />
        </li>
      ))}
    </ul>
  );
}
