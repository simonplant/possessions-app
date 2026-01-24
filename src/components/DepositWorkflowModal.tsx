'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  Box,
  Check,
  ChevronRight,
  Loader2,
  MapPin,
  Camera,
  QrCode,
  X,
  ArrowDownToLine,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { QRScanner, QRScanResult } from '@/components/QRScanner';
import { CameraCapture } from '@/components/CameraCapture';
import { logError } from '@/lib/error-logger';

interface Container {
  id: string;
  name: string;
  type?: string | null;
  itemCount?: number;
}

interface Zone {
  zoneId: string;
  zoneName: string;
  zoneType?: string | null;
}

interface ContainerAssignment {
  containerId: string;
  containerName: string;
  zoneId?: string;
  zoneName?: string;
}

export interface DepositWorkflowModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storageUnitId: string;
  storageUnitName: string;
  zones: Zone[];
  onSuccess: () => void;
}

type WorkflowStep = 'select' | 'assign' | 'photo' | 'confirm';

/**
 * DepositWorkflowModal
 *
 * Multi-step workflow for depositing containers into a storage unit.
 * G2-001: Deposit workflow - Track what went in and where placed
 *
 * Steps:
 * 1. Select containers (scan QR or pick from list)
 * 2. Assign containers to zones
 * 3. Take photo evidence of placement
 * 4. Confirm and submit
 */
