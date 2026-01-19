'use client';
import { logError } from '@/lib/error-logger';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  X,
  Check,
  Home,
  ChefHat,
  Bed,
  Bath,
  Car,
  Briefcase,
  ArrowDown,
  ArrowUp,
  MapPin,
} from 'lucide-react';

type Building = {
  id: string;
  name: string;
  type: string;
};

type LocationPreset = {
  name: string;
  type: string;
  icon: React.ReactNode;
};

type PendingLocation = {
  id: string;
  name: string;
  type: string;
  floor?: string;
  isCustom: boolean;
};

const ROOM_PRESETS: LocationPreset[] = [
  { name: 'Living Room', type: 'room', icon: <Home className="w-5 h-5" /> },
  { name: 'Kitchen', type: 'room', icon: <ChefHat className="w-5 h-5" /> },
  { name: 'Bedroom', type: 'room', icon: <Bed className="w-5 h-5" /> },
  { name: 'Bathroom', type: 'room', icon: <Bath className="w-5 h-5" /> },
  { name: 'Garage', type: 'zone', icon: <Car className="w-5 h-5" /> },
  { name: 'Office', type: 'room', icon: <Briefcase className="w-5 h-5" /> },
  { name: 'Basement', type: 'zone', icon: <ArrowDown className="w-5 h-5" /> },
  { name: 'Attic', type: 'zone', icon: <ArrowUp className="w-5 h-5" /> },
];

const FLOOR_OPTIONS = ['Ground Floor', '1st Floor', '2nd Floor', '3rd Floor', 'Basement', 'Attic'];

