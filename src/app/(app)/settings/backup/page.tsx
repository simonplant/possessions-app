'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Download,
  Upload,
  HardDrive,
  FileJson,
  Loader2,
  Check,
  AlertCircle,
  Info,
  Settings2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * Backup & Restore Page
 * K3-001: Local backup - Full data backup to device
 *
 * Features:
 * - Download full backup as JSON
 * - Show backup size estimate
 * - Upload and validate backup file
 * - Restore with merge options
 * - Progress indicator for large operations
 */

interface BackupEstimate {
  itemCount: number;
  locationCount: number;
  containerCount: number;
  areaCount: number;
  historyCount: number;
  estimatedSizeBytes: number;
  estimatedSizeFormatted: string;
}

interface BackupMetadata {
  schemaVersion: string;
  exportDate: string;
  exportedBy: string;
  appVersion: string;
  itemCount: number;
  locationCount: number;
  containerCount: number;
  photoStrategy: string;
  totalPhotos: number;
}

interface BackupSummary {
  locations: number;
  areas: number;
  containers: number;
  items: number;
  itemHistory: number;
  valuations: number;
  insurancePolicies: number;
  documents: number;
  movingProjects: number;
}

interface ValidationResult {
  valid: boolean;
  errors?: string[];
  metadata?: BackupMetadata;
  summary?: BackupSummary;
}

interface RestoreResult {
  success: boolean;
  locationsRestored: number;
  areasRestored: number;
  containersRestored: number;
  itemsRestored: number;
  itemsSkipped: number;
  errors: string[];
}

type MergeStrategy = 'replace' | 'merge' | 'skip_existing';

