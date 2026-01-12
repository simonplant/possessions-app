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
  Sofa,
  Smartphone,
  Plug,
  Shirt,
  Gem,
  Watch,
  Dumbbell,
  BookOpen,
  Gamepad2,
  Star,
  Palette,
  Music,
  UtensilsCrossed,
  Bed,
  Wrench,
  TreePine,
  FileText,
  Briefcase,
  Car,
  PawPrint,
  MoreHorizontal,
  Search,
  Plus,
  Clock,
  Check,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { logError } from '@/lib/error-logger';

// Map category names to icons
const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Furniture: Sofa,
  Electronics: Smartphone,
  Appliances: Plug,
  Clothing: Shirt,
  Jewelry: Gem,
  Accessories: Watch,
  'Sports & Fitness': Dumbbell,
  'Books & Media': BookOpen,
  'Toys & Games': Gamepad2,
  Collectibles: Star,
  'Art & Decor': Palette,
  'Musical Instruments': Music,
  'Kitchen & Dining': UtensilsCrossed,
  'Bedding & Linens': Bed,
  'Tools & Hardware': Wrench,
  'Outdoor & Garden': TreePine,
  Documents: FileText,
  'Office Supplies': Briefcase,
  Vehicles: Car,
  'Pet Supplies': PawPrint,
  Other: MoreHorizontal,
};

// Local storage key for recently used categories
const RECENT_CATEGORIES_KEY = 'possessions_recent_categories';
const MAX_RECENT_CATEGORIES = 5;

