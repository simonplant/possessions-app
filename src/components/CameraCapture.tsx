'use client';

import { useState, useRef, useCallback } from 'react';
import { Camera, X, CheckCircle, Loader2 } from 'lucide-react';
import { compressImage } from '@/lib/capture-performance';

interface CameraCaptureProps {
  onCapture: (imageData: string, file: File) => void;
  onCancel?: () => void;
  label?: string;
  acceptedFormats?: string;
  /** Enable image compression to target <500KB (default: true) */
  enableCompression?: boolean;
  /** Target size in KB for compression (default: 500) */
  targetSizeKB?: number;
}

/**
 * CameraCapture Component
 *
 * Mobile-optimized photo capture with camera access or file upload fallback.
 * PRD: "No-Friction Capture" - Photo required, metadata optional
 *
 * Features:
 * - Mobile camera access (iOS/Android)
 * - Desktop file upload
 * - Preview before confirmation
 * - Base64 encoding for easy API transmission
 */
export function CameraCapture({
  onCapture,
  onCancel,
  label = 'Take Photo',
  acceptedFormats = 'image/jpeg,image/png,image/webp,image/heic',
  enableCompression = true,
  targetSizeKB = 500,
}: CameraCaptureProps) {
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Read file as base64
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setCapturedImage(base64);
      setCapturedFile(file);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleConfirm = useCallback(async () => {
    if (capturedImage && capturedFile) {
      // Extract base64 data (remove data:image/jpeg;base64, prefix)
      const base64Data = capturedImage.split(',')[1];

      let finalData = base64Data;

      // Apply compression if enabled
      if (enableCompression) {
        setIsCompressing(true);
        try {
          const result = await compressImage(base64Data, targetSizeKB);
          finalData = result.data;

          // Log compression results for monitoring
          if (result.compressedSize < result.originalSize) {
            console.log(
              `[CameraCapture] Compressed: ${Math.round(result.originalSize / 1024)}KB → ${Math.round(result.compressedSize / 1024)}KB (${Math.round((result.compressedSize / result.originalSize) * 100)}%)`
            );
          }
        } catch (error) {
          console.warn('[CameraCapture] Compression failed, using original:', error);
          // Fall back to original data if compression fails
        } finally {
          setIsCompressing(false);
        }
      }

      onCapture(finalData, capturedFile);

      // Reset
      setCapturedImage(null);
      setCapturedFile(null);
    }
  }, [capturedImage, capturedFile, onCapture, enableCompression, targetSizeKB]);

  const handleRetake = useCallback(() => {
    setCapturedImage(null);
    setCapturedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const triggerCapture = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  return (
    <div className="w-full">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptedFormats}
        capture="environment" // Mobile camera preference
        onChange={handleFileSelect}
        className="hidden"
      />

      {!capturedImage ? (
        /* Capture Button */
        <div className="space-y-3">
          <button
            type="button"
            onClick={triggerCapture}
            className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-lg"
          >
            <Camera className="w-6 h-6" />
            <span className="text-lg font-medium">{label}</span>
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="w-full px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      ) : (
        /* Preview and Confirm */
        <div className="space-y-4">
          {/* Image Preview */}
          <div className="relative rounded-lg overflow-hidden bg-gray-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={capturedImage}
              alt="Captured"
              className="w-full h-auto max-h-96 object-contain"
            />

            {/* Retake button overlay */}
            <button
              type="button"
              onClick={handleRetake}
              className="absolute top-3 right-3 p-2 bg-white rounded-full shadow-lg hover:bg-gray-100 transition-colors"
              title="Retake photo"
            >
              <X className="w-5 h-5 text-gray-700" />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleRetake}
              className="flex-1 px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
            >
              Retake
            </button>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={isCompressing}
              className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium shadow-lg disabled:opacity-70 disabled:cursor-wait"
            >
              {isCompressing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Optimizing...
                </>
              ) : (
                <>
                  <CheckCircle className="w-5 h-5" />
                  Confirm
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
