import { createTestUser, type Actor } from '../support/users';
import { d, type Place, type PlaceTree } from '../support/domain';

// R4/R5 under concurrency (plan-w2: every write runs in one transaction; the domain uses a connection pool).
// Rounds of two concurrent writes drawn from undo, container move, moveItems, addItems and deletePlace of an
// empty area. Every call resolves or rejects with a DomainError, and after each round every live item's
// path agrees with listPlaces: an item in a container sits under the container's current area and location.

const CODES = ['INVALID_INPUT', 'NOT_FOUND', 'CONFLICT'];
const isDomainError = (e: unknown) =>
  typeof e === 'object' &&
  e !== null &&
  CODES.includes(String((e as { code?: unknown }).code)) &&
  typeof (e as { message?: unknown }).message === 'string';

type Op = 'undo' | 'moveContainer' | 'moveItems' | 'addItems' | 'deleteArea';
const OPS: Op[] = ['undo', 'moveContainer', 'moveItems', 'addItems', 'deleteArea'];
// Every unordered pair, the same op twice included: 15 pairings, cycled.
const PAIRS: Array<[Op, Op]> = OPS.flatMap((a, i) => OPS.slice(i).map((b) => [a, b] as [Op, Op]));
const ROUNDS = 60;

type Node = PlaceTree[number];
function index(tree: PlaceTree, chain: string[] = [], out = new Map<string, { node: Node; chain: string[] }>()) {
  for (const node of tree) {
    const here = [...chain, node.name];
    out.set(node.id, { node, chain: here });
    index(node.children, here, out);
  }
  return out;
}

describe('R4/R5 concurrency: concurrent writes keep item places consistent', () => {
  test('R4 60 rounds of concurrent write pairs: only DomainErrors, paths agree with listPlaces', async () => {
    const user = await createTestUser();
    const a: Actor = user.agent;
    const place = async (kind: Place['kind'], name: string, parentId?: string) =>
      (await d.createPlace(a, { kind, name, parentId })).place;

    const home = await place('location', 'Home');
    const a1 = await place('area', 'A1', home.id);
    await place('area', 'A2', home.id);
    const box = await place('container', 'Box', a1.id);
    const { items: seed } = await d.addItems(a, [
      { name: 'In box 1', placeId: box.id },
      { name: 'In box 2', placeId: box.id },
      { name: 'In box 3', placeId: box.id },
      { name: 'In A1 1', placeId: a1.id },
      { name: 'In A1 2', placeId: a1.id },
      { name: 'At home', placeId: home.id },
    ]);
    const itemIds = seed.map((i) => i.id);
    const undoable: string[] = [];
    let areaCount = 2;
    const tally = Object.fromEntries(OPS.map((op) => [op, { ok: 0, rejected: 0 }])) as Record<
      Op,
      { ok: number; rejected: number }
    >;

    for (let round = 0; round < ROUNDS; round++) {
      // Sequential setup: a fresh undoable move, and an empty area the container is not in.
      const out = itemIds[round % itemIds.length];
      undoable.push((await d.moveItems(a, [out], home.id)).changeId);

      const tree = await d.listPlaces(user.userId);
      const homeNode = index(tree).get(home.id)?.node;
      if (!homeNode) throw new Error(`round ${round}: Home missing from listPlaces`);
      const boxArea = homeNode.children.find((c) => c.children.some((x) => x.id === box.id));
      let empty = homeNode.children.find(
        (c) => c.id !== boxArea?.id && c.children.length === 0 && c.itemCount === 0
      )?.id;
      if (!empty) empty = (await place('area', `A${++areaCount}`, home.id)).id;
      const target = empty;

      const run: Record<Op, () => Promise<unknown>> = {
        undo: async () => d.undoChange(a, undoable[undoable.length - 1]),
        moveContainer: async () => {
          const r = await d.updatePlace(a, box.id, { parentId: target });
          undoable.push(r.changeId);
          return r;
        },
        moveItems: async () => {
          const r = await d.moveItems(a, [out, itemIds[(round + 3) % itemIds.length]], box.id);
          undoable.push(r.changeId);
          return r;
        },
        addItems: async () => {
          const r = await d.addItems(a, [{ name: `Added ${round}`, placeId: box.id }]);
          itemIds.push(...r.items.map((i) => i.id));
          return r;
        },
        deleteArea: async () => d.deletePlace(a, target),
      };

      const pair = PAIRS[round % PAIRS.length];
      const outcomes = await Promise.all(
        pair.map((op) =>
          run[op]().then(
            () => ({ op, ok: true as const }),
            (error: unknown) => ({ op, ok: false as const, error })
          )
        )
      );
      const foreign = outcomes
        .filter((o) => !o.ok && !isDomainError(o.error))
        .map((o) => ({ round, op: o.op, error: String(!o.ok && o.error) }));
      expect(foreign).toEqual([]);
      for (const o of outcomes) tally[o.op][o.ok ? 'ok' : 'rejected']++;

      // State after the round, re-derived from the reads.
      const places = index(await d.listPlaces(user.userId));
      const boxEntry = places.get(box.id);
      expect({ round, pair, boxInTree: !!boxEntry }).toEqual({ round, pair, boxInTree: true });
      const boxParent = boxEntry && places.get(boxEntry.node.parentId ?? '');
      expect({ round, pair, boxParentKind: boxParent?.node.kind }).toEqual({
        round,
        pair,
        boxParentKind: 'area',
      });

      const inBox: string[] = [];
      for (const id of itemIds) {
        const item = await d.getItem(user.userId, id);
        const at = item.placeId ? places.get(item.placeId) : undefined;
        expect({ round, pair, id, placeLive: !!at }).toEqual({ round, pair, id, placeLive: true });
        expect({ round, pair, id, path: item.path }).toEqual({
          round,
          pair,
          id,
          path: at?.chain.join(' › '),
        });
        if (item.placeId === box.id) inBox.push(id);
      }
      const boxItems = (await d.getPlace(user.userId, box.id)).items.map((i) => i.id);
      expect({ round, pair, boxItems: [...boxItems].sort() }).toEqual({
        round,
        pair,
        boxItems: [...inBox].sort(),
      });
    }

    // The rounds exercised real writes: every op succeeded at least once, and the racing pairs that cannot
    // both win (undo + undo of one change, deletePlace + deletePlace of one area) produced rejections.
    expect(OPS.filter((op) => tally[op].ok === 0)).toEqual([]);
    expect(tally.undo.rejected).toBeGreaterThan(0);
    expect(tally.deleteArea.rejected).toBeGreaterThan(0);
  }, 180_000);
});
