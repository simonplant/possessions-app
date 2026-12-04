'use client';

import { useState, useRef, useCallback } from 'react';
import { FileText, Upload, X, Loader2, CheckCircle, Camera, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { FILE_KINDS, type FileKind } from '@/db/schema/item-files';
import type { ItemFile } from '@/domain/types';

interface DocumentUploadProps {
  itemId: string;
  onUploadComplete?: (file: ItemFile) => void;
  onCancel?: () => void;
}

const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,image/heic,application/pdf';
const MAX_SIZE_MB = 10;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  photo: 'Photo',
  receipt: 'Receipt',
  warranty: 'Warranty',
  manual: 'Manual',
  other: 'Other',
};

export function DocumentUpload({ itemId, onUploadComplete, onCancel }: DocumentUploadProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [kind, setKind] = useState<FileKind>('receipt');
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > MAX_SIZE_BYTES) {
      setError(`File too large. Maximum size is ${MAX_SIZE_MB}MB`);
      return;
    }
    if (!ACCEPTED_TYPES.split(',').includes(file.type)) {
      setError('Invalid file type. Please upload an image (JPEG, PNG, WebP, HEIC) or PDF.');
      return;
    }
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => setPreview(event.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setPreview(null);
    }
  }, []);

  const handleClear = useCallback(() => {
    setSelectedFile(null);
    setPreview(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleUpload = useCallback(async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('kind', kind);
      const response = await fetch(`/api/items/${itemId}/documents`, {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload failed');
      }
      const { data } = await response.json();
      onUploadComplete?.(data);
      handleClear();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }, [selectedFile, kind, itemId, onUploadComplete, handleClear]);

  const triggerFileSelect = useCallback(() => fileInputRef.current?.click(), []);

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        onChange={handleFileSelect}
        className="hidden"
      />

      {error && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive rounded-lg">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {!selectedFile ? (
        <div className="space-y-3">
          <div
            onClick={triggerFileSelect}
            className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center cursor-pointer hover:border-muted-foreground/50 transition-colors"
          >
            <div className="flex flex-col items-center gap-3">
              <div className="p-3 bg-muted rounded-full">
                <Upload className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-medium">Upload File</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Photo, receipt, warranty or manual
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  JPEG, PNG, WebP, HEIC or PDF (max {MAX_SIZE_MB}MB)
                </p>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={triggerFileSelect}>
              <Camera className="h-4 w-4 mr-2" />
              Take Photo
            </Button>
            <Button type="button" variant="outline" className="flex-1" onClick={triggerFileSelect}>
              <FileText className="h-4 w-4 mr-2" />
              Choose File
            </Button>
          </div>

          {onCancel && (
            <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative rounded-lg overflow-hidden bg-muted">
            {preview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="File preview" className="w-full h-auto max-h-64 object-contain" />
              </>
            ) : (
              <div className="flex items-center justify-center h-32 bg-muted">
                <div className="text-center">
                  <FileText className="h-12 w-12 mx-auto text-muted-foreground" />
                  <p className="text-sm text-muted-foreground mt-2">PDF Document</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleClear}
              className="absolute top-2 right-2 p-1.5 bg-background/80 backdrop-blur-sm rounded-full hover:bg-background transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground truncate">{selectedFile.name}</p>
            <p>{(selectedFile.size / 1024).toFixed(1)} KB</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="fileKind">Kind</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as FileKind)}>
              <SelectTrigger id="fileKind">
                <SelectValue placeholder="Select kind" />
              </SelectTrigger>
              <SelectContent>
                {FILE_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {FILE_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={handleClear}
              disabled={isUploading}
            >
              Change
            </Button>
            <Button type="button" className="flex-1" onClick={handleUpload} disabled={isUploading}>
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Upload
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
