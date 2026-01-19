'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Printer, Download, X, Check, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';

/**
 * Label size options for printing
 */
export type LabelSize = '4x6' | '2x4';

/**
 * Label size dimensions in inches
 */
const LABEL_DIMENSIONS: Record<LabelSize, { width: number; height: number }> = {
  '4x6': { width: 4, height: 6 },
  '2x4': { width: 2, height: 4 },
};

/**
 * Container data for label generation
 */
export interface ContainerLabelData {
  id: string;
  name: string;
  location?: string;
  property?: string;
  itemCount: number;
  description?: string;
}

interface ContainerLabelProps {
  container: ContainerLabelData;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Generate a QR code as a data URL
 */
async function generateQRCodeDataUrl(containerId: string): Promise<string> {
  const qrContent = `possessions://container/${containerId}`;
  return QRCode.toDataURL(qrContent, {
    width: 200,
    margin: 2,
    errorCorrectionLevel: 'M',
  });
}

/**
 * Check if the browser supports printing
 */
function isPrintSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.print === 'function';
}

/**
 * ContainerLabel component
 *
 * Displays a printable label for a container with:
 * - Container name and location
 * - QR code for scanning
 * - Item count summary
 *
 * Supports:
 * - Browser print dialog with network printer support
 * - PDF download fallback for unsupported browsers
 * - Label sizes: 4x6 (shipping) and 2x4 (standard)
 */
