'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Camera, Edit, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
 * Primary action triggers camera/AI flow. Dropdown provides:
 * - AI Capture (camera) - primary action
 * - Add Manually - escape hatch for empty form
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

  const handleOpenCapture = useCallback(() => {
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

  const handleAddManually = useCallback(() => {
    router.push('/items/new?mode=manual');
  }, [router]);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant={variant} className={className}>
            <Plus className="h-4 w-4 mr-2" />
            Add Item
            <ChevronDown className="h-3 w-3 ml-1 opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={handleOpenCapture}>
            <Camera className="h-4 w-4 mr-2" />
            AI Capture
            <span className="ml-2 text-xs text-muted-foreground">(Recommended)</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleAddManually}>
            <Edit className="h-4 w-4 mr-2" />
            Add Manually
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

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
