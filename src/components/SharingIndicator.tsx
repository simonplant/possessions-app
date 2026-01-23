import React from 'react';
import { Users, Eye, Edit, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

/**
 * Permission level type
 */
type PermissionLevel = 'view' | 'edit' | 'admin';

/**
 * Props for the SharingIndicator component
 */
interface SharingIndicatorProps {
  /** Whether the resource is shared */
  isShared: boolean;
  /** Number of people with access (excluding owner) */
  shareCount?: number;
  /** The highest permission level granted to others */
  highestPermission?: PermissionLevel;
  /** Size variant */
  size?: 'sm' | 'md';
  /** Whether to show as a badge or just an icon */
  variant?: 'badge' | 'icon';
  /** Custom class name */
  className?: string;
}

/**
 * Permission level display configuration
 */
const PERMISSION_CONFIG: Record<PermissionLevel, { label: string; color: string; Icon: typeof Eye }> = {
  view: {
    label: 'View access',
    color: 'text-blue-600',
    Icon: Eye,
  },
  edit: {
    label: 'Edit access',
    color: 'text-amber-600',
    Icon: Edit,
  },
  admin: {
    label: 'Admin access',
    color: 'text-green-600',
    Icon: ShieldCheck,
  },
};

/**
 * SharingIndicator Component
 *
 * L3-001: Permission management - Show permission indicator on shared items
 *
 * Displays a visual indicator when a resource (location, container, or item)
 * has been shared with other household members.
 *
 * @example
 * // Simple shared indicator
 * <SharingIndicator isShared={true} />
 *
 * @example
 * // With share count and permission level
 * <SharingIndicator
 *   isShared={true}
 *   shareCount={3}
 *   highestPermission="edit"
 *   variant="badge"
 * />
 */
export const SharingIndicator = React.memo(function SharingIndicator({
  isShared,
  shareCount = 0,
  highestPermission,
  size = 'sm',
  variant = 'icon',
  className = '',
}: SharingIndicatorProps) {
  // Don't render if not shared
  if (!isShared) return null;

  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
  };

  const iconSize = sizeClasses[size];

  // Get permission config if specified
  const permConfig = highestPermission ? PERMISSION_CONFIG[highestPermission] : null;
  const PermIcon = permConfig?.Icon || Users;

  // Title for accessibility
  const title = shareCount > 0
    ? `Shared with ${shareCount} member${shareCount !== 1 ? 's' : ''}${permConfig ? ` (${permConfig.label})` : ''}`
    : 'Shared';

  // Badge variant
  if (variant === 'badge') {
    return (
      <Badge
        variant="secondary"
        className={`gap-1 ${className}`}
        title={title}
      >
        <Users className={iconSize} />
        {shareCount > 0 && <span>{shareCount}</span>}
      </Badge>
    );
  }

  // Icon-only variant
  return (
    <span
      className={`inline-flex items-center ${permConfig?.color || 'text-muted-foreground'} ${className}`}
      aria-label={title}
      title={title}
    >
      <PermIcon className={iconSize} aria-hidden="true" />
      {shareCount > 1 && (
        <span className="text-xs ml-0.5">{shareCount}</span>
      )}
    </span>
  );
});

SharingIndicator.displayName = 'SharingIndicator';

/**
 * Shared Badge Component
 *
 * A simpler version that just shows "Shared" badge
 */
export const SharedBadge = React.memo(function SharedBadge({
  className = '',
}: {
  className?: string;
}) {
  return (
    <Badge variant="outline" className={`gap-1 ${className}`}>
      <Users className="h-3 w-3" />
      Shared
    </Badge>
  );
});

SharedBadge.displayName = 'SharedBadge';

export default SharingIndicator;
