'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { logError } from '@/lib/error-logger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Trash2, DollarSign, Heart, Package, HelpCircle, ArrowLeft, Check } from 'lucide-react';

// Disposal types matching the acceptance criteria
export type DisposalType = 'sold' | 'donated' | 'discarded' | 'other';

interface DisposeFlowProps {
  itemId: string;
  itemName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialListingPrice?: string | null;
}

type FlowStep = 'type-selection' | 'details' | 'confirmation';

export function DisposeFlow({
  itemId,
  itemName,
  isOpen,
  onClose,
  onSuccess,
  initialListingPrice,
}: DisposeFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<FlowStep>('type-selection');
  const [disposalType, setDisposalType] = useState<DisposalType | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Form fields
  const [salePrice, setSalePrice] = useState(initialListingPrice || '');
  const [recipient, setRecipient] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setStep('type-selection');
    setDisposalType(null);
    setSalePrice(initialListingPrice || '');
    setRecipient('');
    setReason('');
    setNotes('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleTypeSelect = (type: DisposalType) => {
    setDisposalType(type);
    setStep('details');
  };

  const handleBack = () => {
    if (step === 'details') {
      setStep('type-selection');
    } else if (step === 'confirmation') {
      setStep('details');
    }
  };

  const handleContinue = () => {
    if (step === 'details') {
      setStep('confirmation');
    }
  };

  const getEndpoint = (): string => {
    switch (disposalType) {
      case 'sold':
        return `/api/items/${itemId}/sold`;
      case 'donated':
        return `/api/items/${itemId}/donate`;
      case 'discarded':
      case 'other':
      default:
        return `/api/items/${itemId}/dispose`;
    }
  };

  const getRequestBody = (): Record<string, unknown> => {
    switch (disposalType) {
      case 'sold':
        return {
          notes:
            [salePrice && `Sold for $${salePrice}`, notes].filter(Boolean).join('. ') || undefined,
        };
      case 'donated':
        return {
          recipient: recipient || undefined,
          notes: notes || undefined,
        };
      case 'discarded':
        return {
          reason: reason || undefined,
          notes: notes || undefined,
        };
      case 'other':
        return {
          reason: reason || 'Other',
          notes: notes || undefined,
        };
      default:
        return {};
    }
  };

  const handleConfirm = async () => {
    if (!disposalType) return;

    setIsLoading(true);
    try {
      const response = await fetch(getEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(getRequestBody()),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to process item removal');
      }

      handleClose();
      onSuccess?.();
      router.refresh();
    } catch (error) {
      logError(error, {
        componentName: 'DisposeFlow',
        userAction: 'confirmDisposal',
        metadata: { itemId, disposalType },
      });
      alert(error instanceof Error ? error.message : 'Failed to process item removal');
    } finally {
      setIsLoading(false);
    }
  };

  const getTypeIcon = (type: DisposalType) => {
    switch (type) {
      case 'sold':
        return <DollarSign className="h-5 w-5" aria-hidden="true" />;
      case 'donated':
        return <Heart className="h-5 w-5" aria-hidden="true" />;
      case 'discarded':
        return <Trash2 className="h-5 w-5" aria-hidden="true" />;
      case 'other':
        return <HelpCircle className="h-5 w-5" aria-hidden="true" />;
    }
  };

  const getTypeLabel = (type: DisposalType) => {
    switch (type) {
      case 'sold':
        return 'Sold';
      case 'donated':
        return 'Donated';
      case 'discarded':
        return 'Discarded';
      case 'other':
        return 'Other';
    }
  };

  const getTypeDescription = (type: DisposalType) => {
    switch (type) {
      case 'sold':
        return 'Item was sold for money';
      case 'donated':
        return 'Item was given away to charity or person';
      case 'discarded':
        return 'Item was thrown away or recycled';
      case 'other':
        return 'Item left your possession another way';
    }
  };

  const getConfirmationSummary = () => {
    switch (disposalType) {
      case 'sold':
        return `Sold for $${parseFloat(salePrice || '0').toLocaleString()}`;
      case 'donated':
        return recipient ? `Donated to ${recipient}` : 'Donated';
      case 'discarded':
        return reason ? `Discarded: ${reason}` : 'Discarded';
      case 'other':
        return reason ? `Removed: ${reason}` : 'Removed (other)';
      default:
        return '';
    }
  };

  const canContinue = () => {
    switch (disposalType) {
      case 'sold':
        return salePrice && parseFloat(salePrice) >= 0;
      case 'donated':
      case 'discarded':
      case 'other':
        return true; // Details are optional
      default:
        return false;
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        className="sm:max-w-md"
        aria-describedby="dispose-flow-description"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {step !== 'type-selection' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBack}
                className="min-h-[44px] min-w-[44px] -ml-2 mr-1"
                aria-label="Go back"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            <Package className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            Remove Item
          </DialogTitle>
          <DialogDescription id="dispose-flow-description">
            {step === 'type-selection' && `How are you removing "${itemName}" from your inventory?`}
            {step === 'details' && `Enter details for ${getTypeLabel(disposalType!)}`}
            {step === 'confirmation' && 'Review and confirm removal'}
          </DialogDescription>
        </DialogHeader>

        {/* Step 1: Type Selection */}
        {step === 'type-selection' && (
          <div className="grid grid-cols-2 gap-3 py-4" role="radiogroup" aria-label="Disposal type">
            {(['sold', 'donated', 'discarded', 'other'] as DisposalType[]).map((type) => (
              <button
                key={type}
                onClick={() => handleTypeSelect(type)}
                className="min-h-[88px] flex flex-col items-center justify-center gap-2 p-4 border rounded-lg hover:bg-accent/50 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors"
                role="radio"
                aria-checked={disposalType === type}
                aria-label={`${getTypeLabel(type)}: ${getTypeDescription(type)}`}
              >
                <div
                  className={`p-2 rounded-full ${
                    type === 'sold'
                      ? 'bg-green-100 text-green-700'
                      : type === 'donated'
                        ? 'bg-pink-100 text-pink-700'
                        : type === 'discarded'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {getTypeIcon(type)}
                </div>
                <span className="font-medium text-sm">{getTypeLabel(type)}</span>
              </button>
            ))}
          </div>
        )}

        {/* Step 2: Details Entry */}
        {step === 'details' && disposalType && (
          <div className="space-y-4 py-4">
            {disposalType === 'sold' && (
              <div className="space-y-2">
                <Label htmlFor="sale-price">Sale Price *</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    $
                  </span>
                  <Input
                    id="sale-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="0.00"
                    className="pl-7 min-h-[44px]"
                    aria-describedby="sale-price-hint"
                    autoFocus
                  />
                </div>
                {initialListingPrice && (
                  <p id="sale-price-hint" className="text-xs text-muted-foreground">
                    Listed for ${parseFloat(initialListingPrice).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            {disposalType === 'donated' && (
              <div className="space-y-2">
                <Label htmlFor="recipient">Recipient (optional)</Label>
                <Input
                  id="recipient"
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Charity, person, organization..."
                  className="min-h-[44px]"
                  autoFocus
                />
              </div>
            )}

            {(disposalType === 'discarded' || disposalType === 'other') && (
              <div className="space-y-2">
                <Label htmlFor="reason">Reason (optional)</Label>
                <Input
                  id="reason"
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    disposalType === 'discarded'
                      ? 'Broken, expired, recycled...'
                      : 'Lost, destroyed, given away...'
                  }
                  className="min-h-[44px]"
                  autoFocus
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="notes">Additional Notes (optional)</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any additional details..."
                className="min-h-[88px] resize-none"
              />
            </div>
          </div>
        )}

        {/* Step 3: Confirmation */}
        {step === 'confirmation' && disposalType && (
          <div className="py-4 space-y-4">
            <div className="bg-muted/50 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-full ${
                    disposalType === 'sold'
                      ? 'bg-green-100 text-green-700'
                      : disposalType === 'donated'
                        ? 'bg-pink-100 text-pink-700'
                        : disposalType === 'discarded'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {getTypeIcon(disposalType)}
                </div>
                <div>
                  <p className="font-medium">{itemName}</p>
                  <p className="text-sm text-muted-foreground">{getConfirmationSummary()}</p>
                </div>
              </div>

              {notes && (
                <div className="pt-2 border-t">
                  <p className="text-xs text-muted-foreground">Notes:</p>
                  <p className="text-sm">{notes}</p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 rounded-lg p-3">
              <Trash2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              <p>This item will be moved to your Archive section.</p>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={isLoading}
            className="min-h-[44px]"
          >
            Cancel
          </Button>

          {step === 'details' && (
            <Button
              onClick={handleContinue}
              disabled={!canContinue() || isLoading}
              className="min-h-[44px]"
            >
              Continue
            </Button>
          )}

          {step === 'confirmation' && (
            <Button
              onClick={handleConfirm}
              disabled={isLoading}
              variant={disposalType === 'discarded' ? 'destructive' : 'default'}
              className="min-h-[44px]"
            >
              {isLoading ? (
                'Processing...'
              ) : (
                <>
                  <Check className="h-4 w-4 mr-2" aria-hidden="true" />
                  Confirm Removal
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
