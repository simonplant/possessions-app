'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QRScanner, QRScanResult } from '@/components/QRScanner';
import { logError } from '@/lib/error-logger';

interface QRScanButtonProps {
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
}

/**
 * QRScanButton Component
 *
 * A button that opens the QR scanner and navigates to the scanned container.
 * Used on the containers page to quickly find containers by scanning their QR codes.
 */
export function QRScanButton({
  variant = 'outline',
  size = 'default',
  className,
}: QRScanButtonProps) {
  const router = useRouter();
  const [showScanner, setShowScanner] = useState(false);
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);

  const handleScan = useCallback(
    async (result: QRScanResult) => {
      setShowScanner(false);

      if (result.isAppQR && result.containerId) {
        // Verify the container exists before navigating
        try {
          const response = await fetch(`/api/containers/${result.containerId}`);
          if (response.ok) {
            router.push(`/containers/${result.containerId}`);
            return;
          } else if (response.status === 404) {
            setNotFoundMessage(
              'Container not found. The QR code may be for a container that has been deleted.'
            );
            return;
          }
        } catch (error) {
          logError(error, { componentName: 'QRScanButton', userAction: 'checkContainer' });
        }

        // If we got here, there was an error - still try to navigate
        router.push(`/containers/${result.containerId}`);
      } else {
        // Unknown QR code
        setNotFoundMessage(
          `QR code not recognized: "${result.text.slice(0, 50)}${result.text.length > 50 ? '...' : ''}"`
        );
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

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setShowScanner(true)}
        className={className}
        aria-label="Scan container QR code"
      >
        <QrCode className="h-4 w-4 mr-2" />
        Scan QR
      </Button>

      {showScanner && <QRScanner onScan={handleScan} onClose={handleClose} />}

      {/* Not found message overlay */}
      {notFoundMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-background rounded-lg p-6 max-w-sm shadow-lg">
            <h3 className="text-lg font-semibold mb-2">QR Code Not Recognized</h3>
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
