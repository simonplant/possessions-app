'use client';
import { logError } from '@/lib/error-logger';

import { useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Upload,
  FileSpreadsheet,
  Loader2,
  Check,
  AlertCircle,
  ArrowRight,
  X,
  Columns,
  Eye,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * CSV Import Page
 * B6-001: CSV import - Bulk import existing inventory
 *
 * Enables users to import items from a CSV file with:
 * - File picker for CSV upload
 * - Column mapping UI to match CSV columns to item fields
 * - Preview of first 10 rows before import
 * - Import summary with success/error counts
 */

type ImportStep = 'upload' | 'mapping' | 'preview' | 'importing' | 'complete';

interface ColumnMapping {
  csvColumn: string;
  itemField: string | null;
}

interface PreviewRow {
  rowNumber: number;
  mappedValues: {
    name: string;
    description: string;
    category: string;
    location: string;
    value: string;
  };
  hasErrors: boolean;
  errors: string[];
}

interface ImportResult {
  rowNumber: number;
  success: boolean;
  itemId?: string;
  itemName?: string;
  error?: string;
}

interface ImportSummary {
  totalRows: number;
  successCount: number;
  errorCount: number;
  results: ImportResult[];
  importedAt: string;
}

const IMPORTABLE_FIELDS = [
  { value: 'name', label: 'Name' },
  { value: 'description', label: 'Description' },
  { value: 'category', label: 'Category' },
  { value: 'subCategory', label: 'Sub-Category' },
  { value: 'quantity', label: 'Quantity' },
  { value: 'value', label: 'Value' },
  { value: 'purchaseDate', label: 'Purchase Date' },
  { value: 'purchasePrice', label: 'Purchase Price' },
  { value: 'notes', label: 'Notes' },
  { value: 'buildingName', label: 'Building' },
  { value: 'locationName', label: 'Room/Location' },
  { value: 'containerName', label: 'Container' },
];

export default function ImportPage() {
  // Step state
  const [step, setStep] = useState<ImportStep>('upload');

  // File state
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parsing state
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [totalRows, setTotalRows] = useState(0);

  // Preview state
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);

  // Import state
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Handle file selection
  const handleFileSelect = useCallback(async (selectedFile: File) => {
    setFile(selectedFile);
    setFileName(selectedFile.name);
    setError(null);
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const response = await fetch('/api/import/csv', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to parse CSV');
      }

      setMappings(result.data.suggestedMappings);
      setPreviewRows(result.data.preview);
      setTotalRows(result.data.totalRows);
      setStep('mapping');
    } catch (err) {
      logError(err, { route: '/settings/import', userAction: 'parseCSV' });
      setError(err instanceof Error ? err.message : 'Failed to parse CSV file');
      setFile(null);
      setFileName('');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Handle file input change
  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0];
      if (selectedFile) {
        handleFileSelect(selectedFile);
      }
    },
    [handleFileSelect]
  );

  // Handle drag and drop
  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile && droppedFile.name.toLowerCase().endsWith('.csv')) {
        handleFileSelect(droppedFile);
      } else {
        setError('Please drop a CSV file');
      }
    },
    [handleFileSelect]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  // Update column mapping
  const updateMapping = useCallback((csvColumn: string, itemField: string | null) => {
    setMappings((prev) =>
      prev.map((m) => (m.csvColumn === csvColumn ? { ...m, itemField } : m))
    );
  }, []);

  // Check if name is mapped
  const isNameMapped = mappings.some((m) => m.itemField === 'name');

  // Proceed to preview
  const handleProceedToPreview = useCallback(async () => {
    if (!file) return;

    setIsLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/import/csv', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to generate preview');
      }

      // Re-generate preview with updated mappings
      // For now, use existing preview but this could be enhanced
      // to call a preview endpoint with mappings
      setStep('preview');
    } catch (err) {
      logError(err, { route: '/settings/import', userAction: 'generatePreview' });
      setError(err instanceof Error ? err.message : 'Failed to generate preview');
    } finally {
      setIsLoading(false);
    }
  }, [file]);

  // Execute import
  const handleImport = useCallback(async () => {
    if (!file) return;

    setStep('importing');
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mappings', JSON.stringify({ mappings }));

      const response = await fetch('/api/import/csv/execute', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Import failed');
      }

      setImportSummary(result.data);
      setStep('complete');
    } catch (err) {
      logError(err, { route: '/settings/import', userAction: 'executeImport' });
      setError(err instanceof Error ? err.message : 'Import failed');
      setStep('preview');
    }
  }, [file, mappings]);

  // Reset to start
  const handleReset = useCallback(() => {
    setStep('upload');
    setFile(null);
    setFileName('');
    setMappings([]);
    setPreviewRows([]);
    setTotalRows(0);
    setImportSummary(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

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
          <h1 className="text-3xl font-bold tracking-tight">Import Items</h1>
          <p className="text-muted-foreground">Bulk import items from a CSV file</p>
        </div>
      </div>

      {/* Progress Indicator */}
      <div className="flex items-center gap-2 text-sm">
        <div
          className={`flex items-center gap-1 ${step === 'upload' ? 'text-primary font-medium' : 'text-muted-foreground'}`}
        >
          <Upload className="h-4 w-4" />
          Upload
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
        <div
          className={`flex items-center gap-1 ${step === 'mapping' ? 'text-primary font-medium' : 'text-muted-foreground'}`}
        >
          <Columns className="h-4 w-4" />
          Map Columns
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
        <div
          className={`flex items-center gap-1 ${step === 'preview' ? 'text-primary font-medium' : 'text-muted-foreground'}`}
        >
          <Eye className="h-4 w-4" />
          Preview
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
        <div
          className={`flex items-center gap-1 ${step === 'complete' || step === 'importing' ? 'text-primary font-medium' : 'text-muted-foreground'}`}
        >
          <Check className="h-4 w-4" />
          Done
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="border-destructive bg-destructive/10">
          <CardContent className="py-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <p className="text-sm text-destructive" role="alert" aria-live="polite">
                {error}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 1: Upload */}
      {step === 'upload' && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              <div>
                <CardTitle>Upload CSV File</CardTitle>
                <CardDescription>
                  Select a CSV file containing your inventory data
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                isLoading ? 'opacity-50' : 'hover:border-primary/50 cursor-pointer'
              }`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => !isLoading && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              aria-label="Click or drag to upload CSV file"
            >
              {isLoading ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
                  <p className="text-muted-foreground">Parsing CSV...</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload className="h-10 w-10 text-muted-foreground" />
                  <p className="font-medium">Click to upload or drag and drop</p>
                  <p className="text-sm text-muted-foreground">CSV files only, max 5MB</p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload CSV file"
              />
            </div>

            <div className="mt-6 p-4 bg-muted/50 rounded-lg">
              <h3 className="font-medium mb-2">Tips for successful import:</h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>- Include a header row with column names</li>
                <li>- At minimum, include a &quot;Name&quot; column for each item</li>
                <li>- Location and building columns help organize items</li>
                <li>- Dates should be in YYYY-MM-DD or MM/DD/YYYY format</li>
                <li>- Values can include currency symbols ($, etc.)</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Column Mapping */}
      {step === 'mapping' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Columns className="h-5 w-5 text-primary" />
                <div>
                  <CardTitle>Map Columns</CardTitle>
                  <CardDescription>
                    Match your CSV columns to item fields. Found {totalRows} rows in{' '}
                    {fileName}.
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="min-h-[44px]"
              >
                <X className="h-4 w-4 mr-1" />
                Cancel
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isNameMapped && (
              <div
                className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900"
                role="alert"
              >
                <p className="text-sm text-amber-800 dark:text-amber-200">
                  You must map a column to &quot;Name&quot; to proceed. This is the only
                  required field.
                </p>
              </div>
            )}

            <div className="space-y-3">
              {mappings.map((mapping) => (
                <div
                  key={mapping.csvColumn}
                  className="flex items-center gap-4 p-3 bg-muted/30 rounded-lg"
                >
                  <div className="flex-1 min-w-0">
                    <Label className="text-xs text-muted-foreground">CSV Column</Label>
                    <p className="font-medium truncate">{mapping.csvColumn}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <Label className="text-xs text-muted-foreground">Maps to</Label>
                    <Select
                      value={mapping.itemField || 'skip'}
                      onValueChange={(value) =>
                        updateMapping(mapping.csvColumn, value === 'skip' ? null : value)
                      }
                    >
                      <SelectTrigger className="min-h-[44px]" aria-label={`Map ${mapping.csvColumn}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="skip">
                          <span className="text-muted-foreground">Skip this column</span>
                        </SelectItem>
                        {IMPORTABLE_FIELDS.map((field) => (
                          <SelectItem
                            key={field.value}
                            value={field.value}
                            disabled={
                              mappings.some(
                                (m) =>
                                  m.itemField === field.value &&
                                  m.csvColumn !== mapping.csvColumn
                              )
                            }
                          >
                            {field.label}
                            {field.value === 'name' && (
                              <span className="ml-1 text-xs text-muted-foreground">
                                (required)
                              </span>
                            )}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button
                onClick={handleProceedToPreview}
                disabled={!isNameMapped || isLoading}
                className="min-h-[44px]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    Preview Import
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Preview */}
      {step === 'preview' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Eye className="h-5 w-5 text-primary" />
                <div>
                  <CardTitle>Preview Import</CardTitle>
                  <CardDescription>
                    Review the first 10 rows before importing {totalRows} items
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="min-h-[44px]"
              >
                <X className="h-4 w-4 mr-1" />
                Cancel
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Row</th>
                    <th className="text-left p-2 font-medium">Name</th>
                    <th className="text-left p-2 font-medium">Category</th>
                    <th className="text-left p-2 font-medium">Location</th>
                    <th className="text-left p-2 font-medium">Value</th>
                    <th className="text-left p-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row) => (
                    <tr key={row.rowNumber} className="border-b">
                      <td className="p-2 text-muted-foreground">{row.rowNumber}</td>
                      <td className="p-2">{row.mappedValues.name}</td>
                      <td className="p-2">{row.mappedValues.category}</td>
                      <td className="p-2">{row.mappedValues.location}</td>
                      <td className="p-2">{row.mappedValues.value}</td>
                      <td className="p-2">
                        {row.hasErrors ? (
                          <span className="flex items-center gap-1 text-destructive">
                            <XCircle className="h-4 w-4" />
                            {row.errors[0]}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-green-600 dark:text-green-400">
                            <CheckCircle2 className="h-4 w-4" />
                            Ready
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {previewRows.length < totalRows && (
              <p className="text-sm text-muted-foreground text-center">
                Showing {previewRows.length} of {totalRows} rows
              </p>
            )}

            <div className="p-4 bg-muted/50 rounded-lg">
              <h3 className="font-medium mb-2">What happens during import:</h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>- Items will be created with status &quot;Active&quot;</li>
                <li>- Unmapped locations will use &quot;Unknown&quot; building/location</li>
                <li>- Rows without a name will be skipped</li>
                <li>- You can edit items after import</li>
              </ul>
            </div>

            <div className="flex justify-between gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => setStep('mapping')}
                className="min-h-[44px]"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Mapping
              </Button>
              <Button onClick={handleImport} className="min-h-[44px]">
                Import {totalRows} Items
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Importing */}
      {step === 'importing' && (
        <Card>
          <CardContent className="py-12">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
              <div className="text-center">
                <p className="font-medium">Importing items...</p>
                <p className="text-sm text-muted-foreground">
                  This may take a moment for large files
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 5: Complete */}
      {step === 'complete' && importSummary && (
        <>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-full ${
                    importSummary.errorCount === 0
                      ? 'bg-green-100 dark:bg-green-900/30'
                      : 'bg-amber-100 dark:bg-amber-900/30'
                  }`}
                >
                  {importSummary.errorCount === 0 ? (
                    <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
                  ) : (
                    <AlertCircle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                  )}
                </div>
                <div>
                  <CardTitle>Import Complete</CardTitle>
                  <CardDescription>
                    {importSummary.successCount} items imported successfully
                    {importSummary.errorCount > 0 &&
                      `, ${importSummary.errorCount} errors`}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Summary stats */}
              <div className="grid grid-cols-3 gap-4">
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <p className="text-2xl font-bold">{importSummary.totalRows}</p>
                  <p className="text-sm text-muted-foreground">Total Rows</p>
                </div>
                <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
                  <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                    {importSummary.successCount}
                  </p>
                  <p className="text-sm text-muted-foreground">Imported</p>
                </div>
                <div className="text-center p-4 bg-red-50 dark:bg-red-900/20 rounded-lg">
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">
                    {importSummary.errorCount}
                  </p>
                  <p className="text-sm text-muted-foreground">Errors</p>
                </div>
              </div>

              {/* Error details */}
              {importSummary.errorCount > 0 && (
                <div className="space-y-2">
                  <h3 className="font-medium">Errors:</h3>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {importSummary.results
                      .filter((r) => !r.success)
                      .map((result) => (
                        <div
                          key={result.rowNumber}
                          className="flex items-center gap-2 p-2 bg-red-50 dark:bg-red-900/20 rounded text-sm"
                        >
                          <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                          <span>
                            Row {result.rowNumber}: {result.error}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-between gap-3">
            <Button variant="outline" onClick={handleReset} className="min-h-[44px]">
              Import Another File
            </Button>
            <Button asChild className="min-h-[44px]">
              <Link href="/items">View All Items</Link>
            </Button>
          </div>
        </>
      )}

      {/* Help Text */}
      {step === 'upload' && (
        <Card className="border-dashed">
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-sm">Import from spreadsheets</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Export your data from Excel, Google Sheets, or any other tool as a CSV
                  file. We&apos;ll help you map the columns to the right fields.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
