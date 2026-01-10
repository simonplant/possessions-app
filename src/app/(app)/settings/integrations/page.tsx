'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Link2,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
  Truck,
  Shield,
  Database,
  Store,
  Package,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * Integration Settings Page
 * INTEG-001: User settings allow enabling/disabling integrations
 *
 * Allows users to:
 * - View available partner integrations
 * - Enable/disable specific integrations
 * - See integration status and features
 */

// Partner type to icon mapping
const partnerTypeIcons: Record<string, React.ElementType> = {
  affiliate: ShoppingBag,
  data_enrichment: Database,
  marketplace: Store,
  insurance: Shield,
  moving: Truck,
  storage: Package,
};

interface Partner {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  type: string;
  status: string;
  features: {
    deepLinking?: boolean;
    priceComparison?: boolean;
    productLookup?: boolean;
    sellIntegration?: boolean;
  } | null;
}

interface UserPreference {
  partnerId: string;
  enabled: boolean;
}

export default function IntegrationSettingsPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [preferences, setPreferences] = useState<Map<string, boolean>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingPartner, setUpdatingPartner] = useState<string | null>(null);

  // Fetch partners and user preferences
  useEffect(() => {
    async function fetchData() {
      try {
        setIsLoading(true);
        setError(null);

        // Fetch partners
        const partnersResponse = await fetch('/api/integrations/partners');
        if (!partnersResponse.ok) {
          throw new Error('Failed to load partners');
        }
        const partnersData = await partnersResponse.json();

        // Fetch user preferences
        const prefsResponse = await fetch('/api/integrations/preferences');
        if (!prefsResponse.ok) {
          throw new Error('Failed to load preferences');
        }
        const prefsData = await prefsResponse.json();

        setPartners(partnersData.partners || []);

        // Build preferences map
        const prefsMap = new Map<string, boolean>();
        (prefsData.preferences || []).forEach((pref: UserPreference) => {
          prefsMap.set(pref.partnerId, pref.enabled);
        });
        setPreferences(prefsMap);
      } catch (err) {
        logError(err, { route: '/settings/integrations', userAction: 'loadSettings' });
        setError(err instanceof Error ? err.message : 'Failed to load settings');
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, []);

  // Toggle integration preference
  const handleToggle = useCallback(async (partnerId: string, currentEnabled: boolean) => {
    const newEnabled = !currentEnabled;
    setUpdatingPartner(partnerId);

    try {
      const response = await fetch('/api/integrations/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          partnerId,
          enabled: newEnabled,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update preference');
      }

      // Update local state
      setPreferences((prev) => {
        const next = new Map(prev);
        next.set(partnerId, newEnabled);
        return next;
      });
    } catch (err) {
      logError(err, { route: '/settings/integrations', userAction: 'updatePreference' });
      // Could show a toast here
    } finally {
      setUpdatingPartner(null);
    }
  }, []);

  // Get partner type display name
  const getTypeDisplayName = (type: string): string => {
    const names: Record<string, string> = {
      affiliate: 'Shopping',
      data_enrichment: 'Data Enrichment',
      marketplace: 'Marketplace',
      insurance: 'Insurance',
      moving: 'Moving Services',
      storage: 'Storage',
    };
    return names[type] || type;
  };

  // Get partner features as array
  const getPartnerFeatures = (features: Partner['features']): string[] => {
    if (!features) return [];
    const featureList: string[] = [];
    if (features.deepLinking) featureList.push('Deep Linking');
    if (features.priceComparison) featureList.push('Price Comparison');
    if (features.productLookup) featureList.push('Product Lookup');
    if (features.sellIntegration) featureList.push('Sell Integration');
    return featureList;
  };

  // Group partners by type
  const partnersByType = partners.reduce(
    (acc, partner) => {
      const type = partner.type;
      if (!acc[type]) {
        acc[type] = [];
      }
      acc[type].push(partner);
      return acc;
    },
    {} as Record<string, Partner[]>
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link2 className="h-8 w-8 text-muted-foreground" />
          <h1 className="text-3xl font-bold tracking-tight">Integrations</h1>
        </div>
        <div className="flex items-center justify-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <Link2 className="h-8 w-8 text-muted-foreground" />
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Integrations</h1>
          <p className="text-muted-foreground">
            Connect with partner services to enhance your inventory management
          </p>
        </div>
      </div>

      {/* Back to Settings */}
      <div>
        <Button variant="ghost" asChild className="min-h-[44px]">
          <Link href="/settings">
            <Settings className="h-4 w-4 mr-2" />
            Back to Settings
          </Link>
        </Button>
      </div>

      {/* Error State */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-destructive">Error loading integrations</p>
                <p className="text-sm text-muted-foreground mt-1">{error}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 min-h-[44px]"
                  onClick={() => window.location.reload()}
                >
                  Try Again
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {!error && partners.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <Link2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium">No integrations available</h3>
            <p className="text-muted-foreground mt-2">
              Partner integrations will appear here when available.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Partner Integrations by Type */}
      {!error &&
        Object.entries(partnersByType).map(([type, typePartners]) => {
          const TypeIcon = partnerTypeIcons[type] || Link2;

          return (
            <Card key={type}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <TypeIcon className="h-5 w-5 text-primary" />
                  <div>
                    <CardTitle>{getTypeDisplayName(type)}</CardTitle>
                    <CardDescription>
                      {typePartners.length} integration{typePartners.length !== 1 ? 's' : ''}{' '}
                      available
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {typePartners.map((partner) => {
                  const isEnabled = preferences.get(partner.id) ?? true;
                  const isUpdating = updatingPartner === partner.id;
                  const features = getPartnerFeatures(partner.features);

                  return (
                    <div
                      key={partner.id}
                      className="flex items-start justify-between p-4 border rounded-lg"
                      role="listitem"
                      aria-label={`${partner.name} integration`}
                    >
                      <div className="flex items-start gap-4">
                        {/* Partner Logo or Placeholder */}
                        <div className="w-12 h-12 bg-muted rounded-lg flex items-center justify-center shrink-0">
                          {partner.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={partner.logoUrl}
                              alt={`${partner.name} logo`}
                              className="w-10 h-10 object-contain"
                            />
                          ) : (
                            <TypeIcon className="h-6 w-6 text-muted-foreground" />
                          )}
                        </div>

                        {/* Partner Info */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium">{partner.name}</h4>
                            {isEnabled ? (
                              <Badge
                                variant="default"
                                className="text-xs flex items-center gap-1"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Enabled
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-xs">
                                Disabled
                              </Badge>
                            )}
                          </div>

                          {partner.description && (
                            <p className="text-sm text-muted-foreground">{partner.description}</p>
                          )}

                          {/* Features */}
                          {features.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {features.map((feature) => (
                                <Badge key={feature} variant="outline" className="text-xs">
                                  {feature}
                                </Badge>
                              ))}
                            </div>
                          )}

                          {/* Website Link */}
                          {partner.websiteUrl && (
                            <a
                              href={partner.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-2"
                              aria-label={`Visit ${partner.name} website (opens in new tab)`}
                            >
                              <ExternalLink className="h-3 w-3" />
                              Learn more
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Toggle Switch */}
                      <div className="flex items-center gap-2">
                        {isUpdating && <Loader2 className="h-4 w-4 animate-spin" />}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${partner.name} integration`}
                          onClick={() => handleToggle(partner.id, isEnabled)}
                          disabled={isUpdating}
                          className="min-w-[44px] min-h-[44px] p-2 flex items-center justify-center"
                        >
                          {isEnabled ? (
                            <ToggleRight className="h-8 w-8 text-primary" />
                          ) : (
                            <ToggleLeft className="h-8 w-8 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          );
        })}

      {/* Privacy Notice */}
      <Card className="border-dashed">
        <CardContent className="py-6">
          <div className="flex items-start gap-3">
            <Shield className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">Your privacy matters</p>
              <p className="text-sm text-muted-foreground mt-1">
                When you use partner integrations, we may share relevant item information (like
                product names or categories) to provide personalized recommendations. We never
                share your personal information without your explicit consent. You can disable
                any integration at any time.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
