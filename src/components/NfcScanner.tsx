'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Nfc, X, AlertCircle, CheckCircle2, RefreshCw, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getNfcScanner, type NfcReadResult } from '@/services/nfc';

export interface NfcScannerResult {
  /** Whether the scan was successful */
  success: boolean;
  /** NFC tag ID (serial number) */
  tagId?: string;
  /** Container ID if the tag was recognized */
  containerId?: string;
  /** Whether this is a recognized app tag */
  isAppTag: boolean;
  /** Error message if scan failed */
  error?: string;
}

interface NfcScannerProps {
  /** Called when an NFC tag is successfully scanned */
  onScan: (result: NfcScannerResult) => void;
  /** Called when the scanner is closed without a scan */
  onClose: () => void;
  /** Optional: automatically close after successful scan (default: true) */
  autoClose?: boolean;
  /** Optional: timeout in milliseconds (default: 60000 = 1 minute) */
  timeout?: number;
}

type ScanStatus = 'idle' | 'checking' | 'scanning' | 'success' | 'error' | 'unavailable';

/**
 * NfcScanner Component
 *
 * Mobile-optimized NFC tag scanner for identifying containers.
 * Uses native NFC capabilities via Capacitor plugin.
 *
 * Features:
 * - Works on Android and iOS 13+
 * - Graceful fallback for unsupported devices
 * - Visual/audio feedback on successful scan
 * - Handles unknown NFC tags gracefully
 */
