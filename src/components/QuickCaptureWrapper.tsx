'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { QuickCaptureButton } from './QuickCaptureButton';
import { QuickCaptureFlow } from './QuickCaptureFlow';

interface QuickCaptureWrapperProps {
  defaultBuildingId?: string;
  defaultLocationId?: string;
}

/**
 * QuickCaptureWrapper - Client wrapper for Quick Capture FAB
 *
 * AI-CAP-001: One-tap AI capture feature
 *
 * This wrapper manages the state for the floating action button
 * and the full capture flow modal. Use this in Server Components.
 */
export function QuickCaptureWrapper({
  defaultBuildingId,
  defaultLocationId,
}: QuickCaptureWrapperProps) {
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
      <QuickCaptureButton onClick={handleOpen} />
      <QuickCaptureFlow
        isOpen={isFlowOpen}
        onClose={handleClose}
        onSuccess={handleSuccess}
        defaultBuildingId={defaultBuildingId}
        defaultLocationId={defaultLocationId}
      />
    </>
  );
}
