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
import {
  Home,
  Warehouse,
  Building2,
  MapPin,
  Search,
  Plus,
  Clock,
  Check,
  ChevronRight,
  FolderOpen,
  Sparkles,
  Lightbulb,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { logError } from '@/lib/error-logger';

// Map property types to icons
const PROPERTY_TYPE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  storage_unit: Warehouse,
  office: Building2,
  other: FolderOpen,
};

// Local storage key for recently selected locations
const RECENT_LOCATIONS_KEY = 'possessions_recent_locations';
const MAX_RECENT_LOCATIONS = 5;

interface Property {
  id: string;
  name: string;
  type: string;
}

interface Location {
  id: string;
  name: string;
  buildingId: string;
  type?: string | null;
  floor?: string | null;
}

export interface LocationPath {
  property: Property;
  location: Location;
}

/**
 * AI-powered location suggestion
 */
export interface LocationSuggestion {
  buildingId: string;
  buildingName: string;
  locationId: string;
  locationName: string;
  confidence: number;
  reason: 'recent' | 'category_pattern' | 'template' | 'similar_items' | 'frequent';
  matchDetails?: string;
}

interface LocationPickerProps {
  value: LocationPath | null;
  onChange: (location: LocationPath) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // AI suggestion context (optional)
  itemName?: string;
  category?: string;
  templateId?: string;
  // Callback when user accepts/rejects suggestion
  onSuggestionUsed?: (suggestion: LocationSuggestion, accepted: boolean) => void;
}

interface RecentLocation {
  buildingId: string;
  buildingName: string;
  locationId: string;
  locationName: string;
  propertyType: string;
}

