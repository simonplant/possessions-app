import type { ItemState } from '@/db/schema/items';
import type { FileKind } from '@/db/schema/item-files';
import type { ChangeEntity } from '@/db/schema/changes';

export type { ItemState, FileKind, ChangeEntity };

export type Actor = {
  userId: string;
  actorType: 'user' | 'agent';
  principalId: string;
  clientName: string;
};

/** The web app's actor for a signed-in user. */
export const webActor = (userId: string): Actor => ({
  userId,
  actorType: 'user',
  principalId: 'web',
  clientName: 'Possessions web',
});

export type PlaceKind = 'location' | 'area' | 'container';

export type PlaceDetails = { description?: string; address?: string; label?: string };

export type Place = {
  id: string;
  kind: PlaceKind;
  name: string;
  parentId: string | null;
  path: string;
  createdAt: Date;
  updatedAt: Date;
} & PlaceDetails;

export type PlaceTree = Array<Place & { itemCount: number; children: PlaceTree }>;

/** Input fields; untyped ones in the plan are validated at runtime as string or null. */
export type ItemFields = {
  name?: string;
  description?: unknown;
  category?: unknown;
  quantity?: number;
  value?: number | null;
  purchaseDate?: string;
  notes?: unknown;
};

export type NewItem = ItemFields & {
  name: string;
  placeId?: string;
  state?: ItemState;
  /** Captures that become the item's photos (R17). */
  captureIds?: string[];
};

export type Item = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  quantity: number;
  value: number | null;
  purchaseDate: string | null;
  notes: string | null;
  state: ItemState;
  stateNote: string | null;
  counterparty: string | null;
  dueDate: string | null;
  placeId: string | null;
  path: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ItemFile = {
  id: string;
  kind: FileKind;
  mimeType: string;
  size: number;
  filename: string | null;
  url: string;
  thumbnailUrl?: string;
  createdAt: Date;
};

export type ChangeRow = {
  entity: ChangeEntity;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown>;
};

export type Change = {
  changeId: string;
  kind: string;
  summary: string;
  actorType: 'user' | 'agent';
  principalId: string;
  clientName: string;
  createdAt: Date;
  undoneBy: string | null;
  undoes: string | null;
  rows: ChangeRow[];
};

export type HistoryQuery = {
  itemId?: string;
  placeId?: string;
  since?: string;
  cursor?: string;
  limit?: number;
};
