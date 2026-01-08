import {
  PageHeaderSkeleton,
  ListItemSkeleton,
  FormFieldSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';

/**
 * Loading state for the items list page
 * Shows skeleton placeholders while data is being fetched
 */
export default function ItemsLoading() {
  return (
    <div className="space-y-6">
      {/* Header skeleton */}
      <PageHeaderSkeleton />

      {/* Filters Card skeleton */}
      <div className="bg-card rounded-xl border py-6 shadow-sm">
        <div className="px-6 pb-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-4" />
            <Skeleton className="h-5 w-16" />
          </div>
        </div>
        <div className="px-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormFieldSkeleton />
            <FormFieldSkeleton />
            <FormFieldSkeleton />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="border-l-2 border-muted pl-3 space-y-2">
              <Skeleton className="h-3 w-24" />
              <div className="grid grid-cols-2 gap-2">
                <Skeleton className="h-9 w-full rounded-md" />
                <Skeleton className="h-9 w-full rounded-md" />
              </div>
            </div>
            <div className="border-l-2 border-muted pl-3 space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Skeleton className="h-9 w-20 rounded-md" />
            <Skeleton className="h-9 w-20 rounded-md" />
          </div>
        </div>
      </div>

      {/* Items List skeleton */}
      <div className="space-y-2">
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
      </div>
    </div>
  );
}
