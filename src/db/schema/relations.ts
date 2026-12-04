import { relations } from 'drizzle-orm';
import { users } from './users';
import { items } from './items';
import { locations } from './locations';
import { areas } from './areas';
import { containers } from './containers';
import { itemFiles } from './item-files';

export const usersRelations = relations(users, ({ many }) => ({
  items: many(items),
  locations: many(locations),
  containers: many(containers),
}));

export const itemsRelations = relations(items, ({ one, many }) => ({
  user: one(users, { fields: [items.userId], references: [users.id] }),
  currentLocation: one(locations, {
    fields: [items.currentLocationId],
    references: [locations.id],
  }),
  currentArea: one(areas, { fields: [items.currentAreaId], references: [areas.id] }),
  currentContainer: one(containers, {
    fields: [items.currentContainerId],
    references: [containers.id],
  }),
  files: many(itemFiles),
}));

export const itemFilesRelations = relations(itemFiles, ({ one }) => ({
  item: one(items, { fields: [itemFiles.itemId], references: [items.id] }),
}));

export const locationsRelations = relations(locations, ({ many }) => ({
  areas: many(areas),
  items: many(items),
}));

export const areasRelations = relations(areas, ({ one, many }) => ({
  location: one(locations, { fields: [areas.locationId], references: [locations.id] }),
  containers: many(containers),
  items: many(items),
}));

export const containersRelations = relations(containers, ({ one, many }) => ({
  area: one(areas, { fields: [containers.areaId], references: [areas.id] }),
  items: many(items),
}));
