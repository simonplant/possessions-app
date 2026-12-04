import { createTestUser, type Actor } from '../../support/users';
import { allChanges, buildWorld, d, PNG, type World } from '../../support/domain';

// R3: every write appends history carrying actorType, principalId, clientName and a changeId.
// Plan: exactly one change per write function, with ≥ 1 row per entity touched.

type Expected = { entity: string; entityId: string; created?: boolean };
type Write = {
  fn: string;
  run: (a: Actor, w: World) => Promise<{ changeId: string; rows: Expected[] }>;
};

const writes: Write[] = [
  {
    fn: 'createPlace',
    run: async (a) => {
      const r = await d.createPlace(a, { kind: 'location', name: 'Storage unit' });
      return {
        changeId: r.changeId,
        rows: [{ entity: 'location', entityId: r.place.id, created: true }],
      };
    },
  },
  {
    fn: 'createPlace',
    run: async (a, w) => {
      const r = await d.createPlace(a, { kind: 'area', name: 'Attic', parentId: w.places.home.id });
      return {
        changeId: r.changeId,
        rows: [{ entity: 'area', entityId: r.place.id, created: true }],
      };
    },
  },
  {
    fn: 'createPlace',
    run: async (a, w) => {
      const r = await d.createPlace(a, {
        kind: 'container',
        name: 'Bin 3',
        parentId: w.places.garage.id,
      });
      return {
        changeId: r.changeId,
        rows: [{ entity: 'container', entityId: r.place.id, created: true }],
      };
    },
  },
  {
    fn: 'updatePlace',
    run: async (a, w) => {
      const r = await d.updatePlace(a, w.places.garage.id, { name: 'Workshop' });
      return { changeId: r.changeId, rows: [{ entity: 'area', entityId: w.places.garage.id }] };
    },
  },
  {
    fn: 'updatePlace',
    // Moving a container rewrites its items' derived place columns in the same change.
    run: async (a, w) => {
      const r = await d.updatePlace(a, w.places.bin1.id, { parentId: w.places.shed.id });
      return {
        changeId: r.changeId,
        rows: [
          { entity: 'container', entityId: w.places.bin1.id },
          { entity: 'item', entityId: w.items.drill.id },
          { entity: 'item', entityId: w.items.saw.id },
        ],
      };
    },
  },
  {
    fn: 'deletePlace',
    run: async (a, w) => {
      const r = await d.deletePlace(a, w.places.bin2.id);
      return { changeId: r.changeId, rows: [{ entity: 'container', entityId: w.places.bin2.id }] };
    },
  },
  {
    fn: 'addItems',
    run: async (a, w) => {
      const r = await d.addItems(a, [
        { name: 'Hammer', placeId: w.places.bin2.id },
        { name: 'Level', placeId: w.places.bin2.id },
        { name: 'Rug' },
      ]);
      return {
        changeId: r.changeId,
        rows: r.items.map((i) => ({ entity: 'item', entityId: i.id, created: true })),
      };
    },
  },
  {
    fn: 'updateItem',
    run: async (a, w) => {
      const r = await d.updateItem(a, w.items.drill.id, { description: 'Cordless, 18V' });
      return { changeId: r.changeId, rows: [{ entity: 'item', entityId: w.items.drill.id }] };
    },
  },
  {
    fn: 'moveItems',
    run: async (a, w) => {
      const r = await d.moveItems(a, [w.items.drill.id, w.items.saw.id], w.places.office.id);
      return {
        changeId: r.changeId,
        rows: [
          { entity: 'item', entityId: w.items.drill.id },
          { entity: 'item', entityId: w.items.saw.id },
        ],
      };
    },
  },
  {
    fn: 'setItemState',
    run: async (a, w) => {
      const r = await d.setItemState(a, w.items.lamp.id, { state: 'LOANED', counterparty: 'Ana' });
      return { changeId: r.changeId, rows: [{ entity: 'item', entityId: w.items.lamp.id }] };
    },
  },
  {
    fn: 'deleteItem',
    run: async (a, w) => {
      const r = await d.deleteItem(a, w.items.lamp.id);
      return { changeId: r.changeId, rows: [{ entity: 'item', entityId: w.items.lamp.id }] };
    },
  },
  {
    fn: 'attachFile',
    run: async (a, w) => {
      const r = await d.attachFile(a, w.items.drill.id, {
        kind: 'photo',
        bytes: PNG,
        mimeType: 'image/png',
        filename: 'drill.png',
      });
      return {
        changeId: r.changeId,
        rows: [{ entity: 'file', entityId: r.file.id, created: true }],
      };
    },
  },
  {
    fn: 'undoChange',
    run: async (a, w) => {
      const edit = await d.updateItem(a, w.items.saw.id, { name: 'Hand saw' });
      const r = await d.undoChange(a, edit.changeId);
      return { changeId: r.changeId, rows: [{ entity: 'item', entityId: w.items.saw.id }] };
    },
  },
];

