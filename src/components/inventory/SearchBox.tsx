import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** A GET form: `?q=` on the screen it sits on; a place screen scopes the search to that place. */
export function SearchBox({ action, q, label }: { action: string; q?: string; label: string }) {
  return (
    <form method="get" action={action} role="search" className="flex gap-2">
      <label htmlFor="q" className="sr-only">
        {label}
      </label>
      <Input id="q" name="q" type="search" defaultValue={q} placeholder={label} className="h-11" />
      <Button type="submit" className="h-11">
        <Search aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Search</span>
      </Button>
    </form>
  );
}
