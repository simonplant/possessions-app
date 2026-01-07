'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';

export function Navbar({ user }: { user?: { name?: string | null; email?: string | null } }) {
  const pathname = usePathname();

  const isActive = (path: string) => {
    if (path.startsWith('/analytics')) {
      return pathname?.startsWith('/analytics') ? 'bg-blue-700' : 'hover:bg-blue-600';
    }
    if (path.startsWith('/insurance')) {
      return pathname?.startsWith('/insurance') ? 'bg-blue-700' : 'hover:bg-blue-600';
    }
    return pathname === path ? 'bg-blue-700' : 'hover:bg-blue-600';
  };

  return (
    <nav className="bg-blue-500 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center space-x-8">
            <Link href="/" className="text-xl font-bold">
              📦 Possessions
            </Link>

            <div className="hidden md:flex space-x-4">
              <Link
                href="/"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/')}`}
              >
                Dashboard
              </Link>
              <Link
                href="/items"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/items')}`}
              >
                Items
              </Link>
              <Link
                href="/properties"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/properties')}`}
              >
                Properties
              </Link>
              <Link
                href="/containers"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/containers')}`}
              >
                Containers
              </Link>
              <Link
                href="/moves"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/moves')}`}
              >
                Moves
              </Link>
              <Link
                href="/insurance"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/insurance')}`}
              >
                Insurance
              </Link>
              <Link
                href="/chat"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/chat')}`}
              >
                💬 Chat
              </Link>
              <Link
                href="/analytics/costs"
                className={`px-3 py-2 rounded-md text-sm font-medium ${isActive('/analytics')}`}
              >
                📊 Analytics
              </Link>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {user && (
              <>
                <span className="text-sm hidden md:block">
                  {user.name || user.email}
                </span>
                <button
                  onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                  className="px-4 py-2 rounded-md text-sm font-medium bg-blue-600 hover:bg-blue-700"
                >
                  Sign out
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
