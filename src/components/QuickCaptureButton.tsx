'use client';

import { Camera } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuickCaptureButtonProps {
  onClick: () => void;
  className?: string;
}

/**
 * QuickCaptureButton - Floating Action Button for one-tap AI capture
 *
 * AI-CAP-001: One-tap AI capture feature
 * Acceptance criteria: Camera opens in <500ms from tap
 *
 * This FAB provides a persistent camera button on dashboard and item list
 * for quick photo-to-item capture flow.
 */
export function QuickCaptureButton({ onClick, className }: QuickCaptureButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        // Position fixed at bottom-right with safe area padding
        'fixed bottom-20 right-4 z-50 md:bottom-6',
        // Size and shape - 56px (standard FAB size), meets 44px touch target
        'h-14 w-14 rounded-full',
        // Styling - primary color with shadow
        'bg-primary text-primary-foreground shadow-lg',
        // Hover and active states
        'hover:bg-primary/90 active:scale-95',
        // Transition for smooth interactions
        'transition-all duration-150',
        // Focus ring for accessibility
        'focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
        // Flex centering for icon
        'flex items-center justify-center',
        className
      )}
      aria-label="Quick capture - take a photo to add item"
    >
      <Camera className="h-6 w-6" />
    </button>
  );
}
