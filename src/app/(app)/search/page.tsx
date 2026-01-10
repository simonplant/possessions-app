'use client';

import { useState, useEffect } from 'react';
import { Search as SearchIcon, Clock, Package, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import Image from 'next/image';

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

export default function SearchPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTime, setSearchTime] = useState<number | null>(null);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch recent items on mount (for search defaults - DATA-009)
  useEffect(() => {
    async function fetchRecentItems() {
      try {
        const response = await fetch('/api/items/recent?limit=10');
        if (response.ok) {
          const data = await response.json();
          setRecentItems(data.items || []);
        }
      } catch {
        // Silently handle errors - recent items are optional
      } finally {
        setIsLoading(false);
      }
    }
    fetchRecentItems();
  }, []);

  // Perform search when debounced query changes
  useEffect(() => {
    async function performSearch() {
      if (!debouncedQuery.trim()) {
        setSearchResults([]);
        setSearchTime(null);
        return;
      }

      setIsSearching(true);
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(debouncedQuery)}&limit=20`
        );
        if (response.ok) {
          const data = await response.json();
          setSearchResults(data.results || []);
          setSearchTime(data.searchTimeMs);
        }
      } catch {
        // Silently handle errors
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }
    performSearch();
  }, [debouncedQuery]);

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

  const showSearchResults = searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <SearchIcon className="h-8 w-8 text-muted-foreground" />
        <h1 className="text-3xl font-bold tracking-tight">Search</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Search Your Inventory</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search items, containers, locations..."
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search inventory"
              autoFocus
            />
          </div>
          {searchQuery && searchTime !== null && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              Found {searchResults.length} results in {searchTime}ms
              {searchResults.some((r) => r.matchType === 'synonym') && (
                <span className="ml-1">(including synonyms)</span>
              )}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Search Results */}
      {showSearchResults && (
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <SearchIcon className="h-5 w-5 text-muted-foreground" />
            <CardTitle>Search Results</CardTitle>
          </CardHeader>
          <CardContent>
            {isSearching ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-3">
                    <Skeleton className="h-10 w-10 rounded" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : searchResults.length > 0 ? (
              <div className="space-y-2">
                {searchResults.map((result) => {
                  const matchBadge = getMatchTypeBadge(result.matchType);
                  return (
                    <Link
                      key={result.id}
                      href={`/items/${result.id}`}
                      className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 transition-colors min-h-[44px]"
                      aria-label={`View ${result.name}`}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="h-10 w-10 rounded bg-muted flex items-center justify-center flex-shrink-0 relative overflow-hidden">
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
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8">
                <SearchIcon className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">No results found for &ldquo;{searchQuery}&rdquo;</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Try a different search term or check the spelling
                </p>
                <Link
                  href="/items/new"
                  className="inline-block mt-4 text-sm text-primary hover:underline"
                >
                  Add a new item instead
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Recent Items - shown when search is empty (DATA-009) */}
      {!showSearchResults && (
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <CardTitle>Recent Items</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-3">
                    <Skeleton className="h-10 w-10 rounded" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentItems.length > 0 ? (
              <div className="space-y-2">
                {recentItems.map((item) => (
                  <Link
                    key={item.id}
                    href={`/items/${item.id}`}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 transition-colors min-h-[44px]"
                    aria-label={`View ${item.name}`}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="h-10 w-10 rounded bg-muted flex items-center justify-center flex-shrink-0 relative overflow-hidden">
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
                          {item.category || 'Uncategorized'} • {getAccessTypeLabel(item.accessType)}
                        </p>
                      </div>
                    </div>
                    <Badge variant={getStateBadge(item.state)} className="ml-2 flex-shrink-0">
                      {(item.state || 'unknown').toLowerCase()}
                    </Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Package className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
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
