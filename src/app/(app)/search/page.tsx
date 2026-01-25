'use client';

import { useState, useEffect, useCallback, Suspense, useRef } from 'react';
import { Search as SearchIcon, Clock, Package, Sparkles, Plus, CheckSquare, Square, X, MapPin, MessageCircle, Mic, Loader2, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams, useRouter } from 'next/navigation';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import {
  SearchFilters,
  ActiveFilterBadges,
  SearchFilterState,
} from '@/components/SearchFilters';
import {
  SearchConfidenceIndicator,
  isHighSearchConfidence,
} from '@/components/SearchConfidenceIndicator';
import { isValidUUID } from '@/lib/uuid-validation';
import { useMultiSelect } from '@/hooks/useMultiSelect';
import { useLongPress } from '@/hooks/useLongPress';
import { BulkActionBar } from '@/components/BulkActionBar';
import { cn } from '@/lib/utils';
import { LocationPicker, LocationPath } from '@/components/LocationPicker';
import { toast } from 'sonner';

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

interface Location {
  id: string;
  name: string;
}

/**
 * UX-021: Conversational search response from ChatService
 */
interface ConversationalResult {
  response: string;
  itemLinks: Array<{
    itemId: string;
    itemName: string;
    url: string;
  }>;
  isLoading: boolean;
}

/**
 * UX-021: Detect if a query is conversational (natural language question)
 * Matches patterns like "Where is my X?", "Find my X", "What's in the Y?", etc.
 */
function isConversationalQuery(query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return false;

  // Check for question patterns
  const questionPatterns = [
    /^where\s+(is|are)\s+(my|the|a|an)?\s*/i,
    /^find\s+(my|the|a|an)?\s*/i,
    /^what('s|s)?\s+(in|inside)\s*/i,
    /^do\s+i\s+have\s*/i,
    /^how\s+many\s*/i,
    /^show\s+me\s*/i,
    /^look\s+for\s*/i,
    /^locate\s+(my|the|a|an)?\s*/i,
    /\?$/, // Ends with question mark
  ];

  return questionPatterns.some(pattern => pattern.test(trimmed));
}

/**
 * C2-002: SelectableItemRow - Item row with long-press selection support
 * Handles both navigation (tap) and selection mode (long-press or tap when in selection mode)
 */
interface SelectableItemRowProps {
  isSelectionMode: boolean;
  isSelected: boolean;
  onLongPress: () => void;
  onToggleSelection: () => void;
  onNavigate: () => void;
  children: React.ReactNode;
  ariaLabel: string;
}

function SelectableItemRow({
  isSelectionMode,
  isSelected,
  onLongPress,
  onToggleSelection,
  onNavigate,
  children,
  ariaLabel,
}: SelectableItemRowProps) {
  const longPressHandlers = useLongPress({
    onLongPress,
    onClick: isSelectionMode ? onToggleSelection : onNavigate,
    threshold: 500,
    enabled: true,
  });

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        'flex items-center justify-between p-3 rounded-lg transition-colors min-h-[44px] cursor-pointer',
        'hover:bg-accent/50 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        isSelected && 'bg-primary/10 border border-primary'
      )}
      aria-label={ariaLabel}
      aria-pressed={isSelectionMode ? isSelected : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (isSelectionMode) {
            onToggleSelection();
          } else {
            onNavigate();
          }
        }
      }}
      {...longPressHandlers}
    >
      {/* Selection checkbox (visible in selection mode) */}
      {isSelectionMode && (
        <div
          className="mr-3 flex-shrink-0"
          aria-hidden="true"
        >
          {isSelected ? (
            <CheckSquare className="h-5 w-5 text-primary" />
          ) : (
            <Square className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
      )}
      {children}
    </div>
  );
}

/**
 * SEARCH-001: Highlight matched search terms in text
 * Returns JSX with matched portions wrapped in <mark> tags
 */
