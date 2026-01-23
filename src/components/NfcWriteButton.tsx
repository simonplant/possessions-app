'use client';

import { useState, useCallback, useEffect } from 'react';
import {
  Nfc,
  X,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Smartphone,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getNfcScanner, type NfcWriteResult } from '@/services/nfc';
import { logError } from '@/lib/error-logger';

interface NfcWriteButtonProps {
  /** Container ID to write to the NFC tag */
  containerId: string;
  /** Container name for display */
  containerName: string;
  /** Current NFC tag ID if already linked */
  currentNfcTagId?: string | null;
  /** Callback when write completes successfully */
  onWriteSuccess?: (tagId: string) => void;
  /** Button variant */
  variant?: 'default' | 'outline' | 'ghost';
  /** Button size */
  size?: 'default' | 'sm' | 'lg' | 'icon';
  /** Additional CSS classes */
  className?: string;
}

type WriteStatus = 'idle' | 'checking' | 'ready' | 'writing' | 'saving' | 'success' | 'error' | 'unavailable';

/**
 * NfcWriteButton Component
 *
 * Button that opens a dialog to write container ID to an NFC tag.
 * Handles the full flow: permission check, write session, and linking to container.
 *
 * Features:
 * - Checks NFC availability before showing write option
 * - Clear user guidance during write process
 * - Visual/audio feedback on success
 * - Detailed error messages with troubleshooting guidance
 * - Graceful degradation when hardware unavailable
 */
