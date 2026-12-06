import Link from 'next/link';
import { Package } from 'lucide-react';
import { PUBLIC_LINKS } from '@/lib/public-links';

/** Policies, support and docs (R24): no session, no app nav. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-muted/50">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Package className="size-4" aria-hidden="true" />
            </span>
            Possessions
          </Link>
          <Link
            href="/auth/signin"
            className="ml-auto text-sm text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      <footer className="mx-auto w-full max-w-3xl px-4 pb-8 sm:px-6">
        <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {PUBLIC_LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="hover:text-foreground">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}
