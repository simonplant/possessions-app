'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  GraduationCap,
  Home,
  Heart,
  Users,
  ArrowDownCircle,
  ArrowRight,
  Search,
  Package,
  DollarSign,
  Layers,
  Star,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { logError } from '@/lib/error-logger';
import type { InventoryCohort } from '@/db/schema';

interface CohortTemplateSummary {
  cohort: InventoryCohort;
  name: string;
  description: string;
  itemCount: number;
  categoryCount: number;
  categories: string[];
  totalValueLow: number;
  totalValueHigh: number;
  isFeatured: boolean;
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

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

interface TemplateCardProps {
  template: CohortTemplateSummary;
}

const TemplateCard = React.memo(function TemplateCard({ template }: TemplateCardProps) {
  const Icon = cohortIcons[template.cohort] || Package;
  const colors = cohortColors[template.cohort] || cohortColors.firstApartment;

  return (
    <Card className={cn('transition-all hover:shadow-md', colors.bg)}>
      <CardContent className="pt-6">
        <div className="flex items-start gap-4">
          <div className={cn('p-3 rounded-xl shrink-0', colors.icon)}>
            <Icon className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-lg">{template.name}</h3>
              {template.isFeatured && (
                <Badge variant="secondary" className="bg-primary/10 text-primary">
                  <Star className="h-3 w-3 mr-1" />
                  Popular
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mb-4">{template.description}</p>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mb-4">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <div>
                  <div className="font-semibold text-sm">{template.itemCount}</div>
                  <div className="text-xs text-muted-foreground">Items</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-muted-foreground" />
                <div>
                  <div className="font-semibold text-sm">{template.categoryCount}</div>
                  <div className="text-xs text-muted-foreground">Categories</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <div>
                  <div className="font-semibold text-sm">
                    {formatCurrency(template.totalValueLow)}-{formatCurrency(template.totalValueHigh)}
                  </div>
                  <div className="text-xs text-muted-foreground">Est. Value</div>
                </div>
              </div>
            </div>

            {/* Categories preview */}
            <div className="flex flex-wrap gap-1 mb-4">
              {template.categories.slice(0, 4).map((category) => (
                <Badge key={category} variant="outline" className={cn('text-xs', colors.badge)}>
                  {category}
                </Badge>
              ))}
              {template.categories.length > 4 && (
                <Badge variant="outline" className="text-xs">
                  +{template.categories.length - 4} more
                </Badge>
              )}
            </div>

            {/* Action */}
            <Button asChild className="w-full min-h-[44px]">
              <Link href={`/inventory-templates/${template.cohort}`}>
                View Template
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

TemplateCard.displayName = 'TemplateCard';

export default function InventoryTemplatesPage() {
  const [templates, setTemplates] = React.useState<CohortTemplateSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [stats, setStats] = React.useState<{
    totalCohorts: number;
    totalItems: number;
    avgItemsPerCohort: number;
  } | null>(null);

  React.useEffect(() => {
    async function fetchTemplates() {
      try {
        setLoading(true);
        const response = await fetch('/api/inventory-templates');
        if (response.ok) {
          const { data, meta } = await response.json();
          setTemplates(data);
          setStats(meta);
        }
      } catch (error) {
        logError(error, { componentName: 'InventoryTemplatesPage', userAction: 'fetchTemplates' });
        toast.error('Failed to load templates');
      } finally {
        setLoading(false);
      }
    }

    fetchTemplates();
  }, []);

  // Filter templates by search query
  const filteredTemplates = React.useMemo(() => {
    if (!searchQuery.trim()) return templates;
    const query = searchQuery.toLowerCase();
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(query) ||
        t.description.toLowerCase().includes(query) ||
        t.categories.some((c) => c.toLowerCase().includes(query))
    );
  }, [templates, searchQuery]);

  // Sort with featured first
  const sortedTemplates = React.useMemo(() => {
    return [...filteredTemplates].sort((a, b) => {
      if (a.isFeatured && !b.isFeatured) return -1;
      if (!a.isFeatured && b.isFeatured) return 1;
      return 0;
    });
  }, [filteredTemplates]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="page-title">Inventory Templates</h1>
        <p className="text-muted-foreground mt-1">
          Curated item lists to help you get started with your inventory
        </p>
      </div>

      {/* Stats Summary */}
      {stats && (
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Layers className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{stats.totalCohorts}</div>
                  <p className="text-xs text-muted-foreground">Life Stages</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                  <Package className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{stats.totalItems}</div>
                  <p className="text-xs text-muted-foreground">Total Items</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                  <Package className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{stats.avgItemsPerCohort}</div>
                  <p className="text-xs text-muted-foreground">Avg. Per Template</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search templates by name or category..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Templates List */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : sortedTemplates.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <Search className="h-6 w-6 text-muted-foreground" />
            </div>
            <h3 className="font-medium text-lg">No templates found</h3>
            <p className="text-muted-foreground text-sm mt-1">
              Try adjusting your search query
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {sortedTemplates.map((template) => (
            <TemplateCard key={template.cohort} template={template} />
          ))}
        </div>
      )}

      {/* How It Works */}
      <Card>
        <CardHeader>
          <CardTitle>How Templates Work</CardTitle>
          <CardDescription>
            Templates help you quickly build your inventory by suggesting common items for your life stage
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold text-sm shrink-0">
                1
              </div>
              <div>
                <h4 className="font-medium text-sm">Choose Your Template</h4>
                <p className="text-xs text-muted-foreground">
                  Select the life stage that best matches your situation
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold text-sm shrink-0">
                2
              </div>
              <div>
                <h4 className="font-medium text-sm">Review the Items</h4>
                <p className="text-xs text-muted-foreground">
                  Browse suggested items with categories and value estimates
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold text-sm shrink-0">
                3
              </div>
              <div>
                <h4 className="font-medium text-sm">Add What You Own</h4>
                <p className="text-xs text-muted-foreground">
                  Select items to add to your inventory with pre-filled details
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
