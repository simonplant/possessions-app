import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Base skeleton component with pulse animation
 * Use to create loading placeholders that match your content structure
 *
 * When prefers-reduced-motion is enabled (via OS setting or manual override),
 * the animation is reduced to a subtle opacity pulse defined in globals.css.
 *
 * @see A11-006: Reduced motion mode
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      data-testid="skeleton"
      className={cn('animate-pulse rounded-md bg-muted', className)}
      aria-hidden="true"
      {...props}
    />
  );
}

/**
 * Skeleton for Card component - matches Card styling
 */
function CardSkeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-skeleton"
      className={cn('bg-card rounded-xl border py-6 shadow-sm space-y-4', className)}
      {...props}
    >
      <div className="px-6 space-y-2">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <div className="px-6">
        <Skeleton className="h-8 w-full" />
      </div>
    </div>
  );
}

/**
 * Skeleton for stat cards - matches dashboard stat card styling
 */
function StatCardSkeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="stat-card-skeleton"
      className={cn('bg-card rounded-xl border py-6 shadow-sm', className)}
      {...props}
    >
      <div className="px-6 pb-2 flex items-center justify-between">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-4 rounded" />
      </div>
      <div className="px-6 space-y-1">
        <Skeleton className="h-8 w-16" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
}

/**
 * Skeleton for list items with optional image
 */
function ListItemSkeleton({
  showImage = true,
  className,
  ...props
}: React.ComponentProps<'div'> & { showImage?: boolean }) {
  return (
    <div
      data-slot="list-item-skeleton"
      className={cn('flex items-center gap-4 p-3 rounded-lg', className)}
      {...props}
    >
      {showImage && <Skeleton className="h-12 w-12 rounded-lg shrink-0" />}
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="h-6 w-16 rounded-full" />
    </div>
  );
}

/**
 * Skeleton for property/container cards in grid layout
 */
function GridCardSkeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="grid-card-skeleton"
      className={cn('bg-card rounded-xl border py-6 shadow-sm h-full', className)}
      {...props}
    >
      <div className="px-6 pb-3">
        <div className="flex items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      </div>
      <div className="px-6 space-y-3">
        <Skeleton className="h-3 w-full" />
        <div className="flex gap-1">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-8 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton for form fields
 */
function FormFieldSkeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="form-field-skeleton" className={cn('space-y-2', className)} {...props}>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-9 w-full rounded-md" />
    </div>
  );
}

/**
 * Skeleton for page header with title and action button
 */
function PageHeaderSkeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="page-header-skeleton"
      className={cn('flex items-center justify-between', className)}
      {...props}
    >
      <div className="space-y-1">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="h-9 w-28 rounded-md" />
    </div>
  );
}

/**
 * Skeleton for a chart/analytics area
 */
function ChartSkeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="chart-skeleton"
      className={cn('bg-card rounded-xl border py-6 shadow-sm', className)}
      {...props}
    >
      <div className="px-6 pb-4">
        <Skeleton className="h-5 w-32" />
      </div>
      <div className="px-6">
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    </div>
  );
}

export {
  Skeleton,
  CardSkeleton,
  StatCardSkeleton,
  ListItemSkeleton,
  GridCardSkeleton,
  FormFieldSkeleton,
  PageHeaderSkeleton,
  ChartSkeleton,
};
