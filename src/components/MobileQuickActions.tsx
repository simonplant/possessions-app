'use client';

/**
 * Mobile Quick Actions Component
 *
 * UX-003: Mobile dashboard prioritizes actions over stats
 *
 * On mobile, this component shows primary actions prominently at the top
 * with a more compact, touch-friendly layout.
 */

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Home, Archive, Search } from 'lucide-react';
import { QuickAddButtonInline } from '@/components/QuickAddButtonInline';
import { AddItemButton } from '@/components/AddItemButton';

interface MobileQuickActionsProps {
  itemCount: number;
}

export function MobileQuickActions({ itemCount }: MobileQuickActionsProps) {
  const isNewUser = itemCount === 0;

  return (
    <Card className="md:hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base" id="mobile-quick-actions-heading">
          Quick Actions
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div
          className="grid grid-cols-2 gap-2"
          role="group"
          aria-labelledby="mobile-quick-actions-heading"
        >
          {/* Primary action - Quick Capture (Photo-first) */}
          <QuickAddButtonInline className="col-span-2 justify-center" />

          {/* Secondary actions in 2-column grid */}
          <AddItemButton className="min-h-[44px] w-full justify-center" />

          <Button variant="outline" asChild className="min-h-[44px] w-full justify-center">
            <Link href="/search">
              <Search className="mr-2 h-4 w-4" aria-hidden="true" />
              Find Item
            </Link>
          </Button>

          {!isNewUser && (
            <>
              <Button variant="outline" asChild className="min-h-[44px] w-full justify-center">
                <Link href="/locations">
                  <Home className="mr-2 h-4 w-4" aria-hidden="true" />
                  Locations
                </Link>
              </Button>

              <Button variant="outline" asChild className="min-h-[44px] w-full justify-center">
                <Link href="/containers">
                  <Archive className="mr-2 h-4 w-4" aria-hidden="true" />
                  Containers
                </Link>
              </Button>
            </>
          )}

          {isNewUser && (
            <Button variant="outline" asChild className="col-span-2 min-h-[44px] w-full justify-center">
              <Link href="/locations/new?type=home">
                <Home className="mr-2 h-4 w-4" aria-hidden="true" />
                Add Your First Location
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
