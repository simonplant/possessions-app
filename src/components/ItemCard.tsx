'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Package, MapPin, Tag, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { SharingIndicator } from '@/components/SharingIndicator';

/**
 * Item data shape for ItemCard component
 */
export interface ItemCardData {
  id: string;
  name: string;
  category: string | null;
  images: string[] | null;
  state?: string | null;
  value?: string | null;
  currentLocation?: { id: string; name: string } | null;
  currentArea?: { id: string; name: string } | null;
  currentContainer?: { id: string; name: string } | null;
  /** Whether this item is shared with other household members (L3-001) */
  isShared?: boolean;
  /** Number of people this item is shared with */
  shareCount?: number;
}

/**
 * Props for the ItemCard component
 */
export interface ItemCardProps {
  /** Item data to display */
  item: ItemCardData;
  /** Compact variant omits category for dense lists */
  variant?: 'default' | 'compact';
  /** Enable multi-select mode with checkbox */
  selectable?: boolean;
  /** Whether this item is currently selected (controlled) */
  selected?: boolean;
  /** Callback when selection changes */
  onSelectionChange?: (itemId: string, selected: boolean) => void;
  /** Whether to wrap card in a link to item detail */
  linkToDetail?: boolean;
  /** Optional click handler for the card itself */
  onClick?: (item: ItemCardData) => void;
  /** Additional class names */
  className?: string;
}

/**
 * Get badge variant based on item state
 */
function getStateBadgeVariant(
  state: string | null | undefined
): 'default' | 'secondary' | 'destructive' | 'outline' {
  const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    ACTIVE: 'default',
    STORED: 'secondary',
    PACKED: 'outline',
    IN_TRANSIT: 'destructive',
    LOANED: 'secondary',
    LISTED: 'outline',
    UNKNOWN: 'outline',
    SOLD: 'outline',
    DONATED: 'outline',
    DISPOSED: 'outline',
  };
  return variants[state || ''] || 'outline';
}

/**
 * Get border color class based on item state (uses semantic state colors)
 */
function getStateBorderClass(state: string | null | undefined): string {
  const borderClasses: Record<string, string> = {
    ACTIVE: 'border-l-state-active',
    STORED: 'border-l-state-stored',
    PACKED: 'border-l-state-packed',
    IN_TRANSIT: 'border-l-state-transit',
    LOANED: 'border-l-state-loaned',
    LISTED: 'border-l-primary',
    UNKNOWN: 'border-l-state-warning',
    SOLD: 'border-l-muted-foreground',
    DONATED: 'border-l-muted-foreground',
    DISPOSED: 'border-l-muted-foreground',
  };
  return borderClasses[state || ''] || 'border-l-transparent';
}

/**
 * Build location display string from item data
 */
function buildLocationString(item: ItemCardData): string | null {
  const parts: string[] = [];

  if (item.currentLocation?.name) {
    parts.push(item.currentLocation.name);
  }

  if (item.currentArea?.name) {
    parts.push(item.currentArea.name);
  }

  if (item.currentContainer?.name) {
    parts.push(item.currentContainer.name);
  }

  return parts.length > 0 ? parts.join(' → ') : null;
}

/**
 * ItemCard - Reusable component for displaying items in lists and grids
 *
 * Features:
 * - Photo thumbnail with 80x80px minimum size
 * - Shows name, location, and category
 * - Compact variant for dense lists (omits category)
 * - Placeholder icon for missing photos
 * - Multi-select mode with checkbox
 * - Optimized for virtualized list rendering
 */
