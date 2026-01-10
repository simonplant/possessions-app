'use client';

import { useCallback } from 'react';
import {
  Bluetooth,
  BluetoothOff,
  BluetoothSearching,
  Radio,
  AlertCircle,
  RefreshCw,
  Signal,
  SignalLow,
  SignalMedium,
  SignalHigh,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  useBluetoothTracker,
  useProximityIndicator,
  formatDistance,
} from '@/hooks/useBluetoothTracker';
import type { BleDevice, TrackerWithProximity } from '@/services/bluetooth';
import type { ProximityCategory } from '@/db/schema/trackers';

/**
 * Props for TrackerProximityScanner
 */
interface TrackerProximityScannerProps {
  /** Callback when a device is selected for linking */
  onDeviceSelect?: (device: BleDevice) => void;
  /** Whether to show the device list */
  showDeviceList?: boolean;
  /** Custom scan duration in ms */
  scanDuration?: number;
}

/**
 * Bluetooth Scanner Component
 *
 * Provides a UI for scanning and discovering nearby BLE devices.
 * Used for finding trackers to link to items/containers.
 */
export function TrackerProximityScanner({
  onDeviceSelect,
  showDeviceList = true,
  scanDuration = 10000,
}: TrackerProximityScannerProps) {
  const {
    isAvailable,
    isScanning,
    isReady,
    error,
    discoveredDevices,
    startScan,
    stopScan,
    clearDevices,
    clearError,
  } = useBluetoothTracker();

  const handleScan = useCallback(async () => {
    clearError();
    await startScan({ duration: scanDuration, mode: 'balanced' });
  }, [startScan, clearError, scanDuration]);

  const handleStop = useCallback(async () => {
    await stopScan();
  }, [stopScan]);

  // Loading state
  if (!isReady) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="flex items-center gap-2 text-muted-foreground">
            <BluetoothSearching className="h-5 w-5 animate-pulse" />
            <span>Initializing Bluetooth...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Bluetooth not available
  if (!isAvailable) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="p-4 bg-muted rounded-full">
              <BluetoothOff className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <h3 className="font-medium">Bluetooth Not Available</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Bluetooth tracker features require a device with Bluetooth Low Energy support.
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
            <Bluetooth className="h-5 w-5" />
            Find Trackers
          </CardTitle>
          {discoveredDevices.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearDevices} className="min-h-[44px]">
              Clear
            </Button>
          )}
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
          {isScanning ? (
            <Button
              onClick={handleStop}
              variant="outline"
              className="flex-1 min-h-[44px]"
              aria-label="Stop scanning"
            >
              <BluetoothSearching className="h-4 w-4 mr-2 animate-pulse" />
              Scanning... Tap to stop
            </Button>
          ) : (
            <Button
              onClick={handleScan}
              className="flex-1 min-h-[44px]"
              aria-label="Start scanning for Bluetooth trackers"
            >
              <Radio className="h-4 w-4 mr-2" />
              Scan for Trackers
            </Button>
          )}
        </div>

        {/* Scanning indicator */}
        {isScanning && (
          <div className="flex items-center justify-center py-4">
            <div className="flex items-center gap-3 text-primary">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                <BluetoothSearching className="h-8 w-8 relative" />
              </div>
              <span className="text-sm">Searching for nearby Bluetooth devices...</span>
            </div>
          </div>
        )}

        {/* Device list */}
        {showDeviceList && discoveredDevices.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">
              Found {discoveredDevices.length} device{discoveredDevices.length !== 1 ? 's' : ''}
            </h4>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {discoveredDevices.map((device) => (
                <DiscoveredDeviceCard
                  key={device.deviceId}
                  device={device}
                  onSelect={onDeviceSelect}
                />
              ))}
            </div>
          </div>
        )}

        {/* Empty state after scan */}
        {!isScanning && showDeviceList && discoveredDevices.length === 0 && (
          <div className="text-center py-4 text-muted-foreground">
            <p className="text-sm">
              No devices found. Make sure your trackers are nearby and discoverable.
            </p>
          </div>
        )}

        {/* Permissions note */}
        <p className="text-xs text-muted-foreground text-center">
          Bluetooth scanning requires location permission on some devices to detect nearby trackers.
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Props for DiscoveredDeviceCard
 */
interface DiscoveredDeviceCardProps {
  device: BleDevice;
  onSelect?: (device: BleDevice) => void;
}

/**
 * Card displaying a discovered BLE device
 */
