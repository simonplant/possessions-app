'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Barcode, X, Camera, AlertCircle, CheckCircle2, RefreshCw, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  type ProductInfo,
  type DetectedBarcode,
  type BarcodeFormat,
  detectBarcodeFormat,
} from '@/services/barcode';
import { logError } from '@/lib/error-logger';

export interface BarcodeScanResult {
  /** The raw barcode string */
  barcode: string;
  /** Barcode format */
  format: BarcodeFormat;
  /** Product information if lookup succeeded */
  product?: ProductInfo;
  /** Whether product lookup was attempted */
  lookupAttempted: boolean;
  /** Whether to trigger AI fallback recognition */
  useAIFallback?: boolean;
}

interface BarcodeScannerProps {
  /** Called when a barcode is successfully scanned */
  onScan: (result: BarcodeScanResult) => void;
  /** Called when the scanner is closed without a scan */
  onClose: () => void;
  /** Whether to look up product information automatically (default: true) */
  autoLookup?: boolean;
  /** Optional: automatically close after successful scan (default: false for barcode) */
  autoClose?: boolean;
}

type ScanStatus = 'idle' | 'starting' | 'scanning' | 'lookup' | 'success' | 'not_found' | 'error';

/**
 * BarcodeScanner Component
 *
 * Mobile-optimized barcode scanner for product identification.
 * Uses the device camera to scan UPC/EAN barcodes and look up product info.
 *
 * Features:
 * - Uses html5-qrcode for cross-browser compatibility
 * - Supports UPC-A, UPC-E, EAN-13, EAN-8 barcode formats
 * - Works alongside QR code scanning
 * - Works on iOS Safari 15+ and Chrome 90+
 * - Visual/audio feedback on successful scan
 * - Product database lookup via Open Food Facts / UPC Item DB
 * - Falls back to AI vision if product not found
 */
