'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { Search as SearchIcon, Clock, Package, Sparkles, Plus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
  SearchFilters,
  ActiveFilterBadges,
  SearchFilterState,
} from '@/components/SearchFilters';

interface SearchResult {
  id: string;
  name: string;
  category: string | null;
  images: string[];
  state: string | null;
  matchType: 'exact' | 'prefix' | 'fuzzy' | 'synonym';
  matchScore: number;
  matchedField?: string;
}

interface RecentItem {
  id: string;
  name: string;
  category: string | null;
  images: string[];
  state: string | null;
  accessType: 'viewed' | 'added' | 'edited';
}

interface Building {
  id: string;
  name: string;
}

function SearchPageContent() {
  const urlSearchParams = useSearchParams();

  // WF-016: Handle highlighted item (just added from search)
  const highlightedItemId = urlSearchParams.get('highlight') || '';

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTime, setSearchTime] = useState<number | null>(null);

  // Filter state (D1-004)
  const [filters, setFilters] = useState<SearchFilterState>({});
  const [activeFilterCount, setActiveFilterCount] = useState(0);
  const [buildings, setBuildings] = useState<Building[]>([]);

  // WF-016: Newly added item from search
  const [newlyAddedItem, setNewlyAddedItem] = useState<SearchResult | null>(null);

  // WF-016: Fetch highlighted item (just added from search) and show it
  useEffect(() => {
    if (highlightedItemId) {
      // Clear the highlight param from URL without triggering navigation
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete('highlight');
      window.history.replaceState({}, '', newUrl.toString());

      // Fetch the highlighted item details
      fetch(`/api/items/${highlightedItemId}`)
        .then((res) => res.ok ? res.json() : null)
        .then((data) => {
          if (data?.data) {
            const item = data.data;
            setNewlyAddedItem({
              id: item.id,
              name: item.name,
              category: item.category,
              images: item.images || [],
              state: item.state,
              matchType: 'exact',
              matchScore: 100,
            });
            // Clear the notification after 5 seconds
            setTimeout(() => setNewlyAddedItem(null), 5000);
          }
        })
        .catch(() => {
          // Silently handle errors
        });
    }
  }, [highlightedItemId]);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch recent items and buildings on mount (for search defaults - DATA-009)
  useEffect(() => {
    async function fetchInitialData() {
      try {
        const [recentRes, buildingsRes] = await Promise.all([
          fetch('/api/items/recent?limit=10'),
          fetch('/api/buildings'),
        ]);

        if (recentRes.ok) {
          const data = await recentRes.json();
          setRecentItems(data.items || []);
        }

        if (buildingsRes.ok) {
          const data = await buildingsRes.json();
          setBuildings(data.data || []);
        }
      } catch {
        // Silently handle errors - these are optional
      } finally {
        setIsLoading(false);
      }
    }
    fetchInitialData();
  }, []);

  // Build search URL with filters
  const buildSearchUrl = useCallback(
    (query: string): string => {
      const params = new URLSearchParams();
      params.set('q', query);
      params.set('limit', '20');

      if (filters.buildingId) params.set('buildingId', filters.buildingId);
      if (filters.category) params.set('category', filters.category);
      if (filters.minValue !== undefined)
        params.set('minValue', filters.minValue.toString());
      if (filters.maxValue !== undefined)
        params.set('maxValue', filters.maxValue.toString());

      return `/api/search?${params.toString()}`;
    },
    [filters]
  );

  // Perform search when debounced query or filters change
  useEffect(() => {
    async function performSearch() {
      // Check if we have filters active (should search even with empty query)
      const hasFilters =
        filters.buildingId ||
        filters.category ||
        filters.minValue !== undefined ||
        filters.maxValue !== undefined;

      if (!debouncedQuery.trim() && !hasFilters) {
        setSearchResults([]);
        setSearchTime(null);
        setActiveFilterCount(0);
        return;
      }

      setIsSearching(true);
      try {
        const response = await fetch(buildSearchUrl(debouncedQuery));
        if (response.ok) {
          const data = await response.json();
          setSearchResults(data.results || []);
          setSearchTime(data.searchTimeMs);
          setActiveFilterCount(data.activeFilterCount || 0);
        }
      } catch {
        // Silently handle errors
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }
    performSearch();
  }, [debouncedQuery, filters, buildSearchUrl]);

  const getStateBadge = (state: string | null) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      ACTIVE: 'default',
      STORED: 'secondary',
      PACKED: 'outline',
      IN_TRANSIT: 'destructive',
      LOANED: 'secondary',
      UNKNOWN: 'outline',
    };
    return variants[state || 'UNKNOWN'] || 'outline';
  };

  const getAccessTypeLabel = (type: 'viewed' | 'added' | 'edited') => {
    switch (type) {
      case 'viewed':
        return 'Recently viewed';
      case 'edited':
        return 'Recently edited';
      case 'added':
        return 'Recently added';
    }
  };

  const getMatchTypeBadge = (matchType: string) => {
    switch (matchType) {
      case 'exact':
        return { label: 'Exact', variant: 'default' as const };
      case 'prefix':
        return { label: 'Partial', variant: 'secondary' as const };
      case 'synonym':
        return { label: 'Similar', variant: 'outline' as const };
      case 'fuzzy':
        return { label: 'Fuzzy', variant: 'outline' as const };
      default:
        return { label: 'Match', variant: 'outline' as const };
    }
  };

  // Filter handlers (D1-004)
  const handleFiltersChange = (newFilters: SearchFilterState) => {
    setFilters(newFilters);
  };

  const clearFilter = (key: keyof SearchFilterState) => {
    setFilters((prev) => {
      const updated = { ...prev };
      delete updated[key];
      return updated;
    });
  };

  const clearAllFilters = () => {
    setFilters({});
  };

  // Show search results if there's a query OR if filters are active
  const hasActiveFilters =
    filters.buildingId ||
    filters.category ||
    filters.minValue !== undefined ||
    filters.maxValue !== undefined;
  const showSearchResults = searchQuery.trim().length > 0 || hasActiveFilters;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <SearchIcon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-3xl font-bold tracking-tight">Search</h1>
      </div>

      {/* WF-016: Success notification for newly added item */}
      {newlyAddedItem && (
        <Card className="border-green-500 bg-green-50 dark:bg-green-950/20" data-testid="newly-added-item-card">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded bg-green-100 dark:bg-green-900/50 flex items-center justify-center flex-shrink-0 relative overflow-hidden">
                {newlyAddedItem.images && newlyAddedItem.images.length > 0 ? (
                  <Image
                    src={newlyAddedItem.images[0]}
                    alt=""
                    fill
                    sizes="40px"
                    className="object-cover"
                  />
                ) : (
                  <Package className="h-5 w-5 text-green-600" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-green-800 dark:text-green-200">
                  &ldquo;{newlyAddedItem.name}&rdquo; added successfully!
                </p>
                <p className="text-sm text-green-700 dark:text-green-300">
                  <Link href={`/items/${newlyAddedItem.id}`} className="hover:underline">
                    View item &rarr;
                  </Link>
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-green-700 hover:bg-green-100 dark:text-green-300 dark:hover:bg-green-900/50"
                onClick={() => setNewlyAddedItem(null)}
                aria-label="Dismiss notification"
              >
                &times;
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Search Your Inventory</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <SearchIcon
                className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Search items, containers, locations..."
                className="pl-9 min-h-[44px]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search inventory"
                aria-describedby="search-status"
                autoFocus
              />
            </div>
            {/* Filter button (D1-004) */}
            <SearchFilters
              filters={filters}
              onFiltersChange={handleFiltersChange}
              activeFilterCount={activeFilterCount}
            />
          </div>

          {/* Active filters display (D1-004) */}
          {hasActiveFilters && (
            <ActiveFilterBadges
              filters={filters}
              onClearFilter={clearFilter}
              onClearAll={clearAllFilters}
              buildings={buildings}
            />
          )}
          {/* Status region for screen readers - AC3 */}
          <div
            id="search-status"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="text-xs text-muted-foreground flex items-center gap-1"
          >
            {isSearching ? (
              <span>Searching...</span>
            ) : (searchQuery || hasActiveFilters) && searchTime !== null ? (
              <>
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>
                  Found {searchResults.length} result{searchResults.length !== 1 ? 's' : ''} in{' '}
                  {searchTime}ms
                  {searchResults.some((r) => r.matchType === 'synonym') && ' (including synonyms)'}
                  {activeFilterCount > 0 &&
                    ` with ${activeFilterCount} filter${activeFilterCount !== 1 ? 's' : ''} applied`}
                </span>
              </>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Search Results */}
      {showSearchResults && (
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <SearchIcon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <CardTitle id="search-results-heading">Search Results</CardTitle>
          </CardHeader>
          <CardContent>
            {isSearching ? (
              <div
                className="space-y-3"
                role="status"
                aria-busy="true"
                aria-label="Loading search results"
              >
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-3" aria-hidden="true">
                    <Skeleton className="h-10 w-10 rounded" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : searchResults.length > 0 ? (
              <ul className="space-y-2" role="list" aria-labelledby="search-results-heading">
                {searchResults.map((result) => {
                  const matchBadge = getMatchTypeBadge(result.matchType);
                  return (
                    <li key={result.id} role="listitem">
                      <Link
                        href={`/items/${result.id}`}
                        className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 transition-colors min-h-[44px]"
                        aria-label={`View ${result.name}, ${result.category || 'Uncategorized'}, ${(result.state || 'unknown').toLowerCase()}`}
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div
                            className="h-10 w-10 rounded bg-muted flex items-center justify-center flex-shrink-0 relative overflow-hidden"
                            aria-hidden="true"
                          >
                            {result.images && result.images.length > 0 ? (
                              <Image
                                src={result.images[0]}
                                alt=""
                                fill
                                sizes="40px"
                                className="object-cover"
                              />
                            ) : (
                              <Package className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{result.name}</p>
                            <p className="text-sm text-muted-foreground truncate">
                              {result.category || 'Uncategorized'}
                              {result.matchType === 'synonym' && (
                                <span className="ml-1 text-xs">
                                  (matched via {result.matchedField})
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                          {result.matchType !== 'exact' && (
                            <Badge variant={matchBadge.variant} className="text-xs">
                              {matchBadge.label}
                            </Badge>
                          )}
                          <Badge variant={getStateBadge(result.state)}>
                            {(result.state || 'unknown').toLowerCase()}
                          </Badge>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-8" role="status">
                <SearchIcon
                  className="h-12 w-12 mx-auto text-muted-foreground mb-3"
                  aria-hidden="true"
                />
                <p className="text-muted-foreground">
                  {searchQuery
                    ? `No results found for "${searchQuery}"`
                    : 'No items match the selected filters'}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {hasActiveFilters
                    ? 'Try adjusting your filters or clearing them'
                    : 'Try a different search term or check the spelling'}
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={clearAllFilters}
                    className="inline-block mt-4 text-sm text-primary hover:underline min-h-[44px] py-2"
                  >
                    Clear all filters
                  </button>
                )}
                {/* WF-016: Quick add from search - show "Add [query]" option when search has no results */}
                {searchQuery.trim() && !hasActiveFilters && (
                  <div className="mt-6">
                    <Button
                      asChild
                      className="min-h-[44px]"
                      data-testid="quick-add-from-search"
                    >
                      <Link
                        href={`/items/new?name=${encodeURIComponent(searchQuery.trim())}&returnTo=search`}
                      >
                        <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
                        Add &ldquo;{searchQuery.trim()}&rdquo;
                      </Link>
                    </Button>
                    <p className="text-xs text-muted-foreground mt-2">
                      Create a new item with this name
                    </p>
                  </div>
                )}
                {!searchQuery.trim() && !hasActiveFilters && (
                  <Link
                    href="/items/new"
                    className="inline-block mt-4 text-sm text-primary hover:underline min-h-[44px] py-2"
                  >
                    Add a new item instead
                  </Link>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Recent Items - shown when search is empty (DATA-009) */}
      {!showSearchResults && (
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <CardTitle id="recent-items-heading">Recent Items</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div
                className="space-y-3"
                role="status"
                aria-busy="true"
                aria-label="Loading recent items"
              >
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-3" aria-hidden="true">
                    <Skeleton className="h-10 w-10 rounded" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentItems.length > 0 ? (
              <ul className="space-y-2" role="list" aria-labelledby="recent-items-heading">
                {recentItems.map((item) => (
                  <li key={item.id} role="listitem">
                    <Link
                      href={`/items/${item.id}`}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 transition-colors min-h-[44px]"
                      aria-label={`View ${item.name}, ${item.category || 'Uncategorized'}, ${getAccessTypeLabel(item.accessType)}`}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div
                          className="h-10 w-10 rounded bg-muted flex items-center justify-center flex-shrink-0 relative overflow-hidden"
                          aria-hidden="true"
                        >
                          {item.images && item.images.length > 0 ? (
                            <Image
                              src={item.images[0]}
                              alt=""
                              fill
                              sizes="40px"
                              className="object-cover"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{item.name}</p>
                          <p className="text-sm text-muted-foreground truncate">
                            {item.category || 'Uncategorized'} •{' '}
                            {getAccessTypeLabel(item.accessType)}
                          </p>
                        </div>
                      </div>
                      <Badge variant={getStateBadge(item.state)} className="ml-2 flex-shrink-0">
                        {(item.state || 'unknown').toLowerCase()}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center py-8" role="status">
                <Package
                  className="h-12 w-12 mx-auto text-muted-foreground mb-3"
                  aria-hidden="true"
                />
                <p className="text-muted-foreground">No recent items yet</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Items you view or add will appear here
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <SearchIcon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight">Search</h1>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Search Your Inventory</CardTitle>
            </CardHeader>
            <CardContent>
              <Skeleton className="h-11 w-full" />
            </CardContent>
          </Card>
        </div>
      }
    >
      <SearchPageContent />
    </Suspense>
  );
}
