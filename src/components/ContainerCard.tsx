'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Package, MapPin, Lock, Unlock, ChevronDown, ChevronUp, QrCode } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { SharingIndicator } from '@/components/SharingIndicator';

/**
 * Item data for container contents preview
 */
export interface ContainerItemPreview {
  id: string;
  name: string;
  category?: string | null;
}

/**
 * Container data shape for ContainerCard component
 */
export interface ContainerCardData {
  id: string;
  name: string;
  type?: string | null;
  description?: string | null;
  label?: string | null;
  isSealed: boolean;
  isPacked: boolean;
  externalPhotoUrl?: string | null;
  currentLocation?: { id: string; name: string } | null;
  currentArea?: { id: string; name: string } | null;
  items?: ContainerItemPreview[];
  itemCount?: number;
  /** Whether this container is shared with other household members (L3-001) */
  isShared?: boolean;
  /** Number of people this container is shared with */
  shareCount?: number;
}

/**
 * Props for the ContainerCard component
 */
export interface ContainerCardProps {
  /** Container data to display */
  container: ContainerCardData;
  /** Variant: 'default' for grid view, 'list' for list view */
  variant?: 'default' | 'list';
  /** Whether to wrap card in a link to container detail */
  linkToDetail?: boolean;
  /** Optional click handler for the card itself */
  onClick?: (container: ContainerCardData) => void;
  /** Additional class names */
  className?: string;
}

/**
 * Build location display string from container data
 */
function buildLocationString(container: ContainerCardData): string | null {
  const parts: string[] = [];

  if (container.currentLocation?.name) {
    parts.push(container.currentLocation.name);
  }

  if (container.currentArea?.name) {
    parts.push(container.currentArea.name);
  }

  return parts.length > 0 ? parts.join(' → ') : null;
}

/**
 * Get item count from container data
 */
function getItemCount(container: ContainerCardData): number {
  if (typeof container.itemCount === 'number') {
    return container.itemCount;
  }
  return container.items?.length || 0;
}

/**
 * ContainerCard - Reusable component for displaying containers in lists and grids
 *
 * Features:
 * - Shows container name, location, and item count
 * - QR code preview in corner of card
 * - Packed/unpacked state indicator via badge
 * - Expandable contents preview (first 5 items)
 * - Links to container detail page
 * - Works in both grid and list layouts
 */