export function BarcodeScanner({
  onScan,
  onClose,
  autoLookup = true,
  autoClose = false,
}: BarcodeScannerProps) {
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detectedBarcode, setDetectedBarcode] = useState<DetectedBarcode | null>(null);
  const [product, setProduct] = useState<ProductInfo | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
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

      // Different tone from QR scanner (lower frequency)
      oscillator.frequency.value = 600;
      oscillator.type = 'sine';
      gainNode.gain.value = 0.1;

      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.15);
    } catch {
      // Audio not available, that's okay
    }
  }, []);

  const lookupProduct = useCallback(async (barcode: string): Promise<ProductInfo | null> => {
    try {
      const response = await fetch(`/api/barcode/lookup?code=${encodeURIComponent(barcode)}`);

      if (!response.ok) {
        return null;
      }

      const data = await response.json();

      if (data.success && data.product) {
        return data.product;
      }

      return null;
    } catch {
      return null;
    }
  }, []);

  const handleScanSuccess = useCallback(
    async (decodedText: string, decodedResult?: { result?: { format?: { formatName?: string } } }) => {
      // Determine format from html5-qrcode result or detect from code
      let format: BarcodeFormat = detectBarcodeFormat(decodedText);

      // Check if it's a QR code result (we only want barcodes)
      const formatName = decodedResult?.result?.format?.formatName;
      if (formatName === 'QR_CODE') {
        // Ignore QR codes in barcode scanner
        return;
      }

      // Map html5-qrcode format names to our BarcodeFormat
      if (formatName) {
        const formatMap: Record<string, BarcodeFormat> = {
          UPC_A: 'UPC_A',
          UPC_E: 'UPC_E',
          EAN_13: 'EAN_13',
          EAN_8: 'EAN_8',
          CODE_128: 'CODE_128',
          CODE_39: 'CODE_39',
        };
        format = formatMap[formatName] || format;
      }

      const detected: DetectedBarcode = {
        code: decodedText,
        format,
      };

      setDetectedBarcode(detected);
      playSuccessSound();

      // Stop scanner before lookup
      await stopScanner();

      if (autoLookup) {
        setStatus('lookup');

        const productInfo = await lookupProduct(decodedText);

        if (productInfo) {
          setProduct(productInfo);
          setStatus('success');

          if (autoClose) {
            onScan({
              barcode: decodedText,
              format,
              product: productInfo,
              lookupAttempted: true,
            });
          }
        } else {
          setStatus('not_found');
        }
      } else {
        setStatus('success');

        if (autoClose) {
          onScan({
            barcode: decodedText,
            format,
            lookupAttempted: false,
          });
        }
      }
    },
    [autoLookup, autoClose, playSuccessSound, stopScanner, lookupProduct, onScan]
  );

  const startScanner = useCallback(async () => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    setStatus('starting');
    setErrorMessage(null);

    try {
      const scannerId = 'barcode-scanner-viewport';

      // Ensure container exists
      if (!document.getElementById(scannerId)) {
        throw new Error('Scanner container not found');
      }

      const html5QrCode = new Html5Qrcode(scannerId, {
        verbose: false,
        // Enable barcode formats
        formatsToSupport: [
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          // Also support QR for flexibility
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
      });
      scannerRef.current = html5QrCode;

      const config = {
        fps: 10,
        qrbox: { width: 280, height: 150 }, // Wide box for horizontal barcodes
        aspectRatio: 1.5,
      };

      await html5QrCode.start(
        { facingMode: 'environment' },
        config,
        (decodedText, decodedResult) => handleScanSuccess(decodedText, decodedResult),
        // Ignore scan errors (no barcode in frame)
        () => {}
      );

      setStatus('scanning');
    } catch (error) {
      hasStartedRef.current = false;
      const message = error instanceof Error ? error.message : 'Failed to start camera';

      // Check for common permission errors
      if (message.includes('Permission') || message.includes('NotAllowed')) {
        setErrorMessage(
          'Camera access denied. Please allow camera access in your browser settings to scan barcodes.'
        );
      } else if (message.includes('NotFound') || message.includes('device')) {
        setErrorMessage('No camera found. Please ensure your device has a camera.');
      } else {
        setErrorMessage(`Camera error: ${message}`);
      }

      setStatus('error');
      logError(error, { componentName: 'BarcodeScanner', userAction: 'startScanner' });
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
    setDetectedBarcode(null);
    setProduct(null);
    startScanner();
  }, [startScanner]);

  const handleUseProduct = useCallback(() => {
    if (detectedBarcode) {
      onScan({
        barcode: detectedBarcode.code,
        format: detectedBarcode.format,
        product: product || undefined,
        lookupAttempted: autoLookup,
      });
    }
  }, [detectedBarcode, product, autoLookup, onScan]);

  const handleSkipLookup = useCallback(() => {
    if (detectedBarcode) {
      onScan({
        barcode: detectedBarcode.code,
        format: detectedBarcode.format,
        lookupAttempted: true,
      });
    }
  }, [detectedBarcode, onScan]);

  const handleUseAIFallback = useCallback(() => {
    if (detectedBarcode) {
      onScan({
        barcode: detectedBarcode.code,
        format: detectedBarcode.format,
        lookupAttempted: true,
        useAIFallback: true,
      });
    }
  }, [detectedBarcode, onScan]);

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-black/50 backdrop-blur">
        <div className="flex items-center gap-2 text-white">
          <Barcode className="h-5 w-5" />
          <span className="font-medium">Scan Product Barcode</span>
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
      <div className="flex-1 relative flex items-center justify-center">
        {status === 'scanning' && (
          <div id="barcode-scanner-viewport" className="w-full h-full max-w-lg max-h-[70vh]" />
        )}

        {(status === 'idle' || status === 'starting') && (
          <div className="flex flex-col items-center gap-4 text-white">
            <div id="barcode-scanner-viewport" className="w-full h-full max-w-lg max-h-[70vh]" />
            <Camera className="h-12 w-12 animate-pulse" />
            <p>Starting camera...</p>
          </div>
        )}

        {status === 'lookup' && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-blue-400" />
            <h2 className="text-xl font-semibold">Looking up product...</h2>
            <p className="text-white/70">Searching product database</p>
            {detectedBarcode && (
              <div className="bg-background/10 rounded-lg px-4 py-2">
                <p className="text-sm font-mono">{detectedBarcode.code}</p>
              </div>
            )}
          </div>
        )}

        {status === 'success' && detectedBarcode && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center max-w-md mx-auto">
            <div className="p-4 bg-green-500/20 rounded-full">
              <CheckCircle2 className="h-16 w-16 text-green-400" />
            </div>

            <h2 className="text-xl font-semibold">Product Found!</h2>

            {product && (
              <div className="w-full bg-background/10 rounded-lg p-4 space-y-3 text-left">
                {product.imageUrl && (
                  <div className="flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-24 h-24 object-contain rounded bg-background"
                    />
                  </div>
                )}
                <div>
                  <p className="text-white font-medium">{product.name}</p>
                  {product.brand && (
                    <p className="text-white/70 text-sm">{product.brand}</p>
                  )}
                </div>
                {product.category && (
                  <div className="flex gap-2 flex-wrap">
                    <span className="px-2 py-1 bg-background/20 rounded text-xs">
                      {product.category}
                    </span>
                    {product.subCategory && (
                      <span className="px-2 py-1 bg-background/20 rounded text-xs">
                        {product.subCategory}
                      </span>
                    )}
                  </div>
                )}
                {product.estimatedValue && (
                  <p className="text-green-400 text-sm">
                    Est. ${product.estimatedValue.toFixed(2)}
                  </p>
                )}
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
              <Button onClick={handleUseProduct} className="min-h-[44px]">
                Use This Product
              </Button>
            </div>
          </div>
        )}

        {status === 'not_found' && detectedBarcode && (
          <div className="flex flex-col items-center gap-6 text-white p-6 text-center">
            <div className="p-4 bg-yellow-500/20 rounded-full">
              <AlertCircle className="h-16 w-16 text-yellow-400" />
            </div>

            <h2 className="text-xl font-semibold">Product Not Found</h2>
            <p className="text-white/70 max-w-xs">
              This barcode wasn&apos;t found in our product database. You can still use it or try AI recognition.
            </p>

            <div className="bg-background/10 rounded-lg px-4 py-2">
              <p className="text-sm font-mono">{detectedBarcode.code}</p>
              <p className="text-xs text-white/50">{detectedBarcode.format}</p>
            </div>

            <div className="flex flex-col gap-3 mt-2 w-full max-w-xs">
              <Button
                onClick={handleUseAIFallback}
                className="min-h-[44px] w-full"
              >
                <Sparkles className="h-4 w-4 mr-2" />
                Use AI Recognition
              </Button>
              <div className="flex gap-3 justify-center">
                <Button
                  variant="outline"
                  onClick={handleRetry}
                  className="min-h-[44px] bg-transparent border-white/30 text-white hover:bg-background/10"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Scan Again
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSkipLookup}
                  className="min-h-[44px] bg-transparent border-white/30 text-white hover:bg-background/10"
                >
                  Use Barcode Only
                </Button>
              </div>
            </div>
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

        {/* Scanning overlay with target box for barcodes */}
        {status === 'scanning' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-72 h-32 border-2 border-white/50 rounded-lg relative">
              {/* Corner accents */}
              <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg" />
              {/* Scanning line animation */}
              <div className="absolute left-2 right-2 top-1/2 h-0.5 bg-red-500 animate-pulse" />
            </div>
          </div>
        )}
      </div>

      {/* Footer hint */}
      {status === 'scanning' && (
        <div className="p-4 bg-black/50 backdrop-blur text-center">
          <p className="text-white/70 text-sm">
            Position barcode inside the frame
          </p>
          <p className="text-white/50 text-xs mt-1">
            Supports UPC, EAN, Code 128, Code 39
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * BarcodeScanButton Component
 *
 * A simple button that opens the barcode scanner.
 * Use this to add barcode scanning capability to any page.
 */
interface BarcodeScanButtonProps {
  /** Called when barcode is successfully scanned */
  onScan: (result: BarcodeScanResult) => void;
  /** Button variant */
  variant?: 'default' | 'outline' | 'ghost';
  /** Button size */
  size?: 'default' | 'sm' | 'lg' | 'icon';
  /** Custom class name */
  className?: string;
  /** Custom label */
  label?: string;
}

export function BarcodeScanButton({
  onScan,
  variant = 'outline',
  size = 'default',
  className,
  label = 'Scan Barcode',
}: BarcodeScanButtonProps) {
  const [isScanning, setIsScanning] = useState(false);

  const handleScan = useCallback(
    (result: BarcodeScanResult) => {
      setIsScanning(false);
      onScan(result);
    },
    [onScan]
  );

  const handleClose = useCallback(() => {
    setIsScanning(false);
  }, []);

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setIsScanning(true)}
        className={className}
        aria-label={label}
      >
        <Barcode className="h-4 w-4 mr-2" />
        {label}
      </Button>

      {isScanning && <BarcodeScanner onScan={handleScan} onClose={handleClose} />}
    </>
  );
}
