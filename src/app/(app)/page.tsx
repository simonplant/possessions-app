import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, locations, users, ItemState } from '@/db/schema';
import { eq, count, and, lt, sql } from 'drizzle-orm';
import { RecentItemsService } from '@/services/recent-items';
import { PendingActionService } from '@/services/pending-action';
import { DataCurrencyService } from '@/services/data-currency';
import { MovingService } from '@/services/moving';
import { buildMoveReminderPrompt } from '@/lib/move-reminder';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Package, DollarSign, Home, Archive, Camera, ArrowRight } from 'lucide-react';
import { PendingActionsNotification } from '@/components/PendingActionsNotification';
import { OnboardingDashboardTracker } from '@/components/OnboardingDashboardTracker';
import { OnboardingWizardWrapper } from '@/components/OnboardingWizardWrapper';
import { DataCurrencyScoreCard } from '@/components/DataCurrencyScoreCard';
import { DraftsAttentionCard } from '@/components/DraftsAttentionCard';
import { MoveRemindersSection } from '@/components/MoveRemindersSection';
import { ActiveMoveCard } from '@/components/ActiveMoveCard';
import { QuickAddWrapper } from '@/components/QuickAddWrapper';
import { SmartAlertsCard } from '@/components/SmartAlertsCard';
import { AddItemButton } from '@/components/AddItemButton';
import { QuickAddButtonInline } from '@/components/QuickAddButtonInline';
import { NewUserWelcome } from '@/components/NewUserWelcome';
import { FirstItemCaptureCard } from '@/components/FirstItemCaptureCard';