export const ContainerCard = React.memo(function ContainerCard({
  container,
  variant = 'default',
  linkToDetail = true,
  onClick,
  className,
}: ContainerCardProps) {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const locationString = buildLocationString(container);
  const itemCount = getItemCount(container);
  const hasItems = itemCount > 0;
  const isListVariant = variant === 'list';

  // Get first 5 items for preview
  const previewItems = container.items?.slice(0, 5) || [];
  const hasMoreItems = itemCount > 5;

  const handleExpandToggle = React.useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsExpanded((prev) => !prev);
  }, []);

  const handleCardClick = React.useCallback(() => {
    onClick?.(container);
  }, [container, onClick]);

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleCardClick();
      }
    },
    [handleCardClick]
  );

  const cardContent = (
    <div
      className={cn(
        'relative rounded-lg border bg-card transition-colors',
        'hover:bg-accent/50',
        isListVariant ? 'flex items-center gap-4 p-4' : 'p-4',
        'min-h-[88px]', // Ensure consistent height for touch targets
        className
      )}
      onClick={!linkToDetail ? handleCardClick : undefined}
      role={!linkToDetail && onClick ? 'button' : undefined}
      tabIndex={!linkToDetail && onClick ? 0 : undefined}
      onKeyDown={!linkToDetail && onClick ? handleKeyDown : undefined}
    >
      {/* QR Code Preview - positioned in top right corner */}
      {container.label && (
        <div
          className={cn(
            'absolute flex items-center justify-center rounded-md bg-muted/50',
            isListVariant ? 'right-4 top-1/2 -translate-y-1/2 h-10 w-10' : 'right-3 top-3 h-8 w-8'
          )}
          aria-label="QR code available"
        >
          <QrCode className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </div>
      )}

      {/* Icon or External Photo Thumbnail */}
      {container.externalPhotoUrl ? (
        <div
          className={cn(
            'relative rounded-lg shrink-0 overflow-hidden',
            isListVariant ? 'h-12 w-12' : 'h-10 w-10 mb-3'
          )}
        >
          <Image
            src={container.externalPhotoUrl}
            alt={`${container.name} exterior`}
            fill
            className="object-cover"
            sizes={isListVariant ? '48px' : '40px'}
          />
        </div>
      ) : (
        <div
          className={cn(
            'flex items-center justify-center rounded-lg shrink-0',
            'bg-primary/10',
            isListVariant ? 'h-12 w-12' : 'h-10 w-10 mb-3'
          )}
          aria-hidden="true"
        >
          <Package className={cn('text-primary', isListVariant ? 'h-6 w-6' : 'h-5 w-5')} />
        </div>
      )}

      {/* Content */}
      <div className={cn('flex-1 min-w-0', container.label && !isListVariant && 'pr-10')}>
        {/* Name and State */}
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold truncate" id={`container-${container.id}-name`}>
            {container.name}
          </h3>
          {container.isShared && (
            <SharingIndicator isShared={true} shareCount={container.shareCount} size="sm" />
          )}
          {container.isSealed ? (
            <Badge
              variant="outline"
              className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700 shrink-0"
            >
              <Lock className="h-3 w-3 mr-1" aria-hidden="true" />
              Sealed
            </Badge>
          ) : container.isPacked ? (
            <Badge variant="secondary" className="shrink-0">
              <Unlock className="h-3 w-3 mr-1" aria-hidden="true" />
              Packed
            </Badge>
          ) : (
            <Badge variant="outline" className="shrink-0">
              Open
            </Badge>
          )}
        </div>

        {/* Type */}
        {container.type && (
          <p className="text-sm text-muted-foreground capitalize mt-0.5">{container.type}</p>
        )}

        {/* Location */}
        {locationString && (
          <div className="flex items-center gap-1.5 text-muted-foreground mt-1">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="text-xs truncate">{locationString}</span>
          </div>
        )}

        {/* Item count */}
        <div className="flex items-center gap-2 mt-2">
          <span className="text-sm text-muted-foreground">
            {itemCount} item{itemCount !== 1 ? 's' : ''}
          </span>

          {/* Expand button - only show when there are items */}
          {hasItems && previewItems.length > 0 && (
            <button
              onClick={handleExpandToggle}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  handleExpandToggle(e);
                }
              }}
              className={cn(
                'inline-flex items-center gap-1 text-xs text-primary',
                'hover:text-primary/80 transition-colors',
                'min-h-[44px] min-w-[44px] -my-3 px-2', // 44px touch target
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded'
              )}
              aria-expanded={isExpanded}
              aria-controls={`container-${container.id}-contents`}
              aria-label={isExpanded ? 'Hide contents preview' : 'Show contents preview'}
            >
              {isExpanded ? (
                <>
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  <span>Hide</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  <span>Show</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Expandable contents preview */}
        {isExpanded && previewItems.length > 0 && (
          <div
            id={`container-${container.id}-contents`}
            className="mt-3 pt-3 border-t space-y-1"
            role="region"
            aria-label={`Contents of ${container.name}`}
            aria-live="polite"
          >
            {previewItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-sm">
                <span className="truncate">{item.name}</span>
                {item.category && (
                  <span className="text-xs text-muted-foreground ml-2 shrink-0">
                    {item.category}
                  </span>
                )}
              </div>
            ))}
            {hasMoreItems && (
              <p className="text-xs text-muted-foreground italic">
                +{itemCount - 5} more item{itemCount - 5 !== 1 ? 's' : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Wrap in link if linkToDetail is true
  if (linkToDetail) {
    return (
      <Link
        href={`/containers/${container.id}`}
        className={cn(
          'block focus:outline-none rounded-lg',
          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
        )}
        aria-label={`View details for ${container.name}`}
        aria-describedby={`container-${container.id}-name`}
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
});

ContainerCard.displayName = 'ContainerCard';

/**
 * Skeleton loader for ContainerCard
 */
export function ContainerCardSkeleton({
  variant = 'default',
  className,
}: {
  variant?: 'default' | 'list';
  className?: string;
}) {
  const isListVariant = variant === 'list';

  return (
    <div
      className={cn(
        'relative rounded-lg border bg-card animate-pulse',
        isListVariant ? 'flex items-center gap-4 p-4' : 'p-4',
        'min-h-[88px]',
        className
      )}
      aria-hidden="true"
    >
      {/* Icon placeholder */}
      <div
        className={cn(
          'rounded-lg bg-muted shrink-0',
          isListVariant ? 'h-12 w-12' : 'h-10 w-10 mb-3'
        )}
      />

      {/* Content placeholder */}
      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-5 w-32 bg-muted rounded" />
          <div className="h-5 w-16 bg-muted rounded-full" />
        </div>
        <div className="h-3 w-24 bg-muted rounded" />
        <div className="h-3 w-20 bg-muted rounded" />
      </div>

      {/* QR placeholder */}
      <div
        className={cn(
          'absolute bg-muted rounded-md',
          isListVariant ? 'right-4 top-1/2 -translate-y-1/2 h-10 w-10' : 'right-3 top-3 h-8 w-8'
        )}
      />
    </div>
  );
}
