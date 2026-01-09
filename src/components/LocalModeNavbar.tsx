'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Package,
  Home,
  Building2,
  Archive,
  Truck,
  Shield,
  MessageSquare,
  BarChart3,
  Cloud,
  Menu,
  Smartphone,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

export function LocalModeNavbar() {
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
            {/* Local mode indicator */}
            <Badge variant="outline" className="hidden sm:flex items-center gap-1.5">
              <Smartphone className="h-3 w-3" />
              Local only
            </Badge>

            <Button asChild variant="ghost" size="sm" className="hidden md:flex">
              <Link href="/auth/signin">
                <Cloud className="h-4 w-4 mr-2" />
                Sign in to sync
              </Link>
            </Button>

            {/* Mobile menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild className="md:hidden">
                <Button variant="ghost" size="icon" aria-label="Open menu">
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
                <DropdownMenuItem asChild>
                  <Link href="/auth/signin" className="flex items-center gap-2">
                    <Cloud className="h-4 w-4" />
                    Sign in to sync
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </nav>
  );
}
