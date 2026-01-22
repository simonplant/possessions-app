'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuickCaptureFlow } from '@/components/QuickCaptureFlow';

interface AddItemButtonProps {
  defaultLocationId?: string;
  defaultAreaId?: string;
  variant?: 'default' | 'outline' | 'ghost';
  className?: string;
}

/**
 * AddItemButton - AI-first Add Item button
 *
 * AI-CAP-001: One-tap AI capture - Photo to complete item in 10 seconds
 *
 * Primary action: Triggers camera/AI flow DIRECTLY (no dropdown).
 * The QuickCaptureFlow provides 'Add manually' escape hatch via Edit button.
 *
 * Acceptance Criteria:
 * - Primary 'Add Item' button triggers camera/AI flow, NOT empty form
 * - 'Add manually' option available for users who want empty form
 * - Mobile: camera opens directly
 * - Desktop: file picker acceptable
 */
export function AddItemButton({
  defaultLocationId,
  defaultAreaId,
  variant = 'default',
  className,
}: AddItemButtonProps) {
  const router = useRouter();
  const [isFlowOpen, setIsFlowOpen] = useState(false);

  const handleClick = useCallback(() => {
    setIsFlowOpen(true);
  }, []);

  const handleCloseCapture = useCallback(() => {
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
      <Button variant={variant} className={className} onClick={handleClick}>
        <Camera className="h-4 w-4 mr-2" />
        Add Item
      </Button>

      <QuickCaptureFlow
        isOpen={isFlowOpen}
        onClose={handleCloseCapture}
        onSuccess={handleSuccess}
        defaultLocationId={defaultLocationId}
        defaultAreaId={defaultAreaId}
      />
    </>
  );
}
