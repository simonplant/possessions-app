'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { QuickAddFlow } from './QuickAddFlow';
import { QuickAddButton } from './QuickAddButton';

interface QuickAddWrapperProps {
  defaultLocationId?: string;
  defaultAreaId?: string;
}

/**
 * QuickAddWrapper - Client wrapper for Quick Add FAB
 *
 * UX-002: Quick capture mode - Photo + name only
 *
 * This wrapper manages the state for the floating action button
 * and the quick add flow modal. Use this in Server Components.
 */
export function QuickAddWrapper({
  defaultLocationId,
  defaultAreaId,
}: QuickAddWrapperProps) {
  const router = useRouter();
  const [isFlowOpen, setIsFlowOpen] = useState(false);

  const handleOpen = useCallback(() => {
    setIsFlowOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsFlowOpen(false);
  }, []);

  const handleSuccess = useCallback(
    (_itemId: string) => {
      // Refresh the page data after successful capture
      router.refresh();
    },
    [router]
  );

  return (
    <>
      <QuickAddButton onClick={handleOpen} />
      <QuickAddFlow
        isOpen={isFlowOpen}
        onClose={handleClose}
        onSuccess={handleSuccess}
        defaultLocationId={defaultLocationId}
        defaultAreaId={defaultAreaId}
      />
    </>
  );
}
