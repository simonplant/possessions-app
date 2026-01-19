'use client';

import * as React from 'react';
import Link from 'next/link';
import { Truck, Clock, X, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { MoveReminderPrompt as MoveReminderPromptType, ChecklistItem } from '@/lib/move-reminder';

export interface MoveReminderPromptProps {
  projectId: string;
  projectName: string;
  prompt: MoveReminderPromptType;
  onSnooze: (projectId: string) => Promise<void>;
  onDismiss: (projectId: string) => Promise<void>;
  className?: string;
}

const urgencyStyles = {
  low: {
    border: 'border-blue-200 dark:border-blue-800',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    icon: 'bg-blue-100 dark:bg-blue-900 text-primary dark:text-blue-400',
    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
  },
  medium: {
    border: 'border-amber-200 dark:border-amber-800',
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    icon: 'bg-amber-100 dark:bg-amber-900 text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
  },
  high: {
    border: 'border-orange-200 dark:border-orange-800',
    bg: 'bg-orange-50 dark:bg-orange-950/30',
    icon: 'bg-orange-100 dark:bg-orange-900 text-orange-600 dark:text-orange-400',
    badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300',
  },
  critical: {
    border: 'border-red-200 dark:border-red-800',
    bg: 'bg-red-50 dark:bg-red-950/30',
    icon: 'bg-red-100 dark:bg-red-900 text-destructive dark:text-red-400',
    badge: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
  },
};

function ChecklistItemRow({ item }: { item: ChecklistItem }) {
  return (
    <li className="flex items-start gap-2 text-sm text-muted-foreground">
      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground/50" />
      <span>{item.label}</span>
    </li>
  );
}

export function MoveReminderPrompt({
  projectId,
  projectName,
  prompt,
  onSnooze,
  onDismiss,
  className,
}: MoveReminderPromptProps) {
  const [isLoading, setIsLoading] = React.useState(false);
  const [isDismissed, setIsDismissed] = React.useState(false);

  const styles = urgencyStyles[prompt.urgency];

  const handleSnooze = async () => {
    setIsLoading(true);
    try {
      await onSnooze(projectId);
      setIsDismissed(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDismiss = async () => {
    setIsLoading(true);
    try {
      await onDismiss(projectId);
      setIsDismissed(true);
    } finally {
      setIsLoading(false);
    }
  };

  if (isDismissed) {
    return null;
  }

  return (
    <Card
      role="alert"
      aria-label={`Move reminder: ${prompt.title}`}
      className={cn(styles.border, styles.bg, className)}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={cn('p-2 rounded-full', styles.icon)} aria-hidden="true">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base">{prompt.title}</CardTitle>
                <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', styles.badge)}>
                  {prompt.daysUntilMove === 0
                    ? 'Today'
                    : prompt.daysUntilMove === 1
                      ? 'Tomorrow'
                      : `${prompt.daysUntilMove} days`}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-1">{projectName}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDismiss}
            disabled={isLoading}
            aria-label="Dismiss reminder permanently"
            className="min-h-[44px] min-w-[44px] shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-foreground">{prompt.message}</p>

        <div>
          <p className="text-sm font-medium mb-2">Preparation checklist:</p>
          <ul className="space-y-1.5">
            {prompt.checklist.map((item) => (
              <ChecklistItemRow key={item.id} item={item} />
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Button asChild className="flex-1 min-h-[44px]">
            <Link href={`/moves/${projectId}`}>
              View Project
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={handleSnooze}
            disabled={isLoading}
            className="min-h-[44px] min-w-[44px]"
            aria-label="Snooze reminder for 1 day"
          >
            <Clock className="h-4 w-4" />
            <span className="ml-2 hidden sm:inline">Snooze</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

MoveReminderPrompt.displayName = 'MoveReminderPrompt';