function DiscoveredDeviceCard({ device, onSelect }: DiscoveredDeviceCardProps) {
  const { proximityClass, proximityLabel } = useProximityIndicator(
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
      aria-label={`${device.name || 'Unknown device'}, ${proximityLabel}`}
    >
      <div className={`p-2 rounded-full ${proximityClass}`}>
        <SignalIcon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{device.name || 'Unknown Device'}</p>
        <p className="text-xs text-muted-foreground truncate">{device.deviceId}</p>
      </div>
      <div className="text-right">
        <Badge variant="secondary" className={proximityClass}>
          {proximityLabel}
        </Badge>
        <p className="text-xs text-muted-foreground mt-1">
          {formatDistance(device.distanceMeters)}
        </p>
      </div>
    </div>
  );
}

/**
 * Props for TrackerProximityIndicator
 */
interface TrackerProximityIndicatorProps {
  /** Tracker to display proximity for */
  tracker: TrackerWithProximity;
  /** Whether to show full details or compact view */
  compact?: boolean;
  /** Callback when rescan is requested */
  onRescan?: () => void;
}

/**
 * Proximity Indicator Component
 *
 * Shows the current proximity status of a linked tracker.
 * Updates based on last seen RSSI values.
 */
export function TrackerProximityIndicator({
  tracker,
  compact = false,
  onRescan,
}: TrackerProximityIndicatorProps) {
  const { proximityClass, proximityLabel, isStale, pulseClass } = useProximityIndicator(
    tracker.proximity,
    tracker.lastSeenAt
  );

  const SignalIcon =
    tracker.proximity === 'immediate'
      ? SignalHigh
      : tracker.proximity === 'near'
        ? SignalMedium
        : tracker.proximity === 'medium'
          ? SignalLow
          : Signal;

  if (compact) {
    return (
      <Badge variant="secondary" className={`${proximityClass} ${pulseClass}`}>
        <SignalIcon className="h-3 w-3 mr-1" />
        {proximityLabel}
      </Badge>
    );
  }

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border">
      <div className={`p-2 rounded-full ${proximityClass} ${pulseClass}`}>
        <SignalIcon className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-medium">{tracker.name}</p>
          <Badge variant="outline" className="text-xs">
            {tracker.type}
          </Badge>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <Badge variant="secondary" className={proximityClass}>
            {proximityLabel}
          </Badge>
          {tracker.lastDistanceMeters !== null && (
            <span className="text-xs text-muted-foreground">
              {formatDistance(tracker.lastDistanceMeters)}
            </span>
          )}
        </div>
        {isStale && tracker.lastSeenAt && (
          <p className="text-xs text-muted-foreground mt-1">
            Last seen: {formatTimeAgo(tracker.lastSeenAt)}
          </p>
        )}
      </div>
      {onRescan && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onRescan}
          className="min-h-[44px] min-w-[44px]"
          aria-label="Rescan for this tracker"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

/**
 * Props for TrackerStatusBadge
 */
interface TrackerStatusBadgeProps {
  proximity: ProximityCategory;
  lastSeenAt: Date | null;
  showLabel?: boolean;
}

/**
 * Compact badge showing tracker proximity status
 */
export function TrackerStatusBadge({
  proximity,
  lastSeenAt,
  showLabel = true,
}: TrackerStatusBadgeProps) {
  const { proximityClass, proximityLabel, pulseClass } = useProximityIndicator(
    proximity,
    lastSeenAt
  );

  return (
    <Badge variant="secondary" className={`${proximityClass} ${pulseClass}`}>
      <Bluetooth className="h-3 w-3" />
      {showLabel && <span className="ml-1">{proximityLabel}</span>}
    </Badge>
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

/**
 * Bluetooth unavailable message component
 */
export function BluetoothUnavailableMessage() {
  return (
    <div className="flex items-center gap-2 p-4 bg-muted rounded-lg">
      <BluetoothOff className="h-5 w-5 text-muted-foreground" />
      <div>
        <p className="font-medium">Bluetooth Not Available</p>
        <p className="text-sm text-muted-foreground">
          This feature requires Bluetooth Low Energy support.
        </p>
      </div>
    </div>
  );
}

/**
 * Permission request component
 */
interface BluetoothPermissionRequestProps {
  onRequest: () => Promise<boolean>;
  isLoading?: boolean;
}

export function BluetoothPermissionRequest({
  onRequest,
  isLoading,
}: BluetoothPermissionRequestProps) {
  return (
    <Card>
      <CardContent className="py-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="p-4 bg-primary/10 rounded-full">
            <Bluetooth className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h3 className="font-medium">Bluetooth Permission Required</h3>
            <p className="text-sm text-muted-foreground mt-1">
              To find your Bluetooth trackers, we need permission to scan for nearby devices.
            </p>
          </div>
          <Button onClick={onRequest} disabled={isLoading} className="min-h-[44px]">
            {isLoading ? (
              <>
                <BluetoothSearching className="h-4 w-4 mr-2 animate-pulse" />
                Requesting...
              </>
            ) : (
              <>
                <Bluetooth className="h-4 w-4 mr-2" />
                Allow Bluetooth Access
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
