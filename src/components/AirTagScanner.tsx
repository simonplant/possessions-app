'use client';

/**
 * AirTag Scanner Component
 *
 * Provides UI for scanning and linking AirTags to items/containers.
 * Includes FindMy integration for iOS users.
 *
 * HW-009: AirTag SDK integration - Apple tracker support
 */

import { useCallback } from 'react';
import {
  Radio,
  Bluetooth,
  BluetoothSearching,
  MapPin,
  ExternalLink,
  AlertCircle,
  X,
  Signal,
  SignalLow,
  SignalMedium,
  SignalHigh,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAirTag, useAirTagProximity, formatDeviceType } from '@/hooks/useAirTag';
import type { DiscoveredAirTag } from '@/services/airtag';

/**
 * Props for AirTagScanner
 */
interface AirTagScannerProps {
  /** Callback when an AirTag is selected for linking */
  onAirTagSelect?: (device: DiscoveredAirTag) => void;
  /** Whether to show the device list */
  showDeviceList?: boolean;
  /** Custom scan duration in ms */
  scanDuration?: number;
  /** Whether to only show AirTags (vs all Apple devices) */
  airTagsOnly?: boolean;
}

/**
 * AirTag Scanner Component
 *
 * Scans for nearby AirTags and provides UI for linking them
 * to items or containers.
 */
export function AirTagScanner({
  onAirTagSelect,
  showDeviceList = true,
  scanDuration = 10000,
  airTagsOnly = false,
}: AirTagScannerProps) {
  const {
    availability,
    isReady,
    isScanning,
    error,
    discoveredAirTags,
    platformNotes,
    startScan,
    openFindMy,
    clearDevices,
    clearError,
  } = useAirTag();

  const handleScan = useCallback(async () => {
    clearError();
    await startScan({ duration: scanDuration, airTagsOnly });
  }, [startScan, clearError, scanDuration, airTagsOnly]);

  const handleOpenFindMy = useCallback(async () => {
    await openFindMy('items');
  }, [openFindMy]);

  // Loading state
  if (!isReady) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="flex items-center gap-2 text-muted-foreground">
            <BluetoothSearching className="h-5 w-5 animate-pulse" />
            <span>Initializing AirTag scanner...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // AirTag features not available
  if (!availability?.isAvailable) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="p-4 bg-muted rounded-full">
              <Bluetooth className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <h3 className="font-medium">AirTag Features Unavailable</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {availability?.statusMessage ||
                  'Bluetooth is required to detect AirTags.'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Radio className="h-5 w-5" />
            Find AirTags
          </CardTitle>
          <div className="flex items-center gap-2">
            {availability.canOpenFindMy && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenFindMy}
                className="min-h-[44px]"
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Open FindMy
              </Button>
            )}
            {discoveredAirTags.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearDevices}
                className="min-h-[44px]"
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Error display */}
        {error && (
          <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive rounded-lg">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <p className="text-sm flex-1">{error}</p>
            <Button
              variant="ghost"
              size="icon"
              onClick={clearError}
              className="min-h-[44px] min-w-[44px]"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Scan controls */}
        <div className="flex gap-2">
          <Button
            onClick={handleScan}
            disabled={isScanning}
            className="flex-1 min-h-[44px]"
            aria-label={isScanning ? 'Scanning for AirTags' : 'Start scanning for AirTags'}
          >
            {isScanning ? (
              <>
                <BluetoothSearching className="h-4 w-4 mr-2 animate-pulse" />
                Scanning...
              </>
            ) : (
              <>
                <Radio className="h-4 w-4 mr-2" />
                Scan for AirTags
              </>
            )}
          </Button>
        </div>

        {/* Scanning indicator */}
        {isScanning && (
          <div className="flex items-center justify-center py-4">
            <div className="flex items-center gap-3 text-primary">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                <BluetoothSearching className="h-8 w-8 relative" />
              </div>
              <span className="text-sm">Searching for nearby AirTags...</span>
            </div>
          </div>
        )}

        {/* Device list */}
        {showDeviceList && discoveredAirTags.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">
              Found {discoveredAirTags.length} Apple device
              {discoveredAirTags.length !== 1 ? 's' : ''}
            </h4>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {discoveredAirTags.map((device) => (
                <DiscoveredAirTagCard
                  key={device.deviceId}
                  device={device}
                  onSelect={onAirTagSelect}
                  canOpenFindMy={availability.canOpenFindMy}
                  onOpenFindMy={handleOpenFindMy}
                />
              ))}
            </div>
          </div>
        )}

        {/* Empty state after scan */}
        {!isScanning && showDeviceList && discoveredAirTags.length === 0 && (
          <div className="text-center py-4 text-muted-foreground">
            <p className="text-sm">
              No AirTags found. Make sure your AirTags are nearby.
            </p>
          </div>
        )}

        {/* Platform notes */}
        {platformNotes && (
          <p className="text-xs text-muted-foreground text-center">{platformNotes}</p>
        )}

        {/* Privacy note */}
        <p className="text-xs text-muted-foreground text-center">
          {availability.canOpenFindMy
            ? 'AirTag locations are managed by Apple FindMy. We only detect proximity via Bluetooth.'
            : 'For precise AirTag location, use the FindMy app on an iPhone.'}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Props for DiscoveredAirTagCard
 */
