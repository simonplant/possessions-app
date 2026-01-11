'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bot } from 'lucide-react';

interface PendingActionsBadgeProps {
  className?: string;
}

/**
 * PendingActionsBadge (INT-004)
 *
 * Displays a badge in the navbar showing the count of pending agent actions.
 * Fetches count on mount and periodically refreshes.
 */
export function PendingActionsBadge({ className = '' }: PendingActionsBadgeProps) {
  const [count, setCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const fetchCount = async () => {
    try {
      const response = await fetch('/api/pending-actions/count');
      if (response.ok) {
        const data = await response.json();
        setCount(data.count);
      }
    } catch {
      // Silently fail - badge just won't show
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCount();

    // Refresh count every 60 seconds
    const interval = setInterval(fetchCount, 60000);
    return () => clearInterval(interval);
  }, []);

  // Don't show anything while loading or if no pending actions
  if (loading || count === 0) {
    return null;
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      asChild
      className={`relative min-h-[44px] min-w-[44px] ${className}`}
    >
      <Link href="/pending-actions" aria-label={`${count} pending agent actions`}>
        <Bot className="h-4 w-4" aria-hidden="true" />
        <Badge
          variant="destructive"
          className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 text-xs flex items-center justify-center"
          aria-hidden="true"
        >
          {count > 9 ? '9+' : count}
        </Badge>
      </Link>
    </Button>
  );
}