const actors = ['agent', 'web'] as const;
const table = writes.flatMap((w) => actors.map((actor) => ({ ...w, actor })));

describe('R3 history: each write function records exactly one change carrying the actor', () => {
  test.each(table)(
    'R3 $fn as $actor: one change, actor fields, ≥ 1 row per entity touched',
    async ({ fn, run, actor }) => {
      const user = await createTestUser();
      const world = await buildWorld(user.agent);
      const a = user[actor];

      const before = await allChanges(user.userId);
      const { changeId, rows } = await run(a, world);
      const after = await allChanges(user.userId);

      // undoChange's own setup writes one extra change (the edit being undone).
      const setupWrites = fn === 'undoChange' ? 1 : 0;
      expect(after).toHaveLength(before.length + setupWrites + 1);
      // inferred: newest first holds strictly for consecutive writes, even if their timestamps tie.
      expect(after[0].changeId).toBe(changeId);
      expect(before.map((c) => c.changeId)).not.toContain(changeId);

      const change = after[0];
      // inferred: Change.kind is the domain function's name as written in the plan ("kind (function name)").
      expect(change).toMatchObject({
        changeId,
        kind: fn,
        actorType: a.actorType,
        principalId: a.principalId,
        clientName: a.clientName,
      });
      // Error fields: every Change has a non-empty summary.
      for (const c of after) {
        expect({ kind: c.kind, summary: typeof c.summary === 'string' && c.summary.trim() !== '' }).toEqual({
          kind: c.kind,
          summary: true,
        });
      }
      for (const r of rows) {
        const matching = change.rows.filter(
          (x) => x.entity === r.entity && x.entityId === r.entityId
        );
        expect({ ...r, count: matching.length >= 1 }).toEqual({ ...r, count: true });
        if (r.created) {
          for (const m of matching) {
            expect(m.before).toBeNull();
            expect(m.after).not.toBeNull();
          }
        }
      }
    }
  );

  test('R3 web writes carry actorType user; agent writes carry agent', async () => {
    const user = await createTestUser();
    const web = await d.createPlace(user.web, { kind: 'location', name: 'Flat' });
    const agent = await d.createPlace(user.agent, { kind: 'location', name: 'Boat' });
    const byId = new Map((await allChanges(user.userId)).map((c) => [c.changeId, c]));
    expect(byId.get(web.changeId)).toMatchObject({
      actorType: 'user',
      principalId: 'web',
      clientName: 'Possessions web',
    });
    expect(byId.get(agent.changeId)).toMatchObject({
      actorType: 'agent',
      principalId: user.agent.principalId,
      clientName: 'Test agent',
    });
  });
});