export default async function Dashboard() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  // Get stats
  const [itemsCount] = await db
    .select({ count: count() })
    .from(items)
    .where(eq(items.userId, userId));

  const [locationsCount] = await db
    .select({ count: count() })
    .from(locations)
    .where(eq(locations.userId, userId));

  const [storageCount] = await db
    .select({ count: count() })
    .from(locations)
    .where(sql`${locations.userId} = ${userId} AND ${locations.type} = 'storage_unit'`);

  // DRAFT-002: Get draft items count
  const [draftCount] = await db
    .select({ count: count() })
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.state, ItemState.DRAFT)));

  // DRAFT-002: Get drafts older than 7 days count
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const [oldDraftCount] = await db
    .select({ count: count() })
    .from(items)
    .where(
      and(
        eq(items.userId, userId),
        eq(items.state, ItemState.DRAFT),
        lt(items.createdAt, sevenDaysAgo)
      )
    );

  // Get all items for detailed stats
  const allItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
    with: {
      currentLocation: true,
      currentArea: true,
      currentContainer: true,
    },
  });

  // Calculate insights
  const totalValue = allItems.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  // Items by location
  const itemsInHomes = allItems.filter((item) => item.currentLocation?.type === 'home').length;
  const itemsInStorage = allItems.filter(
    (item) => item.currentLocation?.type === 'storage_unit'
  ).length;
  const itemsUnlocated = allItems.filter((item) => !item.currentLocationId).length;

  // Items by state
  const stateCounts = allItems.reduce(
    (acc, item) => {
      acc[item.state || 'UNKNOWN'] = (acc[item.state || 'UNKNOWN'] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  // Top categories
  const categoryCounts = allItems.reduce(
    (acc, item) => {
      const cat = item.category || 'Uncategorized';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const topCategories = Object.entries(categoryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Get recent items using the RecentItemsService (DATA-009)
  // Returns items sorted by last access time (viewed, edited, or added)
  const recentItemsService = new RecentItemsService(db);
  const recentItems = await recentItemsService.getRecentItems(userId, {
    limit: 5,
    includeViewed: true,
    includeAdded: true,
  });

  // Get pending actions from AI agents (INT-004)
  const pendingActionService = new PendingActionService(db);
  await pendingActionService.expirePendingActions(); // Expire any past-due actions
  const pendingActions = await pendingActionService.getPending(userId);

  // Get data currency score (CURRENCY-001)
  const dataCurrencyService = new DataCurrencyService(db);
  const dataCurrencyScore = await dataCurrencyService.getDataQualityScore(userId);

  // Get move reminders (PROMPT-001)
  const movingService = new MovingService(db);
  const projectsNeedingReminders = await movingService.getProjectsNeedingReminders(userId);
  const moveReminders = projectsNeedingReminders
    .map((project) => {
      if (!project.moveDate) return null;
      const prompt = buildMoveReminderPrompt(project.moveDate);
      if (!prompt) return null;
      return {
        projectId: project.id,
        projectName: project.name,
        prompt,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => a.prompt.daysUntilMove - b.prompt.daysUntilMove);

  // Get active moving projects for homepage display (F1-001)
  const activeProjects = await movingService.getActiveProjects(userId);
  const activeMoves = await Promise.all(
    activeProjects
      .filter((p) => p.status !== 'completed' && p.status !== 'cancelled')
      .slice(0, 2) // Show max 2 on homepage
      .map(async (project) => ({
        id: project.id,
        name: project.name,
        status: project.status,
        moveDate: project.moveDate ?? undefined,
        fromLocation: project.fromLocation
          ? { id: project.fromLocation.id, name: project.fromLocation.name }
          : undefined,
        toLocation: project.toLocation
          ? { id: project.toLocation.id, name: project.toLocation.name }
          : undefined,
        progress: await movingService.getProjectProgress(project.id),
      }))
  );

  const getStateBadge = (state: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      ACTIVE: 'default',
      STORED: 'secondary',
      PACKED: 'outline',
      IN_TRANSIT: 'destructive',
      LOANED: 'secondary',
      UNKNOWN: 'outline',
    };
    return variants[state] || 'outline';
  };

  // UX-001: Check if user has completed onboarding
  const [user] = await db
    .select({ onboardingCompletedAt: users.onboardingCompletedAt })
    .from(users)
    .where(eq(users.id, userId));

  const hasCompletedOnboardingDb = !!user?.onboardingCompletedAt;

  // ONBOARD-001: Track if this is a new user (no items and no locations = likely onboarding)
  const isNewUser = itemsCount.count === 0 && locationsCount.count === 0;

  // UX-SIMPLE-001: Progressive disclosure - show simplified dashboard for users with few items
  // Threshold: 20 items = experienced user who benefits from advanced features
  const showAdvancedDashboard = itemsCount.count >= 20;

  return (
    <>
      {/* UX-001: Show guided onboarding wizard for new users */}
      <OnboardingWizardWrapper
        isNewUser={isNewUser}
        hasCompletedOnboardingDb={hasCompletedOnboardingDb}
      />

      <div className="space-y-8">
        {/* ONBOARD-001: Track dashboard load for onboarding timing */}
        <OnboardingDashboardTracker isNewUser={isNewUser} />

      {/* Header */}
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Welcome back, {session?.user?.name || session?.user?.email}
        </p>
      </div>

      {/* Pending Actions from AI Agents (INT-004) */}
      {pendingActions.length > 0 && (
        <PendingActionsNotification
          initialActions={pendingActions.map((a) => ({
            id: a.id,
            actionType: a.actionType as 'ADD_ITEM' | 'MOVE_ITEM',
            status: a.status as 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'EXPIRED',
            data: a.data as {
              name?: string;
              itemName?: string;
              category?: string;
              toLocationId?: string;
              reason?: string;
            },
            agentMessage: a.agentMessage,
            createdAt: a.createdAt.toISOString(),
            expiresAt: a.expiresAt.toISOString(),
          }))}
          maxDisplay={3}
        />
      )}

      {/* DRAFT-002: Drafts Attention Card */}
      <DraftsAttentionCard draftCount={draftCount.count} oldDraftCount={oldDraftCount.count} />

      {/* PROMPT-001: Move Date Reminder Prompts */}
      <MoveRemindersSection initialReminders={moveReminders} />

      {/* AI-ASSIST-001: Smart AI Alerts */}
      <SmartAlertsCard maxDisplay={3} />

      {/* F1-001: Active Moving Projects */}
      <ActiveMoveCard moves={activeMoves} />

      {/* Stats Section */}
      <section aria-label="Inventory statistics" className="space-y-4">
        {/* Hero Metric - Total Value */}
        <Card
          className="shadow-lg bg-gradient-to-br from-primary/5 via-background to-primary/10 border-primary/20 animate-fade-slide-up"
          aria-label={`Total Value: $${totalValue.toLocaleString()} estimated worth`}
        >
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">Total Portfolio Value</p>
                <div className="text-4xl sm:text-5xl font-bold text-primary tracking-tight">
                  ${totalValue.toLocaleString()}
                </div>
                <p className="text-sm text-muted-foreground mt-2">
                  {itemsCount.count} items across {locationsCount.count} location{locationsCount.count !== 1 ? 's' : ''}
                </p>
              </div>
              <div className="hidden sm:flex h-16 w-16 rounded-2xl bg-primary/10 items-center justify-center">
                <DollarSign className="h-8 w-8 text-primary" aria-hidden="true" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Supporting Stats Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 animate-stagger">
          <Link
            href="/items"
            aria-label={`Total Items: ${itemsCount.count} items tracked. View all items`}
          >
            <Card className="shadow-sm hover:shadow-md hover:border-primary/20 cursor-pointer h-full transition-all">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
                    <Package className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-2xl font-bold">{itemsCount.count}</div>
                    <p className="text-xs text-muted-foreground truncate">Items</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link
            href="/locations"
            aria-label={`Locations: ${locationsCount.count} locations managed. View all locations`}
          >
            <Card className="shadow-sm hover:shadow-md hover:border-primary/20 cursor-pointer h-full transition-all">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
                    <Home className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-2xl font-bold">{locationsCount.count}</div>
                    <p className="text-xs text-muted-foreground truncate">Locations</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link
            href="/containers"
            aria-label={`Containers: ${storageCount.count} storage boxes. View all containers`}
          >
            <Card className="shadow-sm hover:shadow-md hover:border-primary/20 cursor-pointer h-full transition-all">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
                    <Archive className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-2xl font-bold">{storageCount.count}</div>
                    <p className="text-xs text-muted-foreground truncate">Containers</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          {/* Data Currency Score (CURRENCY-001) */}
          <DataCurrencyScoreCard
            score={dataCurrencyScore.score}
            totalItems={dataCurrencyScore.totalItems}
            staleItems={dataCurrencyScore.staleItems}
            verifiedRecently={dataCurrencyScore.verifiedRecently}
            compact
          />
        </div>
      </section>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle id="quick-actions-heading">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div
            className="flex flex-wrap gap-3"
            role="group"
            aria-labelledby="quick-actions-heading"
          >
            {/* UX-002: Quick Add as primary action - 1 tap to camera */}
            <QuickAddButtonInline />
            <AddItemButton className="min-h-[44px]" />
            <Button variant="outline" asChild className="min-h-[44px]">
              <Link href="/locations/new?type=home">
                <Home className="mr-2 h-4 w-4" aria-hidden="true" />
                Add Location
              </Link>
            </Button>
            <Button variant="outline" asChild className="min-h-[44px]">
              <Link href="/containers/new">
                <Archive className="mr-2 h-4 w-4" aria-hidden="true" />
                Add Container
              </Link>
            </Button>
            <Button variant="outline" asChild className="min-h-[44px]">
              <Link href="/items?view=upload">
                <Camera className="mr-2 h-4 w-4" aria-hidden="true" />
                Upload Photos
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Insights Grid - UX-SIMPLE-001: Show simplified or full based on inventory size */}
      {itemsCount.count > 0 && (
        <section aria-label="Inventory insights" className="grid grid-cols-1 gap-6 lg:grid-cols-2 animate-stagger">
          {/* Location Breakdown */}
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
                  aria-valuemax={itemsCount.count}
                  aria-valuetext={`${itemsInHomes} of ${itemsCount.count} items in homes`}
                  className="h-3 bg-secondary rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-state-active rounded-full transition-all"
                    style={{
                      width: `${itemsCount.count > 0 ? (itemsInHomes / itemsCount.count) * 100 : 0}%`,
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
                  aria-valuemax={itemsCount.count}
                  aria-valuetext={`${itemsInStorage} of ${itemsCount.count} items in storage`}
                  className="h-3 bg-secondary rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-state-stored rounded-full transition-all"
                    style={{
                      width: `${itemsCount.count > 0 ? (itemsInStorage / itemsCount.count) * 100 : 0}%`,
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
                    aria-valuemax={itemsCount.count}
                    aria-valuetext={`${itemsUnlocated} of ${itemsCount.count} items unlocated`}
                    className="h-3 bg-secondary rounded-full overflow-hidden"
                  >
                    <div
                      className="h-full bg-state-warning rounded-full transition-all"
                      style={{
                        width: `${itemsCount.count > 0 ? (itemsUnlocated / itemsCount.count) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* UX-SIMPLE-001: State Breakdown - only shown for advanced users */}
          {showAdvancedDashboard && (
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

          {/* UX-SIMPLE-001: Top Categories - only shown for advanced users */}
          {showAdvancedDashboard && topCategories.length > 0 && (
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
                          aria-valuemax={itemsCount.count}
                          aria-valuetext={`${catCount} of ${itemsCount.count} items in ${category}`}
                          className="h-1.5 bg-secondary rounded-full overflow-hidden mt-1"
                        >
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{
                              width: `${itemsCount.count > 0 ? (catCount / itemsCount.count) * 100 : 0}%`,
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
        </section>
      )}

      {/* Recent Items */}
      {recentItems.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle id="recent-items-heading">Recent Items</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/items">
                View all
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4" role="list" aria-labelledby="recent-items-heading">
              {recentItems.map((item) => (
                <li key={item.id} role="listitem">
                  <Link
                    href={`/items/${item.id}`}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 transition-colors min-h-[44px]"
                    aria-label={`View ${item.name}, ${item.category || 'Uncategorized'}, ${(item.state || 'unknown').toLowerCase()}${item.value ? `, valued at $${Number(item.value).toLocaleString()}` : ''}`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{item.name}</p>
                      <p className="text-sm text-muted-foreground truncate">
                        {item.category || 'Uncategorized'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 ml-4">
                      {item.value && (
                        <span className="text-sm text-muted-foreground" aria-hidden="true">
                          ${Number(item.value).toLocaleString()}
                        </span>
                      )}
                      <Badge variant={getStateBadge(item.state || 'UNKNOWN')}>
                        {(item.state || 'unknown').toLowerCase()}
                      </Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* AI-ONBOARD-001: New user welcome with conversational onboarding */}
      {itemsCount.count === 0 && locationsCount.count === 0 && <NewUserWelcome />}

      {/* UX-024: First item capture - shown when user has location but no items */}
      {itemsCount.count === 0 && locationsCount.count > 0 && <FirstItemCaptureCard />}

      {/* UX-002: Quick Add floating action button - photo + name, AI fills rest */}
      <QuickAddWrapper />
      </div>
    </>
  );
}
