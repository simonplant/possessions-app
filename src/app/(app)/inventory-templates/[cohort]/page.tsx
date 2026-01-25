'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  GraduationCap,
  Home,
  Heart,
  Users,
  ArrowDownCircle,
  ArrowLeft,
  Package,
  DollarSign,
  Layers,
  Star,
  Check,
  Plus,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { logError } from '@/lib/error-logger';
import type { InventoryCohort, TemplateItem } from '@/db/schema';

interface CohortTemplateWithItems {
  cohort: InventoryCohort;
  name: string;
  description: string;
  itemCount: number;
  categoryCount: number;
  categories: string[];
  totalValueLow: number;
  totalValueHigh: number;
  isFeatured: boolean;
  items: TemplateItem[];
  itemsByCategory: Record<string, TemplateItem[]>;
}

const cohortIcons: Record<InventoryCohort, React.ComponentType<{ className?: string }>> = {
  collegeStudent: GraduationCap,
  firstApartment: Home,
  movingInTogether: Heart,
  familyHome: Users,
  downsizing: ArrowDownCircle,
};

const cohortColors: Record<InventoryCohort, { bg: string; icon: string; badge: string }> = {
  collegeStudent: {
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    icon: 'bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400',
    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
  },
  firstApartment: {
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    icon: 'bg-amber-100 dark:bg-amber-900 text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
  },
  movingInTogether: {
    bg: 'bg-rose-50 dark:bg-rose-950/30',
    icon: 'bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-400',
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-300',
  },
  familyHome: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/30',
    icon: 'bg-emerald-100 dark:bg-emerald-900 text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300',
  },
  downsizing: {
    bg: 'bg-violet-50 dark:bg-violet-950/30',
    icon: 'bg-violet-100 dark:bg-violet-900 text-violet-600 dark:text-violet-400',
    badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900 dark:text-violet-300',
  },
};

