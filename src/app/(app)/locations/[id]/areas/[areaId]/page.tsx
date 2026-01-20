'use client';
import { logError } from '@/lib/error-logger';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Package, Box, ArrowLeft, ChevronRight, Home, Activity } from 'lucide-react';
import { getScoreColor, getScoreLabel } from '@/components/DataCurrencyScoreCard';

type Item = {
  id: string;
  name: string;
  category?: string;
  state?: string;
  photoUrl?: string;
};

type Container = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  items?: Item[];
};

type Area = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  floor?: string;
  building?: {
    id: string;
    name: string;
  };
  items?: Item[];
  containers?: Container[];
};

type DataQualityScore = {
  score: number;
  totalItems: number;
  verifiedRecently: number;
  staleItems: number;
  unknownItems: number;
};

const ITEMS_PER_PAGE = 20;

export default function AreaDetailPage() {
  const params = useParams();
  const [area, setArea] = useState<Area | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dataQualityScore, setDataQualityScore] = useState<DataQualityScore | null>(null);

  // Infinite scroll state
  const [displayedItems, setDisplayedItems] = useState<Item[]>([]);
  const [displayedContainers, setDisplayedContainers] = useState<Container[]>([]);
  const [hasMoreItems, setHasMoreItems] = useState(false);
  const [hasMoreContainers, setHasMoreContainers] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const loadArea = useCallback(async () => {
    try {
      const response = await fetch(`/api/areas/${params.areaId}`);
      if (!response.ok) {
        throw new Error('Failed to load area');
      }
      const data = await response.json();
      setArea(data.data);

      // Initialize displayed items with pagination
      const items = data.data.items || [];
      const containers = data.data.containers || [];

      setDisplayedContainers(containers.slice(0, ITEMS_PER_PAGE));
      setHasMoreContainers(containers.length > ITEMS_PER_PAGE);

      setDisplayedItems(items.slice(0, ITEMS_PER_PAGE));
      setHasMoreItems(items.length > ITEMS_PER_PAGE);
    } catch (err) {
      setError('Failed to load area');
      logError(err, { route: '/locations/[id]/areas/[areaId]' });
    } finally {
      setLoading(false);
    }
  }, [params.areaId]);

  // Load data quality score for this area (CURRENCY-001)
  const loadDataQualityScore = useCallback(async () => {
    try {
      const response = await fetch(`/api/areas/${params.areaId}/data-quality`);
      if (response.ok) {
        const data = await response.json();
        setDataQualityScore(data.data);
      }
    } catch (err) {
      // Non-critical - silently fail if data quality score cannot be loaded
      logError(err, { route: '/locations/[id]/areas/[areaId]/data-quality' });
    }
  }, [params.areaId]);

  useEffect(() => {
    loadArea();
    loadDataQualityScore();
  }, [loadArea, loadDataQualityScore]);

  // Infinite scroll - load more items
  const loadMore = useCallback(() => {
    if (loadingMore || !area) return;

    setLoadingMore(true);

    // Load more containers first, then items
    if (hasMoreContainers) {
      const allContainers = area.containers || [];
      const nextContainers = allContainers.slice(0, displayedContainers.length + ITEMS_PER_PAGE);
      setDisplayedContainers(nextContainers);
      setHasMoreContainers(nextContainers.length < allContainers.length);
    } else if (hasMoreItems) {
      const allItems = area.items || [];
      const nextItems = allItems.slice(0, displayedItems.length + ITEMS_PER_PAGE);
      setDisplayedItems(nextItems);
      setHasMoreItems(nextItems.length < allItems.length);
    }

    setLoadingMore(false);
  }, [
    loadingMore,
    area,
    hasMoreContainers,
    hasMoreItems,
    displayedContainers.length,
    displayedItems.length,
  ]);

  // Setup intersection observer for infinite scroll
  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && (hasMoreItems || hasMoreContainers)) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [hasMoreItems, hasMoreContainers, loadMore]);

  if (loading) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-muted-foreground" role="status" aria-live="polite">
          Loading...
        </div>
      </div>
    );
  }

  if (error || !area) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-destructive" role="alert">
          {error || 'Area not found'}
        </div>
      </div>
    );
  }

  const itemCount = area.items?.length || 0;
  const containerCount = area.containers?.length || 0;
  const totalItemsInContainers =
    area.containers?.reduce((sum, c) => sum + (c.items?.length || 0), 0) || 0;

  return (
    <div className="min-h-screen bg-muted pb-20">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Breadcrumb Navigation */}
          <nav aria-label="Breadcrumb" className="mb-4">
            <ol className="flex items-center gap-2 text-sm">
              <li>
                <Link
                  href="/locations"
                  className="flex items-center gap-1 text-muted-foreground hover:text-muted-foreground min-h-[44px] min-w-[44px] justify-center"
                  aria-label="All locations"
                >
                  <Home className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Locations</span>
                </Link>
              </li>
              <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <li>
                <Link
                  href={`/locations/${params.id}`}
                  className="text-muted-foreground hover:text-muted-foreground min-h-[44px] flex items-center"
                >
                  {area.building?.name || 'Location'}
                </Link>
              </li>
              <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <li>
                <span className="text-foreground font-medium" aria-current="page">
                  {area.name}
                </span>
              </li>
            </ol>
          </nav>

          {/* Back button and title */}
          <div className="flex items-center gap-4">
            <Link
              href={`/locations/${params.id}`}
              className="p-2 hover:bg-muted rounded-lg transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Back to location"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </Link>
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{area.name}</h1>
                {area.type && (
                  <span className="px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full capitalize">
                    {area.type}
                  </span>
                )}
              </div>
              {area.floor && <p className="mt-1 text-muted-foreground">{area.floor}</p>}
              {area.description && <p className="mt-2 text-muted-foreground">{area.description}</p>}
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
            <div className="bg-muted rounded-lg p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Package className="w-4 h-4" aria-hidden="true" />
                <span>Items here</span>
              </div>
              <div className="text-2xl font-bold text-foreground mt-1">{itemCount}</div>
            </div>
            <div className="bg-muted rounded-lg p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Box className="w-4 h-4" aria-hidden="true" />
                <span>Containers</span>
              </div>
              <div className="text-2xl font-bold text-foreground mt-1">{containerCount}</div>
            </div>
            <div className="bg-muted rounded-lg p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Package className="w-4 h-4" aria-hidden="true" />
                <span>Total items</span>
              </div>
              <div className="text-2xl font-bold text-foreground mt-1">
                {itemCount + totalItemsInContainers}
              </div>
            </div>
            {/* Data Currency Score (CURRENCY-001) */}
            {dataQualityScore && dataQualityScore.totalItems > 0 && (
              <Link
                href="/analytics/data-quality"
                className="bg-muted rounded-lg p-4 hover:bg-muted transition-colors"
                aria-label={`Data freshness score: ${dataQualityScore.score}. ${getScoreLabel(dataQualityScore.score)}. View data quality details`}
              >
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Activity className="w-4 h-4" aria-hidden="true" />
                  <span>Freshness</span>
                </div>
                <div className={`text-2xl font-bold mt-1 ${getScoreColor(dataQualityScore.score)}`}>
                  {dataQualityScore.score}
                </div>
                <div className={`text-xs mt-1 ${getScoreColor(dataQualityScore.score)}`}>
                  {getScoreLabel(dataQualityScore.score)}
                </div>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Containers Section */}
        {containerCount > 0 && (
          <section className="mb-8" aria-labelledby="containers-heading">
            <h2
              id="containers-heading"
              className="text-xl font-bold text-foreground mb-4 flex items-center gap-2"
            >
              <Box className="w-5 h-5" aria-hidden="true" />
              Containers ({containerCount})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedContainers.map((container) => (
                <Link
                  key={container.id}
                  href={`/containers/${container.id}`}
                  className="block bg-background rounded-lg border border-border p-4 hover:border-blue-300 hover:shadow-md transition-all min-h-[44px]"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-orange-50 rounded">
                      <Box className="w-5 h-5 text-orange-600" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-foreground truncate">{container.name}</h3>
                      {container.type && (
                        <p className="text-sm text-muted-foreground capitalize mt-1">{container.type}</p>
                      )}
                      <p className="text-sm text-muted-foreground mt-2">
                        {container.items?.length || 0} item
                        {(container.items?.length || 0) !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <ChevronRight
                      className="w-5 h-5 text-muted-foreground flex-shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Items Section (loose items not in containers) */}
        <section aria-labelledby="items-heading">
          <h2
            id="items-heading"
            className="text-xl font-bold text-foreground mb-4 flex items-center gap-2"
          >
            <Package className="w-5 h-5" aria-hidden="true" />
            Items ({itemCount})
          </h2>

          {itemCount === 0 ? (
            <div className="text-center py-12 bg-background rounded-lg border-2 border-dashed border-border">
              <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" aria-hidden="true" />
              <p className="text-muted-foreground">No items directly in this area</p>
              <p className="text-sm text-muted-foreground mt-1">
                Items may be inside containers listed above
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/items/${item.id}`}
                  className="block bg-background rounded-lg border border-border p-4 hover:border-blue-300 hover:shadow-md transition-all min-h-[44px]"
                >
                  <div className="flex items-start gap-3">
                    {item.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.photoUrl}
                        alt=""
                        className="w-12 h-12 rounded object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="p-2 bg-blue-50 rounded">
                        <Package className="w-5 h-5 text-primary" aria-hidden="true" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-foreground truncate">{item.name}</h3>
                      {item.category && (
                        <p className="text-sm text-muted-foreground mt-1">{item.category}</p>
                      )}
                      {item.state && item.state !== 'ACTIVE' && (
                        <span className="inline-block mt-2 px-2 py-0.5 bg-amber-100 text-amber-800 text-xs rounded">
                          {item.state}
                        </span>
                      )}
                    </div>
                    <ChevronRight
                      className="w-5 h-5 text-muted-foreground flex-shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Infinite scroll trigger */}
        {(hasMoreItems || hasMoreContainers) && (
          <div ref={loadMoreRef} className="mt-8 text-center py-4" aria-live="polite">
            {loadingMore ? (
              <span className="text-muted-foreground">Loading more...</span>
            ) : (
              <span className="text-muted-foreground">Scroll for more</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
