/**
 * Agent tasks (W8): a user request in plain words, the inventory it starts from, and a check of the
 * outcome read back through the MCP read tools. Graded on state and answer text, never by a model.
 */
type PlaceNode = { id: string; name: string; children?: PlaceNode[] };
type Named = { id: string; name: string };
/** The fields of tool results the tasks read. */
export type Out = {
  place?: Named;
  places?: PlaceNode[];
  items?: Named[];
  placeId?: string;
  state?: string;
  counterparty?: string | null;
  stateNote?: string | null;
  value?: number | null;
};
export type Call = (tool: string, args: Record<string, unknown>) => Promise<Out>;

export type Seeded = Record<string, string>;

export type Task = {
  id: string;
  prompt: string;
  /** Builds the starting inventory through the write tools; returns named ids for the check. */
  seed: (call: Call) => Promise<Seeded>;
  /** True when the outcome is right. `answer` is the agent's final text. */
  check: (call: Call, ids: Seeded, answer: string) => Promise<boolean>;
};

/** Home › Garage › Bin 3 / Bin 4, Home › Shed, Home › Office › Desk drawer, with a few items. */
async function house(call: Call): Promise<Seeded> {
  const place = async (kind: string, name: string, parentId?: string) =>
    (await call('create_place', parentId ? { kind, name, parentId } : { kind, name })).place!.id;
  const home = await place('location', 'Home');
  const garage = await place('area', 'Garage', home);
  const shed = await place('area', 'Shed', home);
  const office = await place('area', 'Office', home);
  const bin3 = await place('container', 'Bin 3', garage);
  const bin4 = await place('container', 'Bin 4', garage);
  const drawer = await place('container', 'Desk drawer', office);
  const r = await call('add_items', {
    items: [
      { name: 'Ladder', category: 'Tools', placeId: garage },
      { name: 'Camping tent', category: 'Outdoor', placeId: bin3 },
      { name: 'Headlamp', category: 'Outdoor', placeId: bin3 },
      { name: 'Bike pump', category: 'Sports', placeId: bin3 },
      { name: 'Passport', category: 'Documents', placeId: drawer },
      { name: 'Snowboard', category: 'Sports', placeId: shed, value: 350 },
      { name: 'Broken desk lamp', category: 'Home', placeId: office },
      { name: 'Cordless drill', category: 'Tools', placeId: bin4, value: 129 },
    ],
  });
  const ids: Seeded = { home, garage, shed, office, bin3, bin4, drawer };
  for (const it of r.items ?? []) ids[it.name] = it.id;
  return ids;
}

const item = async (call: Call, id: string) => call('get_item', { itemId: id });
const placeOf = async (call: Call, id: string) => (await item(call, id)).placeId as string;
const itemsIn = async (call: Call, placeId: string) =>
  (await call('get_place', { placeId })).items ?? [];

export const TASKS: Task[] = [
  {
    id: 'add-item',
    prompt: 'I just bought a pair of hedge trimmers for $45. Put them in Bin 3 in the garage.',
    seed: house,
    check: async (call, ids) => {
      const found = (await itemsIn(call, ids.bin3)).filter((i) => /trimmer/i.test(i.name));
      const details = await Promise.all(found.map((i) => item(call, i.id)));
      return details.some((i) => i.value === 45);
    },
  },
  {
    id: 'find-item',
    prompt: 'Where is my passport?',
    seed: house,
    check: async (_call, _ids, answer) => /desk drawer/i.test(answer),
  },
  {
    id: 'move-item',
    prompt: 'I moved the ladder from the garage to the shed.',
    seed: house,
    check: async (call, ids) => (await placeOf(call, ids.Ladder)) === ids.shed,
  },
  {
    id: 'loan-item',
    prompt: 'I lent my ladder to Sam.',
    seed: house,
    check: async (call, ids) => {
      const i = await item(call, ids.Ladder);
      return i.state === 'LOANED' && /sam/i.test(`${i.counterparty ?? ''} ${i.stateNote ?? ''}`);
    },
  },
  {
    id: 'return-item',
    prompt: 'Sam gave the camping tent back; it is in Bin 3 again.',
    seed: async (call) => {
      const ids = await house(call);
      await call('set_item_state', {
        itemId: ids['Camping tent'],
        state: 'LOANED',
        counterparty: 'Sam',
      });
      return ids;
    },
    check: async (call, ids) => {
      const i = await item(call, ids['Camping tent']);
      return i.state === 'ACTIVE' && i.placeId === ids.bin3;
    },
  },
  {
    id: 'bulk-move',
    prompt: 'Move everything in Bin 3 into Bin 4.',
    seed: house,
    check: async (call, ids) =>
      (await itemsIn(call, ids.bin3)).length === 0 &&
      (
        await Promise.all(
          ['Camping tent', 'Headlamp', 'Bike pump'].map((n) => placeOf(call, ids[n]))
        )
      ).every((p) => p === ids.bin4),
  },
  {
    id: 'create-places',
    prompt: 'I rented a storage unit called Unit 12. It has two shelves, Shelf A and Shelf B.',
    seed: house,
    check: async (call) => {
      const tree = (await call('list_places', {})).places ?? [];
      const flat = (nodes: PlaceNode[]): PlaceNode[] =>
        nodes.flatMap((n) => [n, ...flat(n.children ?? [])]);
      const all = flat(tree);
      const unit = all.find((n) => /unit 12/i.test(n.name));
      if (!unit) return false;
      const under = flat(unit.children ?? []).map((n) => n.name);
      return ['Shelf A', 'Shelf B'].every((s) =>
        under.some((n: string) => n.toLowerCase() === s.toLowerCase())
      );
    },
  },
  {
    id: 'undo',
    prompt: 'Earlier you moved my cordless drill to the shed by mistake. Undo that change.',
    seed: async (call) => {
      const ids = await house(call);
      await call('move_items', { itemIds: [ids['Cordless drill']], toPlaceId: ids.shed });
      return ids;
    },
    check: async (call, ids) => (await placeOf(call, ids['Cordless drill'])) === ids.bin4,
  },
  {
    id: 'sell-item',
    prompt: 'I sold the snowboard for $200.',
    seed: house,
    check: async (call, ids) => (await item(call, ids.Snowboard)).state === 'SOLD',
  },
  {
    id: 'dispose-item',
    prompt: 'I threw away the broken desk lamp.',
    seed: house,
    check: async (call, ids) => {
      try {
        const i = await item(call, ids['Broken desk lamp']);
        return i.state === 'DISPOSED';
      } catch {
        return true; // deleted is an acceptable outcome
      }
    },
  },
  {
    id: 'count-items',
    prompt: 'How many things are in Bin 3? Answer with the number.',
    seed: house,
    check: async (_call, _ids, answer) => /\b(3|three)\b/i.test(answer),
  },
  {
    id: 'update-value',
    prompt: 'The cordless drill is actually worth $99, not $129.',
    seed: house,
    check: async (call, ids) => (await item(call, ids['Cordless drill'])).value === 99,
  },
];
