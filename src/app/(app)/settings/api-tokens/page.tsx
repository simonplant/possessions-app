'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import {
  ArrowLeft,
  Key,
  Plus,
  Loader2,
  Copy,
  Check,
  Trash2,
  AlertTriangle,
  Clock,
  Activity,
  Crown,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { logError } from '@/lib/error-logger';

/**
 * API Tokens Settings Page
 * INT-002: Personal API tokens - User-managed API access
 *
 * Premium users can:
 * - View their existing API tokens
 * - Create new tokens with scopes and expiry
 * - Copy tokens securely
 * - Revoke/delete tokens
 * - View usage statistics per token
 */

interface ApiToken {
  id: string;
  name: string;
  keyPrefix: string;
  scope: 'read' | 'write' | 'read_write';
  isActive: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  rateLimitPerMinute: number;
  rateLimitPerHour: number;
  createdAt: string;
}

interface NewTokenResponse {
  id: string;
  key: string;
  keyPrefix: string;
  name: string;
  scope: string;
  expiresAt: string | null;
  rateLimitPerMinute: number;
  rateLimitPerHour: number;
}

export default function ApiTokensPage() {
  const { status: authStatus } = useSession();

  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPremium, setIsPremium] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create token dialog state
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newTokenName, setNewTokenName] = useState('');
  const [newTokenScope, setNewTokenScope] = useState<'read' | 'write' | 'read_write'>('read');
  const [newTokenExpiry, setNewTokenExpiry] = useState<string>('never');

  // Show token dialog (after creation)
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [generatedToken, setGeneratedToken] = useState<NewTokenResponse | null>(null);
  const [tokenCopied, setTokenCopied] = useState(false);
  const [showToken, setShowToken] = useState(false);

  // Delete confirmation
  const [tokenToDelete, setTokenToDelete] = useState<ApiToken | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch tokens
  const fetchTokens = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch('/api/api-keys');

      if (response.status === 403) {
        // Not premium
        setIsPremium(false);
        setTokens([]);
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to fetch API tokens');
      }

      const { data } = await response.json();
      setTokens(data);
      setIsPremium(true);
    } catch (err) {
      logError(err, { route: '/settings/api-tokens', userAction: 'fetchTokens' });
      setError(err instanceof Error ? err.message : 'Failed to load tokens');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      fetchTokens();
    } else if (authStatus === 'unauthenticated') {
      setIsLoading(false);
    }
  }, [authStatus, fetchTokens]);

  // Create new token
  const handleCreateToken = async () => {
    if (!newTokenName.trim()) {
      setError('Token name is required');
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const body: { name: string; scope: string; expiresInDays?: number } = {
        name: newTokenName.trim(),
        scope: newTokenScope,
      };

      if (newTokenExpiry !== 'never') {
        body.expiresInDays = parseInt(newTokenExpiry, 10);
      }

      const response = await fetch('/api/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create token');
      }

      const { data } = await response.json();
      setGeneratedToken(data);
      setShowCreateDialog(false);
      setShowTokenDialog(true);
      setTokenCopied(false);
      setShowToken(false);

      // Reset form
      setNewTokenName('');
      setNewTokenScope('read');
      setNewTokenExpiry('never');

      // Refresh token list
      fetchTokens();
    } catch (err) {
      logError(err, { route: '/settings/api-tokens', userAction: 'createToken' });
      setError(err instanceof Error ? err.message : 'Failed to create token');
    } finally {
      setIsCreating(false);
    }
  };

  // Copy token to clipboard
  const handleCopyToken = async () => {
    if (!generatedToken?.key) return;

    try {
      await navigator.clipboard.writeText(generatedToken.key);
      setTokenCopied(true);
      setTimeout(() => setTokenCopied(false), 3000);
    } catch {
      setError('Failed to copy token');
    }
  };

  // Delete token
  const handleDeleteToken = async () => {
    if (!tokenToDelete) return;

    setIsDeleting(true);
    setError(null);

    try {
      const response = await fetch(`/api/api-keys/${tokenToDelete.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete token');
      }

      setTokenToDelete(null);
      fetchTokens();
    } catch (err) {
      logError(err, { route: '/settings/api-tokens', userAction: 'deleteToken' });
      setError(err instanceof Error ? err.message : 'Failed to delete token');
    } finally {
      setIsDeleting(false);
    }
  };

  // Format date
  const formatDate = (dateStr: string | null): string => {
    if (!dateStr) return 'Never';
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // Format relative time
  const formatTimeAgo = (dateStr: string | null): string => {
    if (!dateStr) return 'Never used';
    const date = new Date(dateStr);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  // Get scope badge variant
  const getScopeBadge = (scope: string) => {
    switch (scope) {
      case 'read':
        return <Badge variant="secondary">Read only</Badge>;
      case 'write':
        return <Badge variant="default">Write only</Badge>;
      case 'read_write':
        return <Badge variant="default">Read & Write</Badge>;
      default:
        return <Badge variant="outline">{scope}</Badge>;
    }
  };

  // Check if token is expired
  const isExpired = (expiresAt: string | null): boolean => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  if (authStatus === 'loading' || isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild className="min-h-[44px] min-w-[44px] -ml-2">
            <Link href="/settings">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">API Tokens</h1>
            <p className="text-muted-foreground">Manage your API access tokens</p>
          </div>
        </div>
        <Card>
          <CardContent className="py-8 flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-muted-foreground">Loading tokens...</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Not authenticated
  if (authStatus !== 'authenticated') {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild className="min-h-[44px] min-w-[44px] -ml-2">
            <Link href="/settings">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">API Tokens</h1>
            <p className="text-muted-foreground">Manage your API access tokens</p>
          </div>
        </div>
        <Card>
          <CardContent className="py-8 text-center space-y-4">
            <Key className="h-12 w-12 mx-auto text-muted-foreground" />
            <div>
              <p className="font-medium">Sign in required</p>
              <p className="text-sm text-muted-foreground">
                Please sign in to manage your API tokens.
              </p>
            </div>
            <Button asChild className="min-h-[44px]">
              <Link href="/auth/signin?callbackUrl=/settings/api-tokens">Sign In</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Not premium
  if (!isPremium) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="min-h-[44px] min-w-[44px] -ml-2"
            aria-label="Back to settings"
          >
            <Link href="/settings">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">API Tokens</h1>
            <p className="text-muted-foreground">Manage your API access tokens</p>
          </div>
        </div>

        <Card>
          <CardContent className="py-8 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <Crown className="h-8 w-8 text-amber-500" />
            </div>
            <div>
              <p className="font-medium text-lg">Premium Feature</p>
              <p className="text-sm text-muted-foreground mt-1">
                API access is available for Premium subscribers. Upgrade to create personal API
                tokens and integrate with external tools.
              </p>
            </div>
            <Button asChild className="min-h-[44px]">
              <Link href="/settings/subscription">
                <Crown className="h-4 w-4 mr-2" />
                Upgrade to Premium
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5 text-primary" />
              What can you do with API tokens?
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                <span>Access your inventory data programmatically</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                <span>Build custom integrations and automations</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                <span>Control access with scoped permissions (read-only or read-write)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                <span>Set expiration dates for temporary access</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                <span>Revoke tokens instantly when no longer needed</span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="min-h-[44px] min-w-[44px] -ml-2"
            aria-label="Back to settings"
          >
            <Link href="/settings">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">API Tokens</h1>
            <p className="text-muted-foreground">Manage your API access tokens</p>
          </div>
        </div>
        <Button onClick={() => setShowCreateDialog(true)} className="min-h-[44px]">
          <Plus className="h-4 w-4 mr-2" />
          New Token
        </Button>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="border-destructive bg-destructive/10">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              <p className="text-sm text-destructive">{error}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setError(null)}
                className="ml-auto min-h-[44px]"
              >
                Dismiss
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Token List */}
      {tokens.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <Key className="h-12 w-12 mx-auto text-muted-foreground" />
            <div>
              <p className="font-medium">No API tokens yet</p>
              <p className="text-sm text-muted-foreground">
                Create your first API token to start integrating with external tools.
              </p>
            </div>
            <Button onClick={() => setShowCreateDialog(true)} className="min-h-[44px]">
              <Plus className="h-4 w-4 mr-2" />
              Create Token
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {tokens.map((token) => (
            <Card
              key={token.id}
              className={
                !token.isActive || isExpired(token.expiresAt)
                  ? 'opacity-60 border-dashed'
                  : undefined
              }
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Key className="h-4 w-4" />
                      {token.name}
                      {(!token.isActive || isExpired(token.expiresAt)) && (
                        <Badge variant="outline" className="text-xs">
                          {!token.isActive ? 'Revoked' : 'Expired'}
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {token.keyPrefix}••••••••
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {getScopeBadge(token.scope)}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTokenToDelete(token)}
                      className="min-h-[44px] min-w-[44px] text-destructive hover:text-destructive"
                      aria-label={`Delete token ${token.name}`}
                      disabled={!token.isActive}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    <span>
                      {token.expiresAt
                        ? `Expires ${formatDate(token.expiresAt)}`
                        : 'Never expires'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Activity className="h-4 w-4" />
                    <span>
                      {token.totalRequests.toLocaleString()} requests
                    </span>
                  </div>
                  <div>Last used: {formatTimeAgo(token.lastUsedAt)}</div>
                  <div>Created {formatDate(token.createdAt)}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* API Documentation Link */}
      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Key className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">API Documentation</p>
              <p className="text-sm text-muted-foreground">
                Access the full API documentation at{' '}
                <code className="text-xs bg-muted px-1 py-0.5 rounded">/api/v1/openapi</code> to see
                all available endpoints and how to authenticate your requests.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Create Token Dialog */}
      <Dialog
        open={showCreateDialog}
        onOpenChange={(open) => {
          setShowCreateDialog(open);
          if (!open) {
            setNewTokenName('');
            setNewTokenScope('read');
            setNewTokenExpiry('never');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create API Token</DialogTitle>
            <DialogDescription>
              Generate a new API token for external integrations. The token will only be shown once.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="token-name">Token Name</Label>
              <Input
                id="token-name"
                value={newTokenName}
                onChange={(e) => setNewTokenName(e.target.value)}
                placeholder="e.g., Home Assistant, Automation Script"
                className="min-h-[44px]"
                aria-describedby="token-name-hint"
              />
              <p id="token-name-hint" className="text-xs text-muted-foreground">
                A memorable name to identify this token&apos;s purpose.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="token-scope">Permissions</Label>
              <Select value={newTokenScope} onValueChange={(v) => setNewTokenScope(v as typeof newTokenScope)}>
                <SelectTrigger className="min-h-[44px]" id="token-scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="read">Read only — Can view items and locations</SelectItem>
                  <SelectItem value="write">Write only — Can create and modify data</SelectItem>
                  <SelectItem value="read_write">Read & Write — Full access</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="token-expiry">Expiration</Label>
              <Select value={newTokenExpiry} onValueChange={setNewTokenExpiry}>
                <SelectTrigger className="min-h-[44px]" id="token-expiry">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="never">Never expires</SelectItem>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="180">180 days</SelectItem>
                  <SelectItem value="365">1 year</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateToken}
              disabled={isCreating || !newTokenName.trim()}
              className="min-h-[44px]"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Key className="h-4 w-4 mr-2" />
                  Create Token
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Show Generated Token Dialog */}
      <Dialog
        open={showTokenDialog}
        onOpenChange={(open) => {
          if (!open && !tokenCopied) {
            // Warn user if they haven't copied the token
            const confirmed = window.confirm(
              'Have you copied the token? It will not be shown again.'
            );
            if (!confirmed) return;
          }
          setShowTokenDialog(open);
          setGeneratedToken(null);
          setShowToken(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <Check className="h-5 w-5" />
              Token Created
            </DialogTitle>
            <DialogDescription>
              Copy your new API token now. For security, it will not be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-4 bg-muted rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{generatedToken?.name}</span>
                {generatedToken?.scope && getScopeBadge(generatedToken.scope)}
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-sm bg-background p-2 rounded border font-mono break-all">
                  {showToken ? generatedToken?.key : '•'.repeat(40)}
                </code>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowToken(!showToken)}
                  className="min-h-[44px] min-w-[44px]"
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyToken}
                  className="min-h-[44px] min-w-[44px]"
                  aria-label="Copy token to clipboard"
                >
                  {tokenCopied ? (
                    <Check className="h-4 w-4 text-green-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {tokenCopied && (
                <p className="text-sm text-green-600">Token copied to clipboard!</p>
              )}
            </div>
            <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-900/30 rounded-lg border border-amber-200 dark:border-amber-800">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-700 dark:text-amber-300">
                Store this token securely. You won&apos;t be able to see it again.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                setShowTokenDialog(false);
                setGeneratedToken(null);
                setShowToken(false);
              }}
              className="min-h-[44px]"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!tokenToDelete}
        onOpenChange={(open) => {
          if (!open) setTokenToDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Revoke Token</DialogTitle>
            <DialogDescription>
              Are you sure you want to revoke the token &quot;{tokenToDelete?.name}&quot;? Any
              applications using this token will immediately lose access.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setTokenToDelete(null)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteToken}
              disabled={isDeleting}
              className="min-h-[44px]"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Revoking...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Revoke Token
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
