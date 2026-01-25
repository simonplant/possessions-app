import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import Link from 'next/link';
import { MapPin, Tag, AlertTriangle, Clock, DollarSign, ArrowRight, Activity } from 'lucide-react';
import { CircularProgress } from '@/components/CircularProgress';
import { ScoreTrendChart } from '@/components/ScoreTrendChart';
import { getScoreColor, getScoreBgColor } from '@/components/DataCurrencyScoreCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default async function DataCurrencyDashboardPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const dataCurrencyService = new DataCurrencyService(db);

  const [qualityScore, locationBreakdown, categoryBreakdown, scoreTrend, stalestItems] =
    await Promise.all([
      dataCurrencyService.getDataQualityScore(session.user.id),
      dataCurrencyService.getQualityByLocation(session.user.id),
      dataCurrencyService.getQualityByCategory(session.user.id),
      dataCurrencyService.getScoreTrend(session.user.id, 90),
      dataCurrencyService.getStalestHighValueItems(session.user.id, 5),
    ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Data Currency Dashboard</h1>
          <p className="mt-2 text-muted-foreground">
            Visual display of inventory freshness and verification status
          </p>
        </div>
        <Link href="/verify">
          <Button>
            <Activity className="h-4 w-4 mr-2" />
            Start Verification
          </Button>
        </Link>
      </div>

      {/* Main Score and Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Circular Progress Score */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Overall Freshness Score
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center pt-4">
            <CircularProgress score={qualityScore.score} size={180} />
            <div className="mt-4 text-center">
              <p className="text-sm text-muted-foreground">
                {qualityScore.verifiedRecently} of {qualityScore.totalItems} items verified recently
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Score Trend Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Score Trend (Past 90 Days)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <ScoreTrendChart data={scoreTrend} height={200} />
          </CardContent>
        </Card>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold">{qualityScore.totalItems}</div>
            <div className="text-sm text-muted-foreground">Total Items</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-green-600">{qualityScore.verifiedRecently}</div>
            <div className="text-sm text-muted-foreground">Verified (30 days)</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-yellow-600">{qualityScore.staleItems}</div>
            <div className="text-sm text-muted-foreground">Stale (90+ days)</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-destructive">{qualityScore.unknownItems}</div>
            <div className="text-sm text-muted-foreground">Unknown Location</div>
          </CardContent>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Location Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              By Location
            </CardTitle>
          </CardHeader>
          <CardContent>
            {locationBreakdown.length > 0 ? (
              <div className="space-y-4">
                {locationBreakdown.slice(0, 5).map((location) => (
                  <div key={location.locationId}>
                    <div className="flex items-center justify-between mb-1">
                      <Link
                        href={`/locations/${location.locationId}`}
                        className="font-medium hover:text-primary truncate max-w-[60%]"
                      >
                        {location.locationName}
                      </Link>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {location.totalItems} items
                        </span>
                        <span className={`font-bold ${getScoreColor(location.score)}`}>
                          {location.score}
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all ${getScoreBgColor(location.score)}`}
                        style={{ width: `${location.score}%` }}
                      />
                    </div>
                    {location.staleItems > 0 && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {location.staleItems} stale items
                      </p>
                    )}
                  </div>
                ))}
                {locationBreakdown.length > 5 && (
                  <p className="text-sm text-muted-foreground text-center pt-2">
                    +{locationBreakdown.length - 5} more locations
                  </p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-4">
                No locations with items yet
              </p>
            )}
          </CardContent>
        </Card>

        {/* Category Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5" />
              By Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            {categoryBreakdown.length > 0 ? (
              <div className="space-y-4">
                {categoryBreakdown.slice(0, 5).map((category) => (
                  <div key={category.category}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium truncate max-w-[60%]">{category.category}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {category.totalItems} items
                        </span>
                        <span className={`font-bold ${getScoreColor(category.score)}`}>
                          {category.score}
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all ${getScoreBgColor(category.score)}`}
                        style={{ width: `${category.score}%` }}
                      />
                    </div>
                    {category.staleItems > 0 && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {category.staleItems} stale items
                      </p>
                    )}
                  </div>
                ))}
                {categoryBreakdown.length > 5 && (
                  <p className="text-sm text-muted-foreground text-center pt-2">
                    +{categoryBreakdown.length - 5} more categories
                  </p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-4">
                No categorized items yet
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Needs Attention Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-yellow-600" />
            Needs Attention
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            High-value items most in need of verification
          </p>
        </CardHeader>
        <CardContent>
          {stalestItems.length > 0 ? (
            <div className="space-y-3">
              {stalestItems.map(({ item, stalenessScore, daysSinceVerified, value }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-muted rounded-lg"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        stalenessScore >= 70
                          ? 'bg-destructive'
                          : stalenessScore >= 40
                            ? 'bg-yellow-600'
                            : 'bg-green-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <Link
                        href={`/items/${item.id}`}
                        className="font-medium hover:text-primary block truncate"
                      >
                        {item.name}
                      </Link>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {daysSinceVerified} days
                        </span>
                        {value > 0 && (
                          <span className="flex items-center gap-1">
                            <DollarSign className="h-3 w-3" />
                            {value.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`/items/${item.id}/verify`}
                    className="shrink-0 text-sm text-primary hover:underline flex items-center gap-1"
                  >
                    Verify
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-4">
              All items are up to date! Great job keeping your inventory fresh.
            </p>
          )}

          {stalestItems.length > 0 && (
            <div className="mt-4 pt-4 border-t">
              <Link href="/verify">
                <Button variant="outline" className="w-full">
                  <Activity className="h-4 w-4 mr-2" />
                  Start Verification Workflow
                </Button>
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Link to Data Quality */}
      <div className="text-center">
        <Link href="/analytics/data-quality" className="text-sm text-muted-foreground hover:text-primary">
          View detailed data quality analysis (duplicates, completeness) &rarr;
        </Link>
      </div>
    </div>
  );
}
