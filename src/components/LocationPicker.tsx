'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Home, MapPin, Search, Plus, Clock, Check, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { logError } from '@/lib/error-logger';
import type { Place, PlaceTree } from '@/domain/types';

// Local storage key for recently selected areas
const RECENT_AREAS_KEY = 'possessions_recent_areas';
const MAX_RECENT_AREAS = 5;

interface Location {
  id: string;
  name: string;
}

interface Area {
  id: string;
  name: string;
}

export interface LocationPath {
  location: Location;
  area: Area;
}

interface LocationPickerProps {
  value: LocationPath | null;
  onChange: (location: LocationPath) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface RecentArea {
  locationId: string;
  locationName: string;
  areaId: string;
  areaName: string;
}

const named = (p: Place) => ({ id: p.id, name: p.name });

export function LocationPicker({ value, onChange, open, onOpenChange }: LocationPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [areas, setAreas] = useState<Record<string, Area[]>>({});
  const [loading, setLoading] = useState(false);
  const [expandedLocationId, setExpandedLocationId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [creatingArea, setCreatingArea] = useState(false);
  const [recentAreas, setRecentAreas] = useState<RecentArea[]>([]);

  // Load the place tree when the dialog opens: locations, each with its areas
  useEffect(() => {
    if (open && locations.length === 0) {
      const loadLocations = async () => {
        setLoading(true);
        try {
          const res = await fetch('/api/locations');
          if (res.ok) {
            const tree: PlaceTree = (await res.json()).data;
            setLocations(tree.map(named));
            setAreas(Object.fromEntries(tree.map((l) => [l.id, l.children.map(named)])));
          }
        } catch (error) {
          logError(error, { componentName: 'LocationPicker', userAction: 'loadLocations' });
        } finally {
          setLoading(false);
        }
      };
      loadLocations();
    }
  }, [open, locations.length]);

  // Load recently used areas from localStorage
  useEffect(() => {
    if (open) {
      try {
        const stored = localStorage.getItem(RECENT_AREAS_KEY);
        if (stored) {
          setRecentAreas(JSON.parse(stored));
        }
      } catch {
        // Ignore localStorage errors
      }
    }
  }, [open]);

  // Save area to recent list
  const saveToRecent = (path: LocationPath) => {
    try {
      const recent: RecentArea = {
        locationId: path.location.id,
        locationName: path.location.name,
        areaId: path.area.id,
        areaName: path.area.name,
      };

      const updated = [
        recent,
        ...recentAreas.filter(
          (r) => !(r.locationId === recent.locationId && r.areaId === recent.areaId)
        ),
      ].slice(0, MAX_RECENT_AREAS);

      localStorage.setItem(RECENT_AREAS_KEY, JSON.stringify(updated));
      setRecentAreas(updated);
    } catch {
      // Ignore localStorage errors
    }
  };

  // Filter locations and areas based on search
  const filteredData = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    if (!query) {
      return {
        locations,
        matchedAreas: {} as Record<string, Area[]>,
      };
    }

    const matchedLocations: Location[] = [];
    const matchedAreas: Record<string, Area[]> = {};

    // First, find locations that match the query
    locations.forEach((location) => {
      const locationMatches = location.name.toLowerCase().includes(query);

      // Get areas for this location that match
      const locationAreas = areas[location.id] || [];
      const matchingAreas = locationAreas.filter((area) =>
        area.name.toLowerCase().includes(query)
      );

      if (locationMatches || matchingAreas.length > 0) {
        matchedLocations.push(location);
        if (matchingAreas.length > 0) {
          matchedAreas[location.id] = matchingAreas;
        }
      }
    });

    return { locations: matchedLocations, matchedAreas };
  }, [locations, areas, searchQuery]);

