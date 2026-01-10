'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Download, FileSpreadsheet, FileJson, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// Threshold for showing progress indicator
const LARGE_EXPORT_THRESHOLD = 1000;

interface ExportProgress {
  stage: 'fetching' | 'downloading' | 'complete' | 'error';
  message: string;
  percentage?: number;
}

export function ExportButton() {
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [itemCount, setItemCount] = useState<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Fetch item count on mount to determine if we need progress indicator
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const response = await fetch('/api/export', { method: 'HEAD' });
        const count = parseInt(response.headers.get('X-Total-Count') || '0', 10);
        setItemCount(count);
      } catch {
        // Silently fail - progress indicator just won't show
      }
    };
    fetchCount();
  }, []);

  const handleExport = useCallback(async (format: 'csv' | 'json') => {
    setExporting(true);
    abortControllerRef.current = new AbortController();

    const isLargeExport = itemCount !== null && itemCount > LARGE_EXPORT_THRESHOLD;

    try {
      if (isLargeExport) {
        setProgress({
          stage: 'fetching',
          message: `Preparing ${itemCount?.toLocaleString()} items...`,
          percentage: 0,
        });
      }

      const response = await fetch(`/api/export?format=${format}`, {
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        throw new Error('Export failed');
      }

      if (isLargeExport) {
        setProgress({
          stage: 'downloading',
          message: 'Downloading export file...',
          percentage: 50,
        });
      }

      // Create a blob and download it
      const blob = await response.blob();

      if (isLargeExport) {
        setProgress({
          stage: 'complete',
          message: 'Export complete!',
          percentage: 100,
        });
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inventory-${new Date().toISOString().split('T')[0]}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      // Clear progress after a short delay
      setTimeout(() => {
        setProgress(null);
        setExporting(false);
      }, 1500);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        setProgress(null);
        setExporting(false);
        return;
      }

      logError(error, { componentName: 'ExportButton', userAction: 'export' });
      setProgress({
        stage: 'error',
        message: 'Export failed. Please try again.',
      });
      setTimeout(() => {
        setProgress(null);
        setExporting(false);
      }, 3000);
    }
  }, [itemCount]);

  const handleCancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setProgress(null);
    setExporting(false);
  }, []);

  // Render progress overlay for large exports
  if (progress) {
    return (
      <div className="relative">
        <div className="flex items-center gap-2 px-4 py-2 border rounded-md bg-background min-w-[200px]">
          {progress.stage === 'error' ? (
            <span className="text-sm text-destructive">{progress.message}</span>
          ) : (
            <>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-foreground">{progress.message}</span>
                  {progress.stage !== 'complete' && (
                    <button
                      onClick={handleCancel}
                      className="text-muted-foreground hover:text-foreground min-h-[44px] min-w-[44px] flex items-center justify-center"
                      aria-label="Cancel export"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {progress.percentage !== undefined && (
                  <div className="w-full bg-muted rounded-full h-1.5">
                    <div
                      className="bg-primary h-1.5 rounded-full transition-all duration-300"
                      style={{ width: `${progress.percentage}%` }}
                      role="progressbar"
                      aria-valuenow={progress.percentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Export progress"
                    />
                  </div>
                )}
              </div>
              {progress.stage !== 'complete' && (
                <svg
                  className="animate-spin h-4 w-4 text-primary"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          disabled={exporting}
          className="min-h-[44px]"
          aria-label="Export inventory"
        >
          {exporting ? (
            <>
              <svg
                className="animate-spin -ml-1 mr-2 h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Exporting...
            </>
          ) : (
            <>
              <Download className="h-4 w-4 mr-2" aria-hidden="true" />
              Export
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem
          onClick={() => handleExport('csv')}
          className="min-h-[44px] cursor-pointer"
        >
          <FileSpreadsheet className="h-4 w-4 mr-2" aria-hidden="true" />
          Export as CSV
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => handleExport('json')}
          className="min-h-[44px] cursor-pointer"
        >
          <FileJson className="h-4 w-4 mr-2" aria-hidden="true" />
          Export as JSON
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
