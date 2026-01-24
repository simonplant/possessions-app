'use client';

import { Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuickAddButtonProps {
  onClick: () => void;
  className?: string;
}

/**
 * QuickAddButton - Floating Action Button for quick photo + name capture
 *
 * UX-002: Quick capture mode - Photo + name only, AI fills rest later
 *
 * This FAB provides a persistent button on dashboard for ultra-fast
 * item capture (under 15 seconds).
 */
export function QuickAddButton({ onClick, className }: QuickAddButtonProps) {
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
      aria-label="Quick add - snap a photo to add item fast"
    >
      <Zap className="h-6 w-6" />
    </button>
  );
}
