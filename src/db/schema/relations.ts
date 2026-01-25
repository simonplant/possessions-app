import { relations } from 'drizzle-orm';
import { users } from './users';
import { items } from './items';
import { locations } from './locations';
import { areas } from './areas';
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
import { itemShares } from './item-shares';
import { resourcePermissions } from './resource-permissions';
import { truckRentalQuotes } from './truck-rental-quotes';
import { laborQuotes } from './labor-quotes';
import { fullserviceMoverQuotes } from './fullservice-mover-quotes';
import { storageFinderQuotes } from './storage-finder-quotes';
import { homeInsuranceQuotes } from './home-insurance-quotes';

// User relations
export const usersRelations = relations(users, ({ many }) => ({
  items: many(items),
  locations: many(locations),
  containers: many(containers),
  movingProjects: many(movingProjects),
  insurancePolicies: many(insurancePolicies),
  projects: many(projects),
  ownedHouseholds: many(households),
  householdMemberships: many(householdMembers),
  householdActivity: many(householdActivity),
  alerts: many(alerts),
  alertPreferences: many(userAlertPreferences),
  homeInsuranceQuotes: many(homeInsuranceQuotes),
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
  valuations: many(valuations),
  insurance: many(itemInsurance),
  projectItems: many(projectItems),
  documents: many(documents),
  shares: many(itemShares),
}));

// Location relations (formerly Building relations)
export const locationsRelations = relations(locations, ({ many }) => ({
  areas: many(areas),
  containers: many(containers),
  items: many(items),
  movingProjectsFrom: many(movingProjects),
  movingProjectsTo: many(movingProjects),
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

// Moving Projects relations
export const movingProjectsRelations = relations(movingProjects, ({ one, many }) => ({
  fromLocation: one(locations, {
    fields: [movingProjects.fromLocationId],
    references: [locations.id],
  }),
  toLocation: one(locations, {
    fields: [movingProjects.toLocationId],
    references: [locations.id],
  }),
  tasks: many(movingTasks),
  truckRentalQuotes: many(truckRentalQuotes),
  laborQuotes: many(laborQuotes),
  moverQuotes: many(fullserviceMoverQuotes),
}));

// Truck Rental Quotes relations (MOV-INT-001)
export const truckRentalQuotesRelations = relations(truckRentalQuotes, ({ one }) => ({
  project: one(movingProjects, {
    fields: [truckRentalQuotes.projectId],
    references: [movingProjects.id],
  }),
}));

// Labor Quotes relations (MOV-INT-002)
export const laborQuotesRelations = relations(laborQuotes, ({ one }) => ({
  project: one(movingProjects, {
    fields: [laborQuotes.projectId],
    references: [movingProjects.id],
  }),
}));

// Full-Service Mover Quotes relations (MOV-INT-003)
export const fullserviceMoverQuotesRelations = relations(fullserviceMoverQuotes, ({ one }) => ({
  project: one(movingProjects, {
    fields: [fullserviceMoverQuotes.projectId],
    references: [movingProjects.id],
  }),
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

// Resource Permissions relations (L3-001)
export const resourcePermissionsRelations = relations(resourcePermissions, ({ one }) => ({
  household: one(households, {
    fields: [resourcePermissions.householdId],
    references: [households.id],
  }),
  grantedTo: one(users, {
    fields: [resourcePermissions.grantedToUserId],
    references: [users.id],
    relationName: 'permissionGrantedTo',
  }),
  grantedBy: one(users, {
    fields: [resourcePermissions.grantedByUserId],
    references: [users.id],
    relationName: 'permissionGrantedBy',
  }),
}));

// Storage Finder Quotes relations (STOR-INT-001)
export const storageFinderQuotesRelations = relations(storageFinderQuotes, ({ one }) => ({
  user: one(users, {
    fields: [storageFinderQuotes.userId],
    references: [users.id],
  }),
}));

// Home Insurance Quotes relations (INS-INT-001)
export const homeInsuranceQuotesRelations = relations(homeInsuranceQuotes, ({ one }) => ({
  user: one(users, {
    fields: [homeInsuranceQuotes.userId],
    references: [users.id],
  }),
}));
