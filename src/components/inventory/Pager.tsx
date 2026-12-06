import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The Next link of a paged screen: same path and query, the page's `nextCursor` as `?cursor=`. */
export function Pager({
  path,
  query = {},
  nextCursor,
}: {
  path: string;
  query?: Record<string, string | undefined>;
  nextCursor?: string;
}) {
  if (!nextCursor) return null;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
  params.set('cursor', nextCursor);
  return (
    <div className="mt-6 flex justify-end">
      <Button asChild variant="outline" className="h-11">
        <Link href={`${path}?${params}`}>
          Next
          <ChevronRight aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );
}