interface CategoryPickerProps {
  value: string | null;
  onChange: (category: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface CategoryData {
  predefined: string[];
  custom: string[];
  stats: { category: string; count: number; isPredefined: boolean }[];
}

export function CategoryPicker({ value, onChange, open, onOpenChange }: CategoryPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categories, setCategories] = useState<CategoryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [recentCategories, setRecentCategories] = useState<string[]>([]);

  // Load categories from API when dialog opens
  useEffect(() => {
    if (open && !categories) {
      const loadCategories = async () => {
        setLoading(true);
        try {
          const res = await fetch('/api/categories');
          if (res.ok) {
            const data = await res.json();
            setCategories(data);
          }
        } catch (error) {
          logError(error, { componentName: 'CategoryPicker', userAction: 'loadCategories' });
        } finally {
          setLoading(false);
        }
      };
      loadCategories();
    }
  }, [open, categories]);

  // Load recently used categories from localStorage
  useEffect(() => {
    if (open) {
      try {
        const stored = localStorage.getItem(RECENT_CATEGORIES_KEY);
        if (stored) {
          setRecentCategories(JSON.parse(stored));
        }
      } catch {
        // Ignore localStorage errors
      }
    }
  }, [open]);

  // Save category to recent list
  const saveToRecent = (category: string) => {
    try {
      const updated = [category, ...recentCategories.filter((c) => c !== category)].slice(
        0,
        MAX_RECENT_CATEGORIES
      );
      localStorage.setItem(RECENT_CATEGORIES_KEY, JSON.stringify(updated));
      setRecentCategories(updated);
    } catch {
      // Ignore localStorage errors
    }
  };

  // Filter categories based on search
  const filteredCategories = useMemo(() => {
    if (!categories) return { predefined: [], custom: [] };

    const query = searchQuery.toLowerCase().trim();
    if (!query) {
      return {
        predefined: categories.predefined,
        custom: categories.custom,
      };
    }

    return {
      predefined: categories.predefined.filter((c) => c.toLowerCase().includes(query)),
      custom: categories.custom.filter((c) => c.toLowerCase().includes(query)),
    };
  }, [categories, searchQuery]);

  // Handle category selection
  const handleSelect = (category: string) => {
    saveToRecent(category);
    onChange(category);
    onOpenChange(false);
    // Reset state for next open
    setSearchQuery('');
    setShowCustomInput(false);
    setCustomCategory('');
  };

  // Handle custom category creation
  const handleCreateCustom = () => {
    const trimmed = customCategory.trim();
    if (!trimmed) return;

    handleSelect(trimmed);
  };

  // Get icon for a category
  const getCategoryIcon = (category: string) => {
    const Icon = CATEGORY_ICONS[category] || MoreHorizontal;
    return Icon;
  };

  // Get filtered recent categories (exclude current selection)
  const filteredRecent = recentCategories.filter(
    (c) => c !== value && (searchQuery ? c.toLowerCase().includes(searchQuery.toLowerCase()) : true)
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Select Category</DialogTitle>
          <DialogDescription>
            Choose a category for your item or create a custom one.
          </DialogDescription>
        </DialogHeader>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search categories..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            aria-label="Search categories"
          />
        </div>

        {/* Category List */}
        <div className="flex-1 overflow-y-auto -mx-6 px-6 space-y-4">
          {loading ? (
            <div className="py-8 text-center text-muted-foreground">Loading categories...</div>
          ) : (
            <>
              {/* Recently Used Section */}
              {filteredRecent.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground mb-2">
                    <Clock className="h-4 w-4" />
                    <span>Recently Used</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {filteredRecent.map((category) => {
                      const Icon = getCategoryIcon(category);
                      return (
                        <button
                          key={`recent-${category}`}
                          onClick={() => handleSelect(category)}
                          className={cn(
                            'flex items-center gap-2 p-3 rounded-md border text-left transition-colors min-h-[44px]',
                            'hover:bg-accent hover:text-accent-foreground',
                            'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                            value === category && 'border-primary bg-primary/10'
                          )}
                          aria-label={`Select ${category}`}
                          aria-pressed={value === category}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate text-sm">{category}</span>
                          {value === category && (
                            <Check className="h-4 w-4 shrink-0 text-primary ml-auto" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Predefined Categories */}
              {filteredCategories.predefined.length > 0 && (
                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">Categories</div>
                  <div className="grid grid-cols-2 gap-2">
                    {filteredCategories.predefined.map((category) => {
                      const Icon = getCategoryIcon(category);
                      return (
                        <button
                          key={category}
                          onClick={() => handleSelect(category)}
                          className={cn(
                            'flex items-center gap-2 p-3 rounded-md border text-left transition-colors min-h-[44px]',
                            'hover:bg-accent hover:text-accent-foreground',
                            'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                            value === category && 'border-primary bg-primary/10'
                          )}
                          aria-label={`Select ${category}`}
                          aria-pressed={value === category}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate text-sm">{category}</span>
                          {value === category && (
                            <Check className="h-4 w-4 shrink-0 text-primary ml-auto" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Custom Categories */}
              {filteredCategories.custom.length > 0 && (
                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-2">
                    Your Custom Categories
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {filteredCategories.custom.map((category) => (
                      <button
                        key={`custom-${category}`}
                        onClick={() => handleSelect(category)}
                        className={cn(
                          'flex items-center gap-2 p-3 rounded-md border text-left transition-colors min-h-[44px]',
                          'hover:bg-accent hover:text-accent-foreground',
                          'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                          value === category && 'border-primary bg-primary/10'
                        )}
                        aria-label={`Select ${category}`}
                        aria-pressed={value === category}
                      >
                        <MoreHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate text-sm">{category}</span>
                        {value === category && (
                          <Check className="h-4 w-4 shrink-0 text-primary ml-auto" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* No Results */}
              {searchQuery &&
                filteredCategories.predefined.length === 0 &&
                filteredCategories.custom.length === 0 && (
                  <div className="py-4 text-center text-muted-foreground">
                    <p className="mb-2">No categories found for &quot;{searchQuery}&quot;</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCustomCategory(searchQuery);
                        setShowCustomInput(true);
                      }}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Create &quot;{searchQuery}&quot;
                    </Button>
                  </div>
                )}
            </>
          )}
        </div>

        {/* Create Custom Category */}
        <div className="border-t pt-4 -mx-6 px-6">
          {showCustomInput ? (
            <div className="space-y-3">
              <Input
                type="text"
                placeholder="Enter custom category name..."
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customCategory.trim()) {
                    handleCreateCustom();
                  }
                }}
                autoFocus
                aria-label="Custom category name"
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowCustomInput(false);
                    setCustomCategory('');
                  }}
                  className="flex-1 min-h-[44px]"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleCreateCustom}
                  disabled={!customCategory.trim()}
                  className="flex-1 min-h-[44px]"
                >
                  Create Category
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="outline"
              className="w-full min-h-[44px]"
              onClick={() => setShowCustomInput(true)}
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Custom Category
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Trigger button component for convenience
interface CategoryPickerTriggerProps {
  value: string | null;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
}

export function CategoryPickerTrigger({
  value,
  onClick,
  className,
  disabled,
}: CategoryPickerTriggerProps) {
  const Icon = value ? CATEGORY_ICONS[value] || MoreHorizontal : MoreHorizontal;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center gap-2 w-full px-3 py-2 text-left border rounded-md min-h-[44px]',
        'bg-background hover:bg-accent transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        'disabled:opacity-50 disabled:pointer-events-none',
        className
      )}
      aria-label={value ? `Category: ${value}. Click to change.` : 'Select a category'}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className={cn('flex-1 truncate', !value && 'text-muted-foreground')}>
        {value || 'Select category...'}
      </span>
    </button>
  );
}
