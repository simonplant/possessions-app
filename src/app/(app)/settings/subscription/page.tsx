'use client';
import { logError, logWarning } from '@/lib/error-logger';
import { validateStripeRedirectUrl } from '@/lib/client-url-validation';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Crown,
  Loader2,
  Sparkles,
  X,
  ExternalLink,
  CreditCard,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TIER_CONFIGS, type SubscriptionTier, type TierConfig } from '@/services/stripe';

/**
 * Subscription / Upgrade Page
 * PAY-002: Upgrade screen - Show tiers and checkout
 *
 * Displays tier comparison table with current plan highlighted,
 * upgrade benefits, and Stripe checkout integration.
 */

interface SubscriptionData {
  tier: SubscriptionTier;
  status: string | null;
  currentPeriodEnd: string | null;
  tierConfig: TierConfig;
}

export default function SubscriptionPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status: authStatus } = useSession();

  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState<SubscriptionTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [showCanceledDialog, setShowCanceledDialog] = useState(false);

  // Check for success/canceled query params from Stripe redirect
  useEffect(() => {
    if (searchParams.get('success') === 'true') {
      setShowSuccessDialog(true);
      // Remove query params from URL
      router.replace('/settings/subscription');
    } else if (searchParams.get('canceled') === 'true') {
      setShowCanceledDialog(true);
      // Remove query params from URL
      router.replace('/settings/subscription');
    }
  }, [searchParams, router]);

  // Fetch current subscription status
  const fetchSubscription = useCallback(async () => {
    try {
      const response = await fetch('/api/stripe/subscription');
      if (response.ok) {
        const data = await response.json();
        setSubscription(data.subscription);
      } else {
        // Default to free tier if not authenticated or error
        setSubscription({
          tier: 'free',
          status: null,
          currentPeriodEnd: null,
          tierConfig: TIER_CONFIGS.free,
        });
      }
    } catch (err) {
      logError(err, { route: '/settings/subscription', userAction: 'fetchSubscription' });
      // Default to free tier on error
      setSubscription({
        tier: 'free',
        status: null,
        currentPeriodEnd: null,
        tierConfig: TIER_CONFIGS.free,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  // Handle tier selection and checkout
  const handleSelectTier = async (tier: 'personal' | 'premium') => {
    if (authStatus !== 'authenticated') {
      router.push('/auth/signin?callbackUrl=/settings/subscription');
      return;
    }

    setIsProcessing(tier);
    setError(null);

    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create checkout session');
      }

      const { url } = await response.json();

      // Validate URL before redirect to prevent open redirect attacks
      const validation = validateStripeRedirectUrl(url);
      if (!validation.valid) {
        logWarning('Blocked invalid Stripe checkout redirect', {
          route: '/settings/subscription',
          userAction: 'checkout',
          metadata: { url, error: validation.error },
        });
        throw new Error('Invalid checkout URL received from server');
      }

      // Redirect to Stripe Checkout
      window.location.href = url;
    } catch (err) {
      logError(err, { route: '/settings/subscription', userAction: 'checkout' });
      setError(err instanceof Error ? err.message : 'Failed to start checkout. Please try again.');
      setIsProcessing(null);
    }
  };

  // Handle manage subscription (Stripe Portal)
  const handleManageSubscription = async () => {
    setIsProcessing('premium'); // Just to show loading state
    setError(null);

    try {
      const response = await fetch('/api/stripe/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          returnUrl: `${window.location.origin}/settings/subscription`,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to open billing portal');
      }

      const { url } = await response.json();

      // Validate URL before redirect to prevent open redirect attacks
      const validation = validateStripeRedirectUrl(url);
      if (!validation.valid) {
        logWarning('Blocked invalid Stripe portal redirect', {
          route: '/settings/subscription',
          userAction: 'openPortal',
          metadata: { url, error: validation.error },
        });
        throw new Error('Invalid billing portal URL received from server');
      }

      window.location.href = url;
    } catch (err) {
      logError(err, { route: '/settings/subscription', userAction: 'openPortal' });
      setError(
        err instanceof Error ? err.message : 'Failed to open billing portal. Please try again.'
      );
      setIsProcessing(null);
    }
  };

  const tiers: { key: SubscriptionTier; config: TierConfig }[] = [
    { key: 'free', config: TIER_CONFIGS.free },
    { key: 'personal', config: TIER_CONFIGS.personal },
    { key: 'premium', config: TIER_CONFIGS.premium },
  ];

  const currentTier = subscription?.tier || 'free';
  const isSubscribed = currentTier !== 'free' && subscription?.status === 'active';

  const formatPrice = (price: number): string => {
    if (price === 0) return 'Free';
    return `$${price.toFixed(2)}/year`;
  };

  const formatPeriodEnd = (dateStr: string | null): string => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="space-y-6">
      {/* Page Header with Back Button */}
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
          <h1 className="text-3xl font-bold tracking-tight">Subscription</h1>
          <p className="text-muted-foreground">Manage your plan and billing</p>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="border-destructive bg-destructive/10">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <X className="h-5 w-5 text-destructive" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Current Plan Status */}
      {isLoading ? (
        <Card>
          <CardContent className="py-8 flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-muted-foreground">Loading subscription...</span>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Crown className="h-5 w-5 text-primary" />
                <div>
                  <CardTitle>Current Plan</CardTitle>
                  <CardDescription>
                    {isSubscribed
                      ? `Your ${subscription?.tierConfig.name} subscription`
                      : 'You are on the Free plan'}
                  </CardDescription>
                </div>
              </div>
              <Badge variant={currentTier === 'free' ? 'outline' : 'default'}>
                {subscription?.tierConfig.name}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-medium">{formatPrice(subscription?.tierConfig.priceYearly || 0)}</p>
                {subscription?.currentPeriodEnd && subscription.status === 'active' && (
                  <p className="text-sm text-muted-foreground">
                    Renews on {formatPeriodEnd(subscription.currentPeriodEnd)}
                  </p>
                )}
              </div>
              {isSubscribed && (
                <Button
                  variant="outline"
                  onClick={handleManageSubscription}
                  disabled={isProcessing !== null}
                  className="min-h-[44px]"
                  aria-label="Manage subscription and billing"
                >
                  {isProcessing ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <CreditCard className="h-4 w-4 mr-2" />
                  )}
                  Manage Billing
                  <ExternalLink className="h-3 w-3 ml-2" />
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tier Comparison */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Choose Your Plan</h2>

        <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label="Subscription tiers">
          {tiers.map(({ key, config }) => {
            const isCurrentPlan = key === currentTier;
            const isUpgrade =
              (currentTier === 'free' && key !== 'free') ||
              (currentTier === 'personal' && key === 'premium');
            const isDowngrade =
              (currentTier === 'premium' && key !== 'premium') ||
              (currentTier === 'personal' && key === 'free');

            return (
              <Card
                key={key}
                className={`relative transition-all ${
                  isCurrentPlan
                    ? 'border-primary ring-2 ring-primary'
                    : 'hover:border-primary/50'
                }`}
                role="radio"
                aria-checked={isCurrentPlan}
                aria-label={`${config.name} plan`}
              >
                {isCurrentPlan && (
                  <Badge
                    className="absolute -top-2 left-4"
                    variant="default"
                  >
                    Current plan
                  </Badge>
                )}

                {key === 'premium' && !isCurrentPlan && (
                  <Badge
                    className="absolute -top-2 right-4 bg-gradient-to-r from-purple-500 to-pink-500"
                    variant="default"
                  >
                    <Sparkles className="h-3 w-3 mr-1" />
                    Best value
                  </Badge>
                )}

                <CardHeader className="pt-6">
                  <CardTitle className="flex items-center gap-2">
                    {key === 'premium' && <Crown className="h-5 w-5 text-yellow-500" />}
                    {config.name}
                  </CardTitle>
                  <CardDescription>
                    <span className="text-2xl font-bold text-foreground">
                      {config.priceYearly === 0 ? 'Free' : `$${config.priceYearly}`}
                    </span>
                    {config.priceYearly > 0 && (
                      <span className="text-muted-foreground">/year</span>
                    )}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Features List */}
                  <ul className="space-y-2" aria-label={`${config.name} features`}>
                    {config.features.map((feature, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm">
                        <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Action Button */}
                  {isCurrentPlan ? (
                    <Button
                      variant="outline"
                      className="w-full min-h-[44px]"
                      disabled
                      aria-label={`${config.name} is your current plan`}
                    >
                      <Check className="h-4 w-4 mr-2" />
                      Current Plan
                    </Button>
                  ) : isDowngrade ? (
                    <Button
                      variant="outline"
                      className="w-full min-h-[44px]"
                      onClick={handleManageSubscription}
                      disabled={isProcessing !== null}
                      aria-label={`Downgrade to ${config.name}`}
                    >
                      {isProcessing === key ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : null}
                      Manage Plan
                    </Button>
                  ) : isUpgrade ? (
                    <Button
                      className="w-full min-h-[44px]"
                      onClick={() => handleSelectTier(key as 'personal' | 'premium')}
                      disabled={isProcessing !== null}
                      aria-label={`Upgrade to ${config.name}`}
                    >
                      {isProcessing === key ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-2" />
                      )}
                      {isProcessing === key ? 'Processing...' : 'Upgrade'}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      className="w-full min-h-[44px]"
                      disabled
                      aria-label={`${config.name} plan`}
                    >
                      Free Forever
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Benefits Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Why Upgrade?
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <h3 className="font-medium">Track More Stuff</h3>
              <p className="text-sm text-muted-foreground">
                Personal plans let you track up to 500 items across 3 properties. Premium is
                unlimited.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-medium">AI-Powered Features</h3>
              <p className="text-sm text-muted-foreground">
                Get automatic categorization and smart suggestions for your inventory.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-medium">Moving Made Easy</h3>
              <p className="text-sm text-muted-foreground">
                Use our moving workflow to track boxes, print labels, and stay organized.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-medium">Insurance Ready</h3>
              <p className="text-sm text-muted-foreground">
                Generate professional reports for insurance claims with photos and valuations.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Security Note */}
      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <CreditCard className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">Secure Payment</p>
              <p className="text-sm text-muted-foreground">
                Payments are processed securely by Stripe. We never store your card details.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Success Dialog */}
      <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <Check className="h-5 w-5" />
              Subscription Activated!
            </DialogTitle>
            <DialogDescription>
              Thank you for upgrading! Your new plan is now active. Enjoy all the premium features.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => {
                setShowSuccessDialog(false);
                fetchSubscription(); // Refresh subscription data
              }}
              className="min-h-[44px]"
            >
              Get Started
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Canceled Dialog */}
      <Dialog open={showCanceledDialog} onOpenChange={setShowCanceledDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Checkout Canceled</DialogTitle>
            <DialogDescription>
              No worries! You can upgrade anytime. Your current plan remains unchanged.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCanceledDialog(false)}
              className="min-h-[44px]"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
