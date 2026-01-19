'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Search, ChevronRight, Zap, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { logError } from '@/lib/error-logger';

/**
 * Item template with pre-filled defaults
 */
export interface ItemTemplate {
  id: string;
  name: string;
  category: string;
  subCategory?: string;
  description?: string;
  valueRange: {
    low: number;
    typical: number;
    high: number;
  };
  commonLocations: string[];
  defaultCondition: string;
  fieldsToCapture: string[];
  features?: string[];
  keywords: string[];
}

/**
 * Template defaults returned from API
 */
export interface TemplateDefaults {
  templateId: string;
  name: string;
  category: string;
  subCategory?: string;
  value?: number;
  condition: string;
  valueRange: {
    low: number;
    typical: number;
    high: number;
  };
  commonLocations: string[];
  fieldsToCapture: string[];
  features?: string[];
}

interface TemplatePickerProps {
  onSelect: (defaults: TemplateDefaults) => void;
  trigger?: React.ReactNode;
}

export function TemplatePicker({ onSelect, trigger }: TemplatePickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [templates, setTemplates] = useState<Record<string, ItemTemplate[]>>({});
  const [suggested, setSuggested] = useState<ItemTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [loadingTemplate, setLoadingTemplate] = useState<string | null>(null);

  // Load templates grouped by category
  useEffect(() => {
    if (!open) return;

    setLoading(true);
    Promise.all([
      fetch('/api/templates?grouped=true').then((r) => r.json()),
      fetch('/api/templates/suggested?limit=5').then((r) => r.json()),
    ])
      .then(([templatesData, suggestedData]) => {
        setTemplates(templatesData.data || {});
        setSuggested(suggestedData.data || []);
      })
      .catch((err) => {
        logError(err, {
          componentName: 'TemplatePicker',
          userAction: 'loadTemplates',
        });
      })
      .finally(() => setLoading(false));
  }, [open]);

  // Search templates
  const filteredTemplates = useCallback(() => {
    if (!search) return templates;

    const lowerSearch = search.toLowerCase();
    const filtered: Record<string, ItemTemplate[]> = {};

    for (const [category, items] of Object.entries(templates)) {
      const matching = items.filter(
        (t) =>
          t.name.toLowerCase().includes(lowerSearch) ||
          t.keywords.some((k) => k.includes(lowerSearch)) ||
          (t.subCategory && t.subCategory.toLowerCase().includes(lowerSearch))
      );
      if (matching.length > 0) {
        filtered[category] = matching;
      }
    }

    return filtered;
  }, [search, templates]);

  // Handle template selection
  const handleSelectTemplate = async (template: ItemTemplate) => {
    setLoadingTemplate(template.id);

    try {
      const response = await fetch('/api/templates/defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: template.id }),
      });

      if (!response.ok) {
        throw new Error('Failed to get template defaults');
      }

      const { data } = await response.json();
      onSelect(data);
      setOpen(false);
      setSearch('');
      setSelectedCategory(null);
    } catch (err) {
      logError(err, {
        componentName: 'TemplatePicker',
        userAction: 'selectTemplate',
        metadata: { templateId: template.id },
      });
    } finally {
      setLoadingTemplate(null);
    }
  };

  const displayTemplates = filteredTemplates();
  const categories = Object.keys(displayTemplates);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger || (
          <Button type="button" variant="outline" className="gap-2">
            <Zap className="h-4 w-4" />
            Quick Add
          </Button>
        )}
      </SheetTrigger>
      <SheetContent side="bottom" className="h-[85vh] sm:h-[80vh]">
        <SheetHeader className="pb-4">
          <SheetTitle>Quick Add from Templates</SheetTitle>
        </SheetHeader>

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="pl-9"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="overflow-y-auto max-h-[calc(85vh-160px)] sm:max-h-[calc(80vh-160px)] space-y-4">
            {/* Suggested templates */}
            {!search && !selectedCategory && suggested.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-medium text-muted-foreground mb-3">Suggested for you</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {suggested.map((template) => (
                    <button
                      key={template.id}
                      onClick={() => handleSelectTemplate(template)}
                      disabled={loadingTemplate === template.id}
                      className="p-3 text-left rounded-lg border hover:bg-accent/50 transition-colors disabled:opacity-50"
                    >
                      {loadingTemplate === template.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <p className="font-medium text-sm truncate">{template.name}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            ${template.valueRange.typical}
                          </p>
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Category list (when not searching or drilling down) */}
            {!search && !selectedCategory && (
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-muted-foreground mb-3">Browse by category</h3>
                {categories.map((category) => (
                  <button
                    key={category}
                    onClick={() => setSelectedCategory(category)}
                    className="w-full p-3 flex items-center justify-between rounded-lg hover:bg-accent/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-medium">{category}</span>
                      <Badge variant="secondary" className="text-xs">
                        {displayTemplates[category].length}
                      </Badge>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}

            {/* Category templates */}
            {selectedCategory && !search && (
              <div className="space-y-4">
                <button
                  onClick={() => setSelectedCategory(null)}
                  className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
                >
                  ← Back to categories
                </button>
                <h3 className="font-medium">{selectedCategory}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {displayTemplates[selectedCategory]?.map((template) => (
                    <TemplateCard
                      key={template.id}
                      template={template}
                      onSelect={handleSelectTemplate}
                      loading={loadingTemplate === template.id}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Search results */}
            {search && (
              <div className="space-y-4">
                {categories.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    No templates found for &ldquo;{search}&rdquo;
                  </p>
                ) : (
                  categories.map((category) => (
                    <div key={category}>
                      <h3 className="text-sm font-medium text-muted-foreground mb-2">{category}</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {displayTemplates[category].map((template) => (
                          <TemplateCard
                            key={template.id}
                            template={template}
                            onSelect={handleSelectTemplate}
                            loading={loadingTemplate === template.id}
                          />
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// Individual template card
interface TemplateCardProps {
  template: ItemTemplate;
  onSelect: (template: ItemTemplate) => void;
  loading?: boolean;
}

const TemplateCard = React.memo(function TemplateCard({
  template,
  onSelect,
  loading,
}: TemplateCardProps) {
  return (
    <button
      onClick={() => onSelect(template)}
      disabled={loading}
      className="p-3 text-left rounded-lg border hover:bg-accent/50 transition-colors disabled:opacity-50 w-full"
    >
      {loading ? (
        <div className="flex items-center justify-center py-2">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      ) : (
        <>
          <p className="font-medium text-sm">{template.name}</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-muted-foreground">
              ${template.valueRange.low} - ${template.valueRange.high}
            </span>
            {template.subCategory && (
              <Badge variant="outline" className="text-xs">
                {template.subCategory}
              </Badge>
            )}
          </div>
          {template.features && template.features.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {template.features.slice(0, 3).map((feature) => (
                <Badge key={feature} variant="secondary" className="text-xs">
                  {feature}
                </Badge>
              ))}
            </div>
          )}
        </>
      )}
    </button>
  );
});
TemplateCard.displayName = 'TemplateCard';

export default TemplatePicker;
