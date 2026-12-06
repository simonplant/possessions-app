import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { Nav } from '@/components/Nav';
import { SkipLink } from '@/components/SkipLink';
import { Toaster } from '@/components/ui/sonner';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect('/auth/signin');

  return (
    <div className="min-h-screen bg-background">
      <SkipLink href="main-content">Skip to main content</SkipLink>
      <Nav />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-6 outline-none sm:py-8"
      >
        {children}
      </main>
      <Toaster position="bottom-center" richColors closeButton />
    </div>
  );
}