export const ItemCard = React.memo(function ItemCard({
  item,
  variant = 'default',
  selectable = false,
  selected = false,
  onSelectionChange,
  linkToDetail = true,
  onClick,
  className,
}: ItemCardProps) {
  const hasImages = Boolean(item.images && item.images.length > 0);
  const firstImage = hasImages ? item.images![0] : null;
  const locationString = buildLocationString(item);
  const isCompact = variant === 'compact';

  const handleCheckboxChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      e.stopPropagation();
      onSelectionChange?.(item.id, e.target.checked);
    },
    [item.id, onSelectionChange]
  );

  const handleCheckboxClick = React.useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  const handleCardClick = React.useCallback(() => {
    onClick?.(item);
  }, [item, onClick]);

  const cardContent = (
    <div
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg transition-all',
        'border-l-4',
        getStateBorderClass(item.state),
        'hover:bg-accent/50 hover:shadow-sm',
        'min-h-[68px]', // Ensure consistent height
        selectable && selected && 'bg-accent/30 ring-2 ring-primary/50 shadow-sm',
        className
      )}
      onClick={!linkToDetail ? handleCardClick : undefined}
      role={!linkToDetail && onClick ? 'button' : undefined}
      tabIndex={!linkToDetail && onClick ? 0 : undefined}
      aria-selected={selectable ? selected : undefined}
      onKeyDown={
        !linkToDetail && onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleCardClick();
              }
            }
          : undefined
      }
    >
      {/* Selection Checkbox */}
      {selectable && (
        <div className="flex items-center justify-center shrink-0" onClick={handleCheckboxClick}>
          <label
            className={cn(
              'relative flex items-center justify-center',
              'min-w-[44px] min-h-[44px] cursor-pointer'
            )}
            aria-label={`Select ${item.name}`}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={handleCheckboxChange}
              className="sr-only peer"
              aria-describedby={`item-${item.id}-name`}
            />
            <div
              className={cn(
                'h-5 w-5 rounded border-2 transition-colors flex items-center justify-center',
                selected
                  ? 'bg-primary border-primary text-primary-foreground'
                  : 'border-muted-foreground/50 hover:border-primary'
              )}
            >
              {selected && <Check className="h-3 w-3" />}
            </div>
          </label>
        </div>
      )}

      {/* Photo Thumbnail */}
      <div
        className={cn(
          'relative shrink-0 rounded-lg overflow-hidden bg-muted flex items-center justify-center',
          'group/thumb transition-transform',
          isCompact ? 'h-12 w-12' : 'h-20 w-20'
        )}
        aria-hidden="true"
      >
        {firstImage ? (
          <>
            <Image
              src={firstImage}
              alt=""
              fill
              sizes={isCompact ? '48px' : '80px'}
              className="object-cover transition-transform group-hover/thumb:scale-105"
              loading="lazy"
            />
            {/* Subtle gradient overlay for depth */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent pointer-events-none" />
          </>
        ) : (
          <Package className={cn('text-muted-foreground', isCompact ? 'h-6 w-6' : 'h-8 w-8')} />
        )}
      </div>

      {/* Item Info */}
      <div className="flex-1 min-w-0 space-y-1">
        <p
          id={`item-${item.id}-name`}
          className={cn('font-medium truncate', isCompact ? 'text-sm' : 'text-base')}
        >
          {item.name}
        </p>

        {/* Location row */}
        {locationString && (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="text-xs truncate">{locationString}</span>
          </div>
        )}

        {/* Category row - only in default variant */}
        {!isCompact && item.category && (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="text-xs truncate">{item.category}</span>
          </div>
        )}
      </div>

      {/* Right side - sharing indicator, state badge and value */}
      <div className="shrink-0 flex flex-col items-end gap-1">
        <div className="flex items-center gap-1.5">
          {item.isShared && (
            <SharingIndicator isShared={true} shareCount={item.shareCount} size="sm" />
          )}
          {item.state && (
            <Badge variant={getStateBadgeVariant(item.state)} className="text-xs">
              {item.state.replace('_', ' ').toLowerCase()}
            </Badge>
          )}
        </div>
        {item.value && !isCompact && (
          <span className="text-xs text-muted-foreground">
            ${Number(item.value).toLocaleString()}
          </span>
        )}
      </div>
    </div>
  );

  // Wrap in link if linkToDetail is true
  if (linkToDetail) {
    return (
      <Link
        href={`/items/${item.id}`}
        className={cn(
          'block focus:outline-none rounded-lg',
          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
        )}
        aria-label={`View details for ${item.name}`}
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
});

ItemCard.displayName = 'ItemCard';

/**
 * Skeleton loader for ItemCard
 */
export function ItemCardSkeleton({
  variant = 'default',
  selectable = false,
  className,
}: {
  variant?: 'default' | 'compact';
  selectable?: boolean;
  className?: string;
}) {
  const isCompact = variant === 'compact';

  return (
    <div
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg animate-pulse',
        'min-h-[68px]',
        className
      )}
      aria-hidden="true"
    >
      {/* Checkbox placeholder */}
      {selectable && (
        <div className="shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center">
          <div className="h-5 w-5 rounded border-2 border-muted" />
        </div>
      )}

      {/* Image placeholder */}
      <div className={cn('shrink-0 rounded-lg bg-muted', isCompact ? 'h-12 w-12' : 'h-20 w-20')} />

      {/* Content placeholder */}
      <div className="flex-1 space-y-2">
        <div className="h-4 w-3/4 bg-muted rounded" />
        <div className="h-3 w-1/2 bg-muted rounded" />
        {!isCompact && <div className="h-3 w-1/3 bg-muted rounded" />}
      </div>

      {/* Badge placeholder */}
      <div className="shrink-0 space-y-1">
        <div className="h-5 w-16 bg-muted rounded-full" />
        {!isCompact && <div className="h-3 w-12 bg-muted rounded ml-auto" />}
      </div>
    </div>
  );
}
