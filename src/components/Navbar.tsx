'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import {
  Package,
  Home,
  Building2,
  Archive,
  Truck,
  Shield,
  MessageSquare,
  BarChart3,
  LogOut,
  Menu,
  Keyboard,
  Search,
  MoreHorizontal,
} from 'lucide-react';
import { SyncStatusIndicator } from '@/components/SyncStatusIndicator';
import { PendingActionsBadge } from '@/components/PendingActionsBadge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useKeyboardShortcutsContext } from '@/contexts/KeyboardShortcutsContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';

export function Navbar({ user }: { user?: { name?: string | null; email?: string | null } }) {
  const pathname = usePathname();
  const { openHelp } = useKeyboardShortcutsContext();
  const { powerUserMode } = useUserPreferences();

  const isActive = (path: string) => {
    if (path.startsWith('/analytics')) {
      return pathname?.startsWith('/analytics');
    }
    if (path.startsWith('/insurance')) {
      return pathname?.startsWith('/insurance');
    }
    if (path.startsWith('/moves')) {
      return pathname?.startsWith('/moves');
    }
    if (path.startsWith('/chat')) {
      return pathname?.startsWith('/chat');
    }
    if (path.startsWith('/containers')) {
      return pathname?.startsWith('/containers');
    }
    return pathname === path;
  };

  // UX-SIMPLE-001: Primary nav items shown in main bar (5 max)
  const primaryNavItems = [
    { href: '/', label: 'Dashboard', icon: Home },
    { href: '/items', label: 'Items', icon: Package },
    { href: '/locations', label: 'Locations', icon: Building2 },
    { href: '/search', label: 'Search', icon: Search },
  ];

  // UX-SIMPLE-001: Advanced nav items shown in "More" dropdown
  const moreNavItems = [
    { href: '/containers', label: 'Containers', icon: Archive },
    { href: '/moves', label: 'Moves', icon: Truck },
    { href: '/insurance', label: 'Insurance', icon: Shield },
    { href: '/chat', label: 'Chat', icon: MessageSquare },
    { href: '/analytics/costs', label: 'Analytics', icon: BarChart3 },
  ];

  // For mobile menu - show all items
  const allNavItems = [...primaryNavItems, ...moreNavItems];

  // Check if any "More" item is currently active
  const isMoreActive = moreNavItems.some((item) => isActive(item.href));

  return (
    <nav
      className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60"
      role="navigation"
      aria-label="Primary navigation"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold"
              aria-label="Possessions - Home"
            >
              <Package className="h-5 w-5" aria-hidden="true" />
              <span>Possessions</span>
            </Link>

            <div
              className="hidden md:flex items-center gap-1"
              role="menubar"
              aria-label="Main menu"
            >
              {/* UX-SIMPLE-001: Primary navigation items */}
              {primaryNavItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    role="menuitem"
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors min-h-[44px] ${
                      active
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}

              {/* UX-SIMPLE-001: Power users see all nav items inline */}
              {powerUserMode ? (
                // Power user mode: show all items inline
                moreNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors min-h-[44px] ${
                        active
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {item.label}
                    </Link>
                  );
                })
              ) : (
                // Simplified mode: show "More" dropdown
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      role="menuitem"
                      aria-haspopup="true"
                      className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors min-h-[44px] ${
                        isMoreActive
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                      }`}
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      More
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    {moreNavItems.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      return (
                        <DropdownMenuItem key={item.href} asChild>
                          <Link
                            href={item.href}
                            className="flex items-center gap-2"
                            aria-current={active ? 'page' : undefined}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {item.label}
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Pending actions badge - shows when AI agents have requested actions (INT-004) */}
            {user && <PendingActionsBadge className="hidden sm:flex" />}

            {/* Keyboard shortcuts button - visible on desktop */}
            <Button
              variant="ghost"
              size="icon"
              onClick={openHelp}
              className="hidden md:flex min-h-[44px] min-w-[44px]"
              aria-label="Keyboard shortcuts (press ? for help)"
              title="Keyboard shortcuts (Ctrl+/)"
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </Button>

            {user && (
              <>
                <SyncStatusIndicator userId={user.email || undefined} />
                <span
                  className="text-sm text-muted-foreground hidden md:block"
                  aria-label={`Signed in as ${user.name || user.email}`}
                >
                  {user.name || user.email}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                  className="hidden md:flex min-h-[44px]"
                  aria-label="Sign out of your account"
                >
                  <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
                  Sign out
                </Button>

                {/* Mobile menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild className="md:hidden">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Open navigation menu"
                      className="min-h-[44px] min-w-[44px]"
                    >
                      <Menu className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-56"
                    role="menu"
                    aria-label="Navigation menu"
                  >
                    {allNavItems.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      return (
                        <DropdownMenuItem key={item.href} asChild role="menuitem">
                          <Link
                            href={item.href}
                            className="flex items-center gap-2"
                            aria-current={active ? 'page' : undefined}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {item.label}
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={openHelp} role="menuitem">
                      <Keyboard className="h-4 w-4 mr-2" aria-hidden="true" />
                      Keyboard shortcuts
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                      className="text-destructive"
                      role="menuitem"
                    >
                      <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
