/**
 * Local Database (IndexedDB) for Local-Only Mode
 *
 * Uses Dexie.js to provide offline-first storage that mirrors
 * the PostgreSQL schema. Enables app usage without sign-in.
 */

import Dexie, { type Table } from 'dexie';

// Types mirroring PostgreSQL schema
export interface LocalUser {
  id: string;
  name: string;
  email?: string;
  createdAt: Date;
}

export interface LocalLocation {
  id: string;
  userId: string;
  name: string;
  type: string;
  address?: string;
  notes?: string;
  monthlyCost?: string;
  costStartDate?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalArea {
  id: string;
  locationId: string;
  name: string;
  type?: string;
  description?: string;
  floor?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalContainer {
  id: string;
  userId: string;
  name: string;
  type?: string;
  description?: string;
  currentLocationId?: string;
  currentAreaId?: string;
  label?: string;
  externalId?: string;
  isSealed: boolean;
  isPacked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalItem {
  id: string;
  userId: string;
  name: string;
  description?: string;
  category?: string;
  subCategory?: string;
  currentLocationId?: string;
  currentAreaId?: string;
  currentContainerId?: string;
  state: string;
  quantity?: string;
  value?: string;
  dimensions?: { length?: number; width?: number; height?: number; unit?: string };
  weight?: { value?: number; unit?: string };
  images?: string[];
  aiExtractedData?: Record<string, unknown>;
  purchaseDate?: string;
  purchasePrice?: string;
  currentValue?: string;
  loanedTo?: string;
  loanedDate?: string;
  expectedReturnDate?: string;
  listingPlatform?: string;
  listingPrice?: string;
  listingUrl?: string;
  listedAt?: Date;
  soldPrice?: string;
  soldAt?: Date;
  disposedAt?: Date;
  disposalMethod?: string;
  disposalNotes?: string;
  destination?: string;
  notes?: string;
  lastVerifiedAt?: Date;
  verificationDueAt?: Date;
  stalenessScore?: number;
  needsReview?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalItemHistory {
  id: string;
  itemId: string;
  eventType: string;
  timestamp: Date;
  actorId?: string;
  fromLocationId?: string;
  toLocationId?: string;
  fromAreaId?: string;
  toAreaId?: string;
  fromContainerId?: string;
  toContainerId?: string;
  fromState?: string;
  toState?: string;
  evidencePhotoUrl?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}

export interface LocalSettings {
  key: string;
  value: string;
  updatedAt: Date;
}

/**
 * Pending capture for offline quick capture queue
 * AI-CAP-001: Works offline (queues for AI when online)
 */
export interface LocalPendingCapture {
  id?: number; // Auto-increment ID
  imageData: string; // Base64 image data
  locationId?: string;
  areaId?: string;
  capturedAt: string; // ISO timestamp
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
  resultItemId?: string;
}

// Database class
class PossessionsLocalDB extends Dexie {
  users!: Table<LocalUser>;
  locations!: Table<LocalLocation>;
  areas!: Table<LocalArea>;
  containers!: Table<LocalContainer>;
  items!: Table<LocalItem>;
  itemHistory!: Table<LocalItemHistory>;
  settings!: Table<LocalSettings>;
  pendingCaptures!: Table<LocalPendingCapture>;

  constructor() {
    super('possessions-local');

    this.version(1).stores({
      users: 'id',
      properties: 'id, userId, type, createdAt',
      locations: 'id, locationId, createdAt',
      containers: 'id, userId, currentLocationId, currentAreaId, createdAt',
      items:
        'id, userId, currentLocationId, currentAreaId, currentContainerId, state, category, createdAt',
      itemHistory: 'id, itemId, eventType, timestamp',
      settings: 'key',
    });

    // Version 2: Add pendingCaptures for offline quick capture queue
    this.version(2).stores({
      users: 'id',
      properties: 'id, userId, type, createdAt',
      locations: 'id, locationId, createdAt',
      containers: 'id, userId, currentLocationId, currentAreaId, createdAt',
      items:
        'id, userId, currentLocationId, currentAreaId, currentContainerId, state, category, createdAt',
      itemHistory: 'id, itemId, eventType, timestamp',
      settings: 'key',
      pendingCaptures: '++id, status, capturedAt',
    });

    // Version 3: Rename tables and fields for terminology refactor
    this.version(3).stores({
      users: 'id',
      properties: null, // Delete old properties table
      locations: 'id, userId, type, createdAt',
      areas: 'id, locationId, createdAt',
      containers: 'id, userId, currentLocationId, currentAreaId, createdAt',
      items:
        'id, userId, currentLocationId, currentAreaId, currentContainerId, state, category, createdAt',
      itemHistory: 'id, itemId, eventType, timestamp',
      settings: 'key',
      pendingCaptures: '++id, status, capturedAt',
    });
  }
}

// Singleton instance
let dbInstance: PossessionsLocalDB | null = null;

/**
 * Get the local database instance (browser only)
 */
export function getLocalDB(): PossessionsLocalDB | null {
  if (typeof window === 'undefined') {
    return null;
  }

  if (!dbInstance) {
    dbInstance = new PossessionsLocalDB();
  }

  return dbInstance;
}

/**
 * Generate a UUID v4 for local IDs
 */
export function generateLocalId(): string {
  return crypto.randomUUID();
}

/**
 * Constants for local mode
 */
export const LOCAL_USER_KEY = 'local-user-id';
export const LOCAL_MODE_KEY = 'local-mode-enabled';
export const LOCAL_MODE_FIRST_USE_KEY = 'local-mode-first-use';

/**
 * Get or create a local user for offline mode
 */
export async function getOrCreateLocalUser(): Promise<LocalUser | null> {
  const db = getLocalDB();
  if (!db) return null;

  // Check localStorage for existing user ID
  const existingUserId = localStorage.getItem(LOCAL_USER_KEY);

  if (existingUserId) {
    const user = await db.users.get(existingUserId);
    if (user) return user;
  }

  // Create new local user
  const newUser: LocalUser = {
    id: generateLocalId(),
    name: 'Local User',
    createdAt: new Date(),
  };

  await db.users.add(newUser);
  localStorage.setItem(LOCAL_USER_KEY, newUser.id);
  localStorage.setItem(LOCAL_MODE_FIRST_USE_KEY, new Date().toISOString());

  return newUser;
}

/**
 * Check if local-only mode is enabled
 */
export function isLocalModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(LOCAL_MODE_KEY) === 'true';
}

/**
 * Enable local-only mode
 */
export function enableLocalMode(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LOCAL_MODE_KEY, 'true');
}

/**
 * Disable local-only mode
 */
export function disableLocalMode(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(LOCAL_MODE_KEY);
}

/**
 * Get the first use date of local mode (for "sign in to sync" prompt)
 */
export function getLocalModeFirstUseDate(): Date | null {
  if (typeof window === 'undefined') return null;
  const dateStr = localStorage.getItem(LOCAL_MODE_FIRST_USE_KEY);
  return dateStr ? new Date(dateStr) : null;
}

/**
 * Check if we should show the "sign in to sync" prompt
 * Shows after 7 days of local-only use
 */
export function shouldShowSyncPrompt(): boolean {
  const firstUse = getLocalModeFirstUseDate();
  if (!firstUse) return false;

  const daysSinceFirstUse = Math.floor((Date.now() - firstUse.getTime()) / (1000 * 60 * 60 * 24));

  return daysSinceFirstUse >= 7;
}

/**
 * Get local mode stats for settings display
 */
export async function getLocalModeStats(): Promise<{
  itemCount: number;
  locationCount: number;
  containerCount: number;
  firstUseDate: Date | null;
} | null> {
  const db = getLocalDB();
  if (!db) return null;

  const userId = localStorage.getItem(LOCAL_USER_KEY);
  if (!userId) return null;

  const [itemCount, locationCount, containerCount] = await Promise.all([
    db.items.where('userId').equals(userId).count(),
    db.locations.where('userId').equals(userId).count(),
    db.containers.where('userId').equals(userId).count(),
  ]);

  return {
    itemCount,
    locationCount,
    containerCount,
    firstUseDate: getLocalModeFirstUseDate(),
  };
}

export { PossessionsLocalDB };