export function NfcWriteButton({
  containerId,
  containerName,
  currentNfcTagId,
  onWriteSuccess,
  variant = 'outline',
  size = 'default',
  className,
}: NfcWriteButtonProps) {
  const [showDialog, setShowDialog] = useState(false);
  const [status, setStatus] = useState<WriteStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isNfcAvailable, setIsNfcAvailable] = useState<boolean | null>(null);
  const [writtenTagId, setWrittenTagId] = useState<string | null>(null);

  // Check NFC availability on mount
  useEffect(() => {
    const checkAvailability = async () => {
      const scanner = getNfcScanner();
      const available = await scanner.isAvailable();
      setIsNfcAvailable(available);
    };
    checkAvailability();
  }, []);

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

  const handleWriteComplete = useCallback(
    async (result: NfcWriteResult) => {
      if (!result.success) {
        setStatus('error');
        setErrorMessage(result.error || 'Failed to write NFC tag');
        return;
      }

      if (!result.tagId) {
        setStatus('error');
        setErrorMessage('Write succeeded but tag ID was not captured. Please try again.');
        return;
      }

      // Link the tag to the container via API
      setStatus('saving');
      try {
        const response = await fetch('/api/nfc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            containerId,
            nfcTagId: result.tagId,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to save NFC link');
        }

        setWrittenTagId(result.tagId);
        setStatus('success');
        playSuccessSound();

        if (onWriteSuccess) {
          onWriteSuccess(result.tagId);
        }
      } catch (error) {
        logError(error, {
          componentName: 'NfcWriteButton',
          userAction: 'linkNfcTag',
          metadata: { containerId },
        });
        setStatus('error');
        setErrorMessage(
          'Tag was written successfully, but failed to save the link. ' +
            'Please try scanning the tag to verify it works.'
        );
      }
    },
    [containerId, onWriteSuccess, playSuccessSound]
  );

  const startWrite = useCallback(async () => {
    setStatus('checking');
    setErrorMessage(null);
    setWrittenTagId(null);

    const scanner = getNfcScanner();

    // Check availability
    const available = await scanner.isAvailable();
    if (!available) {
      setStatus('unavailable');
      setErrorMessage('NFC is not available on this device. Please use QR code labels instead.');
      return;
    }

    // Check if enabled
    const enabled = await scanner.isEnabled();
    if (!enabled) {
      setStatus('error');
      setErrorMessage('NFC is disabled. Please enable NFC in your device settings and try again.');
      return;
    }

    // Start write session
    setStatus('writing');
    const result = await scanner.startWriteSession(containerId, handleWriteComplete, 60000);

    if (!result.success) {
      setStatus('error');
      setErrorMessage(result.error || 'Failed to start NFC write session');
    }
  }, [containerId, handleWriteComplete]);

  const handleOpenDialog = useCallback(() => {
    setShowDialog(true);
    setStatus('idle');
    setErrorMessage(null);
    setWrittenTagId(null);
    // Auto-start the write process after a short delay
    setTimeout(() => {
      startWrite();
    }, 300);
  }, [startWrite]);

  const handleCloseDialog = useCallback(async () => {
    const scanner = getNfcScanner();
    await scanner.stopWriteSession();
    setShowDialog(false);
    setStatus('idle');
  }, []);

  const handleRetry = useCallback(() => {
    startWrite();
  }, [startWrite]);

  // Loading state while checking availability
  if (isNfcAvailable === null) {
    return null;
  }

  // NFC not available - show disabled state
  if (!isNfcAvailable) {
    return (
      <Button
        variant="ghost"
        size={size}
        className={className}
        disabled
        title="NFC not available on this device"
        aria-label="NFC writing not available"
      >
        <Nfc className="h-4 w-4 mr-2 opacity-50" />
        <span className="opacity-50">Write NFC</span>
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
        aria-label={currentNfcTagId ? 'Update NFC tag for this container' : 'Write NFC tag for this container'}
      >
        <Nfc className="h-4 w-4 mr-2" />
        {currentNfcTagId ? 'Update NFC' : 'Write NFC Tag'}
      </Button>

      <Dialog open={showDialog} onOpenChange={(open) => !open && handleCloseDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Nfc className="h-5 w-5" />
              Write NFC Tag
            </DialogTitle>
            <DialogDescription>
              {currentNfcTagId
                ? `Update the NFC tag for "${containerName}"`
                : `Link an NFC tag to "${containerName}"`}
            </DialogDescription>
          </DialogHeader>

          <div className="py-6">
            {/* Checking state */}
            {(status === 'idle' || status === 'checking') && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-muted rounded-full">
                  <Nfc className="h-12 w-12 text-muted-foreground animate-pulse" />
                </div>
                <p className="text-muted-foreground">Initializing NFC...</p>
              </div>
            )}

            {/* Ready to write state */}
            {status === 'writing' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-primary/10 rounded-full animate-pulse">
                  <Smartphone className="h-12 w-12 text-primary" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold">Ready to Write</h3>
                  <p className="text-muted-foreground text-sm max-w-xs">
                    Hold your phone near an NFC tag to write the container ID
                  </p>
                </div>
                <div className="w-48 h-1 bg-muted rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-primary animate-[scan_2s_ease-in-out_infinite]" />
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Use a blank NTAG213/215/216 tag for best results
                </p>
              </div>
            )}

            {/* Saving state */}
            {status === 'saving' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-muted rounded-full">
                  <Loader2 className="h-12 w-12 text-primary animate-spin" />
                </div>
                <p className="text-muted-foreground">Saving NFC link...</p>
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
                    NFC Tag Written!
                  </h3>
                  <p className="text-muted-foreground text-sm">
                    Container &ldquo;{containerName}&rdquo; is now linked to this NFC tag.
                  </p>
                  {writtenTagId && (
                    <p className="text-xs text-muted-foreground font-mono bg-muted p-2 rounded">
                      Tag ID: {writtenTagId.slice(0, 20)}
                      {writtenTagId.length > 20 ? '...' : ''}
                    </p>
                  )}
                </div>
                <Button onClick={handleCloseDialog} className="min-h-[44px] mt-2">
                  Done
                </Button>
              </div>
            )}

            {/* Error state */}
            {status === 'error' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-red-100 dark:bg-red-900/20 rounded-full">
                  <AlertCircle className="h-12 w-12 text-red-600 dark:text-red-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-red-600 dark:text-red-400">Write Failed</h3>
                  <p className="text-muted-foreground text-sm max-w-xs">{errorMessage}</p>
                </div>
                <div className="flex gap-3 mt-2">
                  <Button variant="outline" onClick={handleCloseDialog} className="min-h-[44px]">
                    Cancel
                  </Button>
                  <Button onClick={handleRetry} className="min-h-[44px]">
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Try Again
                  </Button>
                </div>
              </div>
            )}

            {/* Unavailable state */}
            {status === 'unavailable' && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-yellow-100 dark:bg-yellow-900/20 rounded-full">
                  <Nfc className="h-12 w-12 text-yellow-600 dark:text-yellow-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-yellow-600 dark:text-yellow-400">
                    NFC Not Available
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-xs">{errorMessage}</p>
                </div>
                <Button onClick={handleCloseDialog} className="min-h-[44px] mt-2">
                  Use QR Code Instead
                </Button>
              </div>
            )}
          </div>

          {/* Close button for writing state */}
          {status === 'writing' && (
            <div className="flex justify-center border-t pt-4">
              <Button variant="ghost" onClick={handleCloseDialog} className="min-h-[44px]">
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <style jsx>{`
        @keyframes scan {
          0% {
            width: 0%;
          }
          50% {
            width: 100%;
          }
          100% {
            width: 0%;
          }
        }
      `}</style>
    </>
  );
}
