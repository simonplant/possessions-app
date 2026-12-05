import { Session, baseUrl } from '../../support/client';
import {
  Agent,
  appUrl,
  seed,
  type ItemDetail,
  type ItemOut,
  type PlaceOut,
  type PlaceTreeOut,
  type Seed,
} from '../../support/mcp';

// R15: every item and place in a tool result carries `webUrl`, its canonical page (plan-w3.md:
// <APP_URL>/items/<id>, /locations/<id>, /locations/<locationId>/areas/<id>, /containers/<id>), which
// returns 200 for the owner's session and needs sign-in.

let owner: Session;
let agent: Agent;
let s: Seed;
beforeAll(async () => {
  owner = await Session.newUser();
  agent = await Agent.connect(owner);
  s = await seed(agent, ' r15');
});
afterAll(async () => {
  await agent?.close();
});

const expectedUrl = (
  kind: 'item' | 'location' | 'area' | 'container',
  id: string,
  locationId?: string
) =>
  ({
    item: `${appUrl()}/items/${id}`,
    location: `${appUrl()}/locations/${id}`,
    area: `${appUrl()}/locations/${locationId}/areas/${id}`,
    container: `${appUrl()}/containers/${id}`,
  })[kind];

/** Every object with an `id` and a `name` in a tool result: the items and places it returned. */
function entities(
  v: unknown,
  out: Array<Record<string, unknown>> = []
): Array<Record<string, unknown>> {
  if (Array.isArray(v)) v.forEach((x) => entities(x, out));
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o.id === 'string' && typeof o.name === 'string') out.push(o);
    Object.values(o).forEach((x) => entities(x, out));
  }
  return out;
}

describe('R15 webUrl on every item and place', () => {
  test('R15 each tool output: every item and place has its canonical webUrl', async () => {
    const outputs: Array<[string, unknown]> = [
      ['search_items', await agent.ok('search_items', { limit: 100 })],
      [
        'search_items detailed',
        await agent.ok('search_items', { limit: 100, response_format: 'detailed' }),
      ],
      ['get_item', await agent.ok('get_item', { itemId: s.drill.id })],
      ['list_places', await agent.ok('list_places', {})],
      ['get_place', await agent.ok('get_place', { placeId: s.garage.id })],
      ['get_place container', await agent.ok('get_place', { placeId: s.bin3.id })],
      [
        'create_place',
        await agent.ok('create_place', { kind: 'container', name: 'Crate', parentId: s.office.id }),
      ],
      [
        'update_place',
        await agent.ok('update_place', { placeId: s.cabin.id, name: 'Cabin r15 renamed' }),
      ],
      ['add_items', await agent.ok('add_items', { items: [{ name: 'Saw', placeId: s.bin3.id }] })],
      ['update_item', await agent.ok('update_item', { itemId: s.lamp.id, quantity: 2 })],
      ['move_items', await agent.ok('move_items', { itemIds: [s.lamp.id], toPlaceId: s.cabin.id })],
      [
        'set_item_state',
        await agent.ok('set_item_state', { itemId: s.drill.id, state: 'UNKNOWN' }),
      ],
    ];
    const kindOf: Record<string, { kind: 'location' | 'area' | 'container'; locationId?: string }> =
      {
        [s.home.id]: { kind: 'location' },
        [s.cabin.id]: { kind: 'location' },
        [s.garage.id]: { kind: 'area', locationId: s.home.id },
        [s.office.id]: { kind: 'area', locationId: s.home.id },
        [s.bin3.id]: { kind: 'container' },
      };
    for (const [tool, out] of outputs) {
      const found = entities(out);
      expect({ tool, any: found.length > 0 }).toEqual({ tool, any: true });
      for (const e of found) {
        const id = e.id as string;
        const place = kindOf[id];
        const isPlace = !!place || ['location', 'area', 'container'].includes(e.kind as string);
        const want = isPlace
          ? expectedUrl(place?.kind ?? (e.kind as 'container'), id, place?.locationId)
          : expectedUrl('item', id);
        expect({ tool, id, webUrl: e.webUrl }).toEqual({ tool, id, webUrl: want });
      }
    }
  });

  test("R15 each webUrl opens for the owner's session and redirects an anonymous visitor", async () => {
    const item = await agent.ok<ItemDetail>('get_item', { itemId: s.drill.id });
    const { places } = await agent.ok<{ places: PlaceTreeOut }>('list_places', {});
    const urls = [item.webUrl, ...entities(places).map((p) => p.webUrl as string)];
    expect(urls.length).toBeGreaterThanOrEqual(6);
    for (const url of urls) {
      expect(url.startsWith(baseUrl())).toBe(true);
      const path = url.slice(baseUrl().length);
      const mine = await owner.fetch(path);
      expect({ url, status: mine.status }).toEqual({ url, status: 200 });
      const anon = await fetch(url, { redirect: 'manual' });
      expect({ url, anonymousOk: anon.status === 200 }).toEqual({ url, anonymousOk: false });
    }
  });

  test('R15 places returned inside items and get_place children carry webUrl too', async () => {
    const res = await agent.ok<{ place: PlaceOut; children: PlaceOut[]; items: ItemOut[] }>(
      'get_place',
      {
        placeId: s.home.id,
      }
    );
    expect(res.place.webUrl).toBe(expectedUrl('location', s.home.id));
    expect(res.children.map((c) => c.webUrl).sort()).toEqual(
      [
        expectedUrl('area', s.garage.id, s.home.id),
        expectedUrl('area', s.office.id, s.home.id),
      ].sort()
    );
  });
});
