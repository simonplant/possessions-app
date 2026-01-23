'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  Printer,
  X,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Bluetooth,
  Loader2,
  WifiOff,
  ListTodo,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import {
  getBlePrinter,
  type LabelData,
  type PrintQueueStatus,
  type BlePrinterDevice,
  SUPPORTED_PRINTERS,
} from '@/services/ble-printer';
import { logError } from '@/lib/error-logger';

interface BlePrintButtonProps {
  /** Label data to print */
  label: LabelData;
  /** Optional: Additional labels for batch printing */
  additionalLabels?: LabelData[];
  /** Callback when print completes successfully */
  onPrintSuccess?: (jobIds: string[]) => void;
  /** Button variant */
  variant?: 'default' | 'outline' | 'ghost';
  /** Button size */
  size?: 'default' | 'sm' | 'lg' | 'icon';
  /** Additional CSS classes */
  className?: string;
  /** Disabled state */
  disabled?: boolean;
}

type DialogStatus =
  | 'idle'
  | 'checking'
  | 'selecting'
  | 'connecting'
  | 'connected'
  | 'printing'
  | 'success'
  | 'error'
  | 'unavailable'
  | 'queue';

/**
 * BlePrintButton Component
 *
 * Button that opens a dialog to print labels via BLE label printer.
 * Handles the full flow: permission check, printer discovery, connection,
 * and printing with queue management.
 *
 * Features:
 * - Checks BLE availability before showing print option
 * - Clear user guidance during connection process
 * - Visual/audio feedback on success
 * - Print queue for batch printing
 * - Detailed error messages with troubleshooting
 * - Graceful degradation when hardware unavailable
 *
 * HW-006: Bluetooth label printer - Print via BLE connection
 */
