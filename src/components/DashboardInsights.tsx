'use client';

/**
 * Dashboard Insights Component
 *
 * UX-003: Progressive disclosure based on inventory size
 *
 * Density levels:
 * - simple: <10 items - Location breakdown only (basic)
 * - standard: 10-50 items - Add state badges
 * - full: 50+ items - Add categories, all insights
 *
 * Users can manually toggle to expand/collapse insights.
 */

import { useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Home,
  Archive,
  Package,
  ChevronDown,
  ChevronUp,
  BarChart3,
} from 'lucide-react';
import { useDashboardDensity, DASHBOARD_DENSITY_THRESHOLDS } from '@/contexts/UserPreferencesContext';

export interface DashboardInsightsProps {
  itemCount: number;
  itemsInHomes: number;
  itemsInStorage: number;
  itemsUnlocated: number;
  stateCounts: Record<string, number>;
  topCategories: [string, number][];
}

function getStateBadge(state: string) {
  const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    ACTIVE: 'default',
    STORED: 'secondary',
    PACKED: 'outline',
    IN_TRANSIT: 'destructive',
    LOANED: 'secondary',
    UNKNOWN: 'outline',
  };
  return variants[state] || 'outline';
}

export function DashboardInsights({
  itemCount,
  itemsInHomes,
  itemsInStorage,
  itemsUnlocated,
  stateCounts,
  topCategories,
}: DashboardInsightsProps) {
  const { dashboardDensity, setDashboardDensity, getEffectiveDashboardDensity } = useDashboardDensity();
  const effectiveDensity = getEffectiveDashboardDensity(itemCount);

  // Track if user has manually expanded insights
  const [manuallyExpanded, setManuallyExpanded] = useState(false);

  // Determine what to show based on effective density and manual expansion
  const showStateBadges = effectiveDensity !== 'simple' || manuallyExpanded;
  const showCategories = effectiveDensity === 'full' || manuallyExpanded;

  // Show expand button if not already showing everything
  const canExpand = effectiveDensity !== 'full' && !manuallyExpanded;
  const canCollapse = manuallyExpanded;

  const handleToggleExpand = () => {
    if (manuallyExpanded) {
      setManuallyExpanded(false);
    } else {
      setManuallyExpanded(true);
    }
  };

  if (itemCount === 0) {
    return null;
  }

  return (
    <section aria-label="Inventory insights" className="space-y-4 animate-stagger">
      {/* Location Breakdown - Always shown */}
      <Card>
        <CardHeader>
          <CardTitle id="location-breakdown-heading">Items by Location</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4" aria-labelledby="location-breakdown-heading">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <Home className="h-4 w-4 text-state-active" aria-hidden="true" />
                <span id="homes-label">In Homes</span>
              </div>
              <span className="font-medium">{itemsInHomes}</span>
            </div>
            <div
              role="progressbar"
              aria-labelledby="homes-label"
              aria-valuenow={itemsInHomes}
              aria-valuemin={0}
              aria-valuemax={itemCount}
              aria-valuetext={`${itemsInHomes} of ${itemCount} items in homes`}
              className="h-3 bg-secondary rounded-full overflow-hidden"
            >
              <div
                className="h-full bg-state-active rounded-full transition-all"
                style={{
                  width: `${itemCount > 0 ? (itemsInHomes / itemCount) * 100 : 0}%`,
                }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-state-stored" aria-hidden="true" />
                <span id="storage-label">In Storage</span>
              </div>
              <span className="font-medium">{itemsInStorage}</span>
            </div>
            <div
              role="progressbar"
              aria-labelledby="storage-label"
              aria-valuenow={itemsInStorage}
              aria-valuemin={0}
              aria-valuemax={itemCount}
              aria-valuetext={`${itemsInStorage} of ${itemCount} items in storage`}
              className="h-3 bg-secondary rounded-full overflow-hidden"
            >
              <div
                className="h-full bg-state-stored rounded-full transition-all"
                style={{
                  width: `${itemCount > 0 ? (itemsInStorage / itemCount) * 100 : 0}%`,
                }}
              />
            </div>
          </div>

          {itemsUnlocated > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-state-warning" aria-hidden="true" />
                  <span id="unlocated-label">Unlocated</span>
                </div>
                <span className="font-medium">{itemsUnlocated}</span>
              </div>
              <div
                role="progressbar"
                aria-labelledby="unlocated-label"
                aria-valuenow={itemsUnlocated}
                aria-valuemin={0}
                aria-valuemax={itemCount}
                aria-valuetext={`${itemsUnlocated} of ${itemCount} items unlocated`}
                className="h-3 bg-secondary rounded-full overflow-hidden"
              >
                <div
                  className="h-full bg-state-warning rounded-full transition-all"
                  style={{
                    width: `${itemCount > 0 ? (itemsUnlocated / itemCount) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Grid for additional insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* State Breakdown - Standard and Full density */}
        {showStateBadges && Object.keys(stateCounts).length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle id="state-breakdown-heading">Items by State</CardTitle>
            </CardHeader>
            <CardContent>
              <div
                className="flex flex-wrap gap-2"
                role="list"
                aria-labelledby="state-breakdown-heading"
              >
                {Object.entries(stateCounts)
                  .sort((a, b) => b[1] - a[1])
                  .map(([state, stateCount]) => (
                    <Badge
                      key={state}
                      variant={getStateBadge(state)}
                      className="text-sm py-1 px-3"
                      role="listitem"
                    >
                      {state.replace('_', ' ').toLowerCase()}: {stateCount}
                    </Badge>
                  ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Top Categories - Full density only */}
        {showCategories && topCategories.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle id="top-categories-heading">Top Categories</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3" aria-labelledby="top-categories-heading">
              {topCategories.map(([category, catCount], index) => {
                const categoryId = `category-${index}`;
                return (
                  <div key={category} className="flex items-center gap-3">
                    <div
                      className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-medium"
                      aria-hidden="true"
                    >
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-sm">
                        <span id={categoryId} className="truncate">
                          {category}
                        </span>
                        <span className="font-medium ml-2">{catCount}</span>
                      </div>
                      <div
                        role="progressbar"
                        aria-labelledby={categoryId}
                        aria-valuenow={catCount}
                        aria-valuemin={0}
                        aria-valuemax={itemCount}
                        aria-valuetext={`${catCount} of ${itemCount} items in ${category}`}
                        className="h-1.5 bg-secondary rounded-full overflow-hidden mt-1"
                      >
                        <div
                          className="h-full bg-primary rounded-full transition-all"
                          style={{
                            width: `${itemCount > 0 ? (catCount / itemCount) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Show More/Less Insights Toggle */}
      {(canExpand || canCollapse) && (
        <div className="flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleToggleExpand}
            className="text-muted-foreground hover:text-foreground"
          >
            <BarChart3 className="h-4 w-4 mr-2" aria-hidden="true" />
            {canExpand ? 'Show more insights' : 'Show fewer insights'}
            {canExpand ? (
              <ChevronDown className="h-4 w-4 ml-1" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-4 w-4 ml-1" aria-hidden="true" />
            )}
          </Button>
        </div>
      )}

      {/* Density Preference Link - shown for users who might want to set a permanent preference */}
      {dashboardDensity === 'auto' && itemCount >= DASHBOARD_DENSITY_THRESHOLDS.simple && (
        <div className="text-center">
          <Link
            href="/settings"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Customize dashboard density in settings
          </Link>
        </div>
      )}
    </section>
  );
}
