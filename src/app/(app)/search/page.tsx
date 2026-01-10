'use client';

import { useState, useEffect } from 'react';
import { Search as SearchIcon, Clock, Package } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import Image from 'next/image';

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
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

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
            />
          </div>
          {searchQuery && (
            <p className="text-sm text-muted-foreground">
              Full search functionality coming soon. You will be able to search across all your
              items, containers, and locations.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Recent Items - shown when search is empty (DATA-009) */}
      {!searchQuery && (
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
