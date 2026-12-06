import { Session } from '../../support/client';
import { Agent, PNG_B64, type ItemOut, type PlaceOut } from '../../support/mcp';
import { page } from '../../support/web';

// plan-w5.md, Deleted pages and code / Route changes (R13: "every other page URL returns 404"). Each
// deleted API route is called with a live fixture of its own, so only the route's absence can answer
// 404 or 405.

let user: Session;
let agent: Agent;
beforeAll(async () => {
  user = await Session.newUser();
  agent = await Agent.connect(user);
});
afterAll(async () => {
  await agent?.close();
});

type Fx = { location: PlaceOut; area: PlaceOut; container: PlaceOut; item: ItemOut };
async function fixture(): Promise<Fx> {
  const place = async (kind: string, name: string, parentId?: string) =>
    (await agent.ok<{ place: PlaceOut }>('create_place', { kind, name, ...(parentId ? { parentId } : {}) })).place;
  const location = await place('location', `Del ${crypto.randomUUID().slice(0, 6)}`);
  const area = await place('area', 'Del area', location.id);
  const container = await place('container', 'Del box', area.id);
  const item = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Del item', placeId: container.id }] }))
    .items[0];
  return { location, area, container, item };
}

describe('R13 deleted pages → 404 for a signed-in user', () => {
  let fx: Fx;
  beforeAll(async () => {
    fx = await fixture();
  });
  test.each([
    ['/items', () => '/items'],
    ['/items/new', () => '/items/new'],
    ['/items/:id/edit', () => `/items/${fx.item.id}/edit`],
    ['/locations', () => '/locations'],
    ['/locations/new', () => '/locations/new'],
    ['/locations/:id/areas/setup', () => `/locations/${fx.location.id}/areas/setup`],
    ['/containers', () => '/containers'],
    ['/containers/new', () => '/containers/new'],
    ['/search', () => '/search'],
    ['/search?q=Del', () => '/search?q=Del'],
    ['/settings/api-tokens', () => '/settings/api-tokens'],
    ['/settings/export', () => '/settings/export'],
  ])('R13 %s', async (label, path) => {
    const p = await page(user, path());
    expect({ label, status: p.status }).toEqual({ label, status: 404 });
  });
});

const PNG_DATA = `data:image/png;base64,${PNG_B64}`;

type Row = [label: string, method: string, path: (f: Fx) => string, body: ((f: Fx) => unknown) | null];
const deletedRoutes: Row[] = [
  ['POST /api/items', 'POST', () => '/api/items', () => ({ name: 'Recreated' })],
  ['POST /api/items/bulk', 'POST', () => '/api/items/bulk', (f) => ({ action: 'delete', itemIds: [f.item.id] })],
  ['POST /api/items/:id/move', 'POST', (f) => `/api/items/${f.item.id}/move`, (f) => ({ placeId: f.area.id, areaId: f.area.id })],
  ['POST /api/items/:id/loan', 'POST', (f) => `/api/items/${f.item.id}/loan`, () => ({ counterparty: 'Sam', note: 'x' })],
  ['POST /api/items/:id/return', 'POST', (f) => `/api/items/${f.item.id}/return`, () => ({})],
  ['POST /api/items/:id/sold', 'POST', (f) => `/api/items/${f.item.id}/sold`, () => ({ counterparty: 'Sam' })],
  ['POST /api/items/:id/donate', 'POST', (f) => `/api/items/${f.item.id}/donate`, () => ({ counterparty: 'Sam' })],
  ['POST /api/items/:id/dispose', 'POST', (f) => `/api/items/${f.item.id}/dispose`, () => ({})],
  ['GET /api/items/:id/documents', 'GET', (f) => `/api/items/${f.item.id}/documents`, null],
  ['POST /api/containers', 'POST', () => '/api/containers', (f) => ({ name: 'New box', areaId: f.area.id })],
  ['GET /api/containers/:id', 'GET', (f) => `/api/containers/${f.container.id}`, null],
  ['PATCH /api/containers/:id', 'PATCH', (f) => `/api/containers/${f.container.id}`, () => ({ name: 'Renamed' })],
  ['DELETE /api/containers/:id', 'DELETE', (f) => `/api/containers/${f.container.id}`, null],
  ['POST /api/containers/:id/move', 'POST', (f) => `/api/containers/${f.container.id}/move`, (f) => ({ areaId: f.area.id })],
  ['POST /api/locations', 'POST', () => '/api/locations', () => ({ name: 'New flat' })],
  ['GET /api/locations/:id', 'GET', (f) => `/api/locations/${f.location.id}`, null],
  ['PATCH /api/locations/:id', 'PATCH', (f) => `/api/locations/${f.location.id}`, () => ({ name: 'Renamed' })],
  ['DELETE /api/locations/:id', 'DELETE', (f) => `/api/locations/${f.location.id}`, null],
  ['GET /api/locations/:id/areas', 'GET', (f) => `/api/locations/${f.location.id}/areas`, null],
  ['POST /api/locations/:id/areas', 'POST', (f) => `/api/locations/${f.location.id}/areas`, () => ({ name: 'Loft' })],
  ['GET /api/areas/:id', 'GET', (f) => `/api/areas/${f.area.id}`, null],
  ['PATCH /api/areas/:id', 'PATCH', (f) => `/api/areas/${f.area.id}`, () => ({ name: 'Renamed' })],
  ['DELETE /api/areas/:id', 'DELETE', (f) => `/api/areas/${f.area.id}`, null],
  ['POST /api/vision/analyze-sync', 'POST', () => '/api/vision/analyze-sync', () => ({ imageData: PNG_DATA, mode: 'single' })],
  ['GET /api/categories', 'GET', () => '/api/categories', null],
  ['GET /api/search', 'GET', () => '/api/search?q=Del', null],
];

describe('R13 deleted API routes → 404 or 405', () => {
  test.each(deletedRoutes)('R13 %s', async (label, method, path, body) => {
    const f = await fixture();
    const res = body ? await user.json(path(f), method, body(f)) : await user.fetch(path(f), { method });
    expect({ label, status: res.status, gone: [404, 405].includes(res.status) }).toEqual({
      label,
      status: res.status,
      gone: true,
    });
  }, 30_000);

  test('R13 POST /api/items/:id/documents (multipart upload) → 404 or 405', async () => {
    const f = await fixture();
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(PNG_B64, 'base64')], { type: 'image/png' }), 'dot.png');
    form.append('kind', 'photo');
    const res = await user.fetch(`/api/items/${f.item.id}/documents`, { method: 'POST', body: form });
    expect({ status: res.status, gone: [404, 405].includes(res.status) }).toEqual({ status: res.status, gone: true });
  });
});
