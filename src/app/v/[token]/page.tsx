import { LocalTime } from '@/components/LocalTime';
import { notFound } from 'next/navigation';
import { FileText, Package } from 'lucide-react';
import { coverPhotoIds, getHistory, getItem, getPlace, searchItems } from '@/domain';
import type { ViewLinkRow } from '@/db/schema';
import { found } from '@/lib/screen';
import { cleanText, NAME_MAX, presentItem, presentPlace, TEXT_MAX } from '@/mcp/present';
import { resolveViewLink } from '@/services/links';
import { History } from '@/components/item/History';

export const metadata = { title: 'Shared view', robots: { index: false, follow: false } };

type FileUrl = (fileId: string, thumbnail?: boolean) => string;

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/**
 * R16: one view of one user's inventory, read-only, opened by its token alone: no session, no app nav,
 * no forms, no undo. Unknown, expired and revoked tokens are the same 404.
 */
export default async function ViewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await resolveViewLink(token);
  if (!link) notFound();
  const fileUrl: FileUrl = (id, thumbnail = false) =>
    `/api/v/${token}/files/${id}${thumbnail ? '?thumbnail=1' : ''}`;

  return (
    <div className="mx-auto min-h-dvh max-w-3xl space-y-8 px-4 py-6 sm:px-6">
      <header
        role="note"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-muted/50 px-4 py-3 text-sm"
      >
        <span className="font-medium">Read-only shared view</span>
        <span className="text-muted-foreground">
          Link expires <LocalTime value={link.expiresAt} />
        </span>
        <a href="/auth/signin" className="ml-auto text-primary underline-offset-4 hover:underline">
          Owner? Sign in
        </a>
      </header>
      <main className="space-y-8">
        <View link={link} fileUrl={fileUrl} />
      </main>
    </div>
  );
}

function View({ link, fileUrl }: { link: ViewLinkRow; fileUrl: FileUrl }) {
  switch (link.view) {
    case 'place':
      return <PlaceView userId={link.userId} placeId={link.targetId as string} fileUrl={fileUrl} />;
    case 'item':
      return <ItemView userId={link.userId} itemId={link.targetId as string} fileUrl={fileUrl} />;
    case 'search':
      return <SearchView userId={link.userId} query={link.query as string} />;
    case 'activity':
      return <ActivityView userId={link.userId} />;
  }
}

function Heading({ title, path }: { title: string; path?: string }) {
  return (
    <div className="space-y-1">
      <h1 className="text-2xl font-semibold break-words">{title}</h1>
      {path && <p className="text-sm text-muted-foreground break-words">{path}</p>}
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="text-lg font-medium">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function PlaceView({
  userId,
  placeId,
  fileUrl,
}: {
  userId: string;
  placeId: string;
  fileUrl: FileUrl;
}) {
  const r = await found(getPlace(userId, placeId));
  const place = presentPlace(r.place);
  const items = r.items.map(presentItem);
  const covers = await coverPhotoIds(
    userId,
    items.map((i) => i.id)
  );
  return (
    <>
      <Heading title={place.name} path={place.path} />
      {r.children.length > 0 && (
        <Section id="places-heading" title="Places">
          <ul className="divide-y rounded-lg border">
            {r.children.map(presentPlace).map((c) => (
              <li key={c.id} className="p-3 text-sm break-words">
                {c.name}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section id="items-heading" title="Items">
        {items.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {items.map((i) => {
              const cover = covers.get(i.id);
              return (
                <li key={i.id} className="overflow-hidden rounded-lg border bg-card">
                  <div className="flex aspect-square items-center justify-center bg-muted">
                    {cover ? (
                      <a href={fileUrl(cover)} className="block size-full">
                        <img
                          src={fileUrl(cover, true)}
                          alt={`Photo of ${i.name}`}
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      </a>
                    ) : (
                      <Package className="size-10 text-muted-foreground" aria-hidden="true" />
                    )}
                  </div>
                  <p className="truncate p-2 text-sm font-medium">{i.name}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No items directly in this place.</p>
        )}
      </Section>
    </>
  );
}

async function ItemView({
  userId,
  itemId,
  fileUrl,
}: {
  userId: string;
  itemId: string;
  fileUrl: FileUrl;
}) {
  const raw = await found(getItem(userId, itemId));
  const item = presentItem(raw);
  const history = await getHistory(userId, { itemId: item.id });
  const photos = raw.files.filter((f) => f.kind === 'photo');
  const documents = raw.files.filter((f) => f.kind !== 'photo');
  const details: Array<[string, React.ReactNode]> = [
    ['Category', item.category ?? '—'],
    ['Value', item.value === null ? '—' : number.format(item.value)],
    ['Quantity', item.quantity],
    ['State', item.state.charAt(0) + item.state.slice(1).toLowerCase()],
    ['Place', item.path || 'No place'],
  ];
  return (
    <>
      <div className="space-y-3">
        <Heading title={item.name} />
        {item.description && (
          <p className="whitespace-pre-line text-muted-foreground break-words">
            {item.description}
          </p>
        )}
      </div>
      {photos.length > 0 && (
        <Section id="photos-heading" title="Photos">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((f, n) => (
              <li key={f.id}>
                <a href={fileUrl(f.id)} className="block overflow-hidden rounded-md border">
                  <img
                    src={fileUrl(f.id, Boolean(f.thumbnailUrl))}
                    alt={`Photo ${n + 1} of ${photos.length}, full size`}
                    loading="lazy"
                    className="aspect-square size-full object-cover"
                  />
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section id="details-heading" title="Details">
        <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 text-sm">
          {details.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      {documents.length > 0 && (
        <Section id="documents-heading" title="Documents">
          <ul className="divide-y rounded-lg border">
            {documents.map((f) => (
              <li key={f.id}>
                <a
                  href={fileUrl(f.id)}
                  className="flex items-center gap-2 p-3 text-sm text-primary"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  <span className="break-all">
                    {f.filename ? cleanText(f.filename, NAME_MAX) : f.kind} · {f.mimeType}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section id="history-heading" title="History">
        <History changes={history.changes} readOnly />
      </Section>
    </>
  );
}

const SEARCH_LIMIT = 100;

async function SearchView({ userId, query }: { userId: string; query: string }) {
  const { items } = await searchItems(userId, { query, limit: SEARCH_LIMIT });
  return (
    <>
      <Heading title={`Search: ${cleanText(query, TEXT_MAX)}`} />
      {items.length ? (
        <ul className="divide-y rounded-lg border">
          {items.map(presentItem).map((i) => (
            <li key={i.id} className="space-y-0.5 p-3">
              <p className="text-sm font-medium break-words">{i.name}</p>
              <p className="text-xs text-muted-foreground break-words">{i.path || 'No place'}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No items match.</p>
      )}
    </>
  );
}

async function ActivityView({ userId }: { userId: string }) {
  const { changes } = await getHistory(userId, { limit: 50 });
  return (
    <>
      <Heading title="Recent activity" />
      {changes.length ? (
        <History changes={changes} readOnly />
      ) : (
        <p className="text-sm text-muted-foreground">No changes yet.</p>
      )}
    </>
  );
}
