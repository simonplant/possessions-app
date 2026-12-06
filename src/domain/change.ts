import { and, eq, getTableColumns, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  areas,
  captures,
  changeRows,
  changes,
  containers,
  itemFiles,
  items,
  locations,
} from '@/db/schema';
import type { ChangeEntity } from '@/db/schema/changes';
import { now } from '@/lib/clock';
import type { Actor } from './types';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Anything that can run a select: the pool or a transaction. */
export type Q = Pick<Tx, 'select'>;

export const TABLES = {
  location: locations,
  area: areas,
  container: containers,
  item: items,
  file: itemFiles,
  capture: captures,
} as const;

/** Columns every inventory table shares. */
export type Row = Record<string, unknown> & {
  id: string;
  userId: string;
  deletedAt: Date | null;
  lastChangeId: string | null;
};

// The tables share id, userId, deletedAt, lastChangeId and updatedAt; the writer only touches those
// by name, and passes every other column through as data. One structural view serves them all.
const view = (e: ChangeEntity) => TABLES[e] as unknown as typeof items;

type Snapshot = Record<string, unknown>;
type Recorded = { entity: ChangeEntity; entityId: string; before: Row | null; after: Row };

/**
 * The only way rows are written: each write locks its row, stamps lastChangeId and updatedAt, and
 * records before/after for the enclosing change.
 */
export class Writer {
  private recorded = new Map<string, Recorded>();

  constructor(
    readonly tx: Tx,
    readonly userId: string,
    readonly changeId: string,
    readonly at: Date,
    public summary: string
  ) {}

  /** Locks the caller's rows by ID, in ID order. Deleted rows only with includeDeleted. */
  async lock(
    entity: ChangeEntity,
    ids: string[],
    opts: { includeDeleted?: boolean; mode?: 'update' | 'share' } = {}
  ): Promise<Row[]> {
    if (!ids.length) return [];
    const t = view(entity);
    const where = [eq(t.userId, this.userId), inArray(t.id, ids)];
    if (!opts.includeDeleted) where.push(isNull(t.deletedAt));
    const rows = await this.tx
      .select()
      .from(t)
      .where(and(...where))
      .orderBy(t.id)
      .for(opts.mode ?? 'update');
    return rows as unknown as Row[];
  }

  async insert(entity: ChangeEntity, values: Record<string, unknown>): Promise<Row> {
    const [row] = await this.tx
      .insert(view(entity))
      .values({
        ...(values as typeof items.$inferInsert),
        userId: this.userId,
        lastChangeId: this.changeId,
        createdAt: this.at,
        updatedAt: this.at,
      })
      .returning();
    return this.record(entity, null, row as unknown as Row);
  }

  /** `before` must be a row this transaction locked. */
  async update(entity: ChangeEntity, before: Row, patch: Record<string, unknown>): Promise<Row> {
    return this.write(entity, before, { ...patch, lastChangeId: this.changeId });
  }

  softDelete(entity: ChangeEntity, before: Row): Promise<Row> {
    return this.update(entity, before, { deletedAt: this.at });
  }

  /**
   * Writes a snapshot back, its lastChangeId included, so undoing several changes in reverse order
   * succeeds. Only columns that still exist are written; timestamps are revived from JSON.
   */
  async restore(entity: ChangeEntity, before: Row, snapshot: Snapshot): Promise<Row> {
    const patch: Record<string, unknown> = {};
    for (const [key, col] of Object.entries(getTableColumns(TABLES[entity]))) {
      if (key === 'id' || key === 'userId' || !(key in snapshot)) continue;
      const v = snapshot[key];
      patch[key] = v != null && col.columnType === 'PgTimestamp' ? new Date(v as string) : v;
    }
    return this.write(entity, before, patch);
  }

  private async write(entity: ChangeEntity, before: Row, patch: Record<string, unknown>) {
    const t = view(entity);
    const [row] = await this.tx
      .update(t)
      .set({ ...(patch as Partial<typeof items.$inferInsert>), updatedAt: this.at })
      .where(and(eq(t.id, before.id), eq(t.userId, this.userId)))
      .returning();
    return this.record(entity, before, row as unknown as Row);
  }

  private record(entity: ChangeEntity, before: Row | null, after: Row): Row {
    const key = `${entity}:${after.id}`;
    const prior = this.recorded.get(key);
    this.recorded.set(key, {
      entity,
      entityId: after.id,
      before: prior ? prior.before : before,
      after,
    });
    return after;
  }

  touched(): Recorded[] {
    return [...this.recorded.values()];
  }
}

/**
 * Runs `fn` in one transaction that records one change. Any throw rolls back every write and the
 * change itself.
 */
export async function withChange<T>(
  actor: Actor,
  kind: string,
  summary: string,
  fn: (w: Writer) => Promise<T>,
  opts: { undoes?: string } = {}
): Promise<{ changeId: string; result: T }> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await runChange(actor, kind, summary, fn, opts);
    } catch (e) {
      if (attempt >= MAX_ATTEMPTS || !isRetryable(e)) throw e;
      // Concurrent writes locking the same places in different orders: one side is aborted; run it again.
      await new Promise((r) => setTimeout(r, 5 + Math.random() * 20 * attempt));
    }
  }
}

const MAX_ATTEMPTS = 4;
/** Postgres deadlock_detected and serialization_failure, raw or wrapped by the ORM. */
function isRetryable(e: unknown): boolean {
  const code = (x: unknown) => (x as { code?: string } | null)?.code;
  const c = code(e) ?? code((e as { cause?: unknown } | null)?.cause);
  return c === '40P01' || c === '40001';
}

async function runChange<T>(
  actor: Actor,
  kind: string,
  summary: string,
  fn: (w: Writer) => Promise<T>,
  opts: { undoes?: string }
): Promise<{ changeId: string; result: T }> {
  return db.transaction(async (tx) => {
    const w = new Writer(tx, actor.userId, crypto.randomUUID(), now(), summary);
    const result = await fn(w);
    await tx.insert(changes).values({
      id: w.changeId,
      userId: actor.userId,
      kind,
      summary: w.summary,
      actorType: actor.actorType,
      principalId: actor.principalId,
      clientName: actor.clientName,
      undoesChangeId: opts.undoes ?? null,
      createdAt: w.at,
    });
    const rows = w.touched();
    if (rows.length) {
      await tx.insert(changeRows).values(
        rows.map((r) => ({
          changeId: w.changeId,
          entity: r.entity,
          entityId: r.entityId,
          before: r.before,
          after: r.after,
        }))
      );
    }
    return { changeId: w.changeId, result };
  });
}
