'use client';

import * as React from 'react';
import {
  Sparkles,
  Package,
  Plus,
  Home,
  Camera,
  CheckCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

/**
 * Icon names that can be passed from server components
 * Add new icons here as needed
 */
const iconMap: Record<string, LucideIcon> = {
  package: Package,
  plus: Plus,
  home: Home,
  camera: Camera,
  'check-circle': CheckCircle,
};

export type EmptyStateIconName = keyof typeof iconMap;

export interface EmptyStateProps {
  /** Main icon to display (string name for server component compatibility) */
  icon: EmptyStateIconName;
  /** Primary heading text */
  title: string;
  /** Supporting description text */
  description: string;
  /** Optional action button */
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
    icon?: EmptyStateIconName;
  };
  /** Visual variant */
  variant?: 'default' | 'success' | 'minimal';
  /** Additional class names */
  className?: string;
}

/**
 * EmptyState - Memorable visual component for empty states
 *
 * Features:
 * - Layered visual composition with radial gradient
 * - Decorative sparkle accents
 * - Dashed border container
 * - Optional action button
 * - Success variant for completion states
 * - Respects reduced motion preferences
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = 'default',
  className,
}: EmptyStateProps) {
  const Icon = iconMap[icon] || Package;
  const ActionIcon = action?.icon ? iconMap[action.icon] : undefined;

  // Success variant uses different colors
  const isSuccess = variant === 'success';
  const isMinimal = variant === 'minimal';

  if (isMinimal) {
    return (
      <div
        className={cn('text-center py-8', className)}
        role="status"
        aria-label={title}
      >
        <Icon
          className="h-10 w-10 mx-auto text-muted-foreground/60 mb-3"
          aria-hidden="true"
        />
        <h3 className="text-base font-medium text-muted-foreground mb-1">{title}</h3>
        <p className="text-sm text-muted-foreground/80">{description}</p>
        {action && (
          <div className="mt-4">
            {action.href ? (
              <Button asChild size="sm" variant="outline">
                <a href={action.href}>
                  {ActionIcon && <ActionIcon className="mr-2 h-4 w-4" aria-hidden="true" />}
                  {action.label}
                </a>
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={action.onClick}>
                {ActionIcon && <ActionIcon className="mr-2 h-4 w-4" aria-hidden="true" />}
                {action.label}
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn('relative py-12 px-6', className)}
      role="status"
      aria-label={title}
    >
      {/* Background radial gradient */}
      <div
        className={cn(
          'absolute inset-0 pointer-events-none',
          isSuccess
            ? 'bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-state-active/10 via-transparent to-transparent'
            : 'bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-primary/8 via-transparent to-transparent'
        )}
        aria-hidden="true"
      />

      {/* Content container */}
      <div className="relative flex flex-col items-center text-center max-w-sm mx-auto">
        {/* Icon container with decorative elements */}
        <div className="relative mb-6">
          {/* Dashed border circle */}
          <div
            className={cn(
              'relative flex items-center justify-center',
              'h-24 w-24 rounded-2xl',
              'border-2 border-dashed',
              isSuccess
                ? 'border-state-active/40 bg-state-active/5'
                : 'border-muted-foreground/25 bg-muted/50'
            )}
          >
            <Icon
              className={cn(
                'h-10 w-10',
                isSuccess ? 'text-state-active' : 'text-primary/70'
              )}
              aria-hidden="true"
            />
          </div>

          {/* Decorative sparkles */}
          <Sparkles
            className={cn(
              'absolute -top-1 -right-1 h-5 w-5 animate-pulse',
              isSuccess ? 'text-state-active/70' : 'text-primary/50'
            )}
            aria-hidden="true"
          />
          <div
            className={cn(
              'absolute -bottom-1 -left-2 h-2 w-2 rounded-full animate-pulse',
              isSuccess ? 'bg-state-active/40' : 'bg-primary/30'
            )}
            style={{ animationDelay: '500ms' }}
            aria-hidden="true"
          />
        </div>

        {/* Text content */}
        <h3 className="text-lg font-semibold mb-2">{title}</h3>
        <p className="text-muted-foreground text-sm leading-relaxed mb-6">
          {description}
        </p>

        {/* Action button */}
        {action && (
          action.href ? (
            <Button asChild className="min-h-[44px]">
              <a href={action.href}>
                {ActionIcon && <ActionIcon className="mr-2 h-4 w-4" aria-hidden="true" />}
                {action.label}
              </a>
            </Button>
          ) : (
            <Button className="min-h-[44px]" onClick={action.onClick}>
              {ActionIcon && <ActionIcon className="mr-2 h-4 w-4" aria-hidden="true" />}
              {action.label}
            </Button>
          )
        )}
      </div>
    </div>
  );
}

EmptyState.displayName = 'EmptyState';