interface DiscoveredAirTagCardProps {
  device: DiscoveredAirTag;
  onSelect?: (device: DiscoveredAirTag) => void;
  canOpenFindMy: boolean;
  onOpenFindMy: () => void;
}

/**
 * Card displaying a discovered AirTag
 */
function DiscoveredAirTagCard({
  device,
  onSelect,
  canOpenFindMy,
  onOpenFindMy,
}: DiscoveredAirTagCardProps) {
  const { proximityClass, proximityLabel } = useAirTagProximity(
    device.proximity,
    device.discoveredAt
  );

  const SignalIcon =
    device.proximity === 'immediate'
      ? SignalHigh
      : device.proximity === 'near'
        ? SignalMedium
        : device.proximity === 'medium'
          ? SignalLow
          : Signal;

  const deviceTypeLabel = formatDeviceType(device.deviceType);
  const isAirTag = device.deviceType === 'airtag';

  return (
    <div
      className={`flex items-center gap-3 p-3 rounded-lg border ${
        onSelect ? 'cursor-pointer hover:bg-accent/50' : ''
      }`}
      onClick={() => onSelect?.(device)}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={(e) => {
        if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect(device);
        }
      }}
      aria-label={`${device.name || deviceTypeLabel}, ${proximityLabel}`}
    >
      <div className={`p-2 rounded-full ${proximityClass}`}>
        {isAirTag ? (
          <Radio className="h-4 w-4" />
        ) : (
          <Smartphone className="h-4 w-4" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">
          {device.name || deviceTypeLabel}
        </p>
        <div className="flex items-center gap-2 mt-1">
          <Badge variant="outline" className="text-xs">
            {deviceTypeLabel}
          </Badge>
          <Badge variant="secondary" className={proximityClass}>
            <SignalIcon className="h-3 w-3 mr-1" />
            {proximityLabel}
          </Badge>
        </div>
      </div>
      {canOpenFindMy && isAirTag && (
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onOpenFindMy();
          }}
          className="min-h-[44px] min-w-[44px]"
          aria-label="Find in FindMy app"
        >
          <MapPin className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

/**
 * Props for AirTagIndicator
 */
interface AirTagIndicatorProps {
  /** AirTag device info */
  device: DiscoveredAirTag;
  /** Whether to show compact view */
  compact?: boolean;
  /** Callback when rescan is requested */
  onRescan?: () => void;
  /** Callback when Find is requested */
  onFind?: () => void;
  /** Whether FindMy is available */
  canOpenFindMy?: boolean;
}

/**
 * AirTag proximity indicator
 *
 * Shows current AirTag status for a linked item/container.
 */
export function AirTagIndicator({
  device,
  compact = false,
  onRescan,
  onFind,
  canOpenFindMy = false,
}: AirTagIndicatorProps) {
  const { proximityClass, proximityLabel, isStale } = useAirTagProximity(
    device.proximity,
    device.discoveredAt
  );

  const SignalIcon =
    device.proximity === 'immediate'
      ? SignalHigh
      : device.proximity === 'near'
        ? SignalMedium
        : device.proximity === 'medium'
          ? SignalLow
          : Signal;

  if (compact) {
    return (
      <Badge variant="secondary" className={proximityClass}>
        <Radio className="h-3 w-3 mr-1" />
        {proximityLabel}
      </Badge>
    );
  }

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border">
      <div className={`p-2 rounded-full ${proximityClass}`}>
        <Radio className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-medium">
            {device.name || `AirTag ${device.deviceId.substring(0, 6)}`}
          </p>
          <Badge variant="outline" className="text-xs">
            AirTag
          </Badge>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <Badge variant="secondary" className={proximityClass}>
            <SignalIcon className="h-3 w-3 mr-1" />
            {proximityLabel}
          </Badge>
          {device.distanceMeters !== null && (
            <span className="text-xs text-muted-foreground">
              ~{Math.round(device.distanceMeters)}m
            </span>
          )}
        </div>
        {isStale && device.discoveredAt && (
          <p className="text-xs text-muted-foreground mt-1">
            Last seen: {formatTimeAgo(device.discoveredAt)}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1">
        {onRescan && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onRescan}
            className="min-h-[44px] min-w-[44px]"
            aria-label="Rescan for this AirTag"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        )}
        {canOpenFindMy && onFind && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onFind}
            className="min-h-[44px] min-w-[44px]"
            aria-label="Find in FindMy app"
          >
            <MapPin className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * AirTag unavailable message component
 */
export function AirTagUnavailableMessage() {
  return (
    <div className="flex items-center gap-2 p-4 bg-muted rounded-lg">
      <Radio className="h-5 w-5 text-muted-foreground" />
      <div>
        <p className="font-medium">AirTag Features Unavailable</p>
        <p className="text-sm text-muted-foreground">
          This feature requires Bluetooth. Use the mobile app to detect AirTags.
        </p>
      </div>
    </div>
  );
}

/**
 * FindMy prompt for Android users
 */
export function FindMyAndroidNotice() {
  return (
    <div className="flex items-start gap-3 p-4 bg-blue-50 text-blue-800 rounded-lg">
      <Smartphone className="h-5 w-5 mt-0.5" />
      <div>
        <p className="font-medium">AirTag Location on Android</p>
        <p className="text-sm mt-1">
          We can detect nearby AirTags via Bluetooth, but precise location
          tracking requires Apple&apos;s FindMy app on an iPhone.
        </p>
      </div>
    </div>
  );
}

/**
 * Format time ago string
 */
function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
