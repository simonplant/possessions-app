'use client';

import { useState, useCallback } from 'react';
import Image from 'next/image';
import { FileText, Plus, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DocumentUpload, FILE_KIND_LABELS } from '@/components/DocumentUpload';
import type { ItemFile } from '@/domain/types';

interface DocumentsSectionProps {
  itemId: string;
  initialFiles: ItemFile[];
}

/** The item's photos and documents, served by GET /api/files/[id]. */
export function DocumentsSection({ itemId, initialFiles }: DocumentsSectionProps) {
  const [files, setFiles] = useState<ItemFile[]>(initialFiles);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const handleUploadComplete = useCallback((file: ItemFile) => {
    setFiles((prev) => [file, ...prev]);
    setIsUploadOpen(false);
  }, []);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-lg">Photos &amp; documents</CardTitle>
        <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Add File
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Upload File</DialogTitle>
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
        {files.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No files attached</p>
            <p className="text-sm mt-1">Add photos, receipts, warranties or manuals</p>
          </div>
        ) : (
          <div className="space-y-4">
            {files.map((file) => (
              <div key={file.id} className="border rounded-lg p-4 flex items-start gap-3">
                <a
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-shrink-0 flex items-center justify-center w-16 h-16 bg-muted rounded border overflow-hidden"
                >
                  {file.thumbnailUrl ? (
                    <Image
                      src={file.thumbnailUrl}
                      alt={file.filename ?? FILE_KIND_LABELS[file.kind]}
                      width={64}
                      height={64}
                      unoptimized
                      className="w-16 h-16 object-cover"
                    />
                  ) : (
                    <FileText className="h-8 w-8 text-muted-foreground" />
                  )}
                </a>
                <div className="flex-1 min-w-0">
                  <Badge variant="secondary" className="text-xs">
                    {FILE_KIND_LABELS[file.kind]}
                  </Badge>
                  {file.filename && <p className="text-sm font-medium mt-1 truncate">{file.filename}</p>}
                  <p className="text-xs text-muted-foreground mt-1">
                    Added {new Date(file.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Button variant="ghost" size="icon" asChild title="Open file">
                  <a href={file.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
