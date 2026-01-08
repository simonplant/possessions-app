import {
  StatCardSkeleton,
  CardSkeleton,
  ListItemSkeleton,
} from '@/components/ui/skeleton';

/**
 * Loading state for the dashboard page
 * Shows skeleton placeholders while data is being fetched
 */
export default function DashboardLoading() {
  return (
    <div className="space-y-8">
      {/* Header skeleton */}
      <div className="space-y-1">
        <div className="h-9 w-36 bg-muted animate-pulse rounded-md" />
        <div className="h-5 w-48 bg-muted animate-pulse rounded-md" />
      </div>

      {/* Stats Grid skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      {/* Quick Actions skeleton */}
      <CardSkeleton />

      {/* Insights Grid skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CardSkeleton className="h-[200px]" />
        <CardSkeleton className="h-[200px]" />
      </div>

      {/* Recent Items skeleton */}
      <div className="bg-card rounded-xl border py-6 shadow-sm">
        <div className="px-6 pb-4 flex items-center justify-between">
          <div className="h-6 w-32 bg-muted animate-pulse rounded-md" />
          <div className="h-8 w-20 bg-muted animate-pulse rounded-md" />
        </div>
        <div className="px-6 space-y-2">
          <ListItemSkeleton showImage={false} />
          <ListItemSkeleton showImage={false} />
          <ListItemSkeleton showImage={false} />
        </div>
      </div>
    </div>
  );
}
