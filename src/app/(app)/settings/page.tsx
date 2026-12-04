'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback } from 'react';
import { useNow } from '@/hooks/useNow';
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
  HardDrive,
  ExternalLink,
  Check,
  CloudOff,
  Loader2,
  Trash2,
  Key,
  Fingerprint,
  Clock,
  Lock,
  Accessibility,
  Monitor,
  Zap,
  Users,
  Printer,
  Type,
  ClipboardCheck,
  BellRing,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useLocalMode } from '@/contexts/LocalModeContext';
import { getSyncService, getSyncState, type SyncState } from '@/services/sync';
import { useBiometric } from '@/contexts/BiometricContext';
import { useReducedMotion } from '@/contexts/ReducedMotionContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useFontSize, type FontSizePreference } from '@/contexts/FontSizeContext';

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
  const now = useNow();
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

    const seconds = Math.floor((now - date.getTime()) / 1000);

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
          color: 'text-primary',
        };
      case 'pending':
        return {
          icon: <Cloud className="h-5 w-5" />,
          label: `${syncState.pendingCount} pending changes`,
          color: 'text-yellow-600',
        };
      case 'offline':
        return {
          icon: <CloudOff className="h-5 w-5" />,
          label: 'Offline',
          color: 'text-muted-foreground',
        };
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
        <h1 className="page-title">Settings</h1>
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

      {/* Security Section - A1-004: Biometric Authentication */}
      <SecuritySection userId={session?.user?.id} />

      {/* Accessibility Section - A11-006: Reduced Motion Mode */}
      <AccessibilitySection />

      {/* UX-SIMPLE-001: User Mode Section - Power User vs Simplified */}
      <UserModeSection />

      {/* Backup / Sync Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isLocalMode ? (
                <Smartphone className="h-5 w-5 text-amber-500" />
              ) : (
                <Cloud className="h-5 w-5 text-primary" />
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
                    <div className="text-2xl font-bold">{stats.locationCount}</div>
                    <div className="text-xs text-muted-foreground">Locations</div>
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
                <Database className="h-5 w-5 text-primary shrink-0 mt-0.5" />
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

              {/* Sync Conflicts Link */}
              {(syncState?.conflictCount ?? 0) > 0 && (
                <div className="flex items-center justify-between p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                    <div>
                      <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                        Sync conflicts detected
                      </p>
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        {syncState?.conflictCount} item{syncState?.conflictCount !== 1 ? 's' : ''}{' '}
                        need your attention
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" asChild className="min-h-[44px]">
                    <Link href="/settings/conflicts">
                      Resolve
                      <Badge variant="destructive" className="ml-2">
                        {syncState?.conflictCount}
                      </Badge>
                    </Link>
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Backup & Restore Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <HardDrive className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Backup & Restore</CardTitle>
              <CardDescription>Download or restore your complete inventory</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Download a full backup of your inventory data as a JSON file. You can restore from this
            backup at any time to recover your data.
          </p>

          <Button className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/settings/backup" aria-label="Go to backup and restore">
              <HardDrive className="h-4 w-4 mr-2" />
              Backup & Restore
            </Link>
          </Button>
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

      {/* Sharing & Permissions Section - L3-001 */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Sharing & Permissions</CardTitle>
              <CardDescription>Control who can access your inventory</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Manage household members and control access to your locations, containers, and items.
            Grant specific permissions for fine-grained sharing control.
          </p>

          <Button variant="outline" className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/settings/sharing" aria-label="Manage sharing and permissions">
              <Users className="h-4 w-4 mr-2" />
              Manage Sharing
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Notifications & Prompts Settings - PROMPT-005 */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <BellRing className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Notifications & Prompts</CardTitle>
              <CardDescription>Control prompt frequency and notification timing</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Choose how often you receive prompts (aggressive, balanced, or minimal), set quiet hours
            to avoid interruptions, and enable/disable specific prompt types.
          </p>

          <Button variant="outline" className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/settings/notifications" aria-label="Configure notification settings">
              <BellRing className="h-4 w-4 mr-2" />
              Notification Settings
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* High-Value Verification Settings - PROMPT-002 */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>High-Value Item Verification</CardTitle>
              <CardDescription>
                Configure periodic verification prompts for valuable items
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Set a value threshold to identify high-value items and receive quarterly reminders to
            verify they&apos;re still where you expect them to be.
          </p>

          <Button variant="outline" className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/settings/verification" aria-label="Configure verification settings">
              <ClipboardCheck className="h-4 w-4 mr-2" />
              Verification Settings
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Label Printers Section - HW-INT-001 */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Printer className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Label Printers</CardTitle>
              <CardDescription>Find compatible printers and supplies</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Browse recommended label printers from Brother, DYMO, and Rollo. Get setup guides, find
            compatible label supplies, and access troubleshooting resources.
          </p>

          <Button variant="outline" className="w-full sm:w-auto min-h-[44px]" asChild>
            <Link href="/hardware/printers" aria-label="Browse label printers">
              <Printer className="h-4 w-4 mr-2" />
              Printer Marketplace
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
                deleteConfirmText !== 'DELETE' || isDeleting || (!isOAuthUser && !deletePassword)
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

/**
 * Security Section Component
 *
 * Handles biometric authentication settings:
 * - Enable/disable Face ID / Touch ID
 * - Session timeout configuration
 * - Destructive operation protection
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 */
function SecuritySection({ userId }: { userId?: string }) {
  const {
    isAvailable,
    isEnrolled,
    isEnabled,
    settings,
    isAuthenticating,
    authError,
    isLoading,
    enableBiometric,
    disableBiometric,
    updateSessionTimeout,
    updateDestructiveProtection,
    getBiometryDisplayName,
  } = useBiometric();

  const [showEnableDialog, setShowEnableDialog] = useState(false);
  const [showDisableDialog, setShowDisableDialog] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const biometryName = getBiometryDisplayName();

  // Handle enabling biometric
  const handleEnable = async () => {
    if (!userId) return;

    const result = await enableBiometric(userId);
    if (result.success) {
      setShowEnableDialog(false);
    }
  };

  // Handle disabling biometric
  const handleDisable = async () => {
    const success = await disableBiometric();
    if (success) {
      setShowDisableDialog(false);
    }
  };

  // Handle session timeout change
  const handleSessionTimeoutChange = async (value: string) => {
    setIsUpdating(true);
    await updateSessionTimeout(parseInt(value, 10));
    setIsUpdating(false);
  };

  // Handle destructive protection toggle
  const handleDestructiveToggle = async () => {
    if (!settings) return;
    setIsUpdating(true);
    await updateDestructiveProtection(!settings.requireForDestructive);
    setIsUpdating(false);
  };

  // Don't show section if biometric is not available
  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Fingerprint className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Security</CardTitle>
              <CardDescription>Loading security settings...</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Fingerprint className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Security</CardTitle>
              <CardDescription>Protect your app with biometric authentication</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Biometric availability */}
          {!isAvailable ? (
            <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
              <Fingerprint className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Biometric not available</p>
                <p className="text-sm text-muted-foreground mt-1">
                  This device does not support Face ID, Touch ID, or fingerprint authentication. You
                  can still use your password to access the app.
                </p>
              </div>
            </div>
          ) : !isEnrolled ? (
            <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-amber-800 dark:text-amber-200">
                  {biometryName} not set up
                </p>
                <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                  Set up {biometryName} in your device settings to enable biometric login.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Biometric toggle */}
              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <div className="flex items-center gap-3">
                  <Fingerprint className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-medium">{biometryName}</p>
                    <p className="text-sm text-muted-foreground">
                      {isEnabled ? 'Enabled for app access' : 'Tap to enable'}
                    </p>
                  </div>
                </div>
                <Button
                  variant={isEnabled ? 'outline' : 'default'}
                  size="sm"
                  onClick={() =>
                    isEnabled ? setShowDisableDialog(true) : setShowEnableDialog(true)
                  }
                  disabled={isAuthenticating || !userId}
                  className="min-h-[44px]"
                  aria-label={isEnabled ? `Disable ${biometryName}` : `Enable ${biometryName}`}
                >
                  {isAuthenticating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isEnabled ? (
                    'Disable'
                  ) : (
                    'Enable'
                  )}
                </Button>
              </div>

              {/* Additional settings when enabled */}
              {isEnabled && settings && (
                <>
                  {/* Session timeout */}
                  <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                    <div className="flex items-center gap-3">
                      <Clock className="h-5 w-5 text-primary" />
                      <div>
                        <p className="font-medium">Session timeout</p>
                        <p className="text-sm text-muted-foreground">
                          Re-authenticate after inactivity
                        </p>
                      </div>
                    </div>
                    <Select
                      value={settings.sessionTimeoutMinutes.toString()}
                      onValueChange={handleSessionTimeoutChange}
                      disabled={isUpdating}
                    >
                      <SelectTrigger
                        className="w-[130px] min-h-[44px]"
                        aria-label="Session timeout duration"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="5">5 minutes</SelectItem>
                        <SelectItem value="15">15 minutes</SelectItem>
                        <SelectItem value="30">30 minutes</SelectItem>
                        <SelectItem value="60">1 hour</SelectItem>
                        <SelectItem value="1440">24 hours</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Destructive operations protection */}
                  <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                    <div className="flex items-center gap-3">
                      <Lock className="h-5 w-5 text-primary" />
                      <div>
                        <p className="font-medium">Protect sensitive actions</p>
                        <p className="text-sm text-muted-foreground">
                          Require {biometryName} for delete and export
                        </p>
                      </div>
                    </div>
                    <Button
                      variant={settings.requireForDestructive ? 'default' : 'outline'}
                      size="sm"
                      onClick={handleDestructiveToggle}
                      disabled={isUpdating}
                      className="min-h-[44px]"
                      aria-label={
                        settings.requireForDestructive
                          ? 'Disable protection for sensitive actions'
                          : 'Enable protection for sensitive actions'
                      }
                    >
                      {isUpdating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : settings.requireForDestructive ? (
                        <>
                          <Check className="h-4 w-4 mr-2" />
                          On
                        </>
                      ) : (
                        'Off'
                      )}
                    </Button>
                  </div>
                </>
              )}

              {/* Error display */}
              {authError && (
                <div
                  className="p-3 bg-destructive/10 text-destructive text-sm rounded-lg"
                  role="alert"
                  aria-live="polite"
                >
                  {authError}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Enable Biometric Dialog */}
      <Dialog open={showEnableDialog} onOpenChange={setShowEnableDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enable {biometryName}</DialogTitle>
            <DialogDescription>
              Use {biometryName} to quickly and securely unlock the app. You can still use your
              password if needed.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
              <Fingerprint className="h-8 w-8 text-primary" />
              <div>
                <p className="font-medium">Verify your identity</p>
                <p className="text-sm text-muted-foreground">
                  You&apos;ll need to authenticate with {biometryName} to enable this feature.
                </p>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowEnableDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleEnable}
              disabled={isAuthenticating}
              className="min-h-[44px]"
              aria-label={`Enable ${biometryName}`}
            >
              {isAuthenticating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <Fingerprint className="h-4 w-4 mr-2" />
                  Enable {biometryName}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable Biometric Dialog */}
      <Dialog open={showDisableDialog} onOpenChange={setShowDisableDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable {biometryName}?</DialogTitle>
            <DialogDescription>
              You&apos;ll no longer be able to unlock the app with {biometryName}. You can re-enable
              it at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowDisableDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDisable}
              className="min-h-[44px]"
              aria-label={`Disable ${biometryName}`}
            >
              Disable
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Accessibility Section Component
 *
 * Provides accessibility settings including:
 * - Font size preference (A11-005)
 * - Reduced motion toggle (A11-006)
 *
 * A11-005: Text sizing options - User-controlled font scaling
 * A11-006: Reduced motion mode - Respect prefers-reduced-motion
 */
function AccessibilitySection() {
  const {
    preference: motionPreference,
    systemPrefersReducedMotion,
    setPreference: setMotionPreference,
  } = useReducedMotion();
  const { preference: fontPreference, setPreference: setFontPreference } = useFontSize();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <Accessibility className="h-5 w-5 text-primary" />
          <div>
            <CardTitle>Accessibility</CardTitle>
            <CardDescription>Customize your experience for comfort and usability</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Font Size Setting - A11-005 */}
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <div className="flex items-center gap-3">
            <Type className="h-5 w-5 text-primary" />
            <div>
              <p className="font-medium">Text size</p>
              <p className="text-sm text-muted-foreground">Adjust font size for readability</p>
            </div>
          </div>
          <Select
            value={fontPreference}
            onValueChange={(value) => setFontPreference(value as FontSizePreference)}
          >
            <SelectTrigger className="w-[150px] min-h-[44px]" aria-label="Text size preference">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">System default</SelectItem>
              <SelectItem value="small">Small (87.5%)</SelectItem>
              <SelectItem value="medium">Medium (100%)</SelectItem>
              <SelectItem value="large">Large (125%)</SelectItem>
              <SelectItem value="x-large">Extra large (150%)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Font size info */}
        <p className="text-xs text-muted-foreground">
          {fontPreference === 'system'
            ? 'Text size follows your browser or device settings.'
            : fontPreference === 'large'
              ? 'Text is 25% larger than the default size.'
              : fontPreference === 'x-large'
                ? 'Text is 50% larger than the default size.'
                : fontPreference === 'small'
                  ? 'Text is slightly smaller than the default size.'
                  : 'Text is displayed at the standard size.'}
        </p>

        {/* Reduced Motion Setting */}
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <div className="flex items-center gap-3">
            <Monitor className="h-5 w-5 text-primary" />
            <div>
              <p className="font-medium">Reduce motion</p>
              <p className="text-sm text-muted-foreground">Minimize animations and transitions</p>
            </div>
          </div>
          <Select
            value={motionPreference}
            onValueChange={(value) =>
              setMotionPreference(value as 'system' | 'reduce' | 'no-preference')
            }
          >
            <SelectTrigger
              className="w-[140px] min-h-[44px]"
              aria-label="Reduced motion preference"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">
                System{systemPrefersReducedMotion ? ' (On)' : ' (Off)'}
              </SelectItem>
              <SelectItem value="reduce">Always on</SelectItem>
              <SelectItem value="no-preference">Always off</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Info about the current state */}
        <p className="text-xs text-muted-foreground">
          {motionPreference === 'system'
            ? systemPrefersReducedMotion
              ? 'Animations are reduced based on your system preference.'
              : 'Animations are enabled based on your system preference.'
            : motionPreference === 'reduce'
              ? 'Animations are always reduced, regardless of system settings.'
              : 'Animations are always enabled, regardless of system settings.'}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * User Mode Section Component
 *
 * UX-SIMPLE-001: Hide complexity - Show advanced features only when needed
 *
 * Allows users to toggle between:
 * - Simplified mode (default): Progressive disclosure, essential features visible
 * - Power user mode: All features visible, full navigation
 */
function UserModeSection() {
  const { powerUserMode, togglePowerUserMode } = useUserPreferences();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <Zap className="h-5 w-5 text-primary" />
          <div>
            <CardTitle>Interface Mode</CardTitle>
            <CardDescription>Choose between simplified or full-featured interface</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Mode Toggle */}
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <div className="flex items-center gap-3">
            <Zap className="h-5 w-5 text-primary" />
            <div>
              <p className="font-medium">Power user mode</p>
              <p className="text-sm text-muted-foreground">
                Show all features and advanced options
              </p>
            </div>
          </div>
          <Button
            variant={powerUserMode ? 'default' : 'outline'}
            size="sm"
            onClick={togglePowerUserMode}
            className="min-h-[44px]"
            aria-label={powerUserMode ? 'Disable power user mode' : 'Enable power user mode'}
          >
            {powerUserMode ? (
              <>
                <Check className="h-4 w-4 mr-2" />
                On
              </>
            ) : (
              'Off'
            )}
          </Button>
        </div>

        {/* Mode explanation */}
        <div className="space-y-2 text-sm text-muted-foreground">
          {powerUserMode ? (
            <>
              <p className="flex items-start gap-2">
                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>All navigation items shown in the top bar</span>
              </p>
              <p className="flex items-start gap-2">
                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>Advanced form fields expanded by default</span>
              </p>
              <p className="flex items-start gap-2">
                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>Full dashboard with all statistics visible</span>
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>Simplified mode</strong> shows essential features first. Advanced options
                are available in collapsible sections and the &quot;More&quot; menu.
              </p>
              <p>
                As your inventory grows, more features will automatically become visible. Enable
                power user mode to see everything at once.
              </p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
