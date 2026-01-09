import { relations } from 'drizzle-orm';
import { users } from './users';
import { items } from './items';
import { properties } from './properties';
import { locations } from './locations';
import { containers } from './containers';
import { itemHistory } from './item-history';
import { movingProjects, movingTasks } from './moving-projects';
import { valuations } from './valuations';
import { insurancePolicies, itemInsurance } from './insurance';
import { projects, projectItems } from './projects';

// User relations
export const usersRelations = relations(users, ({ many }) => ({
  items: many(items),
  properties: many(properties),
  containers: many(containers),
  movingProjects: many(movingProjects),
  insurancePolicies: many(insurancePolicies),
  projects: many(projects),
}));

// Item relations
export const itemsRelations = relations(items, ({ one, many }) => ({
  user: one(users, {
    fields: [items.userId],
    references: [users.id],
  }),
  currentProperty: one(properties, {
    fields: [items.currentPropertyId],
    references: [properties.id],
  }),
  currentLocation: one(locations, {
    fields: [items.currentLocationId],
    references: [locations.id],
  }),
  currentContainer: one(containers, {
    fields: [items.currentContainerId],
    references: [containers.id],
  }),
  history: many(itemHistory),
  valuations: many(valuations),
  insurance: many(itemInsurance),
  projectItems: many(projectItems),
}));

// Property relations
export const propertiesRelations = relations(properties, ({ many }) => ({
  locations: many(locations),
  containers: many(containers),
  items: many(items),
  movingProjectsFrom: many(movingProjects),
  movingProjectsTo: many(movingProjects),
}));

// Location relations
export const locationsRelations = relations(locations, ({ one, many }) => ({
  property: one(properties, {
    fields: [locations.propertyId],
    references: [properties.id],
  }),
  containers: many(containers),
  items: many(items),
}));

// Container relations
export const containersRelations = relations(containers, ({ one, many }) => ({
  currentProperty: one(properties, {
    fields: [containers.currentPropertyId],
    references: [properties.id],
  }),
  currentLocation: one(locations, {
    fields: [containers.currentLocationId],
    references: [locations.id],
  }),
  items: many(items),
}));

// ItemHistory relations
export const itemHistoryRelations = relations(itemHistory, ({ one }) => ({
  item: one(items, {
    fields: [itemHistory.itemId],
    references: [items.id],
  }),
  fromProperty: one(properties, {
    fields: [itemHistory.fromPropertyId],
    references: [properties.id],
  }),
  fromLocation: one(locations, {
    fields: [itemHistory.fromLocationId],
    references: [locations.id],
  }),
  fromContainer: one(containers, {
    fields: [itemHistory.fromContainerId],
    references: [containers.id],
  }),
  toProperty: one(properties, {
    fields: [itemHistory.toPropertyId],
    references: [properties.id],
  }),
  toLocation: one(locations, {
    fields: [itemHistory.toLocationId],
    references: [locations.id],
  }),
  toContainer: one(containers, {
    fields: [itemHistory.toContainerId],
    references: [containers.id],
  }),
}));

// Moving Projects relations
export const movingProjectsRelations = relations(movingProjects, ({ one, many }) => ({
  fromProperty: one(properties, {
    fields: [movingProjects.fromPropertyId],
    references: [properties.id],
  }),
  toProperty: one(properties, {
    fields: [movingProjects.toPropertyId],
    references: [properties.id],
  }),
  tasks: many(movingTasks),
}));

export const movingTasksRelations = relations(movingTasks, ({ one }) => ({
  project: one(movingProjects, {
    fields: [movingTasks.projectId],
    references: [movingProjects.id],
  }),
}));

// Project relations (C3-001)
export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  projectItems: many(projectItems),
}));

export const projectItemsRelations = relations(projectItems, ({ one }) => ({
  project: one(projects, {
    fields: [projectItems.projectId],
    references: [projects.id],
  }),
  item: one(items, {
    fields: [projectItems.itemId],
    references: [items.id],
  }),
}));