export default function LocationSetupPage() {
  const params = useParams();
  const router = useRouter();
  const [building, setBuilding] = useState<Building | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [pendingLocations, setPendingLocations] = useState<PendingLocation[]>([]);
  const [customName, setCustomName] = useState('');
  const [customFloor, setCustomFloor] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  useEffect(() => {
    async function loadBuilding() {
      try {
        const response = await fetch(`/api/buildings/${params.id}`);
        if (!response.ok) {
          throw new Error('Failed to load building');
        }
        const data = await response.json();
        setBuilding(data.data);
      } catch (err) {
        setError('Failed to load building');
        logError(err, { route: '/buildings/[id]/locations/setup' });
      } finally {
        setLoading(false);
      }
    }
    loadBuilding();
  }, [params.id]);

  function generateId() {
    return Math.random().toString(36).substring(2, 9);
  }

  function addPresetLocation(preset: LocationPreset) {
    // Check for duplicates
    const exists = pendingLocations.some(
      (loc) => loc.name.toLowerCase() === preset.name.toLowerCase()
    );
    if (exists) {
      return;
    }

    setPendingLocations([
      ...pendingLocations,
      {
        id: generateId(),
        name: preset.name,
        type: preset.type,
        isCustom: false,
      },
    ]);
  }

  function addCustomLocation() {
    if (!customName.trim()) return;

    // Check for duplicates
    const exists = pendingLocations.some(
      (loc) => loc.name.toLowerCase() === customName.trim().toLowerCase()
    );
    if (exists) {
      setError('A location with this name already exists');
      return;
    }

    setPendingLocations([
      ...pendingLocations,
      {
        id: generateId(),
        name: customName.trim(),
        type: 'room',
        floor: customFloor || undefined,
        isCustom: true,
      },
    ]);

    setCustomName('');
    setCustomFloor('');
    setShowCustomForm(false);
    setError('');
  }

  function removeLocation(id: string) {
    setPendingLocations(pendingLocations.filter((loc) => loc.id !== id));
  }

  function isPresetAdded(presetName: string) {
    return pendingLocations.some((loc) => loc.name.toLowerCase() === presetName.toLowerCase());
  }

  async function handleSave() {
    if (pendingLocations.length === 0) {
      router.push(`/buildings/${params.id}`);
      return;
    }

    setSaving(true);
    setError('');

    try {
      // Create all locations in sequence
      for (const location of pendingLocations) {
        const response = await fetch(`/api/buildings/${params.id}/locations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: location.name,
            type: location.type,
            floor: location.floor,
          }),
        });

        if (!response.ok) {
          const data = await response.json();
          if (response.status === 409) {
            throw new Error(`Location "${location.name}" already exists`);
          }
          throw new Error(data.error || 'Failed to create location');
        }
      }

      router.push(`/buildings/${params.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save locations');
      logError(err, { route: '/buildings/[id]/locations/setup' });
    } finally {
      setSaving(false);
    }
  }

  function handleSkip() {
    router.push(`/buildings/${params.id}`);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!building) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-destructive">{error || 'Building not found'}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4">
            <Link
              href={`/buildings/${params.id}`}
              className="p-2 hover:bg-muted rounded-lg transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Back to building"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Set Up Locations</h1>
              <p className="mt-1 text-muted-foreground">
                Add rooms and areas to <span className="font-medium">{building.name}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error Message */}
        {error && (
          <div
            className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700"
            role="alert"
            aria-live="polite"
          >
            {error}
          </div>
        )}

        {/* Room Presets */}
        <div className="bg-background rounded-lg border border-border p-6 mb-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">Quick Add Common Rooms</h2>
          <p className="text-sm text-muted-foreground mb-4">Tap to add rooms to your building</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {ROOM_PRESETS.map((preset) => {
              const isAdded = isPresetAdded(preset.name);
              return (
                <button
                  key={preset.name}
                  onClick={() => !isAdded && addPresetLocation(preset)}
                  disabled={isAdded}
                  className={`
                    flex flex-col items-center gap-2 p-4 rounded-lg border-2 transition-all
                    min-h-[88px] min-w-[44px]
                    ${
                      isAdded
                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                        : 'border-border hover:border-blue-300 hover:bg-blue-50 text-muted-foreground'
                    }
                  `}
                  aria-label={isAdded ? `${preset.name} added` : `Add ${preset.name}`}
                  aria-pressed={isAdded}
                >
                  <div className={isAdded ? 'text-primary' : 'text-muted-foreground'}>
                    {isAdded ? <Check className="w-5 h-5" /> : preset.icon}
                  </div>
                  <span className="text-sm font-medium text-center">{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Location */}
        <div className="bg-background rounded-lg border border-border p-6 mb-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">Add Custom Location</h2>

          {!showCustomForm ? (
            <button
              onClick={() => setShowCustomForm(true)}
              className="flex items-center gap-2 px-4 py-3 text-primary hover:bg-blue-50 rounded-lg transition-colors min-h-[44px]"
            >
              <Plus className="w-5 h-5" />
              <span>Add custom room or area</span>
            </button>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="customName"
                  className="block text-sm font-medium text-muted-foreground mb-2"
                >
                  Location Name *
                </label>
                <input
                  id="customName"
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent min-h-[44px]"
                  placeholder="e.g., Guest Bedroom, Pantry, Shed"
                  autoFocus
                />
              </div>

              <div>
                <label
                  htmlFor="customFloor"
                  className="block text-sm font-medium text-muted-foreground mb-2"
                >
                  Floor (optional)
                </label>
                <select
                  id="customFloor"
                  value={customFloor}
                  onChange={(e) => setCustomFloor(e.target.value)}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent min-h-[44px]"
                >
                  <option value="">Select floor...</option>
                  {FLOOR_OPTIONS.map((floor) => (
                    <option key={floor} value={floor}>
                      {floor}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowCustomForm(false);
                    setCustomName('');
                    setCustomFloor('');
                  }}
                  className="px-4 py-2 text-muted-foreground hover:bg-muted rounded-lg transition-colors min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  onClick={addCustomLocation}
                  disabled={!customName.trim()}
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
                >
                  Add Location
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pending Locations List */}
        {pendingLocations.length > 0 && (
          <div className="bg-background rounded-lg border border-border p-6 mb-6">
            <h2 className="text-lg font-semibold text-foreground mb-4">
              Locations to Add ({pendingLocations.length})
            </h2>

            <ul className="space-y-2" role="list" aria-label="Locations to be created">
              {pendingLocations.map((location) => (
                <li
                  key={location.id}
                  className="flex items-center justify-between p-3 bg-muted rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <MapPin className="w-4 h-4 text-primary" />
                    <div>
                      <span className="font-medium text-foreground">{location.name}</span>
                      {location.floor && (
                        <span className="text-sm text-muted-foreground ml-2">({location.floor})</span>
                      )}
                      {location.isCustom && (
                        <span className="text-xs text-primary ml-2">Custom</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => removeLocation(location.id)}
                    className="p-2 text-muted-foreground hover:text-destructive hover:bg-red-50 rounded transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                    aria-label={`Remove ${location.name}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 sm:justify-between">
          <button
            onClick={handleSkip}
            className="px-4 py-3 text-muted-foreground hover:bg-muted rounded-lg transition-colors min-h-[44px] order-2 sm:order-1"
          >
            Skip for now
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] order-1 sm:order-2"
          >
            {saving
              ? 'Saving...'
              : pendingLocations.length > 0
                ? `Save ${pendingLocations.length} Location${pendingLocations.length > 1 ? 's' : ''}`
                : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
