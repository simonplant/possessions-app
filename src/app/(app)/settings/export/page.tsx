'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  FileDown,
  FileText,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Download,
  Calendar,
  Building2,
  Tag,
  Info,
  Check,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * Export Options Page
 * K2-002: Export options screen - Choose format and scope
 *
 * Enables users to customize their export experience by choosing:
 * - Format: CSV, PDF, or JSON
 * - Scope: All items, by location, or by category
 * - Date range: Filter by creation date
 */

type ExportFormat = 'csv' | 'pdf' | 'json';
type ExportScope = 'all' | 'building' | 'category';

interface Building {
  id: string;
  name: string;
  type: string;
}

interface CategoryStats {
  category: string;
  count: number;
  isPredefined: boolean;
}

interface ExportEstimate {
  itemCount: number;
  estimatedSize: string;
}

export default function ExportOptionsPage() {
  // Form state
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [scope, setScope] = useState<ExportScope>('all');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  // Data state
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [categories, setCategories] = useState<CategoryStats[]>([]);
  const [estimate, setEstimate] = useState<ExportEstimate | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isLoadingEstimate, setIsLoadingEstimate] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch buildings and categories on mount
  useEffect(() => {
    async function fetchData() {
      try {
        const [buildingsRes, categoriesRes] = await Promise.all([
          fetch('/api/buildings'),
          fetch('/api/categories'),
        ]);

        if (buildingsRes.ok) {
          const buildingsData = await buildingsRes.json();
          setBuildings(buildingsData.data || []);
        }

        if (categoriesRes.ok) {
          const categoriesData = await categoriesRes.json();
          // Combine predefined and custom categories, filter to those with items
          const stats: CategoryStats[] = categoriesData.stats || [];
          setCategories(stats.filter((s: CategoryStats) => s.count > 0));
        }
      } catch (err) {
        logError(err, { route: '/settings/export', userAction: 'fetchData' });
      } finally {
        setIsLoadingData(false);
      }
    }

    fetchData();
  }, []);

  // Fetch estimate when filters change
  const fetchEstimate = useCallback(async () => {
    setIsLoadingEstimate(true);
    try {
      const params = new URLSearchParams();
      params.set('scope', scope);
      if (scope === 'building' && selectedBuildingId) {
        params.set('buildingId', selectedBuildingId);
      }
      if (scope === 'category' && selectedCategory) {
        params.set('category', selectedCategory);
      }
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const response = await fetch(`/api/export/estimate?${params.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setEstimate(data);
      }
    } catch (err) {
      logError(err, { route: '/settings/export', userAction: 'fetchEstimate' });
    } finally {
      setIsLoadingEstimate(false);
    }
  }, [scope, selectedBuildingId, selectedCategory, dateFrom, dateTo]);

  useEffect(() => {
    fetchEstimate();
  }, [fetchEstimate]);

  // Handle export
  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    setExportSuccess(false);

    try {
      const params = new URLSearchParams();
      params.set('format', format);
      params.set('scope', scope);
      if (scope === 'building' && selectedBuildingId) {
        params.set('buildingId', selectedBuildingId);
      }
      if (scope === 'category' && selectedCategory) {
        params.set('category', selectedCategory);
      }
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const response = await fetch(`/api/export?${params.toString()}`);

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Export failed');
      }

      // Get filename from Content-Disposition header or use default
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `inventory-export-${new Date().toISOString().split('T')[0]}.${format}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match) filename = match[1];
      }

      // Download the file
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (err) {
      logError(err, { route: '/settings/export', userAction: 'exportData' });
      setError(err instanceof Error ? err.message : 'Export failed. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  // Reset secondary selection when scope changes
  const handleScopeChange = (newScope: ExportScope) => {
    setScope(newScope);
    setSelectedBuildingId('');
    setSelectedCategory('');
  };

  // Format icons
  const formatIcons: Record<ExportFormat, React.ReactNode> = {
    csv: <FileSpreadsheet className="h-5 w-5" />,
    pdf: <FileText className="h-5 w-5" />,
    json: <FileJson className="h-5 w-5" />,
  };

  // Format descriptions
  const formatDescriptions: Record<ExportFormat, string> = {
    csv: 'Spreadsheet format, opens in Excel, Google Sheets, Numbers',
    pdf: 'Printable report with photos, organized by location',
    json: 'Full data backup for developers or data migration',
  };

  const canExport =
    scope === 'all' ||
    (scope === 'building' && selectedBuildingId) ||
    (scope === 'category' && selectedCategory);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="min-h-[44px] min-w-[44px] -ml-2"
          aria-label="Back to settings"
        >
          <Link href="/settings">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Export Data</h1>
          <p className="text-muted-foreground">Download your inventory in various formats</p>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="border-destructive bg-destructive/10">
          <CardContent className="py-4">
            <p className="text-sm text-destructive" role="alert" aria-live="polite">
              {error}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Format Selection */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <FileDown className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Export Format</CardTitle>
              <CardDescription>Choose how you want your data formatted</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div
            className="grid gap-3 sm:grid-cols-3"
            role="radiogroup"
            aria-label="Export format selection"
          >
            {(['csv', 'pdf', 'json'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`flex flex-col items-start gap-2 p-4 rounded-lg border transition-all min-h-[44px] text-left ${
                  format === f
                    ? 'border-primary ring-2 ring-primary bg-primary/5'
                    : 'border-border hover:border-primary/50'
                }`}
                role="radio"
                aria-checked={format === f}
                aria-label={`${f.toUpperCase()} format`}
              >
                <div className="flex items-center gap-2">
                  {formatIcons[f]}
                  <span className="font-medium uppercase">{f}</span>
                  {format === f && <Check className="h-4 w-4 text-primary ml-auto" />}
                </div>
                <span className="text-xs text-muted-foreground">{formatDescriptions[f]}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Scope Selection */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Tag className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Export Scope</CardTitle>
              <CardDescription>Choose which items to include in the export</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoadingData ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              <span className="ml-2 text-muted-foreground">Loading options...</span>
            </div>
          ) : (
            <>
              {/* Scope type selector */}
              <div className="space-y-2">
                <Label htmlFor="scope-select">Scope</Label>
                <Select value={scope} onValueChange={(v) => handleScopeChange(v as ExportScope)}>
                  <SelectTrigger
                    id="scope-select"
                    className="min-h-[44px]"
                    aria-label="Select export scope"
                  >
                    <SelectValue placeholder="Select scope" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All items</SelectItem>
                    <SelectItem value="building">By location/building</SelectItem>
                    <SelectItem value="category">By category</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Building selector */}
              {scope === 'building' && (
                <div className="space-y-2">
                  <Label htmlFor="building-select" className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Select Building
                  </Label>
                  <Select value={selectedBuildingId} onValueChange={setSelectedBuildingId}>
                    <SelectTrigger
                      id="building-select"
                      className="min-h-[44px]"
                      aria-label="Select building"
                    >
                      <SelectValue placeholder="Choose a building..." />
                    </SelectTrigger>
                    <SelectContent>
                      {buildings.length === 0 ? (
                        <div className="py-2 px-3 text-sm text-muted-foreground">
                          No buildings found
                        </div>
                      ) : (
                        buildings.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name} ({b.type})
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Category selector */}
              {scope === 'category' && (
                <div className="space-y-2">
                  <Label htmlFor="category-select" className="flex items-center gap-2">
                    <Tag className="h-4 w-4" />
                    Select Category
                  </Label>
                  <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                    <SelectTrigger
                      id="category-select"
                      className="min-h-[44px]"
                      aria-label="Select category"
                    >
                      <SelectValue placeholder="Choose a category..." />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.length === 0 ? (
                        <div className="py-2 px-3 text-sm text-muted-foreground">
                          No categories found
                        </div>
                      ) : (
                        categories.map((c) => (
                          <SelectItem key={c.category} value={c.category}>
                            {c.category} ({c.count} items)
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Date Range Filter */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Date Range (Optional)</CardTitle>
              <CardDescription>Filter items by when they were added</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="date-from">From</Label>
              <Input
                id="date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="min-h-[44px]"
                aria-label="Start date for export filter"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-to">To</Label>
              <Input
                id="date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="min-h-[44px]"
                aria-label="End date for export filter"
              />
            </div>
          </div>
          {(dateFrom || dateTo) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="mt-2 min-h-[44px]"
              aria-label="Clear date filter"
            >
              Clear date filter
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Export Preview / Estimate */}
      <Card className="bg-muted/50">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Info className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Export Preview</CardTitle>
              <CardDescription>Estimated size of your export</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingEstimate ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-muted-foreground">Calculating...</span>
            </div>
          ) : estimate ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
              <div>
                <span className="text-2xl font-bold">{estimate.itemCount.toLocaleString()}</span>
                <span className="text-muted-foreground ml-1">items</span>
              </div>
              <div className="text-muted-foreground">~{estimate.estimatedSize}</div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Unable to estimate export size</p>
          )}

          {format === 'pdf' && estimate && estimate.itemCount > 1000 && (
            <div
              className="mt-4 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900"
              role="alert"
            >
              <p className="text-sm text-amber-800 dark:text-amber-200">
                PDF exports are limited to 1,000 items. Consider using CSV for larger exports.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Export Button */}
      <div className="flex justify-end gap-3">
        <Button variant="outline" asChild className="min-h-[44px]">
          <Link href="/settings">Cancel</Link>
        </Button>
        <Button
          onClick={handleExport}
          disabled={!canExport || isExporting || (estimate?.itemCount ?? 0) === 0}
          className="min-h-[44px]"
          aria-label={`Export ${estimate?.itemCount ?? 0} items as ${format.toUpperCase()}`}
        >
          {isExporting ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Exporting...
            </>
          ) : exportSuccess ? (
            <>
              <Check className="h-4 w-4 mr-2" />
              Downloaded!
            </>
          ) : (
            <>
              <Download className="h-4 w-4 mr-2" />
              Export {format.toUpperCase()}
            </>
          )}
        </Button>
      </div>

      {/* Help Text */}
      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <FileDown className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">Your data belongs to you</p>
              <p className="text-sm text-muted-foreground mt-1">
                Export your complete inventory at any time. We believe in data portability and will
                never hold your data hostage.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