  // Filter recent areas based on search
  const filteredRecentAreas = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return recentAreas.filter((recent) => {
      // Exclude current selection
      if (
        value &&
        recent.locationId === value.location.id &&
        recent.areaId === value.area.id
      ) {
        return false;
      }

      if (!query) return true;

      return (
        recent.locationName.toLowerCase().includes(query) ||
        recent.areaName.toLowerCase().includes(query)
      );
    });
  }, [recentAreas, searchQuery, value]);

  // Handle location expansion
  const handleLocationClick = (location: Location) => {
    setExpandedLocationId(expandedLocationId === location.id ? null : location.id);
  };

  // Handle area selection
  const handleSelectArea = (location: Location, area: Area) => {
    const path: LocationPath = { location, area };
    saveToRecent(path);
    onChange(path);
    onOpenChange(false);
    // Reset state for next open
    setSearchQuery('');
    setExpandedLocationId(null);
    setShowCreateForm(false);
    setNewAreaName('');
  };

  // Handle recent area selection; current names win over the stored ones
  const handleSelectRecent = (recent: RecentArea) => {
    const location = locations.find((l) => l.id === recent.locationId) ?? {
      id: recent.locationId,
      name: recent.locationName,
    };
    const area = areas[recent.locationId]?.find((a) => a.id === recent.areaId) ?? {
      id: recent.areaId,
      name: recent.areaName,
    };
    handleSelectArea(location, area);
  };

  // Create new area inline
  const handleCreateArea = async () => {
    if (!newAreaName.trim() || !expandedLocationId) return;

    setCreatingArea(true);
    try {
      const res = await fetch(`/api/locations/${expandedLocationId}/areas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newAreaName.trim() }),
      });

      if (res.ok) {
        const newArea = named((await res.json()).data);
        const location = locations.find((l) => l.id === expandedLocationId);

        // Update areas cache
        setAreas((prev) => ({
          ...prev,
          [expandedLocationId]: [...(prev[expandedLocationId] || []), newArea],
        }));

        // Select the newly created area
        if (location) {
          handleSelectArea(location, newArea);
        }
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to create area');
      }
    } catch (error) {
      logError(error, { componentName: 'LocationPicker', userAction: 'createArea' });
      alert('Failed to create area');
    } finally {
      setCreatingArea(false);
    }
  };

  // Check if an area is currently selected
  const isAreaSelected = (locationId: string, areaId: string) => {
    return value?.location.id === locationId && value?.area.id === areaId;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Select Area</DialogTitle>
          <DialogDescription>
            Choose a location and area, or create a new one.
          </DialogDescription>
        </DialogHeader>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search areas..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            aria-label="Search areas"
          />
        </div>

        {/* Area List */}
        <div
          className="flex-1 overflow-y-auto -mx-6 px-6 space-y-4"
          role="listbox"
          aria-label="Location and area hierarchy"
        >
          {loading ? (
            <div className="py-8 text-center text-muted-foreground">Loading locations...</div>
          ) : (
            <>
              {/* Recently Used Section */}
              {filteredRecentAreas.length > 0 && (
                <div>
                  <div
                    className={cn(
                      'flex items-center gap-2 text-sm font-medium',
                      'text-muted-foreground mb-2'
                    )}
                  >
                    <Clock className="h-4 w-4" />
                    <span>Recently Used</span>
                  </div>
                  <div className="space-y-1">
                    {filteredRecentAreas.map((recent) => {
                      const isSelected =
                        value?.location.id === recent.locationId &&
                        value?.area.id === recent.areaId;

                      return (
                        <button
                          key={`recent-${recent.locationId}-${recent.areaId}`}
                          onClick={() => handleSelectRecent(recent)}
                          className={cn(
                            'flex items-center gap-2 w-full p-3 rounded-md border',
                            'text-left transition-colors min-h-[44px]',
                            'hover:bg-accent hover:text-accent-foreground',
                            'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                            isSelected && 'border-primary bg-primary/10'
                          )}
                          role="option"
                          aria-selected={isSelected}
                          aria-label={`Select ${recent.locationName}, ${recent.areaName}`}
                        >
                          <Home className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1 text-sm">
                              <span className="truncate">{recent.locationName}</span>
                              <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium">{recent.areaName}</span>
                            </div>
                          </div>
                          {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Locations with Areas */}
              {filteredData.locations.length > 0 && (
                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">
                    All Locations
                  </div>
                  <div className="space-y-1">
                    {filteredData.locations.map((location) => {
                      const isExpanded = expandedLocationId === location.id;
                      const locationAreas = areas[location.id] || [];
                      const searchMatchedAreas = filteredData.matchedAreas[location.id];
                      const displayAreas = searchMatchedAreas || locationAreas;

                      return (
                        <div key={location.id} className="border rounded-md overflow-hidden">
                          {/* Location Header */}
                          <button
                            onClick={() => handleLocationClick(location)}
                            className={cn(
                              'flex items-center gap-2 w-full p-3 text-left',
                              'transition-colors min-h-[44px]',
                              'hover:bg-accent hover:text-accent-foreground',
                              'focus:outline-none focus:ring-2 focus:ring-ring',
                              'focus:ring-offset-2 focus:ring-inset',
                              isExpanded && 'bg-accent/50'
                            )}
                            aria-expanded={isExpanded}
                            aria-label={`${location.name}, ${
                              isExpanded ? 'collapse' : 'expand'
                            } to see areas`}
                          >
                            <Home className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="flex-1 truncate font-medium text-sm">
                              {location.name}
                            </span>
                            <ChevronRight
                              className={cn(
                                'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
                                isExpanded && 'rotate-90'
                              )}
                            />
                          </button>

                          {/* Areas */}
                          {isExpanded && (
                            <div className="border-t bg-muted/30">
                              {displayAreas.length > 0 ? (
                                <div className="p-1">
                                  {displayAreas.map((area) => {
                                    const isSelected = isAreaSelected(location.id, area.id);
                                    return (
                                      <button
                                        key={area.id}
                                        onClick={() => handleSelectArea(location, area)}
                                        className={cn(
                                          'flex items-center gap-2 w-full p-3 pl-8 rounded-md',
                                          'text-left transition-colors min-h-[44px]',
                                          'hover:bg-accent hover:text-accent-foreground',
                                          'focus:outline-none focus:ring-2 focus:ring-ring',
                                          'focus:ring-offset-2',
                                          isSelected && 'bg-primary/10 border border-primary'
                                        )}
                                        role="option"
                                        aria-selected={isSelected}
                                        aria-label={`Select ${location.name}, ${area.name}`}
                                      >
                                        <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <span className="flex-1 truncate text-sm">
                                          {area.name}
                                        </span>
                                        {isSelected && (
                                          <Check className="h-4 w-4 shrink-0 text-primary" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="p-3 text-center text-sm text-muted-foreground">
                                  No areas yet
                                </div>
                              )}

                              {/* Create New Area - inline when expanded */}
                              <div className="border-t p-2">
                                {showCreateForm && expandedLocationId === location.id ? (
                                  <div className="space-y-2">
                                    <Input
                                      type="text"
                                      placeholder="Enter area name..."
                                      value={newAreaName}
                                      onChange={(e) => setNewAreaName(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && newAreaName.trim()) {
                                          handleCreateArea();
                                        }
                                        if (e.key === 'Escape') {
                                          setShowCreateForm(false);
                                          setNewAreaName('');
                                        }
                                      }}
                                      autoFocus
                                      aria-label="New area name"
                                      className="text-sm"
                                    />
                                    <div className="flex gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          setShowCreateForm(false);
                                          setNewAreaName('');
                                        }}
                                        className="flex-1 min-h-[44px]"
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        size="sm"
                                        onClick={handleCreateArea}
                                        disabled={!newAreaName.trim() || creatingArea}
                                        className="flex-1 min-h-[44px]"
                                      >
                                        {creatingArea ? 'Creating...' : 'Create'}
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setShowCreateForm(true);
                                      setExpandedLocationId(location.id);
                                    }}
                                    className={cn(
                                      'flex items-center gap-2 w-full p-2 pl-6 rounded-md',
                                      'text-left transition-colors min-h-[44px]',
                                      'text-muted-foreground hover:text-foreground hover:bg-accent',
                                      'focus:outline-none focus:ring-2 focus:ring-ring',
                                      'focus:ring-offset-2'
                                    )}
                                    aria-label={`Create new area in ${location.name}`}
                                  >
                                    <Plus className="h-4 w-4 shrink-0" />
                                    <span className="text-sm">Add area</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* No Results */}
              {searchQuery &&
                filteredData.locations.length === 0 &&
                filteredRecentAreas.length === 0 && (
                  <div className="py-8 text-center text-muted-foreground">
                    <p>No areas found for &quot;{searchQuery}&quot;</p>
                    <p className="text-sm mt-1">
                      Try a different search or expand a location to create a new area.
                    </p>
                  </div>
                )}

              {/* No Locations */}
              {!loading && locations.length === 0 && (
                <div className="py-8 text-center text-muted-foreground">
                  <p>No locations found.</p>
                  <p className="text-sm mt-1">Create a location first to add areas.</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Current Selection Display */}
        {value && (
          <div className="border-t pt-4 -mx-6 px-6">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Selected:</span>
              <span className="font-medium flex items-center gap-1">
                {value.location.name}
                <ChevronRight className="h-3 w-3 text-muted-foreground" />
                {value.area.name}
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Trigger button component for convenience
interface LocationPickerTriggerProps {
  value: LocationPath | null;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
  placeholder?: string;
}

export function LocationPickerTrigger({
  value,
  onClick,
  className,
  disabled,
  placeholder = 'Select area...',
}: LocationPickerTriggerProps) {
  const LocationIcon = value ? Home : MapPin;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center gap-2 w-full px-3 py-2 text-left',
        'border rounded-md min-h-[44px]',
        'bg-background hover:bg-accent transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        'disabled:opacity-50 disabled:pointer-events-none',
        className
      )}
      aria-label={
        value
          ? `Area: ${value.location.name}, ${value.area.name}. Click to change.`
          : 'Select an area'
      }
    >
      <LocationIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
      {value ? (
        <span className="flex-1 flex items-center gap-1 min-w-0">
          <span className="truncate">{value.location.name}</span>
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{value.area.name}</span>
        </span>
      ) : (
        <span className="flex-1 truncate text-muted-foreground">{placeholder}</span>
      )}
    </button>
  );
}
