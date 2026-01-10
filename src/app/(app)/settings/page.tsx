'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback } from 'react';
import {
  Settings as SettingsIcon,
  Smartphone,
  Cloud,
  AlertTriangle,
  Database,
  User,
  LogOut,
  Shield,
  RefreshCw,
  FileDown,
  ExternalLink,
  Check,
  CloudOff,
  Loader2,
  Trash2,
  Key,
} from 'lucide-react';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useLocalMode } from '@/contexts/LocalModeContext';
import { getSyncService, getSyncState, type SyncState } from '@/services/sync';

/**
 * Settings Page
 *
 * Provides user settings with sections for:
 * - Account: Email display and sign out
 * - Privacy: Data usage explanation
 * - Backup: Sync status and last backup timestamp
 * - Export: CSV and PDF export links
 * - Data Portability: "You can always leave" footer message
 */
export default function SettingsPage() {
  const { data: session, status } = useSession();
  const { isLocalMode, stats, localUser } = useLocalMode();
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const [showDeleteAccountDialog, setShowDeleteAccountDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isOAuthUser, setIsOAuthUser] = useState(false);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Initialize sync state
  useEffect(() => {
    setSyncState(getSyncState());

    const syncService = getSyncService();
    const unsubscribe = syncService.onStatusChange((newState) => {
      setSyncState(newState);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Check if user is OAuth-only (no password required for deletion)
  useEffect(() => {
    async function checkOAuthStatus() {
      if (status === 'authenticated' && session?.user?.id) {
        try {
          const response = await fetch('/api/auth/is-oauth');
          if (response.ok) {
            const data = await response.json();
            setIsOAuthUser(data.isOAuth);
          }
        } catch {
          // Default to requiring password if check fails
          setIsOAuthUser(false);
        }
      }
    }
    checkOAuthStatus();
  }, [status, session?.user?.id]);

  // Handle manual sync
  const handleManualSync = useCallback(async () => {
    if (isSyncing || !syncState?.isOnline) return;

    setIsSyncing(true);
    const syncService = getSyncService();

    try {
      await syncService.pushChanges();
      if (session?.user?.id) {
        await syncService.pullChanges(session.user.id);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, syncState?.isOnline, session?.user?.id]);

  // Handle sign out with confirmation
  const handleSignOut = useCallback(async () => {
    await signOut({ callbackUrl: '/auth/signin' });
  }, []);

  // Handle account deletion
  const handleDeleteAccount = useCallback(async () => {
    if (deleteConfirmText !== 'DELETE') return;

    // Password required for non-OAuth users
    if (!isOAuthUser && !deletePassword) {
      setDeleteError('Password is required to delete your account');
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch('/api/auth/delete-account', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          password: isOAuthUser ? undefined : deletePassword,
        }),
      });

      if (response.ok) {
        await signOut({ callbackUrl: '/auth/signin?deleted=true' });
      } else {
        const data = await response.json();
        setDeleteError(data.error || 'Failed to delete account');
        setIsDeleting(false);
      }
    } catch (error) {
      logError(error, { route: '/settings', userAction: 'deleteAccount' });
      setDeleteError('An error occurred. Please try again.');
      setIsDeleting(false);
    }
  }, [deleteConfirmText, deletePassword, isOAuthUser]);

  // Format time ago for last synced
  const formatTimeAgo = (date: Date | null): string => {
    if (!date) return 'Never';

    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
    return `${Math.floor(seconds / 86400)} days ago`;
  };

  // Get sync status display
  const getSyncStatusDisplay = () => {
    if (!syncState) {
      return {
        icon: <CloudOff className="h-5 w-5" />,
        label: 'Loading...',
        color: 'text-muted-foreground',
      };
    }

    switch (syncState.status) {
      case 'synced':
        return {
          icon: <Check className="h-5 w-5" />,
          label: 'All changes synced',
          color: 'text-green-600',
        };
      case 'syncing':
        return {
          icon: <Loader2 className="h-5 w-5 animate-spin" />,
          label: 'Syncing...',
          color: 'text-blue-600',
        };
      case 'pending':
        return {
          icon: <Cloud className="h-5 w-5" />,
          label: `${syncState.pendingCount} pending changes`,
          color: 'text-yellow-600',
        };
      case 'offline':
        return { icon: <CloudOff className="h-5 w-5" />, label: 'Offline', color: 'text-gray-500' };
    }
  };

  const syncDisplay = getSyncStatusDisplay();
  const isLoading = status === 'loading';
  const isAuthenticated = status === 'authenticated' && session?.user;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <SettingsIcon className="h-8 w-8 text-muted-foreground" />
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      </div>

      {/* Account Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <User className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Account</CardTitle>
              <CardDescription>
                {isLocalMode
                  ? 'You are using the app without an account'
                  : 'Manage your account settings'}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Loading account information...</span>
            </div>
          ) : isLocalMode ? (
            <>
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
                <Button asChild variant="outline" className="min-h-[44px]">
                  <Link href="/auth/signin">Sign in</Link>
                </Button>
                <Button asChild variant="outline" className="min-h-[44px]">
                  <Link href="/auth/signup">Create account</Link>
                </Button>
              </div>
            </>
          ) : isAuthenticated && session?.user ? (
            <>
              <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium">{session.user.name || 'User'}</p>
                  <p className="text-sm text-muted-foreground">{session.user.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  onClick={() => setShowSignOutDialog(true)}
                  className="min-h-[44px] text-destructive hover:text-destructive"
                  aria-label="Sign out of your account"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteAccountDialog(true)}
                  className="min-h-[44px] text-destructive hover:text-destructive"
                  aria-label="Delete your account permanently"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete account
                </Button>
              </div>
            </>
          ) : (
            <div className="flex gap-3">
              <Button asChild className="min-h-[44px]">
                <Link href="/auth/signin">Sign in</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-[44px]">
                <Link href="/auth/signup">Create account</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Privacy Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Privacy</CardTitle>
              <CardDescription>How your data is used and protected</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
              <Database className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Your data stays private</p>
                <p className="text-muted-foreground mt-1">
                  Your inventory data is encrypted and only accessible by you. We never share or
                  sell your personal information.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
              <Shield className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">AI image analysis</p>
                <p className="text-muted-foreground mt-1">
                  When you use AI to identify items, images are processed by Claude AI and are not
                  stored or used for training. Analysis is performed only when you request it.
                </p>
              </div>
            </div>
            {isLocalMode && (
              <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
                <Smartphone className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-amber-800 dark:text-amber-200">Local-only mode</p>
                  <p className="text-amber-700 dark:text-amber-300 mt-1">
                    All your data is stored only on this device. Nothing is sent to any server.
                  </p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Backup / Sync Section */}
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
                <CardTitle>Backup & Sync</CardTitle>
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
                <Button asChild className="w-full sm:w-auto min-h-[44px]">
                  <Link href="/auth/signin">
                    <Cloud className="mr-2 h-4 w-4" />
                    Sign in to sync your data
                  </Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <div className="flex items-center gap-3">
                  <div className={`${syncDisplay.color}`}>{syncDisplay.icon}</div>
                  <div>
                    <p className={`text-sm font-medium ${syncDisplay.color}`}>
                      {syncDisplay.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Last backup: {formatTimeAgo(syncState?.lastSyncedAt || null)}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleManualSync}
                  disabled={isSyncing || !syncState?.isOnline}
                  className="min-h-[44px]"
                  aria-label="Sync data now"
                >
                  <RefreshCw className={`h-4 w-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
                  Sync now
                </Button>
              </div>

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
            </>
          )}
        </CardContent>
      </Card>

      {/* Export Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <FileDown className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Export Your Data</CardTitle>
              <CardDescription>Download your inventory in various formats</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Export your complete inventory to keep a local backup or use your data in other
            applications. Choose from CSV, PDF, or JSON formats with customizable filters.
          </p>

          <Button className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/settings/export" aria-label="Go to export options">
              <FileDown className="h-4 w-4 mr-2" />
              Export Options
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* API Tokens Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Key className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>API Access</CardTitle>
              <CardDescription>Create tokens for external integrations</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Generate API tokens to access your inventory data from external applications, scripts,
            or integrations. Requires Premium subscription.
          </p>

          <Button variant="outline" className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/settings/api-tokens" aria-label="Manage API tokens">
              <Key className="h-4 w-4 mr-2" />
              Manage API Tokens
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Data Portability Footer */}
      <Card className="border-dashed">
        <CardContent className="py-6">
          <div className="flex items-start gap-3">
            <ExternalLink className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">You can always leave</p>
              <p className="text-sm text-muted-foreground mt-1">
                Your data belongs to you. You can export your complete inventory at any time using
                the export options above. We believe in data portability and will never hold your
                data hostage.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sign Out Confirmation Dialog */}
      <Dialog open={showSignOutDialog} onOpenChange={setShowSignOutDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sign out?</DialogTitle>
            <DialogDescription>
              Are you sure you want to sign out of your account? Any unsynced changes will be saved
              locally until you sign back in.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowSignOutDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleSignOut}
              className="min-h-[44px]"
              aria-label="Confirm sign out"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Sign out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Account Confirmation Dialog */}
      <Dialog
        open={showDeleteAccountDialog}
        onOpenChange={(open) => {
          setShowDeleteAccountDialog(open);
          if (!open) {
            setDeleteConfirmText('');
            setDeletePassword('');
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete Account</DialogTitle>
            <DialogDescription className="space-y-3">
              <span className="block">
                This action is permanent and cannot be undone. All your inventory data, photos, and
                account information will be permanently deleted.
              </span>
              <span className="block font-medium">
                We recommend exporting your data first using the export options above.
              </span>
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            {/* Password confirmation for non-OAuth users */}
            {!isOAuthUser && (
              <div className="space-y-2">
                <label htmlFor="delete-password" className="text-sm font-medium">
                  Enter your password to confirm:
                </label>
                <Input
                  id="delete-password"
                  type="password"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    setDeleteError(null);
                  }}
                  placeholder="Your password"
                  className="min-h-[44px]"
                  aria-describedby="delete-password-hint"
                  autoComplete="current-password"
                />
              </div>
            )}

            {/* Type DELETE confirmation */}
            <div className="space-y-2">
              <label htmlFor="delete-confirm" className="text-sm font-medium">
                Type <span className="font-bold text-destructive">DELETE</span> to confirm:
              </label>
              <Input
                id="delete-confirm"
                value={deleteConfirmText}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value);
                  setDeleteError(null);
                }}
                placeholder="DELETE"
                className="min-h-[44px]"
                aria-describedby="delete-confirm-hint"
              />
            </div>

            {/* Error message */}
            {deleteError && (
              <div
                className="p-3 bg-destructive/10 text-destructive text-sm rounded-lg"
                role="alert"
                aria-live="polite"
              >
                {deleteError}
              </div>
            )}

            <p id="delete-confirm-hint" className="text-xs text-muted-foreground">
              This will immediately and permanently delete all your data.
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteAccountDialog(false);
                setDeleteConfirmText('');
                setDeletePassword('');
                setDeleteError(null);
              }}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={
                deleteConfirmText !== 'DELETE' ||
                isDeleting ||
                (!isOAuthUser && !deletePassword)
              }
              className="min-h-[44px]"
              aria-label="Permanently delete account"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Account
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
