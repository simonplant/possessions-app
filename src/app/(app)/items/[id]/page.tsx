import Link from 'next/link';
import { FileText } from 'lucide-react';
import { getHistory, getItem, getPlace } from '@/domain';
import { cleanText, NAME_MAX, placePath, presentItem } from '@/mcp/present';
import { formatDate } from '@/lib/dates';
import { found, paged, param, screenUserId, type SearchParams } from '@/lib/screen';
import { History } from '@/components/item/History';
import { ItemEditForm } from '@/components/item/ItemEditForm';
import { Pager } from '@/components/inventory/Pager';

const STATE_LABEL = {
  ACTIVE: 'Active',
  LOANED: 'Loaned',
  SOLD: 'Sold',
  DONATED: 'Donated',
  DISPOSED: 'Disposed',
  UNKNOWN: 'Unknown',
} as const;

const DESCRIPTION_MAX = 10_000;

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** R13 Item: photos, details, documents and history; light edits; undo per history row. */
export default async function ItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const userId = await screenUserId();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const raw = await found(getItem(userId, id));
  const item = presentItem(raw);
  // The domain's limit, not the presenter's: an edit must start from the whole text.
  const description = raw.description === null ? null : cleanText(raw.description, DESCRIPTION_MAX);
  const cursor = param(sp.cursor);
  const history = await paged(getHistory(userId, { itemId: item.id, ...(cursor && { cursor }) }));
  const photos = raw.files.filter((f) => f.kind === 'photo');
  const documents = raw.files.filter((f) => f.kind !== 'photo');
  const placeHref = raw.placeId
    ? placePath((await getPlace(userId, raw.placeId)).place)
    : undefined;

  const details: Array<[string, React.ReactNode]> = [
    ['Category', item.category ?? '—'],
    ['Value', item.value === null ? '—' : number.format(item.value)],
    ['Quantity', item.quantity],
    [
      'State',
      [
        STATE_LABEL[item.state],
        item.counterparty && ` · ${item.counterparty}`,
        item.dueDate && ` · due ${formatDate(item.dueDate)}`,
      ],
    ],
    [
      'Place',
      placeHref ? (
        <Link href={placeHref} className="text-primary underline-offset-4 hover:underline">
          {item.path}
        </Link>
      ) : (
        item.path || 'No place'
      ),
    ],
  ];

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold break-words">{item.name}</h1>
        {description && (
          <p className="whitespace-pre-line text-muted-foreground break-words">{description}</p>
        )}
        <ItemEditForm
          key={item.updatedAt}
          itemId={item.id}
          initial={{
            name: item.name,
            category: item.category ?? '',
            description: description ?? '',
            value: item.value === null ? '' : String(item.value),
          }}
        />
      </div>

      {photos.length > 0 && (
        <section aria-labelledby="photos-heading" className="space-y-2">
          <h2 id="photos-heading" className="text-lg font-medium">
            Photos
          </h2>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((f, n) => (
              <li key={f.id}>
                <a
                  href={f.url}
                  className="block overflow-hidden rounded-md border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <img
                    src={f.thumbnailUrl ?? f.url}
                    alt={`Photo ${n + 1} of ${photos.length}, full size`}
                    loading="lazy"
                    className="aspect-square size-full object-cover"
                  />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="details-heading" className="space-y-2">
        <h2 id="details-heading" className="text-lg font-medium">
          Details
        </h2>
        <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 text-sm">
          {details.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {documents.length > 0 && (
        <section aria-labelledby="documents-heading" className="space-y-2">
          <h2 id="documents-heading" className="text-lg font-medium">
            Documents
          </h2>
          <ul className="space-y-1">
            {documents.map((f) => (
              <li key={f.id}>
                <a
                  href={f.url}
                  className="inline-flex min-h-10 items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  {f.filename ? cleanText(f.filename, NAME_MAX) : `${f.kind} (${f.mimeType})`}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="history-heading" className="space-y-2">
        <h2 id="history-heading" className="text-lg font-medium">
          History
        </h2>
        {'error' in history ? (
          <p role="alert" className="text-sm">
            {history.error}
          </p>
        ) : (
          <>
            <History changes={history.data.changes} />
            <Pager path={`/items/${item.id}`} nextCursor={history.data.nextCursor} />
          </>
        )}
      </section>
    </div>
  );
}