export default function BackupPage() {
  // Backup state
  const [estimate, setEstimate] = useState<BackupEstimate | null>(null);
  const [isLoadingEstimate, setIsLoadingEstimate] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Restore state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [backupData, setBackupData] = useState<unknown | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Restore options
  const [mergeStrategy, setMergeStrategy] = useState<MergeStrategy>('skip_existing');
  const [restoreHistory, _setRestoreHistory] = useState(true);
  const [restoreValuations, _setRestoreValuations] = useState(true);
  const [restoreInsurance, _setRestoreInsurance] = useState(true);
  // Note: Setters prefixed with _ are available for future UI controls

  // Dialogs
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [showResultDialog, setShowResultDialog] = useState(false);

  // Error state
  const [error, setError] = useState<string | null>(null);

  // Fetch backup estimate on mount
  useEffect(() => {
    async function fetchEstimate() {
      try {
        const response = await fetch('/api/backup/estimate');
        if (response.ok) {
          const data = await response.json();
          setEstimate(data.data);
        }
      } catch (err) {
        logError(err, { route: '/settings/backup', userAction: 'fetchEstimate' });
      } finally {
        setIsLoadingEstimate(false);
      }
    }
    fetchEstimate();
  }, []);

  // Handle backup download
  const handleDownload = useCallback(async () => {
    setIsDownloading(true);
    setError(null);
    setDownloadSuccess(false);

    try {
      const response = await fetch('/api/backup');

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Download failed');
      }

      // Get filename from header
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `possessions-backup-${new Date().toISOString().split('T')[0]}.json`;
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

      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 3000);
    } catch (err) {
      logError(err, { route: '/settings/backup', userAction: 'downloadBackup' });
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setIsDownloading(false);
    }
  }, []);

  // Handle file selection
  const handleFileSelect = useCallback(async (file: File) => {
    setSelectedFile(file);
    setValidation(null);
    setRestoreResult(null);
    setError(null);
    setIsValidating(true);

    try {
      // Read and parse the file
      const text = await file.text();
      const data = JSON.parse(text);
      setBackupData(data);

      // Validate with server
      const response = await fetch('/api/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backup: data }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Validation failed');
      }

      setValidation(result.data);
    } catch (err) {
      logError(err, { route: '/settings/backup', userAction: 'validateBackup' });
      if (err instanceof SyntaxError) {
        setError('Invalid JSON file. Please select a valid backup file.');
      } else {
        setError(err instanceof Error ? err.message : 'Validation failed');
      }
      setSelectedFile(null);
      setBackupData(null);
    } finally {
      setIsValidating(false);
    }
  }, []);

  // Handle file input change
  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  // Handle restore
  const handleRestore = useCallback(async () => {
    if (!backupData) return;

    setIsRestoring(true);
    setError(null);
    setShowRestoreDialog(false);

    try {
      const response = await fetch('/api/restore', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backup: backupData,
          options: {
            mergeStrategy,
            restoreHistory,
            restoreValuations,
            restoreInsurance,
            restoreDocuments: true,
            restoreMovingProjects: true,
          },
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Restore failed');
      }

      setRestoreResult(result.data);
      setShowResultDialog(true);
    } catch (err) {
      logError(err, { route: '/settings/backup', userAction: 'restoreBackup' });
      setError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setIsRestoring(false);
    }
  }, [backupData, mergeStrategy, restoreHistory, restoreValuations, restoreInsurance]);

  // Reset restore state
  const handleReset = useCallback(() => {
    setSelectedFile(null);
    setBackupData(null);
    setValidation(null);
    setRestoreResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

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
          <h1 className="page-title">Backup & Restore</h1>
          <p className="text-muted-foreground">Download or restore your complete inventory</p>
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

      {/* Download Backup Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Download className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Download Backup</CardTitle>
              <CardDescription>
                Export all your data as a JSON file for safekeeping
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Backup Estimate */}
          {isLoadingEstimate ? (
            <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-muted-foreground">Calculating backup size...</span>
            </div>
          ) : estimate ? (
            <div className="p-4 bg-muted/50 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Backup includes:</span>
                <Badge variant="outline">{estimate.estimatedSizeFormatted}</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-2 bg-background rounded">
                  <div className="text-xl font-bold">{estimate.itemCount}</div>
                  <div className="text-xs text-muted-foreground">Items</div>
                </div>
                <div className="p-2 bg-background rounded">
                  <div className="text-xl font-bold">{estimate.locationCount}</div>
                  <div className="text-xs text-muted-foreground">Locations</div>
                </div>
                <div className="p-2 bg-background rounded">
                  <div className="text-xl font-bold">{estimate.containerCount}</div>
                  <div className="text-xs text-muted-foreground">Containers</div>
                </div>
                <div className="p-2 bg-background rounded">
                  <div className="text-xl font-bold">{estimate.historyCount}</div>
                  <div className="text-xs text-muted-foreground">History</div>
                </div>
              </div>
            </div>
          ) : null}

          {/* What's included info */}
          <div className="flex items-start gap-3 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900">
            <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
            <div className="text-sm text-blue-800 dark:text-blue-200">
              <p className="font-medium">Full backup includes:</p>
              <ul className="mt-1 space-y-0.5 text-blue-700 dark:text-blue-300">
                <li>- All locations, areas, and containers</li>
                <li>- Complete item data with photos (as URLs)</li>
                <li>- Item history and valuations</li>
                <li>- Insurance policies and documents</li>
                <li>- Moving projects and tasks</li>
              </ul>
            </div>
          </div>

          {/* Download Button */}
          <Button
            onClick={handleDownload}
            disabled={isDownloading || (estimate?.itemCount ?? 0) === 0}
            className="w-full sm:w-auto min-h-[44px]"
            aria-label="Download backup file"
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Preparing backup...
              </>
            ) : downloadSuccess ? (
              <>
                <Check className="h-4 w-4 mr-2" />
                Downloaded!
              </>
            ) : (
              <>
                <Download className="h-4 w-4 mr-2" />
                Download Backup
              </>
            )}
          </Button>

          {estimate?.itemCount === 0 && (
            <p className="text-sm text-muted-foreground">
              No data to backup. Add some items first.
            </p>
          )}

          {/* Large export warning */}
          {(estimate?.itemCount ?? 0) > 1000 && (
            <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800 dark:text-amber-200">
                <p>
                  You have over 1,000 items. The backup may take a moment to prepare.
                  A progress indicator will show when downloading.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Restore Backup Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Upload className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Restore from Backup</CardTitle>
              <CardDescription>
                Import data from a previously downloaded backup file
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* File Upload */}
          {!selectedFile ? (
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                isValidating ? 'opacity-50' : 'hover:border-primary/50 cursor-pointer'
              }`}
              onClick={() => !isValidating && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              aria-label="Click to upload backup file"
            >
              {isValidating ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
                  <p className="text-muted-foreground">Validating backup...</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <FileJson className="h-10 w-10 text-muted-foreground" />
                  <p className="font-medium">Click to select backup file</p>
                  <p className="text-sm text-muted-foreground">
                    JSON files only (possessions-backup-*.json)
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload backup file"
              />
            </div>
          ) : validation ? (
            <>
              {/* Validation Result */}
              {validation.valid ? (
                <div className="space-y-4">
                  {/* Backup Info */}
                  <div className="p-4 bg-green-50 dark:bg-green-950/30 rounded-lg border border-green-200 dark:border-green-900">
                    <div className="flex items-center gap-2 mb-3">
                      <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
                      <span className="font-medium text-green-800 dark:text-green-200">
                        Valid backup file
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <span className="text-muted-foreground">Created:</span>{' '}
                        <span className="font-medium">
                          {formatDate(validation.metadata?.exportDate ?? '')}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Version:</span>{' '}
                        <span className="font-medium">{validation.metadata?.schemaVersion}</span>
                      </div>
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="p-4 bg-muted/50 rounded-lg">
                    <h3 className="font-medium mb-3">Backup contains:</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="text-center p-2 bg-background rounded">
                        <div className="text-lg font-bold">{validation.summary?.items ?? 0}</div>
                        <div className="text-xs text-muted-foreground">Items</div>
                      </div>
                      <div className="text-center p-2 bg-background rounded">
                        <div className="text-lg font-bold">{validation.summary?.locations ?? 0}</div>
                        <div className="text-xs text-muted-foreground">Locations</div>
                      </div>
                      <div className="text-center p-2 bg-background rounded">
                        <div className="text-lg font-bold">{validation.summary?.containers ?? 0}</div>
                        <div className="text-xs text-muted-foreground">Containers</div>
                      </div>
                      <div className="text-center p-2 bg-background rounded">
                        <div className="text-lg font-bold">{validation.summary?.itemHistory ?? 0}</div>
                        <div className="text-xs text-muted-foreground">History</div>
                      </div>
                      <div className="text-center p-2 bg-background rounded">
                        <div className="text-lg font-bold">{validation.summary?.valuations ?? 0}</div>
                        <div className="text-xs text-muted-foreground">Valuations</div>
                      </div>
                      <div className="text-center p-2 bg-background rounded">
                        <div className="text-lg font-bold">{validation.summary?.documents ?? 0}</div>
                        <div className="text-xs text-muted-foreground">Documents</div>
                      </div>
                    </div>
                  </div>

                  {/* Restore Options */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <Settings2 className="h-5 w-5 text-primary" />
                      <h3 className="font-medium">Restore Options</h3>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-2">
                        <Label htmlFor="merge-strategy">If items already exist:</Label>
                        <Select
                          value={mergeStrategy}
                          onValueChange={(v) => setMergeStrategy(v as MergeStrategy)}
                        >
                          <SelectTrigger id="merge-strategy" className="min-h-[44px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="skip_existing">
                              Skip existing items (safest)
                            </SelectItem>
                            <SelectItem value="merge">
                              Update existing with backup data
                            </SelectItem>
                            <SelectItem value="replace">
                              Replace existing items
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" onClick={handleReset} className="min-h-[44px]">
                      Cancel
                    </Button>
                    <Button
                      onClick={() => setShowRestoreDialog(true)}
                      disabled={isRestoring}
                      className="min-h-[44px]"
                    >
                      {isRestoring ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Restoring...
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4 mr-2" />
                          Restore Backup
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                // Invalid backup
                <div className="p-4 bg-destructive/10 rounded-lg border border-destructive/30">
                  <div className="flex items-center gap-2 mb-3">
                    <XCircle className="h-5 w-5 text-destructive" />
                    <span className="font-medium text-destructive">Invalid backup file</span>
                  </div>
                  <ul className="list-disc list-inside text-sm text-destructive space-y-1">
                    {validation.errors?.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                  <Button
                    variant="outline"
                    onClick={handleReset}
                    className="mt-4 min-h-[44px]"
                  >
                    Try another file
                  </Button>
                </div>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* Help Section */}
      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <HardDrive className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">About local backups</p>
              <p className="text-sm text-muted-foreground mt-1">
                Backups are saved as JSON files to your device. They contain all your
                inventory data and can be restored at any time. We recommend downloading
                a backup regularly for safekeeping.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Restore Confirmation Dialog */}
      <Dialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Restore</DialogTitle>
            <DialogDescription>
              You are about to restore data from a backup. This will add{' '}
              <span className="font-medium">{validation?.summary?.items ?? 0} items</span>,{' '}
              <span className="font-medium">{validation?.summary?.locations ?? 0} locations</span>, and{' '}
              <span className="font-medium">{validation?.summary?.containers ?? 0} containers</span> to
              your inventory.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-800 dark:text-amber-200">
                  <p className="font-medium">Merge strategy: {mergeStrategy.replace('_', ' ')}</p>
                  <p className="mt-1">
                    {mergeStrategy === 'skip_existing' &&
                      'Existing items with the same name will be kept as-is.'}
                    {mergeStrategy === 'merge' &&
                      'Existing items will be updated with backup data.'}
                    {mergeStrategy === 'replace' &&
                      'Existing items will be replaced with backup versions.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowRestoreDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button onClick={handleRestore} className="min-h-[44px]">
              <Upload className="h-4 w-4 mr-2" />
              Restore Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Restore Result Dialog */}
      <Dialog open={showResultDialog} onOpenChange={setShowResultDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {restoreResult?.success ? 'Restore Complete' : 'Restore Completed with Errors'}
            </DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            {/* Summary stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                  {restoreResult?.itemsRestored ?? 0}
                </p>
                <p className="text-sm text-muted-foreground">Items Restored</p>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <p className="text-2xl font-bold">{restoreResult?.itemsSkipped ?? 0}</p>
                <p className="text-sm text-muted-foreground">Items Skipped</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="p-2 bg-muted/30 rounded">
                <div className="font-medium">{restoreResult?.locationsRestored ?? 0}</div>
                <div className="text-xs text-muted-foreground">Locations</div>
              </div>
              <div className="p-2 bg-muted/30 rounded">
                <div className="font-medium">{restoreResult?.areasRestored ?? 0}</div>
                <div className="text-xs text-muted-foreground">Areas</div>
              </div>
              <div className="p-2 bg-muted/30 rounded">
                <div className="font-medium">{restoreResult?.containersRestored ?? 0}</div>
                <div className="text-xs text-muted-foreground">Containers</div>
              </div>
            </div>

            {/* Errors */}
            {(restoreResult?.errors?.length ?? 0) > 0 && (
              <div className="max-h-32 overflow-y-auto space-y-1">
                <p className="text-sm font-medium text-destructive">
                  {restoreResult?.errors?.length} errors occurred:
                </p>
                {restoreResult?.errors?.slice(0, 5).map((err, i) => (
                  <p key={i} className="text-xs text-destructive">
                    {err}
                  </p>
                ))}
                {(restoreResult?.errors?.length ?? 0) > 5 && (
                  <p className="text-xs text-muted-foreground">
                    ...and {(restoreResult?.errors?.length ?? 0) - 5} more
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                setShowResultDialog(false);
                handleReset();
              }}
              className="min-h-[44px]"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
