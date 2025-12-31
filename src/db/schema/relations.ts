import { relations } from 'drizzle-orm';
import { users } from './users';
import { homes, rooms } from './homes';
import { storageUnits, boxes } from './storage';
import { items } from './items';

// User relations
export const usersRelations = relations(users, ({ many }) => ({
  homes: many(homes),
  storageUnits: many(storageUnits),
  items: many(items),
}));

// Home relations
export const homesRelations = relations(homes, ({ one, many }) => ({
  user: one(users, {
    fields: [homes.userId],
    references: [users.id],
  }),
  rooms: many(rooms),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
  home: one(homes, {
    fields: [rooms.homeId],
    references: [homes.id],
  }),
  items: many(items),
}));

// Storage relations
export const storageUnitsRelations = relations(storageUnits, ({ one, many }) => ({
  user: one(users, {
    fields: [storageUnits.userId],
    references: [users.id],
  }),
  boxes: many(boxes),
}));

export const boxesRelations = relations(boxes, ({ one, many }) => ({
  storageUnit: one(storageUnits, {
    fields: [boxes.storageUnitId],
    references: [storageUnits.id],
  }),
  items: many(items),
}));

// Item relations
export const itemsRelations = relations(items, ({ one }) => ({
  user: one(users, {
    fields: [items.userId],
    references: [users.id],
  }),
  room: one(rooms, {
    fields: [items.roomId],
    references: [rooms.id],
  }),
  box: one(boxes, {
    fields: [items.boxId],
    references: [boxes.id],
  }),
}));