function highlightMatchedTerms(text: string, query: string): React.ReactNode {
  if (!query.trim() || !text) {
    return text;
  }

  // Split query into terms and escape regex special chars
  const terms = query.trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return text;

  // Create regex pattern for all terms (case-insensitive)
  const escapedTerms = terms.map(term =>
    term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const pattern = new RegExp(`(${escapedTerms.join('|')})`, 'gi');

  // Split text by matches and map to React elements
  const parts = text.split(pattern);

  return parts.map((part, index) => {
    const isMatch = terms.some(
      term => part.toLowerCase() === term.toLowerCase()
    );
    if (isMatch) {
      return (
        <mark
          key={index}
          className="bg-yellow-200 dark:bg-yellow-800/50 rounded px-0.5"
        >
          {part}
        </mark>
      );
    }
    return part;
  });
}

function SearchPageContent() {
  const urlSearchParams = useSearchParams();
  const router = useRouter();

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
  const [locations, setLocations] = useState<Location[]>([]);

  // SEARCH-001: High confidence only filter
  const [highConfidenceOnly, setHighConfidenceOnly] = useState(false);

  // SEARCH-001: "Did you mean..." suggestions for zero results
  const [suggestions, setSuggestions] = useState<string[]>([]);

  // WF-016: Newly added item from search
  const [newlyAddedItem, setNewlyAddedItem] = useState<SearchResult | null>(null);

  // SEARCH-002: Location correction state
  const [correctionItemId, setCorrectionItemId] = useState<string | null>(null);
  const [correctionCurrentLocation, setCorrectionCurrentLocation] = useState<LocationPath | null>(null);
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);

  // UX-021: Conversational search state
  const [conversationalResult, setConversationalResult] = useState<ConversationalResult>({
    response: '',
    itemLinks: [],
    isLoading: false,
  });
  const [showConversationalResult, setShowConversationalResult] = useState(false);
  const conversationalInputRef = useRef<HTMLInputElement>(null);
  const searchPreVoiceRef = useRef<string>('');

  // UX-021: Voice input state using speech recognition hook
  const handleVoiceResult = useCallback((transcript: string) => {
    setSearchQuery(transcript);
    // Focus the input after voice capture
    conversationalInputRef.current?.focus();
  }, []);

  const {
    isListening: isVoiceListening,
    isSupported: isVoiceSupported,
    startListening: startVoiceListening,
    stopListening: stopVoiceListening,
    interimTranscript,
  } = useSpeechRecognition({
    onResult: handleVoiceResult,
  });

  // UX-021: Handle conversational search submission
  const handleConversationalSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    // Check if this looks like a conversational query
    if (!isConversationalQuery(trimmed)) {
      // Fall back to standard search - results will show via existing debounced search
      setShowConversationalResult(false);
      return;
    }

    setShowConversationalResult(true);
    setConversationalResult(prev => ({ ...prev, isLoading: true, response: '' }));

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });

      if (response.ok) {
        const data = await response.json();
        setConversationalResult({
          response: data.data.message,
          itemLinks: data.data.itemLinks || [],
          isLoading: false,
        });
      } else {
        // Fall back to standard search on error
        setShowConversationalResult(false);
        setConversationalResult({ response: '', itemLinks: [], isLoading: false });
      }
    } catch {
      // Fall back to standard search on error
      setShowConversationalResult(false);
      setConversationalResult({ response: '', itemLinks: [], isLoading: false });
    }
  }, []);

  // UX-021: Handle form submission (Enter key or button click)
  const handleSearchSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    handleConversationalSearch(searchQuery);
  }, [searchQuery, handleConversationalSearch]);

  // WF-016: Fetch highlighted item (just added from search) and show it
  useEffect(() => {
    // SEC-015: Validate UUID before making API request
    if (highlightedItemId && isValidUUID(highlightedItemId)) {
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

  // Fetch recent items and locations on mount (for search defaults - DATA-009)
  useEffect(() => {
    async function fetchInitialData() {
      try {
        const [recentRes, locationsRes] = await Promise.all([
          fetch('/api/items/recent?limit=10'),
          fetch('/api/locations'),
        ]);

        if (recentRes.ok) {
          const data = await recentRes.json();
          setRecentItems(data.items || []);
        }

        if (locationsRes.ok) {
          const data = await locationsRes.json();
          setLocations(data.data || []);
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

      if (filters.locationId) params.set('locationId', filters.locationId);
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
        filters.locationId ||
        filters.category ||
        filters.minValue !== undefined ||
        filters.maxValue !== undefined;

      if (!debouncedQuery.trim() && !hasFilters) {
        setSearchResults([]);
        setSearchTime(null);
        setActiveFilterCount(0);
        setSuggestions([]);
        return;
      }

      setIsSearching(true);
      try {
        const response = await fetch(buildSearchUrl(debouncedQuery));
        if (response.ok) {
          const data = await response.json();
          const results = data.results || [];
          setSearchResults(results);
          setSearchTime(data.searchTimeMs);
          setActiveFilterCount(data.activeFilterCount || 0);

          // SEARCH-001: Generate suggestions for zero results
          if (results.length === 0 && debouncedQuery.trim()) {
            setSuggestions(data.suggestions || []);
          } else {
            setSuggestions([]);
          }
        }
      } catch {
        // Silently handle errors
        setSearchResults([]);
        setSuggestions([]);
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

  // SEARCH-002: Handle opening location correction picker
  const handleCorrectLocation = useCallback(async (itemId: string) => {
    setCorrectionItemId(itemId);
    // Fetch current item location to pre-select in picker
    try {
      const res = await fetch(`/api/items/${itemId}`);
      if (res.ok) {
        const data = await res.json();
        const item = data.data;
        if (item.currentLocationId && item.currentAreaId) {
          // Fetch location and area details for pre-selection
          const [locationRes, areaRes] = await Promise.all([
            fetch(`/api/locations/${item.currentLocationId}`),
            fetch(`/api/areas/${item.currentAreaId}`),
          ]);
          if (locationRes.ok && areaRes.ok) {
            const locationData = await locationRes.json();
            const areaData = await areaRes.json();
            setCorrectionCurrentLocation({
              location: {
                id: locationData.data.id,
                name: locationData.data.name,
                type: locationData.data.type || 'home',
              },
              area: {
                id: areaData.data.id,
                name: areaData.data.name,
                locationId: locationData.data.id,
              },
            });
          }
        } else {
          setCorrectionCurrentLocation(null);
        }
      }
    } catch {
      // Continue without pre-selection
      setCorrectionCurrentLocation(null);
    }
    setIsLocationPickerOpen(true);
  }, []);

  // SEARCH-002: Handle location update from picker
  const handleLocationChange = useCallback(async (newLocation: LocationPath) => {
    if (!correctionItemId) return;

    setIsUpdatingLocation(true);
    try {
      const res = await fetch(`/api/items/${correctionItemId}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toLocationId: newLocation.location.id,
          toAreaId: newLocation.area.id,
          notes: 'search correction',
        }),
      });

      if (res.ok) {
        // Show success toast
        toast.success('Location updated');

        // Update the search result in-place (no full refresh needed)
        // The item's location has changed but we don't show location in search results
        // so no visual update is needed beyond the toast confirmation

        // Close the picker
        setIsLocationPickerOpen(false);
        setCorrectionItemId(null);
        setCorrectionCurrentLocation(null);
      } else {
        const error = await res.json();
        toast.error(error.error || 'Failed to update location');
      }
    } catch {
      toast.error('Failed to update location');
    } finally {
      setIsUpdatingLocation(false);
    }
  }, [correctionItemId]);

  // Show search results if there's a query OR if filters are active
  const hasActiveFilters =
    filters.locationId ||
    filters.category ||
    filters.minValue !== undefined ||
    filters.maxValue !== undefined;
  const showSearchResults = searchQuery.trim().length > 0 || hasActiveFilters;

  // SEARCH-001: Filter results by high confidence if toggle is active
  const filteredResults = highConfidenceOnly
    ? searchResults.filter(r => isHighSearchConfidence(r.matchScore))
    : searchResults;

  // C2-002: Multi-select mode state
  // Combine search results and recent items for selection
  const allItems = showSearchResults
    ? filteredResults.map((r) => ({ id: r.id }))
    : recentItems.map((r) => ({ id: r.id }));

  const {
    isSelectionMode,
    selectedIds,
    selectedCount,
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    selectAll,
    allSelected,
  } = useMultiSelect({ items: allItems });

  // Refresh data after bulk action
  const handleBulkActionComplete = useCallback(() => {
    // Re-fetch search results or recent items
    if (debouncedQuery.trim() || hasActiveFilters) {
      // Trigger search refresh by re-setting the debounced query
      setDebouncedQuery((prev) => prev + ' ');
      setTimeout(() => setDebouncedQuery(debouncedQuery), 0);
    } else {
      // Refresh recent items
      fetch('/api/items/recent?limit=10')
        .then((res) => res.ok ? res.json() : null)
        .then((data) => {
          if (data?.items) {
            setRecentItems(data.items);
          }
        });
    }
  }, [debouncedQuery, hasActiveFilters]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <SearchIcon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="page-title">Search</h1>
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

      {/* UX-021: Conversational Search Card */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Ask About Your Items</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Input
                ref={conversationalInputRef}
                type="text"
                placeholder="Where is my passport?"
                className="min-h-[48px] pr-10 text-base"
                value={isVoiceListening ? interimTranscript || searchQuery : searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  // Clear conversational result when typing
                  if (showConversationalResult) {
                    setShowConversationalResult(false);
                  }
                }}
                aria-label="Ask about your items"
                aria-describedby="conversational-search-help"
                data-testid="conversational-search-input"
              />
              {/* UX-021: Voice input button */}
              {isVoiceSupported && (
                <Button
                  type="button"
                  variant={isVoiceListening ? 'default' : 'ghost'}
                  size="icon"
                  className={cn(
                    'absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9',
                    isVoiceListening && 'animate-pulse bg-red-500 hover:bg-red-600'
                  )}
                  onClick={isVoiceListening ? stopVoiceListening : startVoiceListening}
                  aria-label={isVoiceListening ? 'Stop listening' : 'Voice input'}
                  data-testid="voice-input-button"
                >
                  <Mic className="h-4 w-4" />
                </Button>
              )}
            </div>
            <Button
              type="submit"
              className="min-h-[48px] min-w-[48px]"
              disabled={!searchQuery.trim() || conversationalResult.isLoading}
              aria-label="Search"
              data-testid="conversational-search-submit"
            >
              {conversationalResult.isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
            </Button>
          </form>
          <p id="conversational-search-help" className="text-xs text-muted-foreground">
            Try: &quot;Where is my passport?&quot; • &quot;What&apos;s in the garage?&quot; • &quot;Find my camera&quot;
          </p>

          {/* UX-021: Conversational search result */}
          {showConversationalResult && (
            <div
              className="mt-4 rounded-lg border bg-background p-4"
              data-testid="conversational-result"
              role="region"
              aria-label="Search result"
            >
              {conversationalResult.isLoading ? (
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span className="text-muted-foreground">Finding your items...</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* AI Response */}
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {conversationalResult.response}
                  </p>

                  {/* Item links with location context */}
                  {conversationalResult.itemLinks.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t">
                      {conversationalResult.itemLinks.map((link) => (
                        <Link
                          key={link.itemId}
                          href={link.url}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/20 transition-colors min-h-[36px]"
                        >
                          <Package className="h-3.5 w-3.5" />
                          {link.itemName}
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Dismiss/try standard search */}
                  <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => setShowConversationalResult(false)}
                      className="hover:text-primary underline-offset-2 hover:underline"
                    >
                      Try standard search instead
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Standard Search Card */}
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
                className="pl-9 pr-10 min-h-[44px]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search inventory"
                aria-describedby="search-status"
              />
              <div data-testid="standard-search-voice-button">
                <VoiceInputButton
                  onFinalResult={(transcript) => {
                    const base = searchPreVoiceRef.current;
                    const separator = base && !base.endsWith(' ') ? ' ' : '';
                    const newValue = base + separator + transcript;
                    setSearchQuery(newValue);
                    searchPreVoiceRef.current = newValue; // Update for continued speech
                  }}
                  onInterimResult={(transcript) => {
                    const base = searchPreVoiceRef.current;
                    const separator = base && !base.endsWith(' ') ? ' ' : '';
                    setSearchQuery(base + separator + transcript);
                  }}
                  onListeningChange={(listening) => {
                    if (listening) {
                      // Store current value before voice input starts
                      searchPreVoiceRef.current = searchQuery;
                    } else {
                      // Clear stored pre-voice value
                      searchPreVoiceRef.current = '';
                    }
                  }}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
                  aria-label="Voice input for search"
                />
              </div>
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
              locations={locations}
            />
          )}

          {/* SEARCH-001: High confidence only toggle */}
          {showSearchResults && searchResults.length > 0 && (
            <div className="flex items-center gap-2">
              <Button
                variant={highConfidenceOnly ? 'default' : 'outline'}
                size="sm"
                onClick={() => setHighConfidenceOnly(!highConfidenceOnly)}
                className="min-h-[36px]"
                aria-pressed={highConfidenceOnly}
                data-testid="high-confidence-toggle"
              >
                High confidence only
                {highConfidenceOnly && searchResults.length !== filteredResults.length && (
                  <Badge variant="secondary" className="ml-2 text-xs">
                    {filteredResults.length}/{searchResults.length}
                  </Badge>
                )}
              </Button>
            </div>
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
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SearchIcon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <CardTitle id="search-results-heading">
                {isSelectionMode ? `${selectedCount} selected` : 'Search Results'}
              </CardTitle>
            </div>
            {/* C2-002: Selection mode controls */}
            {isSelectionMode ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={allSelected ? exitSelectionMode : selectAll}
                  className="min-h-[44px]"
                  aria-label={allSelected ? 'Deselect all items' : 'Select all items'}
                >
                  {allSelected ? (
                    <>
                      <X className="h-4 w-4 mr-1" />
                      Deselect All
                    </>
                  ) : (
                    <>
                      <CheckSquare className="h-4 w-4 mr-1" />
                      Select All
                    </>
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={exitSelectionMode}
                  className="min-h-[44px]"
                  aria-label="Cancel selection"
                >
                  Cancel
                </Button>
              </div>
            ) : filteredResults.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={enterSelectionMode}
                className="min-h-[44px] text-muted-foreground"
                aria-label="Enter selection mode"
              >
                Select
              </Button>
            ) : null}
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
            ) : filteredResults.length > 0 ? (
              <ul className="space-y-2" role="list" aria-labelledby="search-results-heading">
                {filteredResults.map((result) => {
                  const isItemSelected = selectedIds.has(result.id);
                  return (
                    <li key={result.id} role="listitem" className="space-y-1">
                      <SelectableItemRow
                        isSelectionMode={isSelectionMode}
                        isSelected={isItemSelected}
                        onLongPress={() => {
                          enterSelectionMode();
                          toggleSelection(result.id);
                        }}
                        onToggleSelection={() => toggleSelection(result.id)}
                        onNavigate={() => router.push(`/items/${result.id}`)}
                        ariaLabel={
                          isSelectionMode
                            ? `${isItemSelected ? 'Deselect' : 'Select'} ${result.name}`
                            : `View ${result.name}, ${result.category || 'Uncategorized'}, ${(result.state || 'unknown').toLowerCase()}, confidence ${Math.round(result.matchScore)}%`
                        }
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
                            {/* SEARCH-001: Highlight matched terms in result name */}
                            <p className="font-medium truncate">
                              {highlightMatchedTerms(result.name, debouncedQuery)}
                            </p>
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
                          {/* SEARCH-001: Confidence indicator */}
                          <SearchConfidenceIndicator
                            matchScore={result.matchScore}
                            showPercentage={true}
                            size="sm"
                          />
                          <Badge variant={getStateBadge(result.state)}>
                            {(result.state || 'unknown').toLowerCase()}
                          </Badge>
                        </div>
                      </SelectableItemRow>
                      {/* SEARCH-002: Location correction link */}
                      {!isSelectionMode && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCorrectLocation(result.id);
                          }}
                          className="ml-[52px] text-xs text-muted-foreground hover:text-primary flex items-center gap-1 py-1 min-h-[28px]"
                          aria-label={`Update location for ${result.name}`}
                          data-testid={`correct-location-${result.id}`}
                        >
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          Not here? Update
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : searchResults.length > 0 && highConfidenceOnly ? (
              // SEARCH-001: When filtering hides all results
              <div className="text-center py-8" role="status">
                <SearchIcon
                  className="h-12 w-12 mx-auto text-muted-foreground mb-3"
                  aria-hidden="true"
                />
                <p className="text-muted-foreground">
                  No high-confidence matches found
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {searchResults.length} lower-confidence result{searchResults.length !== 1 ? 's' : ''} hidden
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setHighConfidenceOnly(false)}
                  className="mt-4 min-h-[44px]"
                >
                  Show all results
                </Button>
              </div>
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

                {/* SEARCH-001: "Did you mean..." suggestions */}
                {suggestions.length > 0 && (
                  <div className="mt-4" data-testid="search-suggestions">
                    <p className="text-sm text-muted-foreground mb-2">Did you mean:</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {suggestions.map((suggestion) => (
                        <Button
                          key={suggestion}
                          variant="outline"
                          size="sm"
                          onClick={() => setSearchQuery(suggestion)}
                          className="min-h-[36px]"
                        >
                          {suggestion}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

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
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <CardTitle id="recent-items-heading">
                {isSelectionMode ? `${selectedCount} selected` : 'Recent Items'}
              </CardTitle>
            </div>
            {/* C2-002: Selection mode controls for recent items */}
            {isSelectionMode ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={allSelected ? exitSelectionMode : selectAll}
                  className="min-h-[44px]"
                  aria-label={allSelected ? 'Deselect all items' : 'Select all items'}
                >
                  {allSelected ? (
                    <>
                      <X className="h-4 w-4 mr-1" />
                      Deselect All
                    </>
                  ) : (
                    <>
                      <CheckSquare className="h-4 w-4 mr-1" />
                      Select All
                    </>
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={exitSelectionMode}
                  className="min-h-[44px]"
                  aria-label="Cancel selection"
                >
                  Cancel
                </Button>
              </div>
            ) : recentItems.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={enterSelectionMode}
                className="min-h-[44px] text-muted-foreground"
                aria-label="Enter selection mode"
              >
                Select
              </Button>
            ) : null}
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
                {recentItems.map((item) => {
                  const isItemSelected = selectedIds.has(item.id);
                  return (
                    <li key={item.id} role="listitem">
                      <SelectableItemRow
                        isSelectionMode={isSelectionMode}
                        isSelected={isItemSelected}
                        onLongPress={() => {
                          enterSelectionMode();
                          toggleSelection(item.id);
                        }}
                        onToggleSelection={() => toggleSelection(item.id)}
                        onNavigate={() => router.push(`/items/${item.id}`)}
                        ariaLabel={
                          isSelectionMode
                            ? `${isItemSelected ? 'Deselect' : 'Select'} ${item.name}`
                            : `View ${item.name}, ${item.category || 'Uncategorized'}, ${getAccessTypeLabel(item.accessType)}`
                        }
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
                      </SelectableItemRow>
                    </li>
                  );
                })}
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

      {/* C2-002: Bulk action bar - shown when in selection mode */}
      {isSelectionMode && (
        <BulkActionBar
          selectedCount={selectedCount}
          selectedIds={selectedIds}
          onCancel={exitSelectionMode}
          onActionComplete={handleBulkActionComplete}
        />
      )}

      {/* Add bottom padding when bulk action bar is visible to prevent content overlap */}
      {isSelectionMode && <div className="h-20" aria-hidden="true" />}

      {/* SEARCH-002: Location correction picker */}
      <LocationPicker
        value={correctionCurrentLocation}
        onChange={handleLocationChange}
        open={isLocationPickerOpen}
        onOpenChange={(open) => {
          setIsLocationPickerOpen(open);
          if (!open) {
            setCorrectionItemId(null);
            setCorrectionCurrentLocation(null);
          }
        }}
      />

      {/* Loading overlay when updating location */}
      {isUpdatingLocation && (
        <div
          className="fixed inset-0 bg-background/50 flex items-center justify-center z-50"
          role="status"
          aria-label="Updating location"
        >
          <div className="bg-background border rounded-lg p-4 shadow-lg flex items-center gap-3">
            <div className="h-4 w-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Updating location...</span>
          </div>
        </div>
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
            <h1 className="page-title">Search</h1>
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
