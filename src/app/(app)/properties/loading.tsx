import { PageHeaderSkeleton, GridCardSkeleton } from '@/components/ui/skeleton';

/**
 * Loading state for the properties list page
 * Shows skeleton placeholders while data is being fetched
 */
export default function PropertiesLoading() {
  return (
    <div className="space-y-6">
      {/* Header skeleton */}
      <PageHeaderSkeleton />

      {/* Properties Grid skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <GridCardSkeleton />
        <GridCardSkeleton />
        <GridCardSkeleton />
      </div>
    </div>
  );
}