export const DepositWorkflowModal = React.memo(function DepositWorkflowModal({
  open,
  onOpenChange,
  storageUnitId,
  storageUnitName,
  zones,
  onSuccess,
}: DepositWorkflowModalProps) {
  const [step, setStep] = useState<WorkflowStep>('select');
  const [availableContainers, setAvailableContainers] = useState<Container[]>([]);
  const [selectedContainers, setSelectedContainers] = useState<ContainerAssignment[]>([]);
  const [showScanner, setShowScanner] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [evidencePhotoUrl, setEvidencePhotoUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingContainers, setIsLoadingContainers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load available containers when modal opens
  useEffect(() => {
    if (open) {
      loadAvailableContainers();
    } else {
      // Reset state when closing
      setStep('select');
      setSelectedContainers([]);
      setEvidencePhotoUrl(null);
      setNotes('');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function loadAvailableContainers() {
    setIsLoadingContainers(true);
    try {
      const response = await fetch('/api/containers');
      if (!response.ok) throw new Error('Failed to load containers');
      const data = await response.json();
      // Filter out containers already in storage (currentLocationId !== storageUnitId)
      const containers = (data.data || []).filter(
        (c: Container & { currentLocationId?: string }) => c.currentLocationId !== storageUnitId
      );
      setAvailableContainers(containers);
    } catch (err) {
      logError(err, { componentName: 'DepositWorkflowModal', userAction: 'loadContainers' });
      setError('Failed to load containers');
    } finally {
      setIsLoadingContainers(false);
    }
  }

  const handleQRScan = useCallback(
    (result: QRScanResult) => {
      setShowScanner(false);
      if (result.isAppQR && result.containerId) {
        // Find container in available list
        const container = availableContainers.find((c) => c.id === result.containerId);
        if (container) {
          // Add if not already selected
          if (!selectedContainers.some((sc) => sc.containerId === container.id)) {
            setSelectedContainers((prev) => [
              ...prev,
              { containerId: container.id, containerName: container.name },
            ]);
          }
        } else {
          setError('Container not found or already in storage');
        }
      }
    },
    [availableContainers, selectedContainers]
  );

  const handleSelectContainer = useCallback(
    (container: Container) => {
      if (!selectedContainers.some((sc) => sc.containerId === container.id)) {
        setSelectedContainers((prev) => [
          ...prev,
          { containerId: container.id, containerName: container.name },
        ]);
      }
    },
    [selectedContainers]
  );

  const handleRemoveContainer = useCallback((containerId: string) => {
    setSelectedContainers((prev) => prev.filter((sc) => sc.containerId !== containerId));
  }, []);

  const handleAssignZone = useCallback((containerId: string, zoneId: string, zoneName: string) => {
    setSelectedContainers((prev) =>
      prev.map((sc) => (sc.containerId === containerId ? { ...sc, zoneId, zoneName } : sc))
    );
  }, []);

  const handlePhotoCapture = useCallback(async (imageData: string, file: File) => {
    setShowCamera(false);
    try {
      // Upload the photo
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error('Failed to upload photo');
      const data = await response.json();
      setEvidencePhotoUrl(data.url || data.data?.url);
    } catch (err) {
      logError(err, { componentName: 'DepositWorkflowModal', userAction: 'uploadPhoto' });
      setError('Failed to upload photo');
    }
  }, []);

  const handleSubmit = async () => {
    if (selectedContainers.length === 0) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`/api/storage-units/${storageUnitId}/deposit-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containers: selectedContainers.map((sc) => ({
            containerId: sc.containerId,
            zoneId: sc.zoneId,
          })),
          evidencePhotoUrl,
          notes: notes.trim() || undefined,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to deposit containers');
      }

      onSuccess();
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to deposit containers';
      setError(message);
      logError(err, { componentName: 'DepositWorkflowModal', userAction: 'submitDeposit' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const canProceedToAssign = selectedContainers.length > 0;
  const canProceedToPhoto = selectedContainers.length > 0;
  const canProceedToConfirm = selectedContainers.length > 0;

  const renderStepIndicator = () => (
    <div className="flex items-center justify-center gap-2 mb-6">
      {(['select', 'assign', 'photo', 'confirm'] as const).map((s, i) => (
        <React.Fragment key={s}>
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
              step === s
                ? 'bg-primary text-primary-foreground'
                : ['select', 'assign', 'photo', 'confirm'].indexOf(step) > i
                  ? 'bg-primary/20 text-primary'
                  : 'bg-muted text-muted-foreground'
            }`}
          >
            {i + 1}
          </div>
          {i < 3 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </React.Fragment>
      ))}
    </div>
  );

  const renderSelectStep = () => (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setShowScanner(true)} className="flex-1">
          <QrCode className="h-4 w-4 mr-2" />
          Scan Container
        </Button>
      </div>

      {isLoadingContainers ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : availableContainers.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <Box className="h-12 w-12 mx-auto mb-2 opacity-50" />
          <p>No containers available to deposit</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          <p className="text-sm text-muted-foreground">Or select from list:</p>
          {availableContainers.map((container) => {
            const isSelected = selectedContainers.some((sc) => sc.containerId === container.id);
            return (
              <Card
                key={container.id}
                className={`cursor-pointer transition-colors ${isSelected ? 'border-primary bg-primary/5' : 'hover:bg-accent/50'}`}
                onClick={() => (isSelected ? handleRemoveContainer(container.id) : handleSelectContainer(container))}
              >
                <CardContent className="p-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Box className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">{container.name}</p>
                      {container.type && (
                        <p className="text-sm text-muted-foreground capitalize">{container.type}</p>
                      )}
                    </div>
                  </div>
                  {isSelected && <Check className="h-5 w-5 text-primary" />}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {selectedContainers.length > 0 && (
        <div className="bg-muted/50 rounded-lg p-3">
          <p className="text-sm font-medium mb-2">
            Selected ({selectedContainers.length}):
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedContainers.map((sc) => (
              <span
                key={sc.containerId}
                className="inline-flex items-center gap-1 bg-primary/10 text-primary px-2 py-1 rounded text-sm"
              >
                {sc.containerName}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveContainer(sc.containerId);
                  }}
                  className="hover:bg-primary/20 rounded p-0.5"
                  aria-label={`Remove ${sc.containerName}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderAssignStep = () => (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Assign each container to a zone (optional):
      </p>
      {selectedContainers.map((sc) => (
        <Card key={sc.containerId}>
          <CardContent className="p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Box className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{sc.containerName}</span>
              </div>
            </div>
            <select
              value={sc.zoneId || ''}
              onChange={(e) => {
                const zone = zones.find((z) => z.zoneId === e.target.value);
                handleAssignZone(sc.containerId, e.target.value, zone?.zoneName || '');
              }}
              className="w-full px-3 py-2 border rounded-md text-sm"
            >
              <option value="">No zone (directly in unit)</option>
              {zones.map((zone) => (
                <option key={zone.zoneId} value={zone.zoneId}>
                  {zone.zoneName} {zone.zoneType ? `(${zone.zoneType})` : ''}
                </option>
              ))}
            </select>
          </CardContent>
        </Card>
      ))}
    </div>
  );

  const renderPhotoStep = () => (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Take a photo showing where the containers are placed (optional but recommended):
      </p>
      {evidencePhotoUrl ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={evidencePhotoUrl}
            alt="Placement evidence"
            className="w-full h-48 object-cover rounded-lg"
          />
          <Button
            variant="secondary"
            size="sm"
            className="absolute bottom-2 right-2"
            onClick={() => setShowCamera(true)}
          >
            <Camera className="h-4 w-4 mr-2" />
            Retake
          </Button>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setShowCamera(true)} className="w-full h-32">
          <Camera className="h-6 w-6 mr-2" />
          Take Photo
        </Button>
      )}
      <div>
        <label className="text-sm font-medium mb-1 block">Notes (optional)</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Any additional notes about this deposit..."
          className="w-full px-3 py-2 border rounded-md text-sm min-h-[80px]"
        />
      </div>
    </div>
  );

  const renderConfirmStep = () => (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          <div>
            <p className="text-sm text-muted-foreground">Storage Unit</p>
            <p className="font-medium">{storageUnitName}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">
              Containers ({selectedContainers.length})
            </p>
            <ul className="mt-1 space-y-1">
              {selectedContainers.map((sc) => (
                <li key={sc.containerId} className="flex items-center gap-2 text-sm">
                  <Box className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{sc.containerName}</span>
                  {sc.zoneName && (
                    <>
                      <ChevronRight className="h-3 w-3 text-muted-foreground" />
                      <span className="text-muted-foreground flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {sc.zoneName}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {evidencePhotoUrl && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Evidence Photo</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={evidencePhotoUrl}
                alt="Placement evidence"
                className="w-full h-24 object-cover rounded-lg"
              />
            </div>
          )}
          {notes && (
            <div>
              <p className="text-sm text-muted-foreground">Notes</p>
              <p className="text-sm">{notes}</p>
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        All items in these containers will be marked as STORED.
      </p>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowDownToLine className="h-5 w-5" />
            Deposit to Storage
          </DialogTitle>
          <DialogDescription>
            {step === 'select' && 'Select containers to deposit'}
            {step === 'assign' && 'Assign containers to zones'}
            {step === 'photo' && 'Capture placement evidence'}
            {step === 'confirm' && 'Review and confirm deposit'}
          </DialogDescription>
        </DialogHeader>

        {renderStepIndicator()}

        {error && (
          <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md">{error}</div>
        )}

        <div className="py-2">
          {step === 'select' && renderSelectStep()}
          {step === 'assign' && renderAssignStep()}
          {step === 'photo' && renderPhotoStep()}
          {step === 'confirm' && renderConfirmStep()}
        </div>

        <DialogFooter className="flex-row gap-2 sm:justify-between">
          {step !== 'select' && (
            <Button
              variant="outline"
              onClick={() => {
                const steps: WorkflowStep[] = ['select', 'assign', 'photo', 'confirm'];
                const currentIndex = steps.indexOf(step);
                if (currentIndex > 0) setStep(steps[currentIndex - 1]);
              }}
            >
              Back
            </Button>
          )}
          <div className="flex gap-2 ml-auto">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {step === 'select' && (
              <Button onClick={() => setStep('assign')} disabled={!canProceedToAssign}>
                Next
              </Button>
            )}
            {step === 'assign' && (
              <Button onClick={() => setStep('photo')} disabled={!canProceedToPhoto}>
                Next
              </Button>
            )}
            {step === 'photo' && (
              <Button onClick={() => setStep('confirm')} disabled={!canProceedToConfirm}>
                Review
              </Button>
            )}
            {step === 'confirm' && (
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Depositing...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-2" />
                    Confirm Deposit
                  </>
                )}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>

      {showScanner && (
        <QRScanner onScan={handleQRScan} onClose={() => setShowScanner(false)} />
      )}

      {showCamera && (
        <div className="fixed inset-0 z-[60] bg-background">
          <CameraCapture
            onCapture={handlePhotoCapture}
            onCancel={() => setShowCamera(false)}
            label="Capture placement"
          />
        </div>
      )}
    </Dialog>
  );
});

DepositWorkflowModal.displayName = 'DepositWorkflowModal';
