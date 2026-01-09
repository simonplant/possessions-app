'use client';

/**
 * Dashboard Content Selector
 *
 * Chooses between server-rendered dashboard (for authenticated users)
 * and client-side local dashboard (for local-only mode).
 */

import { useLocalMode } from '@/contexts/LocalModeContext';
import { LocalDashboard } from './LocalDashboard';
import { SyncPromptBanner } from './SyncPromptBanner';

interface DashboardContentProps {
  // Server-rendered dashboard content for authenticated users
  serverContent: React.ReactNode;
  // Whether user has an authenticated session
  hasSession: boolean;
}

export function DashboardContent({ serverContent, hasSession }: DashboardContentProps) {
  const { isLocalMode, isLoading } = useLocalMode();

  // If loading, show nothing to prevent flash
  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="animate-pulse">
          <div className="h-8 w-48 bg-muted rounded mb-2" />
          <div className="h-4 w-64 bg-muted rounded" />
        </div>
      </div>
    );
  }

  // If authenticated, show server content
  if (hasSession) {
    return <>{serverContent}</>;
  }

  // If in local mode, show local dashboard
  if (isLocalMode) {
    return <LocalDashboard />;
  }

  // This shouldn't happen due to LocalModeGate, but handle gracefully
  return null;
}

/**
 * Wrapper component to add sync prompt banner to server-rendered dashboard
 */
export function ServerDashboardWrapper({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SyncPromptBanner />
      {children}
    </>
  );
}
