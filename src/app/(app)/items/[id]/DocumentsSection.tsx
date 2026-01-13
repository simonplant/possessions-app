'use client';

import { useState, useCallback } from 'react';
import Image from 'next/image';
import {
  FileText,
  Receipt,
  Shield,
  Book,
  FileQuestion,
  Plus,
  Trash2,
  Loader2,
  ScanText,
  Calendar,
  Store,
  DollarSign,
  ExternalLink,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { DocumentUpload, type UploadedDocument } from '@/components/DocumentUpload';
import type { Document, OcrExtractedData } from '@/db/schema';

interface DocumentsSectionProps {
  itemId: string;
  initialDocuments: Document[];
}

const DOCUMENT_TYPE_ICONS: Record<string, typeof FileText> = {
  receipt: Receipt,
  warranty: Shield,
  manual: Book,
  invoice: FileText,
  other: FileQuestion,
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  receipt: 'Receipt',
  warranty: 'Warranty',
  manual: 'Manual',
  invoice: 'Invoice',
  other: 'Document',
};

export function DocumentsSection({ itemId, initialDocuments }: DocumentsSectionProps) {
  const [documents, setDocuments] = useState<Document[]>(initialDocuments);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [ocrLoadingId, setOcrLoadingId] = useState<string | null>(null);

  const handleUploadComplete = useCallback((newDoc: UploadedDocument) => {
    // Convert API response to full Document type for state
    const fullDoc: Document = {
      id: newDoc.id,
      userId: '', // Not needed for display
      itemId,
      documentType: newDoc.documentType,
      fileUrl: newDoc.fileUrl,
      thumbnailUrl: newDoc.thumbnailUrl ?? null,
      fileName: newDoc.fileName ?? null,
      mimeType: newDoc.mimeType,
      fileSize: newDoc.fileSize,
      ocrData: null,
      ocrProcessedAt: null,
      description: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    setDocuments((prev) => [fullDoc, ...prev]);
    setIsUploadOpen(false);
  }, [itemId]);

  const handleDelete = useCallback(
    async (documentId: string) => {
      if (!confirm('Are you sure you want to delete this document?')) return;

      setDeletingId(documentId);
      try {
        const response = await fetch(`/api/items/${itemId}/documents`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentId }),
        });

        if (response.ok) {
          setDocuments((prev) => prev.filter((d) => d.id !== documentId));
        }
      } finally {
        setDeletingId(null);
      }
    },
    [itemId]
  );

  const handleRunOcr = useCallback(
    async (documentId: string) => {
      setOcrLoadingId(documentId);
      try {
        const response = await fetch(`/api/items/${itemId}/documents/ocr`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentId }),
        });

        if (response.ok) {
          const { data } = await response.json();
          setDocuments((prev) =>
            prev.map((d) => (d.id === documentId ? { ...d, ocrData: data.ocrData } : d))
          );
        }
      } finally {
        setOcrLoadingId(null);
      }
    },
    [itemId]
  );

  const formatDate = (dateStr: string | undefined) => {
    if (!dateStr) return null;
    try {
      return new Date(dateStr).toLocaleDateString();
    } catch {
      return dateStr;
    }
  };

  const formatAmount = (amount: number | undefined, currency?: string) => {
    if (amount === undefined) return null;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
    }).format(amount);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-lg">Documents</CardTitle>
        <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Add Document
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Upload Document</DialogTitle>
            </DialogHeader>
            <DocumentUpload
              itemId={itemId}
              onUploadComplete={handleUploadComplete}
              onCancel={() => setIsUploadOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No documents attached</p>
            <p className="text-sm mt-1">Add receipts, warranties, or manuals</p>
          </div>
        ) : (
          <div className="space-y-4">
            {documents.map((doc) => {
              const Icon = DOCUMENT_TYPE_ICONS[doc.documentType] || FileText;
              const ocrData = doc.ocrData as OcrExtractedData | null;
              const isPdf = doc.mimeType === 'application/pdf';
              const hasOcrData = ocrData && Object.keys(ocrData).some((k) => k !== 'confidence');

              return (
                <div
                  key={doc.id}
                  className="border rounded-lg p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    {/* Thumbnail or icon */}
                    <div className="flex-shrink-0">
                      {doc.thumbnailUrl && !isPdf ? (
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <Image
                            src={doc.thumbnailUrl}
                            alt={doc.fileName || 'Document'}
                            width={64}
                            height={64}
                            className="rounded border object-cover"
                          />
                        </a>
                      ) : (
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center w-16 h-16 bg-muted rounded border"
                        >
                          <Icon className="h-8 w-8 text-muted-foreground" />
                        </a>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="secondary" className="text-xs">
                          {DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}
                        </Badge>
                        {isPdf && (
                          <Badge variant="outline" className="text-xs">
                            PDF
                          </Badge>
                        )}
                      </div>
                      {doc.fileName && (
                        <p className="text-sm font-medium mt-1 truncate">{doc.fileName}</p>
                      )}
                      {doc.description && (
                        <p className="text-sm text-muted-foreground mt-1">{doc.description}</p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        Added {new Date(doc.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        asChild
                        title="Open document"
                      >
                        <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                      {!isPdf && !hasOcrData && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRunOcr(doc.id)}
                          disabled={ocrLoadingId === doc.id}
                          title="Extract data with OCR"
                        >
                          {ocrLoadingId === doc.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ScanText className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(doc.id)}
                        disabled={deletingId === doc.id}
                        title="Delete document"
                        className="text-destructive hover:text-destructive"
                      >
                        {deletingId === doc.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* OCR extracted data */}
                  {hasOcrData && (
                    <div className="bg-muted/50 rounded-lg p-3 space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Extracted Data
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {ocrData.purchaseDate && (
                          <div className="flex items-center gap-2">
                            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{formatDate(ocrData.purchaseDate)}</span>
                          </div>
                        )}
                        {ocrData.storeName && (
                          <div className="flex items-center gap-2">
                            <Store className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="truncate">{ocrData.storeName}</span>
                          </div>
                        )}
                        {ocrData.amount !== undefined && (
                          <div className="flex items-center gap-2">
                            <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{formatAmount(ocrData.amount, ocrData.currency)}</span>
                          </div>
                        )}
                        {ocrData.warrantyExpiry && (
                          <div className="flex items-center gap-2">
                            <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>Expires {formatDate(ocrData.warrantyExpiry)}</span>
                          </div>
                        )}
                      </div>
                      {ocrData.confidence !== undefined && (
                        <p className="text-xs text-muted-foreground">
                          Confidence: {Math.round(ocrData.confidence * 100)}%
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
