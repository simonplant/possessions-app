import {
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  jsonb,
  bigint,
  index,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * One row per domain write (R3). `seq` orders changes strictly, newest first, even when two
 * changes share a `createdAt`; history cursors are `seq` values.
 */
export const changes = pgTable(
  'changes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity().notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 50 }).notNull(),
    summary: text('summary').notNull(),
    actorType: varchar('actor_type', { length: 10 }).$type<'user' | 'agent'>().notNull(),
    principalId: text('principal_id').notNull(),
    clientName: text('client_name').notNull(),
    undoesChangeId: uuid('undoes_change_id'),
    undoneByChangeId: uuid('undone_by_change_id'),
    createdAt: timestamp('created_at').notNull(),
  },
  (t) => [index('changes_user_seq_idx').on(t.userId, t.seq.desc())]
);

export const CHANGE_ENTITIES = [
  'location',
  'area',
  'container',
  'item',
  'file',
  'capture',
] as const;
export type ChangeEntity = (typeof CHANGE_ENTITIES)[number];

/** The rows a change wrote: whole-row snapshots before (null when created) and after. */
export const changeRows = pgTable(
  'change_rows',
  {
    changeId: uuid('change_id')
      .notNull()
      .references(() => changes.id, { onDelete: 'cascade' }),
    entity: varchar('entity', { length: 20 }).$type<ChangeEntity>().notNull(),
    entityId: uuid('entity_id').notNull(),
    before: jsonb('before').$type<Record<string, unknown> | null>(),
    after: jsonb('after').$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.changeId, t.entity, t.entityId] }),
    index('change_rows_entity_idx').on(t.entity, t.entityId),
  ]
);

export type ChangeRecord = typeof changes.$inferSelect;
export type ChangeRowRecord = typeof changeRows.$inferSelect;
