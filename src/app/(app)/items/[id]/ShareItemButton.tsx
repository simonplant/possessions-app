'use client';

import { useState } from 'react';
import { Share2, Copy, Check, Download, Link, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { logError } from '@/lib/error-logger';

interface ShareItemButtonProps {
  itemId: string;
  itemName: string;
}

type SharePurpose = 'buyer' | 'insurer' | 'appraisal' | 'other';

export function ShareItemButton({ itemId, itemName }: ShareItemButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [purpose, setPurpose] = useState<SharePurpose>('buyer');
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [includeLocation, setIncludeLocation] = useState(false);

  const handleCreateShare = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/items/${itemId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose,
          expiresInHours,
          includePhotos: true,
          includeValue: true,
          includeLocation,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create share');
      }

      const { data } = await response.json();
      setShareUrl(data.shareUrl);
    } catch (error) {
      logError(error, { componentName: 'ShareItemButton', userAction: 'createShare' });
      alert(error instanceof Error ? error.message : 'Failed to create share');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      logError(error, { componentName: 'ShareItemButton', userAction: 'copyLink' });
    }
  };

  const handleDownloadPDF = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/items/${itemId}/share/pdf`);

      if (!response.ok) {
        throw new Error('Failed to generate PDF');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${itemName.replace(/[^a-zA-Z0-9]/g, '_')}_proof.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      logError(error, { componentName: 'ShareItemButton', userAction: 'downloadPDF' });
      alert('Failed to generate PDF');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    setShareUrl(null);
    setCopied(false);
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="gap-2"
      >
        <Share2 className="h-4 w-4" />
        Share
      </Button>

      {/* Share Dialog */}
      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-background rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium">Share Item</h3>
              <button
                onClick={handleClose}
                className="p-1 hover:bg-muted rounded-md"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!shareUrl ? (
              // Share Options Form
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Create a shareable link for &quot;{itemName}&quot; to share with buyers,
                  insurers, or appraisers.
                </p>

                {/* Purpose */}
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Share Purpose
                  </label>
                  <select
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value as SharePurpose)}
                    className="w-full px-3 py-2 border border-border rounded-md"
                  >
                    <option value="buyer">Buyer (proof of ownership)</option>
                    <option value="insurer">Insurer (for claims)</option>
                    <option value="appraisal">Appraisal (valuation)</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                {/* Expiration */}
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Link Expires In
                  </label>
                  <select
                    value={expiresInHours}
                    onChange={(e) => setExpiresInHours(parseInt(e.target.value))}
                    className="w-full px-3 py-2 border border-border rounded-md"
                  >
                    <option value={24}>24 hours</option>
                    <option value={72}>3 days</option>
                    <option value={168}>1 week</option>
                    <option value={720}>30 days</option>
                  </select>
                </div>

                {/* Options */}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={includeLocation}
                      onChange={(e) => setIncludeLocation(e.target.checked)}
                      className="rounded border-border"
                    />
                    <span>Include location information</span>
                  </label>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <Button
                    onClick={handleCreateShare}
                    disabled={isLoading}
                    className="flex-1 gap-2"
                  >
                    <Link className="h-4 w-4" />
                    {isLoading ? 'Creating...' : 'Create Share Link'}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleDownloadPDF}
                    disabled={isLoading}
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" />
                    PDF
                  </Button>
                </div>
              </div>
            ) : (
              // Share Link Created
              <div className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-sm text-green-800 font-medium mb-2">
                    Share link created!
                  </p>
                  <p className="text-xs text-green-600">
                    Expires in {expiresInHours} hours
                  </p>
                </div>

                {/* Link Display */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={shareUrl}
                    readOnly
                    className="flex-1 px-3 py-2 border border-border rounded-md bg-muted text-sm"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopyLink}
                    className="gap-1"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4 text-green-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>

                {/* Share via options */}
                <div className="pt-2 border-t">
                  <p className="text-xs text-muted-foreground mb-3">Or share via:</p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const subject = encodeURIComponent(`Item Proof: ${itemName}`);
                        const body = encodeURIComponent(
                          `Here is the proof for ${itemName}:\n\n${shareUrl}`
                        );
                        window.open(`mailto:?subject=${subject}&body=${body}`);
                      }}
                    >
                      Email
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const text = encodeURIComponent(
                          `Item Proof: ${itemName}\n${shareUrl}`
                        );
                        window.open(`sms:?body=${text}`);
                      }}
                    >
                      SMS
                    </Button>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setShareUrl(null)}
                    className="flex-1"
                  >
                    Create Another Link
                  </Button>
                  <Button onClick={handleClose} className="flex-1">
                    Done
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
