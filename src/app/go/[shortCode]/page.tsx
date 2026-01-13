'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ExternalLink, AlertCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { validateShortLinkRedirectUrl } from '@/lib/client-url-validation';

/**
 * Short Link Redirect Page
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * Handles /go/[shortCode] redirects with click tracking
 */

interface ResolveResponse {
  data?: {
    url: string;
    platform: string;
    expiresAt?: string;
  };
  error?: string;
}

export default function ShortLinkRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const shortCode = params.shortCode as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null);

  useEffect(() => {
    async function resolveAndRedirect() {
      try {
        const response = await fetch(
          `/api/deep-links/resolve?code=${encodeURIComponent(shortCode)}`
        );
        const result: ResolveResponse = await response.json();

        if (!response.ok || result.error) {
          setError(result.error || 'Link not found or has expired');
          setLoading(false);
          return;
        }

        if (result.data?.url) {
          const targetUrl = result.data.url;

          // Validate URL before redirect to prevent open redirect attacks
          const validation = validateShortLinkRedirectUrl(targetUrl);
          if (!validation.valid) {
            setBlockedUrl(targetUrl);
            setLoading(false);
            return;
          }

          setRedirectUrl(targetUrl);
          // Auto-redirect after a brief delay (for tracking to complete)
          setTimeout(() => {
            window.location.href = targetUrl;
          }, 500);
        } else {
          setError('Unable to resolve link');
          setLoading(false);
        }
      } catch {
        setError('Failed to resolve link. Please try again.');
        setLoading(false);
      }
    }

    if (shortCode) {
      resolveAndRedirect();
    }
  }, [shortCode]);

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5 animate-spin" />
              Redirecting...
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <p className="text-sm text-muted-foreground">
              You&apos;re being redirected to our partner site.
            </p>
            {redirectUrl && (
              <p className="text-xs text-muted-foreground truncate">
                Destination: {redirectUrl}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              Link Unavailable
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">{error}</p>
            <p className="text-sm text-muted-foreground">
              This link may have expired, been revoked, or reached its click limit.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => router.push('/')}>
                Go Home
              </Button>
              <Button variant="outline" onClick={() => window.location.reload()}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Blocked URL state - security warning
  if (blockedUrl) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-amber-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-600">
              <ShieldAlert className="h-5 w-5" />
              Redirect Blocked
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              This link points to an untrusted destination and has been blocked for your security.
            </p>
            <p className="text-xs text-muted-foreground font-mono break-all bg-muted p-2 rounded">
              {blockedUrl}
            </p>
            <p className="text-sm text-muted-foreground">
              If you believe this is a mistake, please contact support.
            </p>
            <Button variant="outline" onClick={() => router.push('/')}>
              Go Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Success state with manual redirect option
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Redirecting...</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">
            If you&apos;re not automatically redirected, click the button below.
          </p>
          {redirectUrl && (
            <Button asChild className="w-full">
              <a href={redirectUrl} rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4 mr-2" />
                Continue to Partner Site
              </a>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
