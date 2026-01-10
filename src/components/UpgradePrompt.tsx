'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUp, AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type UpgradePromptVariant = 'inline' | 'banner' | 'modal';
export type UpgradePromptContext = 'items' | 'properties' | 'feature';

export interface UpgradePromptProps {
  /** Display variant */
  variant?: UpgradePromptVariant;
  /** What limit was hit */
  context: UpgradePromptContext;
  /** Current count (for items/properties) */
  currentCount?: number;
  /** Limit value (for items/properties) */
  limit?: number;
  /** Current tier name */
  tier?: string;
  /** Feature name (when context is 'feature') */
  featureName?: string;
  /** Whether the prompt can be dismissed */
  dismissible?: boolean;
  /** Callback when dismissed */
  onDismiss?: () => void;
  /** Additional CSS classes */
  className?: string;
}

const contextMessages: Record<
  UpgradePromptContext,
  {
    title: string;
    description: (props: UpgradePromptProps) => string;
  }
> = {
  items: {
    title: 'Item limit reached',
    description: (props) =>
      `You've reached the ${props.limit} item limit on your ${props.tier || 'free'} plan. Upgrade to add more items.`,
  },
  properties: {
    title: 'Property limit reached',
    description: (props) =>
      `You've reached the ${props.limit} property limit on your ${props.tier || 'free'} plan. Upgrade to add more properties.`,
  },
  feature: {
    title: 'Premium feature',
    description: (props) =>
      `${props.featureName || 'This feature'} is available on paid plans. Upgrade to unlock it.`,
  },
};

/**
 * UpgradePrompt Component
 * PAY-003: Shows contextual upgrade prompts when users hit tier limits
 */
export function UpgradePrompt({
  variant = 'inline',
  context,
  currentCount,
  limit,
  tier,
  featureName,
  dismissible = true,
  onDismiss,
  className,
}: UpgradePromptProps) {
  const [isDismissed, setIsDismissed] = React.useState(false);

  if (isDismissed) {
    return null;
  }

  const handleDismiss = () => {
    setIsDismissed(true);
    onDismiss?.();
  };

  const message = contextMessages[context];
  const description = message.description({
    context,
    currentCount,
    limit,
    tier,
    featureName,
  });

  if (variant === 'banner') {
    return (
      <div
        role="alert"
        aria-live="polite"
        className={cn(
          'flex items-center justify-between gap-4 bg-amber-50 border border-amber-200 px-4 py-3 rounded-lg dark:bg-amber-950/30 dark:border-amber-800',
          className
        )}
      >
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500 shrink-0" />
          <div className="text-sm text-amber-800 dark:text-amber-200">
            <span className="font-medium">{message.title}:</span> {description}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            asChild
            size="sm"
            className="min-h-[44px] min-w-[44px]"
            aria-label="Upgrade your subscription"
          >
            <Link href="/settings/subscription">
              <ArrowUp className="h-4 w-4" />
              Upgrade
            </Link>
          </Button>
          {dismissible && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleDismiss}
              aria-label="Dismiss upgrade prompt"
              className="min-h-[44px] min-w-[44px]"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'modal') {
    return (
      <Card
        role="alertdialog"
        aria-labelledby="upgrade-prompt-title"
        aria-describedby="upgrade-prompt-description"
        className={cn('max-w-md mx-auto', className)}
      >
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle id="upgrade-prompt-title" className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              {message.title}
            </CardTitle>
            {dismissible && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleDismiss}
                aria-label="Dismiss upgrade prompt"
                className="min-h-[44px] min-w-[44px]"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          <CardDescription id="upgrade-prompt-description">{description}</CardDescription>
        </CardHeader>
        <CardContent className="pb-4">
          {currentCount !== undefined && limit !== undefined && (
            <div className="mb-4">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted-foreground">Usage</span>
                <span className="font-medium">
                  {currentCount} / {limit}
                </span>
              </div>
              <div className="w-full bg-secondary rounded-full h-2">
                <div
                  className="bg-amber-500 h-2 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (currentCount / limit) * 100)}%` }}
                  role="progressbar"
                  aria-valuenow={currentCount}
                  aria-valuemin={0}
                  aria-valuemax={limit}
                />
              </div>
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            Upgrade to unlock higher limits and premium features.
          </p>
        </CardContent>
        <CardFooter>
          <Button asChild className="w-full min-h-[44px]" aria-label="Upgrade your subscription">
            <Link href="/settings/subscription">
              <ArrowUp className="h-4 w-4" />
              View Plans
            </Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  // Default: inline variant
  return (
    <div
      role="alert"
      aria-live="polite"
      className={cn(
        'flex items-start gap-3 bg-amber-50 border border-amber-200 p-4 rounded-lg dark:bg-amber-950/30 dark:border-amber-800',
        className
      )}
    >
      <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500 shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-medium text-amber-800 dark:text-amber-200">{message.title}</p>
        <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">{description}</p>
        <Button asChild size="sm" className="mt-3 min-h-[44px]" aria-label="Upgrade your subscription">
          <Link href="/settings/subscription">
            <ArrowUp className="h-4 w-4" />
            Upgrade
          </Link>
        </Button>
      </div>
      {dismissible && (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={handleDismiss}
          aria-label="Dismiss upgrade prompt"
          className="min-h-[44px] min-w-[44px]"
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

UpgradePrompt.displayName = 'UpgradePrompt';
