import Link from 'next/link';
import { Box, Home, LayoutGrid } from 'lucide-react';
import { placePath } from '@/mcp/present';
import type { PlaceKind } from '@/domain/types';

export type PlaceNode = {
  id: string;
  kind: PlaceKind;
  parentId: string | null;
  name: string;
  itemCount: number;
  children: PlaceNode[];
};

const ICON = { location: Home, area: LayoutGrid, container: Box } as const;

/** Places with the number of items at or beneath each; every name links to its place screen. */
export function PlaceTree({ nodes, nested = false }: { nodes: PlaceNode[]; nested?: boolean }) {
  return (
    <ul className={nested ? 'ml-4 border-l pl-2' : 'space-y-0.5'}>
      {nodes.map((n) => {
        const Icon = ICON[n.kind];
        return (
          <li key={n.id}>
            <Link
              href={placePath(n)}
              className="flex min-h-10 items-center gap-2 rounded-md px-2 text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{n.name}</span>{' '}
              <span className="text-xs tabular-nums text-muted-foreground">
                {n.itemCount}
                <span className="sr-only">{n.itemCount === 1 ? ' item' : ' items'}</span>
              </span>
            </Link>
            {n.children.length > 0 && <PlaceTree nodes={n.children} nested />}
          </li>
        );
      })}
    </ul>
  );
}
