'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { History, LogOut, Package, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/', label: 'Inventory', icon: Package },
  { href: '/activity', label: 'Activity', icon: History },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

const isCurrent = (pathname: string, href: string) =>
  href === '/'
    ? pathname === '/' || /^\/(items|locations|containers)\//.test(pathname)
    : pathname.startsWith(href);

const item =
  'inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm whitespace-nowrap sm:gap-2 sm:px-3 font-medium transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50';

/** The app's one nav: Inventory, Activity, Settings and sign-out. */
export function Nav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
        <span className="mr-auto hidden font-display text-xl sm:inline">Possessions</span>
        <nav aria-label="Main" className="w-full sm:w-auto">
          <ul className="flex items-center justify-between gap-1 sm:justify-end">
            {LINKS.map(({ href, label, icon: Icon }) => {
              const current = isCurrent(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      item,
                      current ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                className={cn(item, 'text-muted-foreground')}
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Sign out</span>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