export function BlePrintButton({
  label,
  additionalLabels,
  onPrintSuccess,
  variant = 'outline',
  size = 'default',
  className,
  disabled,
}: BlePrintButtonProps) {
  const [showDialog, setShowDialog] = useState(false);
  const [status, setStatus] = useState<DialogStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBleAvailable, setIsBleAvailable] = useState<boolean | null>(null);
  const [connectedPrinter, setConnectedPrinter] = useState<BlePrinterDevice | null>(null);
  const [queueStatus, setQueueStatus] = useState<PrintQueueStatus | null>(null);
  const [printedJobIds, setPrintedJobIds] = useState<string[]>([]);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const playSuccessSound = useCallback(() => {
    try {
      const audioContext = new (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      )();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      // Two-tone success sound
      oscillator.frequency.value = 523; // C5
      oscillator.type = 'sine';
      gainNode.gain.value = 0.1;

      oscillator.start();
      setTimeout(() => {
        oscillator.frequency.value = 659; // E5
      }, 100);
      oscillator.stop(audioContext.currentTime + 0.2);
    } catch {
      // Audio not available
    }
  }, []);

  // Check BLE availability on mount
  useEffect(() => {
    const checkAvailability = async () => {
      const printer = getBlePrinter();
      const available = await printer.isAvailable();
      setIsBleAvailable(available);
    };
    checkAvailability();
  }, []);

  // Subscribe to queue status changes when dialog is open
  useEffect(() => {
    if (showDialog) {
      const printer = getBlePrinter();
      unsubscribeRef.current = printer.onQueueStatusChange((newStatus) => {
        setQueueStatus(newStatus);

        // Auto-switch to success when queue is done
        if (status === 'printing' && newStatus.pending === 0 && !newStatus.isProcessing) {
          if (newStatus.failed === 0) {
            setStatus('success');
            playSuccessSound();
          }
        }
      });
    }

    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [showDialog, status, playSuccessSound]);

  const handleConnect = useCallback(async () => {
    setStatus('checking');
    setErrorMessage(null);

    const printer = getBlePrinter();

    // Check availability
    const available = await printer.isAvailable();
    if (!available) {
      setStatus('unavailable');
      setErrorMessage(
        'Bluetooth is not available. Please ensure Bluetooth is enabled and try again.'
      );
      return;
    }

    // Check current connection
    const currentPrinter = printer.getConnectedPrinter();
    if (currentPrinter) {
      setConnectedPrinter(currentPrinter);
      setStatus('connected');
      return;
    }

    // Start discovery and connection
    setStatus('selecting');

    const result = await printer.connect();

    if (!result.success) {
      setStatus('error');
      setErrorMessage(result.error || 'Failed to connect to printer');
      return;
    }

    if (result.printer) {
      setConnectedPrinter(result.printer);
      setStatus('connected');
    } else {
      setStatus('error');
      setErrorMessage('Connected but printer info unavailable');
    }
  }, []);

  const handlePrint = useCallback(async () => {
    const printer = getBlePrinter();

    if (printer.getStatus() !== 'connected') {
      setStatus('error');
      setErrorMessage('Printer not connected. Please connect first.');
      return;
    }

    setStatus('printing');
    setPrintedJobIds([]);

    try {
      // Add labels to queue
      const allLabels = [label, ...(additionalLabels || [])];
      const jobIds = printer.addBatchToQueue(allLabels);
      setPrintedJobIds(jobIds);

      // Queue processing will trigger status updates via subscription
    } catch (error) {
      logError(error, {
        componentName: 'BlePrintButton',
        userAction: 'print',
        metadata: { labelId: label.id },
      });
      setStatus('error');
      setErrorMessage('Failed to start printing. Please try again.');
    }
  }, [label, additionalLabels]);

  const handleOpenDialog = useCallback(() => {
    setShowDialog(true);
    setStatus('idle');
    setErrorMessage(null);
    setPrintedJobIds([]);

    // Check if already connected
    const printer = getBlePrinter();
    const currentPrinter = printer.getConnectedPrinter();
    if (currentPrinter) {
      setConnectedPrinter(currentPrinter);
      setStatus('connected');
    }
  }, []);

  const handleCloseDialog = useCallback(async () => {
    // Clear completed jobs on close
    const printer = getBlePrinter();
    printer.clearCompletedJobs();

    setShowDialog(false);
    setStatus('idle');

    // Notify success if we printed successfully
    if (status === 'success' && printedJobIds.length > 0 && onPrintSuccess) {
      onPrintSuccess(printedJobIds);
    }
  }, [status, printedJobIds, onPrintSuccess]);

  const handleDisconnect = useCallback(async () => {
    const printer = getBlePrinter();
    await printer.disconnect();
    setConnectedPrinter(null);
    setStatus('idle');
  }, []);

  const handleRetry = useCallback(() => {
    const printer = getBlePrinter();
    printer.retryFailedJobs();
    setStatus('printing');
  }, []);

  const totalLabels = 1 + (additionalLabels?.length || 0);

  // Loading state while checking availability
  if (isBleAvailable === null) {
    return null;
  }

  // BLE not available - show disabled state
  if (!isBleAvailable) {
    return (
      <Button
        variant="ghost"
        size={size}
        className={className}
        disabled
        title="Bluetooth printing not available"
        aria-label="Bluetooth printing not available"
      >
        <Bluetooth className="h-4 w-4 mr-2 opacity-50" />
        <span className="opacity-50">BLE Print</span>
      </Button>
    );
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={handleOpenDialog}
        className={className}
        disabled={disabled}
        aria-label={`Print label via Bluetooth${totalLabels > 1 ? ` (${totalLabels} labels)` : ''}`}
      >
        <Bluetooth className="h-4 w-4 mr-2" />
        BLE Print{totalLabels > 1 ? ` (${totalLabels})` : ''}
      </Button>

      <Dialog open={showDialog} onOpenChange={(open) => !open && handleCloseDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Printer className="h-5 w-5" />
              Print Label via Bluetooth
            </DialogTitle>
            <DialogDescription>
              Print &quot;{label.title}&quot;
              {totalLabels > 1 ? ` and ${totalLabels - 1} more label${totalLabels > 2 ? 's' : ''}` : ''} to a BLE label
              printer
            </DialogDescription>
          </DialogHeader>

          <div className="py-6">
            {/* Idle state - show connect button */}
            {status === 'idle' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-muted rounded-full">
                  <Bluetooth className="h-12 w-12 text-muted-foreground" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold">Connect to Printer</h3>
                  <p className="text-muted-foreground text-sm max-w-xs">
                    Select a BLE label printer to print your container labels
                  </p>
                </div>
                <Button onClick={handleConnect} className="min-h-[44px] mt-2">
                  <Bluetooth className="h-4 w-4 mr-2" />
                  Find Printer
                </Button>
                <div className="text-xs text-muted-foreground mt-4">
                  <p className="font-medium mb-1">Supported printers:</p>
                  {SUPPORTED_PRINTERS.map((p) => (
                    <p key={p.type}>{p.name}</p>
                  ))}
                </div>
              </div>
            )}

            {/* Checking state */}
            {status === 'checking' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-muted rounded-full">
                  <Bluetooth className="h-12 w-12 text-muted-foreground animate-pulse" />
                </div>
                <p className="text-muted-foreground">Checking Bluetooth availability...</p>
              </div>
            )}

            {/* Selecting printer state */}
            {status === 'selecting' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-primary/10 rounded-full animate-pulse">
                  <Bluetooth className="h-12 w-12 text-primary" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold">Select Printer</h3>
                  <p className="text-muted-foreground text-sm max-w-xs">
                    Choose your printer from the browser&apos;s Bluetooth device picker
                  </p>
                </div>
                <Loader2 className="h-6 w-6 animate-spin text-primary mt-2" />
              </div>
            )}

            {/* Connecting state */}
            {status === 'connecting' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-primary/10 rounded-full">
                  <Loader2 className="h-12 w-12 text-primary animate-spin" />
                </div>
                <p className="text-muted-foreground">Connecting to printer...</p>
              </div>
            )}

            {/* Connected state - ready to print */}
            {status === 'connected' && connectedPrinter && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-green-100 dark:bg-green-900/20 rounded-full">
                  <CheckCircle2 className="h-12 w-12 text-green-600 dark:text-green-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-green-600 dark:text-green-400">
                    Printer Connected
                  </h3>
                  <p className="text-muted-foreground text-sm">
                    {connectedPrinter.name || 'Unknown Printer'}
                  </p>
                  <Badge variant="outline" className="text-xs">
                    {connectedPrinter.printerType.replace('_', ' ').toUpperCase()}
                  </Badge>
                </div>

                {/* Label preview */}
                <div className="w-full p-4 bg-muted rounded-lg text-left mt-2">
                  <p className="text-sm font-medium">{label.title}</p>
                  {label.location && (
                    <p className="text-xs text-muted-foreground">{label.location}</p>
                  )}
                  {label.subtitle && (
                    <p className="text-xs text-muted-foreground mt-1">{label.subtitle}</p>
                  )}
                  {totalLabels > 1 && (
                    <p className="text-xs text-muted-foreground mt-2">
                      + {totalLabels - 1} more label{totalLabels > 2 ? 's' : ''}
                    </p>
                  )}
                </div>

                <div className="flex gap-3 mt-2">
                  <Button variant="outline" onClick={handleDisconnect} className="min-h-[44px]">
                    <WifiOff className="h-4 w-4 mr-2" />
                    Disconnect
                  </Button>
                  <Button onClick={handlePrint} className="min-h-[44px]">
                    <Printer className="h-4 w-4 mr-2" />
                    Print{totalLabels > 1 ? ` (${totalLabels})` : ''}
                  </Button>
                </div>
              </div>
            )}

            {/* Printing state with queue status */}
            {status === 'printing' && queueStatus && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-primary/10 rounded-full">
                  <Printer className="h-12 w-12 text-primary animate-pulse" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold">Printing...</h3>
                  <p className="text-muted-foreground text-sm">
                    {queueStatus.completed} of {queueStatus.completed + queueStatus.pending + (queueStatus.currentJobId ? 1 : 0)} labels printed
                  </p>
                </div>

                {/* Progress bar */}
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{
                      width: `${
                        totalLabels > 0
                          ? (queueStatus.completed / totalLabels) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>

                {queueStatus.failed > 0 && (
                  <p className="text-xs text-destructive">
                    {queueStatus.failed} label{queueStatus.failed > 1 ? 's' : ''} failed
                  </p>
                )}
              </div>
            )}

            {/* Success state */}
            {status === 'success' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-green-100 dark:bg-green-900/20 rounded-full">
                  <CheckCircle2 className="h-12 w-12 text-green-600 dark:text-green-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-green-600 dark:text-green-400">
                    Print Complete!
                  </h3>
                  <p className="text-muted-foreground text-sm">
                    {printedJobIds.length} label{printedJobIds.length !== 1 ? 's' : ''} printed
                    successfully
                  </p>
                </div>
                <div className="flex gap-3 mt-2">
                  <Button onClick={handleCloseDialog} className="min-h-[44px]">
                    Done
                  </Button>
                  <Button variant="outline" onClick={handlePrint} className="min-h-[44px]">
                    <Printer className="h-4 w-4 mr-2" />
                    Print Again
                  </Button>
                </div>
              </div>
            )}

            {/* Error state */}
            {status === 'error' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-red-100 dark:bg-red-900/20 rounded-full">
                  <AlertCircle className="h-12 w-12 text-red-600 dark:text-red-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-red-600 dark:text-red-400">
                    {connectedPrinter ? 'Print Failed' : 'Connection Failed'}
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-xs">{errorMessage}</p>
                </div>
                <div className="flex gap-3 mt-2">
                  <Button variant="outline" onClick={handleCloseDialog} className="min-h-[44px]">
                    Cancel
                  </Button>
                  <Button
                    onClick={connectedPrinter ? handleRetry : handleConnect}
                    className="min-h-[44px]"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    {connectedPrinter ? 'Retry' : 'Try Again'}
                  </Button>
                </div>
              </div>
            )}

            {/* Unavailable state */}
            {status === 'unavailable' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-yellow-100 dark:bg-yellow-900/20 rounded-full">
                  <Bluetooth className="h-12 w-12 text-yellow-600 dark:text-yellow-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-yellow-600 dark:text-yellow-400">
                    Bluetooth Not Available
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-xs">{errorMessage}</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Tips:
                    <br />
                    • Enable Bluetooth in device settings
                    <br />
                    • Use Chrome, Edge, or Opera browser
                    <br />
                    • Use the native app for best support
                  </p>
                </div>
                <Button onClick={handleCloseDialog} className="min-h-[44px] mt-2">
                  Use Regular Print Instead
                </Button>
              </div>
            )}

            {/* Queue view (optional, can be triggered by button) */}
            {status === 'queue' && queueStatus && (
              <div className="flex flex-col items-center gap-4">
                <div className="p-4 bg-muted rounded-full">
                  <ListTodo className="h-12 w-12 text-muted-foreground" />
                </div>
                <div className="space-y-2 text-center">
                  <h3 className="font-semibold">Print Queue</h3>
                  <div className="flex gap-4 text-sm">
                    <span>Pending: {queueStatus.pending}</span>
                    <span className="text-green-600">Done: {queueStatus.completed}</span>
                    {queueStatus.failed > 0 && (
                      <span className="text-red-600">Failed: {queueStatus.failed}</span>
                    )}
                  </div>
                </div>
                {queueStatus.failed > 0 && (
                  <Button variant="outline" onClick={handleRetry} className="min-h-[44px]">
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Retry Failed
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Footer with cancel for active states */}
          {(status === 'selecting' || status === 'connecting' || status === 'printing') && (
            <div className="flex justify-center border-t pt-4">
              <Button variant="ghost" onClick={handleCloseDialog} className="min-h-[44px]">
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default BlePrintButton;
