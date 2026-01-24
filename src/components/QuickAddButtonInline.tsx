'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuickAddFlow } from './QuickAddFlow';
import { cn } from '@/lib/utils';

interface QuickAddButtonInlineProps {
  className?: string;
  defaultLocationId?: string;
  defaultAreaId?: string;
}

/**
 * QuickAddButtonInline - Inline button for Quick Add in action bars
 *
 * UX-002: Quick capture mode - accessible from dashboard Quick Actions
 *
 * Unlike the FAB (QuickAddButton), this is an inline button that fits
 * in button groups like the Quick Actions section.
 */
export function QuickAddButtonInline({
  className,
  defaultLocationId,
  defaultAreaId,
}: QuickAddButtonInlineProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  const handleOpen = useCallback(() => {
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleSuccess = useCallback(() => {
    router.refresh();
  }, [router]);

  return (
    <>
      <Button onClick={handleOpen} className={cn('min-h-[44px]', className)}>
        <Zap className="mr-2 h-4 w-4" aria-hidden="true" />
        Quick Add
      </Button>
      <QuickAddFlow
        isOpen={isOpen}
        onClose={handleClose}
        onSuccess={handleSuccess}
        defaultLocationId={defaultLocationId}
        defaultAreaId={defaultAreaId}
      />
    </>
  );
}
