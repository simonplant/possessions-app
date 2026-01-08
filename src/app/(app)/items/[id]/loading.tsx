import { Skeleton, CardSkeleton, ChartSkeleton } from '@/components/ui/skeleton';

/**
 * Loading state for the item detail page
 * Shows skeleton placeholders while data is being fetched
 */
export default function ItemDetailLoading() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back button skeleton */}
      <Skeleton className="h-8 w-32 rounded-md" />

      {/* Main card skeleton */}
      <div className="bg-card rounded-xl border py-6 shadow-sm">
        {/* Header */}
        <div className="px-6 pb-4 flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-20 rounded-md" />
            <Skeleton className="h-9 w-16 rounded-md" />
            <Skeleton className="h-9 w-9 rounded-md" />
          </div>
        </div>

        {/* Content */}
        <div className="px-6 space-y-6">
          {/* Description */}
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>

          {/* Grid fields */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-5 w-24" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-5 w-16" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-5 w-20" />
            </div>
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-4" />
              <Skeleton className="h-4 w-48" />
            </div>
          </div>

          {/* Images placeholder */}
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              <Skeleton className="aspect-square rounded-lg" />
              <Skeleton className="aspect-square rounded-lg" />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 mt-6 bg-muted/50 border-t">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      </div>

      {/* Item Actions skeleton */}
      <CardSkeleton />

      {/* Valuation History skeleton */}
      <ChartSkeleton />
    </div>
  );
}
