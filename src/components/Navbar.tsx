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
} from 'lucide-react';
import { SyncStatusIndicator } from '@/components/SyncStatusIndicator';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

export function Navbar({ user }: { user?: { name?: string | null; email?: string | null } }) {
  const pathname = usePathname();

  const isActive = (path: string) => {
    if (path.startsWith('/analytics')) {
      return pathname?.startsWith('/analytics');
    }
    if (path.startsWith('/insurance')) {
      return pathname?.startsWith('/insurance');
    }
    return pathname === path;
  };

  const navItems = [
    { href: '/', label: 'Dashboard', icon: Home },
    { href: '/items', label: 'Items', icon: Package },
    { href: '/properties', label: 'Properties', icon: Building2 },
    { href: '/containers', label: 'Containers', icon: Archive },
    { href: '/moves', label: 'Moves', icon: Truck },
    { href: '/insurance', label: 'Insurance', icon: Shield },
    { href: '/chat', label: 'Chat', icon: MessageSquare },
    { href: '/analytics/costs', label: 'Analytics', icon: BarChart3 },
  ];

  return (
    <nav className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <Package className="h-5 w-5" />
              <span>Possessions</span>
            </Link>

            <div className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                      isActive(item.href)
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <>
                <SyncStatusIndicator userId={user.email || undefined} />
                <span className="text-sm text-muted-foreground hidden md:block">
                  {user.name || user.email}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                  className="hidden md:flex"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </Button>

                {/* Mobile menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild className="md:hidden">
                    <Button variant="ghost" size="icon">
                      <Menu className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <DropdownMenuItem key={item.href} asChild>
                          <Link href={item.href} className="flex items-center gap-2">
                            <Icon className="h-4 w-4" />
                            {item.label}
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                      className="text-destructive"
                    >
                      <LogOut className="h-4 w-4 mr-2" />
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
