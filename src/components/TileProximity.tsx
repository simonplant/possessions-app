'use client';

import { useCallback, useState } from 'react';
import {
  Radio,
  AlertCircle,
  RefreshCw,
  Signal,
  SignalLow,
  SignalMedium,
  SignalHigh,
  X,
  MapPin,
  Volume2,
  Search,
  Battery,
  BatteryLow,
  BatteryWarning,
  Link,
  Unlink,
  CloudOff,
  Wifi,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  useTileTracker,
  useTileAccount,
  useTileDeviceActions,
  useTileProximityIndicator,
  formatTileBatteryStatus,
  formatTileDistance,
} from '@/hooks/useTileTracker';
import type { DiscoveredTileDevice } from '@/services/tile/scanner';
import type { TileTrackerWithProximity } from '@/services/tile';
import type { ProximityCategory } from '@/db/schema/trackers';

/**
 * Props for TileScanner component
 */
interface TileScannerProps {
  /** Callback when a device is selected */
  onDeviceSelect?: (device: DiscoveredTileDevice) => void;
  /** Whether to show the device list */
  showDeviceList?: boolean;
  /** Custom scan duration in ms */
  scanDuration?: number;
}

/**
 * Tile Scanner Component
 *
 * Scans for nearby Tile devices using Bluetooth.
 * Used to discover Tile trackers for linking to items/containers.
 */
