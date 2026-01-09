'use client';

/**
 * Sync Prompt Banner
 *
 * Shows a dismissible banner prompting users in local-only mode
 * to sign in to sync their data to the cloud.
 */

import Link from 'next/link';
import { useLocalMode } from '@/contexts/LocalModeContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Cloud, X } from 'lucide-react';

export function SyncPromptBanner() {
  const { isLocalMode, showSyncPrompt, dismissSyncPrompt, stats } = useLocalMode();

  // Only show in local mode when prompt should be shown
  if (!isLocalMode || !showSyncPrompt) {
    return null;
  }

  return (
    <Card className="mb-6 border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/50">
      <CardContent className="py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg shrink-0">
              <Cloud className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="space-y-1">
              <p className="font-medium text-blue-900 dark:text-blue-100">
                Sign in to back up your data
              </p>
              <p className="text-sm text-blue-700 dark:text-blue-300">
                You have {stats?.itemCount || 0} items stored locally. Sign in to sync them to the
                cloud and access from any device.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <Button asChild size="sm" className="bg-blue-600 hover:bg-blue-700">
                  <Link href="/auth/signin">Sign in to sync</Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={dismissSyncPrompt}
                  className="text-blue-700 hover:text-blue-800 dark:text-blue-300"
                >
                  Maybe later
                </Button>
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={dismissSyncPrompt}
            className="shrink-0 text-blue-600 hover:text-blue-800 dark:text-blue-400"
            aria-label="Dismiss sync prompt"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
