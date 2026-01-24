'use client';

import { useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Search, Zap, MapPin, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuickAddFlow } from './QuickAddFlow';

/**
 * BottomNavWithQuickAdd - Mobile bottom navigation with Quick Add integration
 *
 * UX-002: Quick capture mode - Quick Add accessible from bottom nav in 1 tap
 *
 * The center "Add" button opens the QuickAddFlow modal directly,
 * providing camera access immediately without navigating to /items/new.
 */
export function BottomNavWithQuickAdd() {
  const pathname = usePathname();
  const router = useRouter();
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  const handleQuickAddOpen = useCallback(() => {
    setIsQuickAddOpen(true);
  }, []);

  const handleQuickAddClose = useCallback(() => {
    setIsQuickAddOpen(false);
  }, []);

  const handleQuickAddSuccess = useCallback(() => {
    router.refresh();
  }, [router]);

  const isActive = (href: string) => {
    if (href === '/') {
      return pathname === '/';
    }
    return pathname.startsWith(href);
  };

  const navItems = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/search', label: 'Search', icon: Search },
    { href: '/locations', label: 'Locations', icon: MapPin },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden"
        role="navigation"
        aria-label="Main navigation"
      >
        <ul className="flex items-center justify-around h-16 px-2">
          {/* First two nav items */}
          {navItems.slice(0, 2).map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] py-2 transition-colors ${
                    active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="mt-1 text-xs font-medium">{item.label}</span>
                </Link>
              </li>
            );
          })}

          {/* Center Quick Add button */}
          <li className="flex-1 flex justify-center">
            <Button
              size="icon"
              className="min-h-[44px] min-w-[44px] -mt-4 rounded-full shadow-lg"
              onClick={handleQuickAddOpen}
              aria-label="Quick Add - snap a photo to add item fast"
            >
              <Zap className="h-6 w-6" aria-hidden="true" />
            </Button>
          </li>

          {/* Last two nav items */}
          {navItems.slice(2).map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] py-2 transition-colors ${
                    active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="mt-1 text-xs font-medium">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Quick Add Flow Modal */}
      <QuickAddFlow
        isOpen={isQuickAddOpen}
        onClose={handleQuickAddClose}
        onSuccess={handleQuickAddSuccess}
      />
    </>
  );
}