export function TileScanner({
  onDeviceSelect,
  showDeviceList = true,
  scanDuration = 10000,
}: TileScannerProps) {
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
  } = useTileTracker();

  const handleScan = useCallback(async () => {
    clearError();
    await startScan({ duration: scanDuration, tileOnly: true });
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
            <Radio className="h-5 w-5 animate-pulse" />
            <span>Initializing Tile scanner...</span>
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
              <CloudOff className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <h3 className="font-medium">Bluetooth Not Available</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Tile scanning requires Bluetooth. Your Tile trackers can still be located via the
                Tile Network.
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
            Find Tile Trackers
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
              <Radio className="h-4 w-4 mr-2 animate-pulse" />
              Scanning... Tap to stop
            </Button>
          ) : (
            <Button
              onClick={handleScan}
              className="flex-1 min-h-[44px]"
              aria-label="Start scanning for Tile trackers"
            >
              <Search className="h-4 w-4 mr-2" />
              Scan for Tile Trackers
            </Button>
          )}
        </div>

        {/* Scanning indicator */}
        {isScanning && (
          <div className="flex items-center justify-center py-4">
            <div className="flex items-center gap-3 text-primary">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                <Radio className="h-8 w-8 relative" />
              </div>
              <span className="text-sm">Searching for nearby Tile devices...</span>
            </div>
          </div>
        )}

        {/* Device list */}
        {showDeviceList && discoveredDevices.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">
              Found {discoveredDevices.length} Tile device
              {discoveredDevices.length !== 1 ? 's' : ''}
            </h4>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {discoveredDevices.map((device) => (
                <DiscoveredTileCard
                  key={device.bleDeviceId}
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
              No Tile devices found. Make sure your Tiles are nearby and have battery.
            </p>
          </div>
        )}

        {/* Info note */}
        <p className="text-xs text-muted-foreground text-center">
          Tile scanning uses Bluetooth to detect nearby Tile trackers.
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Props for DiscoveredTileCard
 */
interface DiscoveredTileCardProps {
  device: DiscoveredTileDevice;
  onSelect?: (device: DiscoveredTileDevice) => void;
}

/**
 * Card displaying a discovered Tile device
 */
function DiscoveredTileCard({ device, onSelect }: DiscoveredTileCardProps) {
  const { proximityClass, proximityLabel } = useTileProximityIndicator(
    device.proximity,
    device.discoveredAt,
    null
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
      aria-label={`${device.name || 'Tile device'}, ${proximityLabel}`}
    >
      <div className={`p-2 rounded-full ${proximityClass}`}>
        <SignalIcon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{device.name || 'Tile Device'}</p>
        <p className="text-xs text-muted-foreground truncate">{device.bleDeviceId}</p>
      </div>
      <div className="text-right">
        <Badge variant="secondary" className={proximityClass}>
          {proximityLabel}
        </Badge>
        <p className="text-xs text-muted-foreground mt-1">
          {formatTileDistance(device.distanceMeters)}
        </p>
      </div>
    </div>
  );
}

/**
 * Props for TileTrackerCard
 */
interface TileTrackerCardProps {
  /** Tile tracker to display */
  tracker: TileTrackerWithProximity;
  /** Callback when rescan is requested */
  onRescan?: () => void;
  /** Whether to show compact view */
  compact?: boolean;
}

/**
 * Tile Tracker Card Component
 *
 * Displays a linked Tile tracker with proximity info,
 * battery status, and action buttons.
 */
export function TileTrackerCard({ tracker, onRescan, compact = false }: TileTrackerCardProps) {
  const { ring, setLostMode, isLoading, error, clearError } = useTileDeviceActions();
  const { proximityClass, proximityLabel, isStale, pulseClass, hasCloudLocation } =
    useTileProximityIndicator(
      tracker.proximity,
      tracker.lastSeenAt,
      tracker.tileDevice?.lastKnownLocation ?? null
    );
  const [isRinging, setIsRinging] = useState(false);

  const handleRing = async () => {
    setIsRinging(true);
    const result = await ring(tracker.id);
    if (result.success) {
      // Auto-clear ringing state after duration
      setTimeout(() => setIsRinging(false), (result.durationSeconds || 10) * 1000);
    } else {
      setIsRinging(false);
    }
  };

  const handleLostMode = async () => {
    const isLost = !tracker.tileDevice?.isLost;
    await setLostMode(tracker.id, isLost);
  };

  const SignalIcon =
    tracker.proximity === 'immediate'
      ? SignalHigh
      : tracker.proximity === 'near'
        ? SignalMedium
        : tracker.proximity === 'medium'
          ? SignalLow
          : Signal;

  const batteryStatus = tracker.tileDevice?.batteryStatus ?? 'unknown';
  const { label: batteryLabel, className: batteryClass } = formatTileBatteryStatus(batteryStatus);

  const BatteryIcon =
    batteryStatus === 'ok'
      ? Battery
      : batteryStatus === 'low'
        ? BatteryLow
        : batteryStatus === 'replace'
          ? BatteryWarning
          : Battery;

  if (compact) {
    return (
      <Badge variant="secondary" className={`${proximityClass} ${pulseClass}`}>
        <SignalIcon className="h-3 w-3 mr-1" />
        {proximityLabel}
      </Badge>
    );
  }

  return (
    <Card>
      <CardContent className="pt-4">
        {/* Error display */}
        {error && (
          <div className="flex items-center gap-2 p-2 mb-3 bg-destructive/10 text-destructive rounded-lg text-sm">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span className="flex-1">{error}</span>
            <Button variant="ghost" size="icon" onClick={clearError} className="h-8 w-8">
              <X className="h-3 w-3" />
            </Button>
          </div>
        )}

        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-full ${proximityClass} ${pulseClass}`}>
            <SignalIcon className="h-5 w-5" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-medium truncate">{tracker.name}</p>
              <Badge variant="outline" className="text-xs shrink-0">
                Tile
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1">
              <Badge variant="secondary" className={proximityClass}>
                {proximityLabel}
              </Badge>

              {tracker.lastDistanceMeters !== null && (
                <span className="text-xs text-muted-foreground">
                  {formatTileDistance(tracker.lastDistanceMeters)}
                </span>
              )}

              {hasCloudLocation && isStale && (
                <Badge variant="secondary" className="bg-purple-100 text-purple-700">
                  <MapPin className="h-3 w-3 mr-1" />
                  Cloud location
                </Badge>
              )}
            </div>

            {/* Battery and lost mode status */}
            <div className="flex items-center gap-3 mt-2 text-xs">
              {tracker.tileDevice && (
                <>
                  <span className={`flex items-center gap-1 ${batteryClass}`}>
                    <BatteryIcon className="h-3 w-3" />
                    {batteryLabel}
                  </span>

                  {tracker.tileDevice.isLost && (
                    <Badge variant="destructive" className="text-xs">
                      <Search className="h-3 w-3 mr-1" />
                      Lost mode
                    </Badge>
                  )}
                </>
              )}

              {isStale && tracker.lastSeenAt && (
                <span className="text-muted-foreground">
                  Last seen: {formatTimeAgo(tracker.lastSeenAt)}
                </span>
              )}
            </div>

            {/* Linked item/container */}
            {(tracker.itemId || tracker.containerId) && (
              <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
                <Link className="h-3 w-3" />
                <span>Linked to {tracker.itemId ? 'item' : 'container'}</span>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={handleRing}
              disabled={isLoading || isRinging || !tracker.tileDevice}
              className="min-h-[44px] min-w-[44px]"
              aria-label="Ring this Tile"
              title="Ring Tile"
            >
              <Volume2 className={`h-4 w-4 ${isRinging ? 'animate-pulse text-primary' : ''}`} />
            </Button>

            {tracker.tileDevice && (
              <Button
                variant="outline"
                size="icon"
                onClick={handleLostMode}
                disabled={isLoading}
                className="min-h-[44px] min-w-[44px]"
                aria-label={tracker.tileDevice.isLost ? 'Disable lost mode' : 'Enable lost mode'}
                title={tracker.tileDevice.isLost ? 'Disable lost mode' : 'Enable lost mode'}
              >
                {tracker.tileDevice.isLost ? (
                  <Wifi className="h-4 w-4" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
              </Button>
            )}

            {onRescan && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onRescan}
                className="min-h-[44px] min-w-[44px]"
                aria-label="Rescan for this Tile"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Props for TileAccountCard
 */
interface TileAccountCardProps {
  /** Whether to show full card or inline */
  inline?: boolean;
}

/**
 * Tile Account Card Component
 *
 * Shows Tile account linking status and provides
 * buttons to link/unlink account.
 */
export function TileAccountCard({ inline = false }: TileAccountCardProps) {
  const { status, isLoading, error, startOAuth, unlinkAccount, refresh } = useTileAccount();

  if (isLoading) {
    return (
      <Card className={inline ? 'p-4' : undefined}>
        <CardContent className={inline ? 'p-0' : 'py-6'}>
          <div className="flex items-center justify-center">
            <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!status?.isLinked) {
    return (
      <Card className={inline ? 'p-4' : undefined}>
        <CardContent className={inline ? 'p-0' : 'py-6'}>
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="p-4 bg-primary/10 rounded-full">
              <Radio className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h3 className="font-medium">Link Your Tile Account</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Connect your Tile account to discover your Tile trackers and use Tile Network
                features.
              </p>
            </div>
            <Button onClick={startOAuth} className="min-h-[44px]">
              <Link className="h-4 w-4 mr-2" />
              Link Tile Account
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={inline ? 'p-4' : undefined}>
      <CardContent className={inline ? 'p-0' : 'pt-6'}>
        <div className="flex items-center gap-4">
          <div className="p-3 bg-green-100 rounded-full">
            <Radio className="h-5 w-5 text-green-700" />
          </div>
          <div className="flex-1">
            <p className="font-medium">Tile Account Linked</p>
            <p className="text-sm text-muted-foreground">
              {status.email || 'Account connected'} · {status.deviceCount} device
              {status.deviceCount !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="icon" onClick={refresh} className="min-h-[44px]">
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={unlinkAccount}
              className="min-h-[44px] text-destructive hover:text-destructive"
              aria-label="Unlink Tile account"
            >
              <Unlink className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {error && <p className="text-sm text-destructive mt-2">{error}</p>}
      </CardContent>
    </Card>
  );
}

/**
 * Props for TileStatusBadge
 */
interface TileStatusBadgeProps {
  proximity: ProximityCategory;
  lastSeenAt: Date | null;
  hasCloudLocation?: boolean;
  showLabel?: boolean;
}

/**
 * Compact badge showing Tile tracker status
 */
export function TileStatusBadge({
  proximity,
  lastSeenAt,
  hasCloudLocation = false,
  showLabel = true,
}: TileStatusBadgeProps) {
  const { proximityClass, proximityLabel, pulseClass } = useTileProximityIndicator(
    proximity,
    lastSeenAt,
    hasCloudLocation ? { recordedAt: new Date() } : null
  );

  return (
    <Badge variant="secondary" className={`${proximityClass} ${pulseClass}`}>
      <Radio className="h-3 w-3" />
      {showLabel && <span className="ml-1">{proximityLabel}</span>}
    </Badge>
  );
}

/**
 * Tile unavailable message
 */
export function TileUnavailableMessage() {
  return (
    <div className="flex items-center gap-2 p-4 bg-muted rounded-lg">
      <CloudOff className="h-5 w-5 text-muted-foreground" />
      <div>
        <p className="font-medium">Tile Features Unavailable</p>
        <p className="text-sm text-muted-foreground">
          Link your Tile account to access Tile tracker features.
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
