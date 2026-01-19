'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, X, Camera, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { logError } from '@/lib/error-logger';

export interface QRScanResult {
  /** The raw text content of the QR code */
  text: string;
  /** Container ID if the QR code matches the app format */
  containerId?: string;
  /** Whether this is a recognized app QR code */
  isAppQR: boolean;
}

interface QRScannerProps {
  /** Called when a QR code is successfully scanned */
  onScan: (result: QRScanResult) => void;
  /** Called when the scanner is closed without a scan */
  onClose: () => void;
  /** Optional: automatically close after successful scan (default: true) */
  autoClose?: boolean;
}

/**
 * QR code format for containers:
 * possessions://container/{containerId}
 *
 * Example: possessions://container/abc123
 */
const APP_QR_PREFIX = 'possessions://container/';

/**
 * Parse a QR code text to extract container information
 */
export function parseContainerQR(text: string): QRScanResult {
  const trimmed = text.trim();

  if (trimmed.startsWith(APP_QR_PREFIX)) {
    const containerId = trimmed.slice(APP_QR_PREFIX.length);
    if (containerId && containerId.length > 0) {
      return {
        text: trimmed,
        containerId,
        isAppQR: true,
      };
    }
  }

  // Not a recognized app QR code
  return {
    text: trimmed,
    isAppQR: false,
  };
}

type ScanStatus = 'idle' | 'starting' | 'scanning' | 'success' | 'error';

/**
 * QRScanner Component
 *
 * Mobile-optimized QR code scanner for identifying containers.
 * Uses the device camera to scan QR codes and navigate to container details.
 *
 * Features:
 * - Uses html5-qrcode for cross-browser compatibility
 * - Works on iOS Safari 15+ and Chrome 90+
 * - Visual/audio feedback on successful scan
 * - Handles unknown QR codes gracefully
 * - Low-light condition support (via library defaults)
 */
export function QRScanner({ onScan, onClose, autoClose = true }: QRScannerProps) {
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<QRScanResult | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasStartedRef = useRef(false);

  const stopScanner = useCallback(async () => {
    if (scannerRef.current) {
      try {
        const state = scannerRef.current.getState();
        // Only stop if actually scanning (state 2 = SCANNING)
        if (state === 2) {
          await scannerRef.current.stop();
        }
      } catch {
        // Ignore stop errors - scanner may already be stopped
      }
      scannerRef.current = null;
    }
  }, []);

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

      oscillator.frequency.value = 800;
      oscillator.type = 'sine';
      gainNode.gain.value = 0.1;

      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.15);
    } catch {
      // Audio not available, that's okay
    }
  }, []);

  const handleScanSuccess = useCallback(
    (decodedText: string) => {
      const parsed = parseContainerQR(decodedText);
      setLastResult(parsed);
      setStatus('success');
      playSuccessSound();

      // Stop scanner before calling onScan
      stopScanner().then(() => {
        if (autoClose) {
          onScan(parsed);
        }
      });
    },
    [onScan, autoClose, playSuccessSound, stopScanner]
  );

  const startScanner = useCallback(async () => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    setStatus('starting');
    setErrorMessage(null);

    try {
      const scannerId = 'qr-scanner-viewport';

      // Ensure container exists
      if (!document.getElementById(scannerId)) {
        throw new Error('Scanner container not found');
      }

      const html5QrCode = new Html5Qrcode(scannerId);
      scannerRef.current = html5QrCode;

      const config = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      };

      await html5QrCode.start(
        { facingMode: 'environment' },
        config,
        handleScanSuccess,
        // Ignore scan errors (no QR code in frame)
        () => {}
      );

      setStatus('scanning');
    } catch (error) {
      hasStartedRef.current = false;
      const message = error instanceof Error ? error.message : 'Failed to start camera';

      // Check for common permission errors
      if (message.includes('Permission') || message.includes('NotAllowed')) {
        setErrorMessage(
          'Camera access denied. Please allow camera access in your browser settings to scan QR codes.'
        );
      } else if (message.includes('NotFound') || message.includes('device')) {
        setErrorMessage('No camera found. Please ensure your device has a camera.');
      } else {
        setErrorMessage(`Camera error: ${message}`);
      }

      setStatus('error');
      logError(error, { componentName: 'QRScanner', userAction: 'startScanner' });
    }
  }, [handleScanSuccess]);

  // Start scanner on mount
  useEffect(() => {
    // Small delay to ensure DOM is ready
    const timeout = setTimeout(() => {
      startScanner();
    }, 100);

    return () => {
      clearTimeout(timeout);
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

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-black/50 backdrop-blur">
        <div className="flex items-center gap-2 text-white">
          <QrCode className="h-5 w-5" />
          <span className="font-medium">Scan Container QR</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            stopScanner().then(onClose);
          }}
          className="text-white hover:bg-background/20 min-h-[44px] min-w-[44px]"
          aria-label="Close scanner"
        >
          <X className="h-6 w-6" />
        </Button>
      </div>

      {/* Scanner Viewport */}
      <div className="flex-1 relative flex items-center justify-center" ref={containerRef}>
        {status === 'scanning' && (
          <div id="qr-scanner-viewport" className="w-full h-full max-w-lg max-h-[70vh]" />
        )}

        {(status === 'idle' || status === 'starting') && (
          <div className="flex flex-col items-center gap-4 text-white">
            <div id="qr-scanner-viewport" className="w-full h-full max-w-lg max-h-[70vh]" />
            <Camera className="h-12 w-12 animate-pulse" />
            <p>Starting camera...</p>
          </div>
        )}

        {status === 'success' && lastResult && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <div className="p-4 bg-green-500/20 rounded-full">
              <CheckCircle2 className="h-16 w-16 text-green-400" />
            </div>

            {lastResult.isAppQR ? (
              <>
                <h2 className="text-xl font-semibold">Container Found!</h2>
                <p className="text-white/70">Navigating to container...</p>
              </>
            ) : (
              <>
                <h2 className="text-xl font-semibold">QR Code Scanned</h2>
                <p className="text-white/70 max-w-xs">
                  This QR code is not recognized as a Possessions container.
                </p>
                <div className="bg-background/10 rounded-lg p-3 max-w-xs overflow-hidden">
                  <p className="text-sm text-white/60 truncate">{lastResult.text}</p>
                </div>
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
                    Continue Anyway
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <div className="p-4 bg-red-500/20 rounded-full">
              <AlertCircle className="h-16 w-16 text-red-400" />
            </div>
            <h2 className="text-xl font-semibold">Camera Error</h2>
            <p className="text-white/70 max-w-xs">{errorMessage}</p>
            <div className="flex gap-3 mt-2">
              <Button
                variant="outline"
                onClick={onClose}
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

        {/* Scanning overlay with target box */}
        {status === 'scanning' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-64 h-64 border-2 border-white/50 rounded-lg relative">
              {/* Corner accents */}
              <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg" />
            </div>
          </div>
        )}
      </div>

      {/* Footer hint */}
      {status === 'scanning' && (
        <div className="p-4 bg-black/50 backdrop-blur text-center">
          <p className="text-white/70 text-sm">Point camera at a container QR code</p>
        </div>
      )}
    </div>
  );
}