export function ContainerLabel({ container, isOpen, onClose }: ContainerLabelProps) {
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [labelSize, setLabelSize] = useState<LabelSize>('4x6');
  const [isPrinting, setIsPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printSuccess, setPrintSuccess] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // Generate QR code when dialog opens
  useEffect(() => {
    if (isOpen && container.id) {
      setError(null);
      setPrintSuccess(false);
      generateQRCodeDataUrl(container.id)
        .then(setQrCodeUrl)
        .catch(() => {
          setError('Failed to generate QR code');
        });
    }
  }, [isOpen, container.id]);

  /**
   * Handle browser print
   */
  const handlePrint = useCallback(() => {
    if (!isPrintSupported()) {
      setError('Printing is not supported in this browser. Please use the PDF download option.');
      return;
    }

    setIsPrinting(true);
    setError(null);

    // Use a timeout to allow the print styles to apply
    setTimeout(() => {
      try {
        window.print();
        setPrintSuccess(true);
      } catch {
        setError('Print failed. Please try the PDF download option.');
      } finally {
        setIsPrinting(false);
      }
    }, 100);
  }, []);

  /**
   * Generate PDF and trigger download
   */
  const handleDownloadPDF = useCallback(async () => {
    if (!qrCodeUrl) {
      setError('QR code not ready. Please wait and try again.');
      return;
    }

    setIsPrinting(true);
    setError(null);

    try {
      const dimensions = LABEL_DIMENSIONS[labelSize];
      const pdf = new jsPDF({
        orientation: dimensions.width > dimensions.height ? 'landscape' : 'portrait',
        unit: 'in',
        format: [dimensions.width, dimensions.height],
      });

      const pageWidth = dimensions.width;
      const pageHeight = dimensions.height;
      const margin = 0.2;
      const contentWidth = pageWidth - margin * 2;

      // Container name (large, bold)
      pdf.setFontSize(labelSize === '4x6' ? 24 : 16);
      pdf.setFont('helvetica', 'bold');
      const nameLines = pdf.splitTextToSize(container.name, contentWidth);
      pdf.text(nameLines, pageWidth / 2, margin + 0.3, { align: 'center' });

      // Location info
      const locationText = [container.property, container.location].filter(Boolean).join(' > ');
      if (locationText) {
        pdf.setFontSize(labelSize === '4x6' ? 12 : 10);
        pdf.setFont('helvetica', 'normal');
        const locationY = margin + 0.3 + nameLines.length * 0.3 + 0.1;
        pdf.text(locationText, pageWidth / 2, locationY, { align: 'center' });
      }

      // QR Code (centered)
      const qrSize = labelSize === '4x6' ? 2 : 1.2;
      const qrX = (pageWidth - qrSize) / 2;
      const qrY = labelSize === '4x6' ? 1.5 : 0.8;
      pdf.addImage(qrCodeUrl, 'PNG', qrX, qrY, qrSize, qrSize);

      // Item count
      pdf.setFontSize(labelSize === '4x6' ? 14 : 10);
      pdf.setFont('helvetica', 'normal');
      const itemText = `${container.itemCount} item${container.itemCount !== 1 ? 's' : ''}`;
      const itemY = qrY + qrSize + 0.3;
      pdf.text(itemText, pageWidth / 2, itemY, { align: 'center' });

      // Description (if fits and exists)
      if (container.description && labelSize === '4x6') {
        pdf.setFontSize(10);
        pdf.setTextColor(100);
        const descLines = pdf.splitTextToSize(container.description, contentWidth);
        const maxDescLines = 2;
        const descY = pageHeight - margin - 0.4;
        pdf.text(descLines.slice(0, maxDescLines), pageWidth / 2, descY, { align: 'center' });
      }

      // Container ID footer
      pdf.setFontSize(8);
      pdf.setTextColor(150);
      pdf.text(`ID: ${container.id}`, pageWidth / 2, pageHeight - margin, { align: 'center' });

      // Download the PDF
      pdf.save(`label-${container.name.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`);
      setPrintSuccess(true);
    } catch {
      setError('Failed to generate PDF. Please try again.');
    } finally {
      setIsPrinting(false);
    }
  }, [container, labelSize, qrCodeUrl]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg print:max-w-none print:shadow-none print:border-none">
        <DialogHeader className="print:hidden">
          <DialogTitle className="flex items-center gap-2">
            <Printer className="h-5 w-5" />
            Print Container Label
          </DialogTitle>
          <DialogDescription>
            Print a label for &quot;{container.name}&quot; to attach to your container. The QR code
            can be scanned to quickly find this container.
          </DialogDescription>
        </DialogHeader>

        {/* Print controls - hidden when printing */}
        <div className="space-y-4 print:hidden">
          {/* Label size selector */}
          <div>
            <label className="text-sm font-medium mb-2 block">Label Size</label>
            <div className="flex gap-2">
              <Button
                variant={labelSize === '4x6' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setLabelSize('4x6')}
                className="min-h-[44px] min-w-[44px]"
                aria-pressed={labelSize === '4x6'}
              >
                4&quot; × 6&quot; (Shipping)
              </Button>
              <Button
                variant={labelSize === '2x4' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setLabelSize('2x4')}
                className="min-h-[44px] min-w-[44px]"
                aria-pressed={labelSize === '2x4'}
              >
                2&quot; × 4&quot; (Standard)
              </Button>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div
              className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 p-3 rounded-md"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Success message */}
          {printSuccess && (
            <div
              className="flex items-center gap-2 text-green-700 text-sm bg-green-50 p-3 rounded-md"
              role="status"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>Label ready! Check your printer or downloads.</span>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-2">
            <Button
              onClick={handlePrint}
              disabled={!qrCodeUrl || isPrinting}
              className="flex-1 min-h-[44px]"
              aria-label="Print label to network printer"
            >
              <Printer className="h-4 w-4 mr-2" />
              {isPrinting ? 'Preparing...' : 'Print'}
            </Button>
            <Button
              variant="outline"
              onClick={handleDownloadPDF}
              disabled={!qrCodeUrl || isPrinting}
              className="min-h-[44px]"
              aria-label="Download label as PDF file"
            >
              <Download className="h-4 w-4 mr-2" />
              PDF
            </Button>
            <Button
              variant="ghost"
              onClick={onClose}
              className="min-h-[44px]"
              aria-label="Close print dialog"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Browser support note */}
          <p className="text-xs text-muted-foreground">
            Click &quot;Print&quot; to open your browser&apos;s print dialog and select a network
            printer. If printing doesn&apos;t work, use &quot;PDF&quot; to download and print later.
          </p>
        </div>

        {/* Label preview - visible in print dialog */}
        <div
          ref={printRef}
          className="label-preview border rounded-lg bg-background p-4 mt-4 print:border-none print:p-0 print:mt-0"
          style={{
            aspectRatio:
              labelSize === '4x6'
                ? `${LABEL_DIMENSIONS['4x6'].width}/${LABEL_DIMENSIONS['4x6'].height}`
                : `${LABEL_DIMENSIONS['2x4'].width}/${LABEL_DIMENSIONS['2x4'].height}`,
          }}
          data-label-size={labelSize}
          aria-label={`Label preview for ${container.name}`}
        >
          <div className="h-full flex flex-col items-center justify-between text-center">
            {/* Header */}
            <div className="space-y-1">
              <h2
                className={`font-bold text-black ${labelSize === '4x6' ? 'text-2xl' : 'text-lg'}`}
              >
                {container.name}
              </h2>
              {(container.property || container.location) && (
                <p className={`text-muted-foreground ${labelSize === '4x6' ? 'text-sm' : 'text-xs'}`}>
                  {[container.property, container.location].filter(Boolean).join(' > ')}
                </p>
              )}
            </div>

            {/* QR Code - using img for dynamically generated base64 data URL */}
            <div className="flex-1 flex items-center justify-center py-2">
              {qrCodeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrCodeUrl}
                  alt={`QR code for container ${container.name}`}
                  className={labelSize === '4x6' ? 'w-32 h-32' : 'w-20 h-20'}
                />
              ) : (
                <div
                  className={`${labelSize === '4x6' ? 'w-32 h-32' : 'w-20 h-20'} bg-muted animate-pulse rounded`}
                />
              )}
            </div>

            {/* Footer */}
            <div className="space-y-1">
              <p className={`text-black ${labelSize === '4x6' ? 'text-base' : 'text-sm'}`}>
                {container.itemCount} item{container.itemCount !== 1 ? 's' : ''}
              </p>
              {container.description && labelSize === '4x6' && (
                <p className="text-muted-foreground text-xs line-clamp-2">{container.description}</p>
              )}
              <p className="text-muted-foreground text-xs">ID: {container.id}</p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ContainerLabel;
