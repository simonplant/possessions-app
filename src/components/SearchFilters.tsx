'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Filter, X, MapPin, Tag, DollarSign, Building2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * Filter state for search (D1-004)
 */
export interface SearchFilterState {
  locationId?: string;
  category?: string;
  minValue?: number;
  maxValue?: number;
}

interface Location {
  id: string;
  name: string;
}

interface CategoryStat {
  category: string;
  count: number;
}

interface SearchFiltersProps {
  filters: SearchFilterState;
  onFiltersChange: (filters: SearchFilterState) => void;
  activeFilterCount: number;
}

/**
 * SearchFilters component - Filter panel for search results (D1-004)
 *
 * Features:
 * - Filter by location (homes, storage units, offices)
 * - Filter by category
 * - Filter by value range (min/max)
 * - Show active filter count badge
 * - Clear individual or all filters
 */
export function SearchFilters({
  filters,
  onFiltersChange,
  activeFilterCount,
}: SearchFiltersProps) {
  const [open, setOpen] = useState(false);
  const [locations, setLocations] = useState<Location[]>([]);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Local state for editing (apply on confirm)
  const [localFilters, setLocalFilters] = useState<SearchFilterState>(filters);

  // Sync local filters when external filters change
  useEffect(() => {
    setLocalFilters(filters);
  }, [filters]);

  // Fetch locations and categories when sheet opens
  useEffect(() => {
    if (!open) return;

    async function fetchFilterOptions() {
      setIsLoading(true);
      try {
        const [locationsRes, categoriesRes] = await Promise.all([
          fetch('/api/locations'),
          fetch('/api/categories'),
        ]);

        if (locationsRes.ok) {
          const data = await locationsRes.json();
          setLocations(data.data || []);
        }

        if (categoriesRes.ok) {
          const data = await categoriesRes.json();
          setCategories(data.stats || []);
        }
      } catch {
        // Silently handle errors - filters are optional
      } finally {
        setIsLoading(false);
      }
    }

    fetchFilterOptions();
  }, [open]);

  // Count active filters in local state
  const localFilterCount = [
    localFilters.locationId,
    localFilters.category,
    localFilters.minValue !== undefined,
    localFilters.maxValue !== undefined,
  ].filter(Boolean).length;

  // Clear individual filter
  const clearFilter = (key: keyof SearchFilterState) => {
    setLocalFilters((prev) => {
      const updated = { ...prev };
      delete updated[key];
      return updated;
    });
  };

  // Clear all filters
  const clearAllFilters = () => {
    setLocalFilters({});
  };

  // Apply filters and close sheet
  const applyFilters = () => {
    onFiltersChange(localFilters);
    setOpen(false);
  };

  // Handle value input change with validation
  const handleValueChange = (
    key: 'minValue' | 'maxValue',
    value: string
  ) => {
    if (value === '') {
      clearFilter(key);
      return;
    }
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue >= 0) {
      setLocalFilters((prev) => ({ ...prev, [key]: numValue }));
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="default"
          className="min-h-[44px] min-w-[44px] gap-2"
          aria-label={`Filter search results. ${activeFilterCount} active filter${activeFilterCount !== 1 ? 's' : ''}`}
        >
          <Filter className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilterCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-1 h-5 min-w-[20px] rounded-full px-1.5 text-xs"
              aria-hidden="true"
            >
              {activeFilterCount}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" aria-describedby="filter-description">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" aria-hidden="true" />
            Search Filters
          </SheetTitle>
          <SheetDescription id="filter-description">
            Narrow your search results by location, category, or value range.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-6 py-6 overflow-y-auto flex-1">
          {/* Location Filter */}
          <div className="space-y-2">
            <Label
              htmlFor="location-filter"
              className="flex items-center gap-2 text-sm font-medium"
            >
              <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Location
            </Label>
            <Select
              value={localFilters.locationId || '__all__'}
              onValueChange={(value) =>
                value !== '__all__'
                  ? setLocalFilters((prev) => ({ ...prev, locationId: value }))
                  : clearFilter('locationId')
              }
              disabled={isLoading}
            >
              <SelectTrigger
                id="location-filter"
                className="min-h-[44px]"
                aria-label="Select location to filter by"
              >
                <SelectValue placeholder="All locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All locations</SelectItem>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {localFilters.locationId && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => clearFilter('locationId')}
                aria-label="Clear location filter"
              >
                <X className="h-3 w-3 mr-1" aria-hidden="true" />
                Clear
              </Button>
            )}
          </div>

          {/* Category Filter */}
          <div className="space-y-2">
            <Label
              htmlFor="category-filter"
              className="flex items-center gap-2 text-sm font-medium"
            >
              <Tag className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Category
            </Label>
            <Select
              value={localFilters.category || '__all__'}
              onValueChange={(value) =>
                value !== '__all__'
                  ? setLocalFilters((prev) => ({ ...prev, category: value }))
                  : clearFilter('category')
              }
              disabled={isLoading}
            >
              <SelectTrigger
                id="category-filter"
                className="min-h-[44px]"
                aria-label="Select category to filter by"
              >
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.category} value={cat.category}>
                    {cat.category} ({cat.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {localFilters.category && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => clearFilter('category')}
                aria-label="Clear category filter"
              >
                <X className="h-3 w-3 mr-1" aria-hidden="true" />
                Clear
              </Button>
            )}
          </div>

          {/* Value Range Filter */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2 text-sm font-medium">
              <DollarSign className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Value Range
            </Label>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Label htmlFor="min-value" className="sr-only">
                  Minimum value
                </Label>
                <Input
                  id="min-value"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Min"
                  className="min-h-[44px]"
                  value={localFilters.minValue ?? ''}
                  onChange={(e) => handleValueChange('minValue', e.target.value)}
                  aria-label="Minimum value"
                />
              </div>
              <span className="text-muted-foreground" aria-hidden="true">
                to
              </span>
              <div className="flex-1">
                <Label htmlFor="max-value" className="sr-only">
                  Maximum value
                </Label>
                <Input
                  id="max-value"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Max"
                  className="min-h-[44px]"
                  value={localFilters.maxValue ?? ''}
                  onChange={(e) => handleValueChange('maxValue', e.target.value)}
                  aria-label="Maximum value"
                />
              </div>
            </div>
            {(localFilters.minValue !== undefined ||
              localFilters.maxValue !== undefined) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  clearFilter('minValue');
                  clearFilter('maxValue');
                }}
                aria-label="Clear value range filter"
              >
                <X className="h-3 w-3 mr-1" aria-hidden="true" />
                Clear
              </Button>
            )}
          </div>

          {/* Active Filters Summary */}
          {localFilterCount > 0 && (
            <div className="space-y-2 pt-4 border-t">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  Active Filters ({localFilterCount})
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={clearAllFilters}
                  aria-label="Clear all filters"
                >
                  <Trash2 className="h-3 w-3 mr-1" aria-hidden="true" />
                  Clear all
                </Button>
              </div>
              <div className="flex flex-wrap gap-1" role="list" aria-label="Active filters">
                {localFilters.locationId && (
                  <Badge variant="secondary" className="gap-1" role="listitem">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {locations.find((l) => l.id === localFilters.locationId)?.name ||
                      'Location'}
                    <button
                      onClick={() => clearFilter('locationId')}
                      className="ml-1 rounded-full hover:bg-muted p-0.5"
                      aria-label="Remove location filter"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </Badge>
                )}
                {localFilters.category && (
                  <Badge variant="secondary" className="gap-1" role="listitem">
                    <Tag className="h-3 w-3" aria-hidden="true" />
                    {localFilters.category}
                    <button
                      onClick={() => clearFilter('category')}
                      className="ml-1 rounded-full hover:bg-muted p-0.5"
                      aria-label="Remove category filter"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </Badge>
                )}
                {(localFilters.minValue !== undefined ||
                  localFilters.maxValue !== undefined) && (
                  <Badge variant="secondary" className="gap-1" role="listitem">
                    <DollarSign className="h-3 w-3" aria-hidden="true" />
                    {localFilters.minValue !== undefined
                      ? `$${localFilters.minValue}`
                      : '$0'}
                    {' - '}
                    {localFilters.maxValue !== undefined
                      ? `$${localFilters.maxValue}`
                      : 'Any'}
                    <button
                      onClick={() => {
                        clearFilter('minValue');
                        clearFilter('maxValue');
                      }}
                      className="ml-1 rounded-full hover:bg-muted p-0.5"
                      aria-label="Remove value filter"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </Badge>
                )}
              </div>
            </div>
          )}
        </div>

        <SheetFooter className="flex-row gap-2 sm:flex-row">
          <Button
            variant="outline"
            className="flex-1 min-h-[44px]"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button className="flex-1 min-h-[44px]" onClick={applyFilters}>
            Apply Filters
            {localFilterCount > 0 && (
              <Badge
                variant="secondary"
                className="ml-2 h-5 min-w-[20px] rounded-full px-1.5 text-xs bg-primary-foreground/20"
              >
                {localFilterCount}
              </Badge>
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/**
 * ActiveFilterBadges component - Display active filters inline
 */
interface ActiveFilterBadgesProps {
  filters: SearchFilterState;
  onClearFilter: (key: keyof SearchFilterState) => void;
  onClearAll: () => void;
  locations?: Location[];
}

export function ActiveFilterBadges({
  filters,
  onClearFilter,
  onClearAll,
  locations = [],
}: ActiveFilterBadgesProps) {
  const hasFilters =
    filters.locationId ||
    filters.category ||
    filters.minValue !== undefined ||
    filters.maxValue !== undefined;

  if (!hasFilters) return null;

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="region"
      aria-label="Active search filters"
    >
      <span className="text-sm text-muted-foreground">Filtered by:</span>
      {filters.locationId && (
        <Badge variant="secondary" className="gap-1 pr-1">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          {locations.find((l) => l.id === filters.locationId)?.name || 'Location'}
          <button
            onClick={() => onClearFilter('locationId')}
            className="ml-1 rounded-full hover:bg-muted p-0.5 min-w-[22px] min-h-[22px] flex items-center justify-center"
            aria-label="Remove location filter"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </Badge>
      )}
      {filters.category && (
        <Badge variant="secondary" className="gap-1 pr-1">
          <Tag className="h-3 w-3" aria-hidden="true" />
          {filters.category}
          <button
            onClick={() => onClearFilter('category')}
            className="ml-1 rounded-full hover:bg-muted p-0.5 min-w-[22px] min-h-[22px] flex items-center justify-center"
            aria-label="Remove category filter"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </Badge>
      )}
      {(filters.minValue !== undefined || filters.maxValue !== undefined) && (
        <Badge variant="secondary" className="gap-1 pr-1">
          <DollarSign className="h-3 w-3" aria-hidden="true" />
          {filters.minValue !== undefined ? `$${filters.minValue}` : '$0'}
          {' - '}
          {filters.maxValue !== undefined ? `$${filters.maxValue}` : 'Any'}
          <button
            onClick={() => {
              onClearFilter('minValue');
              onClearFilter('maxValue');
            }}
            className="ml-1 rounded-full hover:bg-muted p-0.5 min-w-[22px] min-h-[22px] flex items-center justify-center"
            aria-label="Remove value filter"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </Badge>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
        onClick={onClearAll}
        aria-label="Clear all filters"
      >
        Clear all
      </Button>
    </div>
  );
}
