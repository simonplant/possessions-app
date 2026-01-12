'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Nfc } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NfcScanner, type NfcScannerResult } from '@/components/NfcScanner';
import { getNfcScanner } from '@/services/nfc';
import { logError } from '@/lib/error-logger';

interface NfcScanButtonProps {
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
  /** Show fallback QR suggestion if NFC unavailable */
  showFallbackHint?: boolean;
}

/**
 * NfcScanButton Component
 *
 * A button that opens the NFC scanner and navigates to the scanned container.
 * Used on the containers page to quickly find containers by tapping their NFC tags.
 *
 * Features:
 * - Checks NFC availability before showing button
 * - Graceful fallback message for unsupported devices
 * - Navigates to container after successful scan
 * - Validates container exists before navigation
 */
export function NfcScanButton({
  variant = 'outline',
  size = 'default',
  className,
  showFallbackHint = true,
}: NfcScanButtonProps) {
  const router = useRouter();
  const [showScanner, setShowScanner] = useState(false);
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);
  const [isNfcAvailable, setIsNfcAvailable] = useState<boolean | null>(null);

  // Check NFC availability on mount
  useEffect(() => {
    const checkAvailability = async () => {
      const scanner = getNfcScanner();
      const available = await scanner.isAvailable();
      setIsNfcAvailable(available);
    };
    checkAvailability();
  }, []);

  const handleScan = useCallback(
    async (result: NfcScannerResult) => {
      setShowScanner(false);

      if (result.isAppTag && result.containerId) {
        // Look up container via NFC API
        try {
          const response = await fetch(
            `/api/nfc/lookup?tagId=${encodeURIComponent(result.tagId || '')}`
          );
          if (response.ok) {
            const data = await response.json();
            if (data.data?.id) {
              router.push(`/containers/${data.data.id}`);
              return;
            }
          } else if (response.status === 404) {
            setNotFoundMessage(
              'Container not found. The NFC tag may be linked to a container that has been deleted.'
            );
            return;
          }
        } catch (error) {
          logError(error, { componentName: 'NfcScanButton', userAction: 'lookupContainer' });
        }

        // Fallback: try navigating directly using containerId from tag payload
        router.push(`/containers/${result.containerId}`);
      } else if (result.tagId) {
        // Unknown NFC tag - offer to link it
        setNotFoundMessage(
          `NFC tag (${result.tagId.slice(0, 16)}...) is not linked to a container. ` +
            'You can link it to a container from the container details page.'
        );
      } else {
        setNotFoundMessage('Failed to read NFC tag. Please try again.');
      }
    },
    [router]
  );

  const handleClose = useCallback(() => {
    setShowScanner(false);
  }, []);

  const handleDismissMessage = useCallback(() => {
    setNotFoundMessage(null);
  }, []);

  // Loading state while checking availability
  if (isNfcAvailable === null) {
    return null; // Don't render until we know NFC status
  }

  // NFC not available
  if (!isNfcAvailable) {
    if (!showFallbackHint) return null;

    return (
      <Button
        variant="ghost"
        size={size}
        className={className}
        disabled
        title="NFC not available on this device"
        aria-label="NFC scanning not available"
      >
        <Nfc className="h-4 w-4 mr-2 opacity-50" />
        <span className="opacity-50">NFC</span>
      </Button>
    );
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setShowScanner(true)}
        className={className}
        aria-label="Scan container NFC tag"
      >
        <Nfc className="h-4 w-4 mr-2" />
        Tap NFC
      </Button>

      {showScanner && <NfcScanner onScan={handleScan} onClose={handleClose} />}

      {/* Not found message overlay */}
      {notFoundMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-background rounded-lg p-6 max-w-sm shadow-lg">
            <h3 className="text-lg font-semibold mb-2">NFC Tag Not Linked</h3>
            <p className="text-muted-foreground mb-4">{notFoundMessage}</p>
            <Button onClick={handleDismissMessage} className="w-full min-h-[44px]">
              OK
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
