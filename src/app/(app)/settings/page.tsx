'use client';

import { Settings as SettingsIcon, Smartphone, Cloud, AlertTriangle, Database } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useLocalMode } from '@/contexts/LocalModeContext';

export default function SettingsPage() {
  const { isLocalMode, stats, localUser } = useLocalMode();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <SettingsIcon className="h-8 w-8 text-muted-foreground" />
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      </div>

      {/* Data Storage Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isLocalMode ? (
                <Smartphone className="h-5 w-5 text-amber-500" />
              ) : (
                <Cloud className="h-5 w-5 text-blue-500" />
              )}
              <div>
                <CardTitle>Data Storage</CardTitle>
                <CardDescription>
                  {isLocalMode
                    ? 'Your data is stored locally on this device'
                    : 'Your data is synced to the cloud'}
                </CardDescription>
              </div>
            </div>
            <Badge variant={isLocalMode ? 'outline' : 'default'}>
              {isLocalMode ? 'Local only' : 'Cloud sync'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLocalMode ? (
            <>
              <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
                <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                    Local only - data not backed up
                  </p>
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    Your inventory data is stored only on this device. If you clear your browser
                    data or switch devices, your data will be lost.
                  </p>
                </div>
              </div>

              {stats && (
                <div className="grid grid-cols-3 gap-4 pt-2">
                  <div className="text-center p-3 bg-muted rounded-lg">
                    <div className="text-2xl font-bold">{stats.itemCount}</div>
                    <div className="text-xs text-muted-foreground">Items</div>
                  </div>
                  <div className="text-center p-3 bg-muted rounded-lg">
                    <div className="text-2xl font-bold">{stats.propertyCount}</div>
                    <div className="text-xs text-muted-foreground">Properties</div>
                  </div>
                  <div className="text-center p-3 bg-muted rounded-lg">
                    <div className="text-2xl font-bold">{stats.containerCount}</div>
                    <div className="text-xs text-muted-foreground">Containers</div>
                  </div>
                </div>
              )}

              {stats?.firstUseDate && (
                <p className="text-xs text-muted-foreground">
                  Using local mode since {stats.firstUseDate.toLocaleDateString()}
                </p>
              )}

              <div className="pt-2">
                <Button asChild className="w-full sm:w-auto">
                  <Link href="/auth/signin">
                    <Cloud className="mr-2 h-4 w-4" />
                    Sign in to sync your data
                  </Link>
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-start gap-3 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900">
              <Database className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
                  Cloud sync enabled
                </p>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  Your inventory data is securely backed up to the cloud and can be accessed from
                  any device.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Account Section */}
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>
            {isLocalMode
              ? 'You are using the app without an account'
              : 'Manage your account settings'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLocalMode ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Smartphone className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium">{localUser?.name || 'Local User'}</p>
                  <p className="text-sm text-muted-foreground">No account</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Create an account to sync your data across devices and enable cloud backup.
              </p>
              <div className="flex gap-3">
                <Button asChild variant="outline">
                  <Link href="/auth/signin">Sign in</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/auth/signup">Create account</Link>
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Account management coming soon.</p>
          )}
        </CardContent>
      </Card>

      {/* Coming Soon Section */}
      <Card>
        <CardHeader>
          <CardTitle>More Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Additional settings including notifications, appearance, and export options are coming
            soon.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