export function LocationPicker({
  value,
  onChange,
  open,
  onOpenChange,
  itemName,
  category,
  templateId,
  onSuggestionUsed,
}: LocationPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [properties, setProperties] = useState<Property[]>([]);
  const [locations, setLocations] = useState<Record<string, Location[]>>({});
  const [loading, setLoading] = useState(false);
  const [loadingLocations, setLoadingLocations] = useState<string | null>(null);
  const [expandedPropertyId, setExpandedPropertyId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newLocationName, setNewLocationName] = useState('');
  const [creatingLocation, setCreatingLocation] = useState(false);
  const [recentLocations, setRecentLocations] = useState<RecentLocation[]>([]);
  const [aiSuggestions, setAiSuggestions] = useState<LocationSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Load AI suggestions when dialog opens with context
  useEffect(() => {
    if (open && (itemName || category || templateId)) {
      const loadSuggestions = async () => {
        setLoadingSuggestions(true);
        try {
          const params = new URLSearchParams();
          if (itemName) params.set('itemName', itemName);
          if (category) params.set('category', category);
          if (templateId) params.set('templateId', templateId);
          params.set('limit', '3');

          const res = await fetch(`/api/locations/suggest?${params}`);
          if (res.ok) {
            const data = await res.json();
            setAiSuggestions(data.data || []);
          }
        } catch (error) {
          logError(error, { componentName: 'LocationPicker', userAction: 'loadSuggestions' });
        } finally {
          setLoadingSuggestions(false);
        }
      };
      loadSuggestions();
    } else if (!open) {
      setAiSuggestions([]);
    }
  }, [open, itemName, category, templateId]);

  // Load properties from API when dialog opens
  useEffect(() => {
    if (open && properties.length === 0) {
      const loadBuildings = async () => {
        setLoading(true);
        try {
          const res = await fetch('/api/buildings');
          if (res.ok) {
            const data = await res.json();
            setProperties(data.data || []);
          }
        } catch (error) {
          logError(error, { componentName: 'LocationPicker', userAction: 'loadBuildings' });
        } finally {
          setLoading(false);
        }
      };
      loadBuildings();
    }
  }, [open, properties.length]);

  // Load recently used locations from localStorage
  useEffect(() => {
    if (open) {
      try {
        const stored = localStorage.getItem(RECENT_LOCATIONS_KEY);
        if (stored) {
          setRecentLocations(JSON.parse(stored));
        }
      } catch {
        // Ignore localStorage errors
      }
    }
  }, [open]);

  // Load locations for a specific property
  const loadLocationsForProperty = async (buildingId: string) => {
    if (locations[buildingId]) {
      return; // Already loaded
    }

    setLoadingLocations(buildingId);
    try {
      const res = await fetch(`/api/buildings/${buildingId}/locations`);
      if (res.ok) {
        const data = await res.json();
        setLocations((prev) => ({
          ...prev,
          [buildingId]: data.data || [],
        }));
      }
    } catch (error) {
      logError(error, { componentName: 'LocationPicker', userAction: 'loadLocations' });
    } finally {
      setLoadingLocations(null);
    }
  };

  // Save location to recent list
  const saveToRecent = (location: LocationPath) => {
    try {
      const recent: RecentLocation = {
        buildingId: location.property.id,
        buildingName: location.property.name,
        locationId: location.location.id,
        locationName: location.location.name,
        propertyType: location.property.type,
      };

      const updated = [
        recent,
        ...recentLocations.filter(
          (r) => !(r.buildingId === recent.buildingId && r.locationId === recent.locationId)
        ),
      ].slice(0, MAX_RECENT_LOCATIONS);

      localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(updated));
      setRecentLocations(updated);
    } catch {
      // Ignore localStorage errors
    }
  };

  // Filter properties and locations based on search
  const filteredData = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    if (!query) {
      return {
        properties,
        matchedLocations: {} as Record<string, Location[]>,
      };
    }

    const matchedProperties: Property[] = [];
    const matchedLocations: Record<string, Location[]> = {};

    // First, find properties that match the query
    properties.forEach((property) => {
      const propertyMatches = property.name.toLowerCase().includes(query);

      // Get locations for this property that match
      const propertyLocations = locations[property.id] || [];
      const matchingLocations = propertyLocations.filter((loc) =>
        loc.name.toLowerCase().includes(query)
      );

      if (propertyMatches || matchingLocations.length > 0) {
        matchedProperties.push(property);
        if (matchingLocations.length > 0) {
          matchedLocations[property.id] = matchingLocations;
        }
      }
    });

    return { properties: matchedProperties, matchedLocations };
  }, [properties, locations, searchQuery]);

  // Filter recent locations based on search
  const filteredRecentLocations = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return recentLocations.filter((recent) => {
      // Exclude current selection
      if (
        value &&
        recent.buildingId === value.property.id &&
        recent.locationId === value.location.id
      ) {
        return false;
      }

      if (!query) return true;

      return (
        recent.buildingName.toLowerCase().includes(query) ||
        recent.locationName.toLowerCase().includes(query)
      );
    });
  }, [recentLocations, searchQuery, value]);

  // Handle property expansion
  const handlePropertyClick = async (property: Property) => {
    if (expandedPropertyId === property.id) {
      setExpandedPropertyId(null);
    } else {
      setExpandedPropertyId(property.id);
      await loadLocationsForProperty(property.id);
    }
  };

  // Handle location selection
  const handleSelectLocation = (property: Property, location: Location) => {
    const path: LocationPath = { property, location };
    saveToRecent(path);
    onChange(path);
    onOpenChange(false);
    // Reset state for next open
    setSearchQuery('');
    setExpandedPropertyId(null);
    setShowCreateForm(false);
    setNewLocationName('');
  };

  // Handle AI suggestion selection
  const handleSelectSuggestion = (suggestion: LocationSuggestion) => {
    const property: Property = {
      id: suggestion.buildingId,
      name: suggestion.buildingName,
      type: 'home', // Default, could be enhanced
    };
    const location: Location = {
      id: suggestion.locationId,
      name: suggestion.locationName,
      buildingId: suggestion.buildingId,
    };

    // Notify that suggestion was accepted
    onSuggestionUsed?.(suggestion, true);

    handleSelectLocation(property, location);
  };

  // Handle recent location selection
  const handleSelectRecent = (recent: RecentLocation) => {
    const property = properties.find((p) => p.id === recent.buildingId);
    const locationList = locations[recent.buildingId];
    const location = locationList?.find((l) => l.id === recent.locationId);

    // If we have the data, select it
    if (property && location) {
      handleSelectLocation(property, location);
    } else if (property) {
      // We have the property but need to construct the location from recent
      const constructedLocation: Location = {
        id: recent.locationId,
        name: recent.locationName,
        buildingId: recent.buildingId,
      };
      handleSelectLocation(property, constructedLocation);
    } else {
      // Create both from recent data
      const constructedProperty: Property = {
        id: recent.buildingId,
        name: recent.buildingName,
        type: recent.propertyType,
      };
      const constructedLocation: Location = {
        id: recent.locationId,
        name: recent.locationName,
        buildingId: recent.buildingId,
      };
      handleSelectLocation(constructedProperty, constructedLocation);
    }
  };

  // Create new location inline
  const handleCreateLocation = async () => {
    if (!newLocationName.trim() || !expandedPropertyId) return;

    setCreatingLocation(true);
    try {
      const res = await fetch(`/api/buildings/${expandedPropertyId}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newLocationName.trim() }),
      });

      if (res.ok) {
        const data = await res.json();
        const newLocation: Location = data.data;
        const property = properties.find((p) => p.id === expandedPropertyId);

        // Update locations cache
        setLocations((prev) => ({
          ...prev,
          [expandedPropertyId]: [...(prev[expandedPropertyId] || []), newLocation],
        }));

        // Select the newly created location
        if (property) {
          handleSelectLocation(property, newLocation);
        }
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to create location');
      }
    } catch (error) {
      logError(error, { componentName: 'LocationPicker', userAction: 'createLocation' });
      alert('Failed to create location');
    } finally {
      setCreatingLocation(false);
    }
  };

  // Get icon for property type
  const getPropertyIcon = (type: string) => {
    return PROPERTY_TYPE_ICONS[type] || FolderOpen;
  };

  // Check if a location is currently selected
  const isLocationSelected = (buildingId: string, locationId: string) => {
    return value?.property.id === buildingId && value?.location.id === locationId;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Select Location</DialogTitle>
          <DialogDescription>
            Choose a property and location, or create a new one.
          </DialogDescription>
        </DialogHeader>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search locations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            aria-label="Search locations"
          />
        </div>

        {/* Location List */}
        <div
          className="flex-1 overflow-y-auto -mx-6 px-6 space-y-4"
          role="listbox"
          aria-label="Location hierarchy"
        >
          {loading ? (
            <div className="py-8 text-center text-muted-foreground">Loading locations...</div>
          ) : (
            <>
              {/* AI Suggestions Section */}
              {!searchQuery && aiSuggestions.length > 0 && (
                <div className="mb-2">
                  <div
                    className={cn(
                      'flex items-center gap-2 text-sm font-medium',
                      'text-primary mb-2'
                    )}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Suggested for you</span>
                  </div>
                  <div className="space-y-1">
                    {aiSuggestions.map((suggestion, index) => {
                      const isSelected =
                        value?.property.id === suggestion.buildingId &&
                        value?.location.id === suggestion.locationId;
                      const isTopSuggestion = index === 0;

                      return (
                        <button
                          key={`suggestion-${suggestion.locationId}`}
                          onClick={() => handleSelectSuggestion(suggestion)}
                          className={cn(
                            'flex items-center gap-2 w-full p-3 rounded-md border',
                            'text-left transition-colors min-h-[44px]',
                            'hover:bg-accent hover:text-accent-foreground',
                            'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                            isSelected && 'border-primary bg-primary/10',
                            isTopSuggestion && !isSelected && 'border-primary/50 bg-primary/5'
                          )}
                          role="option"
                          aria-selected={isSelected}
                          aria-label={`AI suggestion: ${suggestion.buildingName}, ${suggestion.locationName}`}
                        >
                          <Lightbulb
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isTopSuggestion ? 'text-primary' : 'text-muted-foreground'
                            )}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1 text-sm">
                              <span className="truncate">{suggestion.buildingName}</span>
                              <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium">{suggestion.locationName}</span>
                            </div>
                            {suggestion.matchDetails && (
                              <div className="text-xs text-muted-foreground mt-0.5 truncate">
                                {suggestion.matchDetails}
                              </div>
                            )}
                          </div>
                          {isSelected ? (
                            <Check className="h-4 w-4 shrink-0 text-primary" />
                          ) : (
                            <span className="text-xs text-muted-foreground shrink-0">
                              {Math.round(suggestion.confidence * 100)}%
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Loading suggestions indicator */}
              {!searchQuery && loadingSuggestions && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                  <Sparkles className="h-4 w-4 animate-pulse" />
                  <span>Finding suggestions...</span>
                </div>
              )}

              {/* Recently Used Section */}
              {filteredRecentLocations.length > 0 && (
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
                    {filteredRecentLocations.map((recent) => {
                      const PropertyIcon = getPropertyIcon(recent.propertyType);
                      const isSelected =
                        value?.property.id === recent.buildingId &&
                        value?.location.id === recent.locationId;

                      return (
                        <button
                          key={`recent-${recent.buildingId}-${recent.locationId}`}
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
                          aria-label={`Select ${recent.buildingName}, ${recent.locationName}`}
                        >
                          <PropertyIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1 text-sm">
                              <span className="truncate">{recent.buildingName}</span>
                              <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium">{recent.locationName}</span>
                            </div>
                          </div>
                          {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Properties with Locations */}
              {filteredData.properties.length > 0 && (
                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">
                    All Locations
                  </div>
                  <div className="space-y-1">
                    {filteredData.properties.map((property) => {
                      const PropertyIcon = getPropertyIcon(property.type);
                      const isExpanded = expandedPropertyId === property.id;
                      const propertyLocations = locations[property.id] || [];
                      const searchMatchedLocations = filteredData.matchedLocations[property.id];
                      const displayLocations = searchMatchedLocations || propertyLocations;
                      const isLoadingThisProperty = loadingLocations === property.id;

                      return (
                        <div key={property.id} className="border rounded-md overflow-hidden">
                          {/* Property Header */}
                          <button
                            onClick={() => handlePropertyClick(property)}
                            className={cn(
                              'flex items-center gap-2 w-full p-3 text-left',
                              'transition-colors min-h-[44px]',
                              'hover:bg-accent hover:text-accent-foreground',
                              'focus:outline-none focus:ring-2 focus:ring-ring',
                              'focus:ring-offset-2 focus:ring-inset',
                              isExpanded && 'bg-accent/50'
                            )}
                            aria-expanded={isExpanded}
                            aria-label={`${property.name}, ${
                              isExpanded ? 'collapse' : 'expand'
                            } to see locations`}
                          >
                            <PropertyIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="flex-1 truncate font-medium text-sm">
                              {property.name}
                            </span>
                            <ChevronRight
                              className={cn(
                                'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
                                isExpanded && 'rotate-90'
                              )}
                            />
                          </button>

                          {/* Locations */}
                          {isExpanded && (
                            <div className="border-t bg-muted/30">
                              {isLoadingThisProperty ? (
                                <div className="p-3 text-center text-sm text-muted-foreground">
                                  Loading locations...
                                </div>
                              ) : displayLocations.length > 0 ? (
                                <div className="p-1">
                                  {displayLocations.map((location) => {
                                    const isSelected = isLocationSelected(property.id, location.id);
                                    return (
                                      <button
                                        key={location.id}
                                        onClick={() => handleSelectLocation(property, location)}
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
                                        aria-label={`Select ${property.name}, ${location.name}`}
                                      >
                                        <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <span className="flex-1 truncate text-sm">
                                          {location.name}
                                        </span>
                                        {location.floor && (
                                          <span className="text-xs text-muted-foreground shrink-0">
                                            {location.floor}
                                          </span>
                                        )}
                                        {isSelected && (
                                          <Check className="h-4 w-4 shrink-0 text-primary" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="p-3 text-center text-sm text-muted-foreground">
                                  No locations yet
                                </div>
                              )}

                              {/* Create New Location - inline when expanded */}
                              <div className="border-t p-2">
                                {showCreateForm && expandedPropertyId === property.id ? (
                                  <div className="space-y-2">
                                    <Input
                                      type="text"
                                      placeholder="Enter location name..."
                                      value={newLocationName}
                                      onChange={(e) => setNewLocationName(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && newLocationName.trim()) {
                                          handleCreateLocation();
                                        }
                                        if (e.key === 'Escape') {
                                          setShowCreateForm(false);
                                          setNewLocationName('');
                                        }
                                      }}
                                      autoFocus
                                      aria-label="New location name"
                                      className="text-sm"
                                    />
                                    <div className="flex gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          setShowCreateForm(false);
                                          setNewLocationName('');
                                        }}
                                        className="flex-1 min-h-[44px]"
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        size="sm"
                                        onClick={handleCreateLocation}
                                        disabled={!newLocationName.trim() || creatingLocation}
                                        className="flex-1 min-h-[44px]"
                                      >
                                        {creatingLocation ? 'Creating...' : 'Create'}
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setShowCreateForm(true);
                                      setExpandedPropertyId(property.id);
                                    }}
                                    className={cn(
                                      'flex items-center gap-2 w-full p-2 pl-6 rounded-md',
                                      'text-left transition-colors min-h-[44px]',
                                      'text-muted-foreground hover:text-foreground hover:bg-accent',
                                      'focus:outline-none focus:ring-2 focus:ring-ring',
                                      'focus:ring-offset-2'
                                    )}
                                    aria-label={`Create new location in ${property.name}`}
                                  >
                                    <Plus className="h-4 w-4 shrink-0" />
                                    <span className="text-sm">Add location</span>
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
                filteredData.properties.length === 0 &&
                filteredRecentLocations.length === 0 && (
                  <div className="py-8 text-center text-muted-foreground">
                    <p>No locations found for &quot;{searchQuery}&quot;</p>
                    <p className="text-sm mt-1">
                      Try a different search or expand a property to create a new location.
                    </p>
                  </div>
                )}

              {/* No Properties */}
              {!loading && properties.length === 0 && (
                <div className="py-8 text-center text-muted-foreground">
                  <p>No properties found.</p>
                  <p className="text-sm mt-1">Create a property first to add locations.</p>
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
                {value.property.name}
                <ChevronRight className="h-3 w-3 text-muted-foreground" />
                {value.location.name}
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
  placeholder = 'Select location...',
}: LocationPickerTriggerProps) {
  const PropertyIcon = value ? PROPERTY_TYPE_ICONS[value.property.type] || FolderOpen : MapPin;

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
          ? `Location: ${value.property.name}, ${value.location.name}. Click to change.`
          : 'Select a location'
      }
    >
      <PropertyIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
      {value ? (
        <span className="flex-1 flex items-center gap-1 min-w-0">
          <span className="truncate">{value.property.name}</span>
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{value.location.name}</span>
        </span>
      ) : (
        <span className="flex-1 truncate text-muted-foreground">{placeholder}</span>
      )}
    </button>
  );
}
