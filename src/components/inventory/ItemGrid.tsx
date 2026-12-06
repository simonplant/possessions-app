import Link from 'next/link';
import {
  BookOpen,
  CookingPot,
  Lamp,
  Laptop,
  Package,
  Shirt,
  Sofa,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { itemPath } from '@/mcp/present';

export type Tile = { id: string; name: string; category: string | null; path: string };

const GLYPHS: Array<[RegExp, LucideIcon]> = [
  [/tool|hardware|garden/i, Wrench],
  [/electronic|computer|tech|gadget/i, Laptop],
  [/kitchen|cook|appliance/i, CookingPot],
  [/furniture/i, Sofa],
  [/cloth|apparel|fashion/i, Shirt],
  [/book|media/i, BookOpen],
  [/light|lamp/i, Lamp],
];
const glyphFor = (category: string | null) =>
  GLYPHS.find(([re]) => category && re.test(category))?.[1] ?? Package;

/** Items as photo tiles: thumbnail (or a category glyph), name and place path, each linking to the item. */
export function ItemGrid({ items, covers }: { items: Tile[]; covers: Map<string, string> }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((i) => {
        const cover = covers.get(i.id);
        const Glyph = glyphFor(i.category);
        return (
          <li key={i.id}>
            <Link
              href={itemPath(i.id)}
              className="group block overflow-hidden rounded-lg border bg-card outline-none transition-shadow hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <div className="flex aspect-square items-center justify-center bg-muted">
                {cover ? (
                  <img src={cover} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <Glyph className="size-10 text-muted-foreground" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-0.5 p-2">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className="truncate text-xs text-muted-foreground">{i.path || 'No place'}</p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
