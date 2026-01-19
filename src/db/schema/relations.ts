import { relations } from 'drizzle-orm';
import { users } from './users';
import { items } from './items';
import { buildings } from './buildings';
import { locations } from './locations';
import { containers } from './containers';
import { itemHistory } from './item-history';
import { movingProjects, movingTasks } from './moving-projects';
import { valuations } from './valuations';
import { insurancePolicies, itemInsurance } from './insurance';
import { projects, projectItems } from './projects';
import {
  households,
  householdMembers,
  householdInvitations,
  householdActivity,
} from './households';
import { documents } from './documents';
import { alerts, userAlertPreferences } from './alerts';

// User relations
export const usersRelations = relations(users, ({ many }) => ({
  items: many(items),
  buildings: many(buildings),
  containers: many(containers),
  movingProjects: many(movingProjects),
  insurancePolicies: many(insurancePolicies),
  projects: many(projects),
  ownedHouseholds: many(households),
  householdMemberships: many(householdMembers),
  householdActivity: many(householdActivity),
  alerts: many(alerts),
  alertPreferences: many(userAlertPreferences),
}));

// Item relations
export const itemsRelations = relations(items, ({ one, many }) => ({
  user: one(users, {
    fields: [items.userId],
    references: [users.id],
  }),
  currentBuilding: one(buildings, {
    fields: [items.currentBuildingId],
    references: [buildings.id],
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
  documents: many(documents),
}));

// Building relations
export const buildingsRelations = relations(buildings, ({ many }) => ({
  locations: many(locations),
  containers: many(containers),
  items: many(items),
  movingProjectsFrom: many(movingProjects),
  movingProjectsTo: many(movingProjects),
}));

// Location relations
export const locationsRelations = relations(locations, ({ one, many }) => ({
  building: one(buildings, {
    fields: [locations.buildingId],
    references: [buildings.id],
  }),
  containers: many(containers),
  items: many(items),
}));

// Container relations
export const containersRelations = relations(containers, ({ one, many }) => ({
  currentBuilding: one(buildings, {
    fields: [containers.currentBuildingId],
    references: [buildings.id],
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
  fromBuilding: one(buildings, {
    fields: [itemHistory.fromBuildingId],
    references: [buildings.id],
  }),
  fromLocation: one(locations, {
    fields: [itemHistory.fromLocationId],
    references: [locations.id],
  }),
  fromContainer: one(containers, {
    fields: [itemHistory.fromContainerId],
    references: [containers.id],
  }),
  toBuilding: one(buildings, {
    fields: [itemHistory.toBuildingId],
    references: [buildings.id],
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
  fromBuilding: one(buildings, {
    fields: [movingProjects.fromBuildingId],
    references: [buildings.id],
  }),
  toBuilding: one(buildings, {
    fields: [movingProjects.toBuildingId],
    references: [buildings.id],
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

// Household relations (DATA-004)
export const householdsRelations = relations(households, ({ one, many }) => ({
  owner: one(users, {
    fields: [households.ownerId],
    references: [users.id],
  }),
  members: many(householdMembers),
  invitations: many(householdInvitations),
  activity: many(householdActivity),
}));

export const householdMembersRelations = relations(householdMembers, ({ one }) => ({
  household: one(households, {
    fields: [householdMembers.householdId],
    references: [households.id],
  }),
  user: one(users, {
    fields: [householdMembers.userId],
    references: [users.id],
  }),
  inviter: one(users, {
    fields: [householdMembers.invitedBy],
    references: [users.id],
  }),
}));

export const householdInvitationsRelations = relations(householdInvitations, ({ one }) => ({
  household: one(households, {
    fields: [householdInvitations.householdId],
    references: [households.id],
  }),
  inviter: one(users, {
    fields: [householdInvitations.invitedBy],
    references: [users.id],
  }),
}));

export const householdActivityRelations = relations(householdActivity, ({ one }) => ({
  household: one(households, {
    fields: [householdActivity.householdId],
    references: [households.id],
  }),
  actor: one(users, {
    fields: [householdActivity.actorId],
    references: [users.id],
  }),
}));

// Alerts relations (AI-ASSIST-001)
export const alertsRelations = relations(alerts, ({ one }) => ({
  user: one(users, {
    fields: [alerts.userId],
    references: [users.id],
  }),
}));

export const userAlertPreferencesRelations = relations(userAlertPreferences, ({ one }) => ({
  user: one(users, {
    fields: [userAlertPreferences.userId],
    references: [users.id],
  }),
}));