const priorityConfig = {
  essential: {
    label: 'Essential',
    color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300',
    icon: Star,
  },
  recommended: {
    label: 'Recommended',
    color: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
    icon: Check,
  },
  optional: {
    label: 'Optional',
    color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    icon: Plus,
  },
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

interface TemplateItemCardProps {
  item: TemplateItem;
  isSelected: boolean;
  onToggle: (itemName: string) => void;
}

const TemplateItemCard = React.memo(function TemplateItemCard({
  item,
  isSelected,
  onToggle,
}: TemplateItemCardProps) {
  const priority = item.priority || 'optional';
  const config = priorityConfig[priority];

  return (
    <div
      className={cn(
        'border rounded-lg p-3 cursor-pointer transition-all',
        isSelected
          ? 'border-primary bg-primary/5 ring-1 ring-primary'
          : 'border-border hover:border-primary/50'
      )}
      onClick={() => onToggle(item.name)}
      role="checkbox"
      aria-checked={isSelected}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle(item.name);
        }
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'h-5 w-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5',
            isSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-muted-foreground/30'
          )}
        >
          {isSelected ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <Circle className="h-3 w-3 text-muted-foreground/30" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{item.name}</span>
            <Badge variant="outline" className={cn('text-xs', config.color)}>
              {config.label}
            </Badge>
          </div>
          {item.description && (
            <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
          )}
          <div className="flex items-center gap-2 mt-2">
            <DollarSign className="h-3 w-3 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">
              {formatCurrency(item.suggestedValueLow)} - {formatCurrency(item.suggestedValueHigh)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});

TemplateItemCard.displayName = 'TemplateItemCard';

export default function CohortTemplatePage() {
  const params = useParams();
  const router = useRouter();
  const cohort = params.cohort as InventoryCohort;

  const [template, setTemplate] = React.useState<CohortTemplateWithItems | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [selectedItems, setSelectedItems] = React.useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = React.useState('all');

  React.useEffect(() => {
    async function fetchTemplate() {
      try {
        setLoading(true);
        const response = await fetch(`/api/inventory-templates/${cohort}`);
        if (response.ok) {
          const { data } = await response.json();
          setTemplate(data);
          // Track usage
          fetch(`/api/inventory-templates/${cohort}`, { method: 'POST' }).catch(() => {});
        } else {
          toast.error('Template not found');
          router.push('/inventory-templates');
        }
      } catch (error) {
        logError(error, { componentName: 'CohortTemplatePage', userAction: 'fetchTemplate' });
        toast.error('Failed to load template');
        router.push('/inventory-templates');
      } finally {
        setLoading(false);
      }
    }

    if (cohort) {
      fetchTemplate();
    }
  }, [cohort, router]);

  const toggleItem = React.useCallback((itemName: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(itemName)) {
        next.delete(itemName);
      } else {
        next.add(itemName);
      }
      return next;
    });
  }, []);

  const selectAll = React.useCallback(() => {
    if (!template) return;
    setSelectedItems(new Set(template.items.map((i) => i.name)));
  }, [template]);

  const selectEssentials = React.useCallback(() => {
    if (!template) return;
    setSelectedItems(
      new Set(template.items.filter((i) => i.priority === 'essential').map((i) => i.name))
    );
  }, [template]);

  const clearSelection = React.useCallback(() => {
    setSelectedItems(new Set());
  }, []);

  const handleAddToInventory = React.useCallback(() => {
    if (selectedItems.size === 0) {
      toast.error('Please select at least one item');
      return;
    }
    // Store selected items in sessionStorage for the new item flow
    const selectedItemsData = template?.items.filter((i) => selectedItems.has(i.name)) || [];
    sessionStorage.setItem('templateItems', JSON.stringify(selectedItemsData));
    sessionStorage.setItem('templateCohort', cohort);
    toast.success(`${selectedItems.size} items ready to add`);
    router.push('/items/new?fromTemplate=true');
  }, [selectedItems, template, cohort, router]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!template) {
    return null;
  }

  const Icon = cohortIcons[template.cohort] || Package;
  const colors = cohortColors[template.cohort] || cohortColors.firstApartment;

  // Get items by priority for the tabs
  const essentialItems = template.items.filter((i) => i.priority === 'essential');
  const recommendedItems = template.items.filter((i) => i.priority === 'recommended');
  const optionalItems = template.items.filter((i) => i.priority === 'optional' || !i.priority);

  // Get current tab items
  const getTabItems = () => {
    switch (activeTab) {
      case 'essential':
        return essentialItems;
      case 'recommended':
        return recommendedItems;
      case 'optional':
        return optionalItems;
      case 'all':
      default:
        return template.items;
    }
  };

  const currentItems = getTabItems();

  // Calculate selected value
  const selectedValue = template.items
    .filter((i) => selectedItems.has(i.name))
    .reduce(
      (acc, i) => ({
        low: acc.low + i.suggestedValueLow,
        high: acc.high + i.suggestedValueHigh,
      }),
      { low: 0, high: 0 }
    );

  return (
    <div className="space-y-6">
      {/* Back link */}
      <Button variant="ghost" asChild className="mb-2">
        <Link href="/inventory-templates">
          <ArrowLeft className="h-4 w-4 mr-2" />
          All Templates
        </Link>
      </Button>

      {/* Header */}
      <Card className={cn(colors.bg)}>
        <CardContent className="pt-6">
          <div className="flex items-start gap-4">
            <div className={cn('p-4 rounded-xl shrink-0', colors.icon)}>
              <Icon className="h-8 w-8" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-2xl font-bold tracking-tight">{template.name}</h1>
                {template.isFeatured && (
                  <Badge variant="secondary" className="bg-primary/10 text-primary">
                    <Star className="h-3 w-3 mr-1" />
                    Popular
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground mb-4">{template.description}</p>

              {/* Stats */}
              <div className="flex flex-wrap gap-6">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    <strong>{template.itemCount}</strong> items
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    <strong>{template.categoryCount}</strong> categories
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    <strong>
                      {formatCurrency(template.totalValueLow)} - {formatCurrency(template.totalValueHigh)}
                    </strong>{' '}
                    estimated
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Selection Summary */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-2xl font-bold">{selectedItems.size}</span>
                <span className="text-muted-foreground text-sm ml-1">selected</span>
              </div>
              {selectedItems.size > 0 && (
                <div className="text-sm text-muted-foreground">
                  Est. value: {formatCurrency(selectedValue.low)} - {formatCurrency(selectedValue.high)}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={selectEssentials}>
                Select Essentials
              </Button>
              <Button variant="outline" size="sm" onClick={selectAll}>
                Select All
              </Button>
              {selectedItems.size > 0 && (
                <Button variant="outline" size="sm" onClick={clearSelection}>
                  Clear
                </Button>
              )}
              <Button
                onClick={handleAddToInventory}
                disabled={selectedItems.size === 0}
                className="min-h-[44px]"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add to Inventory
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Items List */}
      <Card>
        <CardHeader>
          <CardTitle>Template Items</CardTitle>
          <CardDescription>
            Select items you own to add them to your inventory
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="all">
                All
                <Badge variant="secondary" className="ml-2">
                  {template.items.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="essential">
                Essential
                <Badge variant="secondary" className="ml-2">
                  {essentialItems.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="recommended">
                Recommended
                <Badge variant="secondary" className="ml-2">
                  {recommendedItems.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="optional">
                Optional
                <Badge variant="secondary" className="ml-2">
                  {optionalItems.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent value={activeTab} className="mt-0">
              {activeTab === 'all' ? (
                // Group by category for "All" tab
                <div className="space-y-6">
                  {Object.entries(template.itemsByCategory).map(([category, items]) => (
                    <div key={category}>
                      <h3 className="font-medium text-sm text-muted-foreground mb-3 flex items-center gap-2">
                        <Layers className="h-4 w-4" />
                        {category}
                        <Badge variant="outline" className="text-xs">
                          {items.length}
                        </Badge>
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((item) => (
                          <TemplateItemCard
                            key={item.name}
                            item={item}
                            isSelected={selectedItems.has(item.name)}
                            onToggle={toggleItem}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                // Simple grid for priority tabs
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {currentItems.map((item) => (
                    <TemplateItemCard
                      key={item.name}
                      item={item}
                      isSelected={selectedItems.has(item.name)}
                      onToggle={toggleItem}
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
