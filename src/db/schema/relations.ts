import { relations } from 'drizzle-orm';
import { users } from './users';
import { items } from './items';
import { locations } from './locations';
import { areas } from './areas';
import { containers } from './containers';
import { itemHistory } from './item-history';
import { documents } from './documents';

// User relations
export const usersRelations = relations(users, ({ many }) => ({
  items: many(items),
  locations: many(locations),
  containers: many(containers),
}));

// Item relations
export const itemsRelations = relations(items, ({ one, many }) => ({
  user: one(users, {
    fields: [items.userId],
    references: [users.id],
  }),
  currentLocation: one(locations, {
    fields: [items.currentLocationId],
    references: [locations.id],
  }),
  currentArea: one(areas, {
    fields: [items.currentAreaId],
    references: [areas.id],
  }),
  currentContainer: one(containers, {
    fields: [items.currentContainerId],
    references: [containers.id],
  }),
  history: many(itemHistory),
  documents: many(documents),
}));

// Location relations (formerly Building relations)
export const locationsRelations = relations(locations, ({ many }) => ({
  areas: many(areas),
  containers: many(containers),
  items: many(items),
}));

// Area relations (formerly Location relations)
export const areasRelations = relations(areas, ({ one, many }) => ({
  location: one(locations, {
    fields: [areas.locationId],
    references: [locations.id],
  }),
  containers: many(containers),
  items: many(items),
}));

// Container relations
export const containersRelations = relations(containers, ({ one, many }) => ({
  currentLocation: one(locations, {
    fields: [containers.currentLocationId],
    references: [locations.id],
  }),
  currentArea: one(areas, {
    fields: [containers.currentAreaId],
    references: [areas.id],
  }),
  items: many(items),
}));

// ItemHistory relations
export const itemHistoryRelations = relations(itemHistory, ({ one }) => ({
  item: one(items, {
    fields: [itemHistory.itemId],
    references: [items.id],
  }),
  fromLocation: one(locations, {
    fields: [itemHistory.fromLocationId],
    references: [locations.id],
  }),
  fromArea: one(areas, {
    fields: [itemHistory.fromAreaId],
    references: [areas.id],
  }),
  fromContainer: one(containers, {
    fields: [itemHistory.fromContainerId],
    references: [containers.id],
  }),
  toLocation: one(locations, {
    fields: [itemHistory.toLocationId],
    references: [locations.id],
  }),
  toArea: one(areas, {
    fields: [itemHistory.toAreaId],
    references: [areas.id],
  }),
  toContainer: one(containers, {
    fields: [itemHistory.toContainerId],
    references: [containers.id],
  }),
}));
