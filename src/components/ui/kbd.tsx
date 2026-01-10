import * as React from 'react';
import { cn } from '@/lib/utils';

export interface KbdProps extends React.HTMLAttributes<HTMLElement> {
  /** The keyboard key to display */
  children: React.ReactNode;
}

/**
 * Kbd component for displaying keyboard keys.
 * Used in keyboard shortcuts help and tooltips.
 */
export function Kbd({ className, children, ...props }: KbdProps) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1.5',
        'text-xs font-medium font-mono text-muted-foreground',
        'shadow-sm',
        className
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