describe('R3 history reads (getHistory, R6 shape)', () => {
  test('R3 getHistory itemId returns exactly the changes that touched that item, newest first', async () => {
    const user = await createTestUser();
    const w = await buildWorld(user.agent);
    const rename = await d.updateItem(user.agent, w.items.drill.id, { name: 'Impact drill' });
    await d.updateItem(user.agent, w.items.lamp.id, { name: 'Desk lamp' });
    const move = await d.moveItems(user.agent, [w.items.drill.id], w.places.office.id);

    const changes = await allChanges(user.userId, { itemId: w.items.drill.id });
    expect(changes.map((c) => c.changeId).slice(0, 2)).toEqual([move.changeId, rename.changeId]);
    // The third and last is the addItems change that created Drill.
    expect(changes).toHaveLength(3);
    expect(changes[2]).toMatchObject({ kind: 'addItems' });
    for (const c of changes) {
      expect(c.rows.some((r) => r.entity === 'item' && r.entityId === w.items.drill.id)).toBe(true);
    }
  });

  test('R3 getHistory placeId includes the changes that wrote that place and excludes unrelated ones', async () => {
    const user = await createTestUser();
    const w = await buildWorld(user.agent);
    const rename = await d.updatePlace(user.agent, w.places.shed.id, { name: 'Woodshed' });
    const unrelated = await d.updatePlace(user.agent, w.places.office.id, { name: 'Study' });

    const ids = (await allChanges(user.userId, { placeId: w.places.shed.id })).map(
      (c) => c.changeId
    );
    expect(ids[0]).toBe(rename.changeId);
    expect(ids).not.toContain(unrelated.changeId);
  });

  test('R3 getHistory pages with limit and cursor: same changes, same order, no repeats', async () => {
    const user = await createTestUser();
    await buildWorld(user.agent);
    const all = await allChanges(user.userId);
    const paged = await allChanges(user.userId, { limit: 1 });
    expect(paged.map((c) => c.changeId)).toEqual(all.map((c) => c.changeId));
    expect(new Set(all.map((c) => c.changeId)).size).toBe(all.length);
    const first = await d.getHistory(user.userId, { limit: 1 });
    expect(first.changes).toHaveLength(1);
    expect(first.nextCursor).toEqual(expect.any(String));
  });

  test.each([
    { kind: 'location', parent: undefined },
    { kind: 'container', parent: 'garage' },
  ] as const)(
    'R3 getHistory placeId for a $kind includes the createPlace change that made it',
    async ({ kind, parent }) => {
      const user = await createTestUser();
      const w = await buildWorld(user.agent);
      const created = await d.createPlace(user.agent, {
        kind,
        name: 'New place',
        parentId: parent ? w.places[parent].id : undefined,
      });
      await d.updatePlace(user.agent, w.places.office.id, { name: 'Study' });

      const changes = await allChanges(user.userId, { placeId: created.place.id });
      expect(changes.map((c) => ({ changeId: c.changeId, kind: c.kind }))).toContainEqual({
        changeId: created.changeId,
        kind: 'createPlace',
      });
    }
  );

  test('R3 paging with limit 1 across 12 changes returns each exactly once, newest first', async () => {
    const user = await createTestUser();
    const written: string[] = [];
    for (let i = 0; i < 12; i++) {
      written.push((await d.createPlace(user.agent, { kind: 'location', name: `L${i}` })).changeId);
    }
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
      const res = await d.getHistory(user.userId, { limit: 1, cursor });
      expect(res.changes.length).toBeLessThanOrEqual(1);
      seen.push(...res.changes.map((c) => c.changeId));
      cursor = res.nextCursor ?? undefined;
      if (!cursor) break;
    }
    expect(seen).toEqual([...written].reverse());
  });

  test('R3 getHistory since a time after every change returns no changes', async () => {
    const user = await createTestUser();
    await buildWorld(user.agent);
    const res = await d.getHistory(user.userId, { since: '2999-01-01T00:00:00.000Z' });
    expect(res.changes).toEqual([]);
  });
});
