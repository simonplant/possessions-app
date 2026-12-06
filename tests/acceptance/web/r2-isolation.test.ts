import { Session } from '../../support/client';
import { Agent, allHistory, seed, type ChangeOut, type ItemDetail, type Seed } from '../../support/mcp';
import { itemLinks, page } from '../../support/web';

// plan-w5.md, R2: another user's item and place IDs, deleted IDs and unknown IDs on every screen URL →
// 404 without their data; their changes are absent from /activity; undoing their change → 404.

let owner: Session;
let ownerAgent: Agent;
let o: Seed;
let intruder: Session;
let intruderAgent: Agent;
let i: Seed;
let deletedItem: string;
let deletedPlace: string;

beforeAll(async () => {
  owner = await Session.newUser();
  ownerAgent = await Agent.connect(owner);
  o = await seed(ownerAgent, ' ownr2');
  intruder = await Session.newUser();
  intruderAgent = await Agent.connect(intruder);
  i = await seed(intruderAgent, ' intr2');
  deletedItem = o.lamp.id;
  await ownerAgent.ok('delete_item', { itemId: o.lamp.id });
  deletedPlace = o.cabin.id;
  await ownerAgent.ok('delete_place', { placeId: o.cabin.id });
}, 60_000);
afterAll(async () => {
  await ownerAgent?.close();
  await intruderAgent?.close();
});

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const screens = {
  item: (id: string) => `/items/${id}`,
  location: (id: string) => `/locations/${id}`,
  area: (loc: string, id: string) => `/locations/${loc}/areas/${id}`,
  container: (id: string) => `/containers/${id}`,
};

describe("R2 the intruder opens the owner's screen URLs → 404, nothing of theirs shown", () => {
  test.each([
    ['item', () => screens.item(o.drill.id), () => screens.item(i.drill.id)],
    ['location', () => screens.location(o.home.id), () => screens.location(i.home.id)],
    ['area', () => screens.area(o.home.id, o.garage.id), () => screens.area(i.home.id, i.garage.id)],
    ['own location, their area', () => screens.area(i.home.id, o.garage.id), () => screens.area(i.home.id, i.office.id)],
    // inferred: an area URL under a location it does not belong to is not that area's page.
    ['their location, own area',() => screens.area(o.home.id, i.garage.id), () => screens.area(i.home.id, i.garage.id)],
    ['container', () => screens.container(o.bin3.id), () => screens.container(i.bin3.id)],
    ['location with ?q=', () => `${screens.location(o.home.id)}?q=Drill`, () => `${screens.location(i.home.id)}?q=Drill`],
  ])('R2 %s', async (label, theirs, own) => {
    const p = await page(intruder, theirs());
    const control = await page(intruder, own());
    expect({
      label,
      status: p.status,
      leaks: ['ownr2', o.drill.id].filter((x) => p.html.includes(x) && !theirs().includes(x)),
      control: control.status,
    }).toEqual({ label, status: 404, leaks: [], control: 200 });
  });
});

describe('R2 deleted and unknown IDs → 404 for the owner', () => {
  test.each([
    ['deleted item', () => screens.item(deletedItem)],
    ['deleted location', () => screens.location(deletedPlace)],
    ['unknown item', () => screens.item(UNKNOWN)],
    ['unknown location', () => screens.location(UNKNOWN)],
    ['unknown area', () => screens.area(o.home.id, UNKNOWN)],
    ['unknown container', () => screens.container(UNKNOWN)],
    ['malformed item id', () => screens.item('not-a-uuid')],
    ['malformed container id', () => screens.container('not-a-uuid')],
  ])('R2 %s', async (label, path) => {
    const p = await page(owner, path());
    expect({ label, status: p.status }).toEqual({ label, status: 404 });
  });

  test("R2 the owner's live item still opens (control)", async () => {
    expect((await page(owner, screens.item(o.drill.id))).status).toBe(200);
  });
});

describe('R2 activity, search and undo across users', () => {
  // Both users run seed(), so several summaries ("Created area Garage", "Added 1 item") are the same text
  // in both histories. The oracle counts: each summary's occurrences in the page's visible text must equal
  // its occurrences across the intruder's own summaries; one leaked owner row raises a count above that.
  test("R2 /activity shows the intruder's changes and none of the owner's", async () => {
    const p = await page(intruder, '/activity');
    const ownerChanges = await allHistory(ownerAgent);
    const mine = (await allHistory(intruderAgent)).map((c: ChangeOut) => String(c.summary));
    const theirs = ownerChanges.map((c: ChangeOut) => String(c.summary));
    const count = (hay: string, needle: string) => hay.split(needle).length - 1;
    const expected = (s: string) => mine.reduce((n, m) => n + count(m, s), 0);
    const over = [...new Set([...mine, ...theirs])]
      .map((s) => ({ summary: s, shown: count(p.text, s), own: expected(s) }))
      .filter((r) => r.shown !== r.own);
    expect({
      status: p.status,
      mine: mine.filter((s) => p.text.includes(s)).length,
      theirs: theirs.length > 0,
      over,
      name: p.html.includes('ownr2'),
      ids: ownerChanges.filter((c) => p.html.includes(c.changeId)).length,
    }).toEqual({ status: 200, mine: mine.length, theirs: true, over: [], name: false, ids: 0 });
  });

  test("R2 /?q= finds the intruder's drill, never the owner's", async () => {
    const p = await page(intruder, '/?q=Drill');
    const shown = itemLinks(p.html);
    expect({ status: p.status, own: shown.has(i.drill.id), theirs: shown.has(o.drill.id) }).toEqual({
      status: 200,
      own: true,
      theirs: false,
    });
  });

  test("R2 R4 undoing the owner's change → 404; the owner's item is unchanged", async () => {
    const [latestOwner] = await allHistory(ownerAgent, { itemId: o.drill.id });
    const before = await ownerAgent.ok<ItemDetail>('get_item', { itemId: o.drill.id });
    const res = await intruder.fetch(`/api/changes/${latestOwner.changeId}/undo`, { method: 'POST' });
    expect(res.status).toBe(404);
    expect(await ownerAgent.ok<ItemDetail>('get_item', { itemId: o.drill.id })).toEqual(before);
  });
});
