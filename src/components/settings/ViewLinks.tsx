import { LocalTime } from '@/components/LocalTime';
import { RevokeButton } from './RevokeButton';

export type ViewLinkItem = {
  id: string;
  view: 'place' | 'item' | 'search' | 'activity';
  target: string;
  clientName: string;
  createdAt: Date;
  expiresAt: Date;
};

const VIEW_LABEL = {
  place: 'Place',
  item: 'Item',
  search: 'Search',
  activity: 'Activity',
} as const;

/** R13 R16: live read-only links assistants made; revoke one or all. */
export function ViewLinks({ links }: { links: ViewLinkItem[] }) {
  if (!links.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No active view links. An assistant can make a read-only link to one place, item, search or
        your activity; it appears here until it expires.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-lg border">
        {links.map((l) => (
          <li key={l.id} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1 text-sm">
              <p className="break-words">
                <span className="font-medium">{VIEW_LABEL[l.view]} view</span> · {l.target}
              </p>
              <p className="text-xs text-muted-foreground">
                created by {l.clientName} · <LocalTime value={l.createdAt} /> · expires{' '}
                <LocalTime value={l.expiresAt} />
              </p>
            </div>
            <RevokeButton
              url={`/api/view-links/${l.id}`}
              what={`the ${VIEW_LABEL[l.view].toLowerCase()} view link`}
            />
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <RevokeButton url="/api/view-links" what="all view links" label="Revoke all" />
      </div>
    </div>
  );
}
