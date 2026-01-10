'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SkipLinkProps {
  /** Target element ID to skip to (without #) */
  href?: string;
  /** Link text displayed to screen readers */
  children?: React.ReactNode;
  /** Additional class names */
  className?: string;
}

/**
 * SkipLink - Allows keyboard and screen reader users to skip navigation
 *
 * This component renders a visually hidden link that becomes visible on focus.
 * When activated, it moves focus to the main content area, allowing users
 * to bypass repetitive navigation elements.
 *
 * Usage:
 * ```tsx
 * <SkipLink href="main-content">Skip to main content</SkipLink>
 * <main id="main-content" tabIndex={-1}>...</main>
 * ```
 *
 * Note: The target element should have tabIndex={-1} to allow programmatic focus.
 */
export function SkipLink({
  href = 'main-content',
  children = 'Skip to main content',
  className,
}: SkipLinkProps) {
  const handleClick = React.useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      const target = document.getElementById(href);
      if (target) {
        target.focus({ preventScroll: false });
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [href]
  );

  return (
    <a
      href={`#${href}`}
      onClick={handleClick}
      className={cn(
        // Visually hidden by default
        'sr-only',
        // Visible when focused
        'focus:not-sr-only',
        'focus:absolute focus:top-4 focus:left-4 focus:z-[100]',
        'focus:px-4 focus:py-2',
        'focus:bg-background focus:text-foreground',
        'focus:border focus:rounded-md focus:shadow-lg',
        'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        'font-medium text-sm',
        className
      )}
    >
      {children}
    </a>
  );
}
