import { auth } from '@/lib/auth/config';
import { Navbar } from '@/components/Navbar';
import { BottomNav } from '@/components/BottomNav';
import { LocalModeGate } from '@/components/LocalModeGate';
import { LocalModeNavbar } from '@/components/LocalModeNavbar';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const hasSession = !!session?.user;

  return (
    <LocalModeGate hasSession={hasSession}>
      <div className="min-h-screen bg-background">
        {hasSession ? <Navbar user={session.user} /> : <LocalModeNavbar />}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 md:pb-8">
          {children}
        </main>
        <BottomNav />
      </div>
    </LocalModeGate>
  );
}
