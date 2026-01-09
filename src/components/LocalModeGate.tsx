'use client';

/**
 * Local Mode Gate Component
 *
 * A client-side component that checks if the user is either:
 * 1. Authenticated via NextAuth (server session)
 * 2. Using local-only mode
 *
 * If neither, shows a choice to sign in or use local mode.
 */

import { useLocalMode } from '@/contexts/LocalModeContext';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Smartphone, Cloud, ArrowRight } from 'lucide-react';

interface LocalModeGateProps {
  children: React.ReactNode;
  hasSession: boolean;
}

export function LocalModeGate({ children, hasSession }: LocalModeGateProps) {
  const { isLocalMode, isLoading, enterLocalMode } = useLocalMode();

  // If loading, show nothing (prevents flash)
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  // If user has a session or is in local mode, show the app
  if (hasSession || isLocalMode) {
    return <>{children}</>;
  }

  // Otherwise, show the choice screen
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Possessions</h1>
          <p className="text-muted-foreground">Track and organize your personal inventory</p>
        </div>

        <div className="space-y-4">
          <Card className="cursor-pointer hover:border-primary transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Smartphone className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg">Use Locally</CardTitle>
                  <CardDescription>No account required</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Start using the app immediately. Your data stays on this device only.
              </p>
              <ul className="text-sm space-y-1 text-muted-foreground">
                <li>- Works offline</li>
                <li>- No email required</li>
                <li>- Can sign in later to sync</li>
              </ul>
              <Button
                onClick={enterLocalMode}
                className="w-full"
                size="lg"
                aria-label="Start using the app in local-only mode"
              >
                Get Started
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardContent>
          </Card>

          <Card className="cursor-pointer hover:border-primary transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/10 rounded-lg">
                  <Cloud className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <CardTitle className="text-lg">Sign In</CardTitle>
                  <CardDescription>Sync across devices</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Create an account to sync your inventory across all your devices.
              </p>
              <ul className="text-sm space-y-1 text-muted-foreground">
                <li>- Cloud backup</li>
                <li>- Access from any device</li>
                <li>- Share with family</li>
              </ul>
              <Button asChild variant="outline" className="w-full" size="lg">
                <Link href="/auth/signin" aria-label="Go to sign in page">
                  Sign In
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          You can always sign in later to sync your local data to the cloud.
        </p>
      </div>
    </div>
  );
}