export function NfcScanner({
  onScan,
  onClose,
  autoClose = true,
  timeout = 60000,
}: NfcScannerProps) {
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<NfcScannerResult | null>(null);
  const scannerRef = useRef(getNfcScanner());
  const hasStartedRef = useRef(false);

  const playSuccessSound = useCallback(() => {
    // Play a subtle success beep using Web Audio API
    try {
      const audioContext = new (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      )();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 880; // A5 note - slightly different from QR beep
      oscillator.type = 'sine';
      gainNode.gain.value = 0.1;

      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.12);
    } catch {
      // Audio not available, that's okay
    }
  }, []);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    await scanner.stopReading();
  }, []);

  const handleNfcRead = useCallback(
    (result: NfcReadResult) => {
      if (!result.success) {
        // Error during read
        if (result.error) {
          setErrorMessage(result.error);
          setStatus('error');
        }
        return;
      }

      // Successful read
      const scanResult: NfcScannerResult = {
        success: true,
        tagId: result.tagId,
        containerId: result.containerId,
        isAppTag: result.isAppTag,
      };

      setLastResult(scanResult);
      setStatus('success');
      playSuccessSound();

      // Stop scanner before calling onScan
      stopScanner().then(() => {
        if (autoClose && result.isAppTag && result.containerId) {
          onScan(scanResult);
        }
      });
    },
    [onScan, autoClose, playSuccessSound, stopScanner]
  );

  const startScanner = useCallback(async () => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    setStatus('checking');
    setErrorMessage(null);

    const scanner = scannerRef.current;

    // Check if NFC is available
    const available = await scanner.isAvailable();
    if (!available) {
      setStatus('unavailable');
      setErrorMessage(
        'NFC is not available on this device. Please use QR code scanning instead.'
      );
      return;
    }

    // Check if NFC is enabled
    const enabled = await scanner.isEnabled();
    if (!enabled) {
      setStatus('error');
      setErrorMessage(
        'NFC is disabled. Please enable NFC in your device settings and try again.'
      );
      return;
    }

    // Start scanning
    setStatus('scanning');
    const startResult = await scanner.startReading(handleNfcRead, timeout);

    if (!startResult.success) {
      setStatus('error');
      setErrorMessage(startResult.error || 'Failed to start NFC scanning');
      hasStartedRef.current = false;
    }
  }, [handleNfcRead, timeout]);

  // Start scanner on mount
  useEffect(() => {
    // Small delay to ensure DOM is ready
    const timeoutId = setTimeout(() => {
      startScanner();
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      stopScanner();
      hasStartedRef.current = false;
    };
  }, [startScanner, stopScanner]);

  const handleRetry = useCallback(() => {
    hasStartedRef.current = false;
    setStatus('idle');
    setErrorMessage(null);
    setLastResult(null);
    startScanner();
  }, [startScanner]);

  const handleConfirmUnknown = useCallback(() => {
    if (lastResult) {
      onScan(lastResult);
    }
  }, [lastResult, onScan]);

  const handleCloseScanner = useCallback(() => {
    stopScanner().then(onClose);
  }, [stopScanner, onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-black/50 backdrop-blur">
        <div className="flex items-center gap-2 text-white">
          <Nfc className="h-5 w-5" />
          <span className="font-medium">Scan NFC Tag</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleCloseScanner}
          className="text-white hover:bg-background/20 min-h-[44px] min-w-[44px]"
          aria-label="Close scanner"
        >
          <X className="h-6 w-6" />
        </Button>
      </div>

      {/* Scanner Content */}
      <div className="flex-1 relative flex items-center justify-center">
        {/* Checking/Starting state */}
        {(status === 'idle' || status === 'checking') && (
          <div className="flex flex-col items-center gap-4 text-white text-center p-6">
            <div className="p-6 bg-background/10 rounded-full">
              <Nfc className="h-16 w-16 animate-pulse" />
            </div>
            <p className="text-lg">Initializing NFC...</p>
          </div>
        )}

        {/* Scanning state */}
        {status === 'scanning' && (
          <div className="flex flex-col items-center gap-6 text-white text-center p-6">
            <div className="p-6 bg-primary/20 rounded-full animate-pulse">
              <Smartphone className="h-20 w-20" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold">Ready to Scan</h2>
              <p className="text-white/70 max-w-xs">
                Hold your phone near the container&apos;s NFC tag
              </p>
            </div>
            <div className="w-64 h-1 bg-background/20 rounded-full overflow-hidden mt-4">
              <div className="h-full bg-primary animate-[scan_2s_ease-in-out_infinite]" />
            </div>
          </div>
        )}

        {/* Success state */}
        {status === 'success' && lastResult && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <div className="p-4 bg-green-500/20 rounded-full">
              <CheckCircle2 className="h-16 w-16 text-green-400" />
            </div>

            {lastResult.isAppTag && lastResult.containerId ? (
              <>
                <h2 className="text-xl font-semibold">Container Found!</h2>
                <p className="text-white/70">Navigating to container...</p>
              </>
            ) : (
              <>
                <h2 className="text-xl font-semibold">NFC Tag Scanned</h2>
                <p className="text-white/70 max-w-xs">
                  This NFC tag is not linked to a container yet.
                </p>
                {lastResult.tagId && (
                  <div className="bg-background/10 rounded-lg p-3 max-w-xs overflow-hidden">
                    <p className="text-xs text-white/60 font-mono truncate">
                      Tag ID: {lastResult.tagId}
                    </p>
                  </div>
                )}
                <div className="flex gap-3 mt-2">
                  <Button
                    variant="outline"
                    onClick={handleRetry}
                    className="min-h-[44px] bg-transparent border-white/30 text-white hover:bg-background/10"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Scan Again
                  </Button>
                  <Button onClick={handleConfirmUnknown} className="min-h-[44px]">
                    Continue
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Error state */}
        {status === 'error' && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <div className="p-4 bg-red-500/20 rounded-full">
              <AlertCircle className="h-16 w-16 text-red-400" />
            </div>
            <h2 className="text-xl font-semibold">NFC Error</h2>
            <p className="text-white/70 max-w-xs">{errorMessage}</p>
            <div className="flex gap-3 mt-2">
              <Button
                variant="outline"
                onClick={handleCloseScanner}
                className="min-h-[44px] bg-transparent border-white/30 text-white hover:bg-background/10"
              >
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
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <div className="p-4 bg-yellow-500/20 rounded-full">
              <Nfc className="h-16 w-16 text-yellow-400" />
            </div>
            <h2 className="text-xl font-semibold">NFC Not Available</h2>
            <p className="text-white/70 max-w-xs">{errorMessage}</p>
            <Button onClick={handleCloseScanner} className="min-h-[44px] mt-2">
              Use QR Code Instead
            </Button>
          </div>
        )}
      </div>

      {/* Footer hint */}
      {status === 'scanning' && (
        <div className="p-4 bg-black/50 backdrop-blur text-center">
          <p className="text-white/70 text-sm">
            NFC read should complete within 1 second of tap
          </p>
        </div>
      )}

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
    </div>
  );
}
