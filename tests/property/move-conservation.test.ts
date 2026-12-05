import fc from 'fast-check';
import { createTestUser } from '../support/users';
import { buildWorld, d, findInTree } from '../support/domain';

// R7 conservation: item counts per place sum to the total before and after moveItems.
// inferred: moving an item to the place it is already in succeeds.
// Only leaf places hold items here, so direct and rolled-up itemCount agree.

const leafKeys = ['bin1', 'bin2', 'office', 'shed'] as const;
type Leaf = (typeof leafKeys)[number];
const leaf = fc.constantFrom<Leaf>(...leafKeys);

describe('R7 property: moveItems conserves item counts', () => {
  test('R7 leaf itemCounts match the model and sum to the total after every move', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(leaf, { minLength: 1, maxLength: 12 }),
        fc.array(
          fc.record({ items: fc.array(fc.nat(), { minLength: 1, maxLength: 5 }), to: leaf }),
          {
            minLength: 1,
            maxLength: 5,
          }
        ),
        async (initial, moves) => {
          const user = await createTestUser();
          const w = await buildWorld(user.agent);
          // buildWorld puts Drill and Saw in Bin 1 and Lamp in Office.
          const where = new Map<string, Leaf>([
            [w.items.drill.id, 'bin1'],
            [w.items.saw.id, 'bin1'],
            [w.items.lamp.id, 'office'],
          ]);
          const { items } = await d.addItems(
            user.agent,
            initial.map((p, i) => ({ name: `Thing ${i}`, placeId: w.places[p].id }))
          );
          // Keyed by name, so the test does not depend on the order addItems returns.
          for (const it of items) where.set(it.id, initial[Number(it.name.slice('Thing '.length))]);
          const ids = [...where.keys()];
          const total = ids.length;

          const check = async () => {
            const tree = await d.listPlaces(user.userId);
            const counts = leafKeys.map((k) => findInTree(tree, w.places[k].id)?.itemCount);
            const expected = leafKeys.map((k) => [...where.values()].filter((v) => v === k).length);
            expect(counts).toEqual(expected);
            expect(counts.reduce((s: number, c) => s + (c ?? 0), 0)).toBe(total);
          };

          await check();
          for (const mv of moves) {
            const batch = [...new Set(mv.items.map((i) => ids[i % ids.length]))];
            await d.moveItems(user.agent, batch, w.places[mv.to].id);
            for (const id of batch) where.set(id, mv.to);
            await check();
          }
        }
      ),
      { seed: 4242, numRuns: 15 }
    );
  }, 180_000);
});
