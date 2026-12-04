import { redirect } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';
import { auth } from '@/lib/auth/config';
import { Navbar } from '@/components/Navbar';
import { BottomNavWithQuickAdd } from '@/components/BottomNavWithQuickAdd';
import { SkipLink } from '@/components/SkipLink';
import { Toaster } from '@/components/ui/sonner';
import { UndoToastProvider } from '@/contexts/UndoToastContext';
import { KeyboardShortcutsProvider } from '@/contexts/KeyboardShortcutsContext';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) {
    redirect('/auth/signin');
  }

  return (
    <SessionProvider session={session}>
      <UndoToastProvider>
        <KeyboardShortcutsProvider>
          <div className="min-h-screen bg-background">
            {/* Skip link for keyboard/screen reader users - AC5 */}
            <SkipLink href="main-content">Skip to main content</SkipLink>

            {/* Header landmark with navigation - AC7 */}
            <header role="banner">
              <Navbar user={session.user} />
            </header>

            {/* Main content landmark - AC7 */}
            <main
              id="main-content"
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 md:pb-8"
              tabIndex={-1}
              aria-label="Main content"
            >
              {children}
            </main>

            {/* Footer navigation landmark - UX-002: Quick Add in bottom nav */}
            <footer role="contentinfo" className="md:hidden">
              <BottomNavWithQuickAdd />
            </footer>
          </div>

          {/* Toast notifications for undo and other actions */}
          <Toaster
            position="bottom-center"
            expand={false}
            richColors
            closeButton
            duration={10000}
          />
        </KeyboardShortcutsProvider>
      </UndoToastProvider>
    </SessionProvider>
  );
}
