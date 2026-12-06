import { Session } from '../support/client';
import { Agent, PNG_B64, type FileOut, type ItemOut, type PlaceOut } from '../support/mcp';
import { pathOf } from '../support/web';

// intent/mcp-core/plan-w2.md, "Web routes over the domain", through the real server and a real session.
// Data is created through MCP (plan-w5.md: agents create; the web views and corrects).

let user: Session;
let agent: Agent;
beforeAll(async () => {
  user = await Session.newUser();
  agent = await Agent.connect(user);
});
afterAll(async () => {
  await agent?.close();
});

type Envelope<T> = { data: T; meta: { changeId: string } };
const body = async <T>(res: Response) => (await res.json()) as Envelope<T>;

const PNG = Buffer.from(PNG_B64, 'base64');

async function newItem(name: string) {
  return agent.ok<{ changeId: string; items: ItemOut[] }>('add_items', { items: [{ name }] });
}

describe('W2 routes: malformed IDs are 404', () => {
  test.each([
    ['GET', '/api/export?scope=location&locationId=x'],
    ['GET', '/api/export/estimate?scope=location&locationId=x'],
    ['POST', '/api/changes/not-a-uuid/undo'],
  ])('%s %s → 404', async (method, path) => {
    const res = await user.fetch(path, { method });
    expect({ path, status: res.status }).toEqual({ path, status: 404 });
  });

  // A malformed ID that wraps the caller's own live location ID: only exact matching keeps it 404.
  test.each(['/api/export', '/api/export/estimate'])(
    'GET %s with a junk-wrapped location ID → 404; the bare ID is not',
    async (route) => {
      const { place: location } = await agent.ok<{ place: PlaceOut }>('create_place', {
        kind: 'location',
        name: `Flat ${route}`,
      });
      const statusFor = async (id: string) =>
        (await user.fetch(`${route}?scope=location&locationId=${encodeURIComponent(id)}`)).status;

      // inferred: an export of the caller's own location succeeds with 200.
      expect({ id: 'live', status: await statusFor(location.id) }).toEqual({ id: 'live', status: 200 });
      for (const [variant, id] of [
        ["'x' + id", `x${location.id}`],
        ["id + 'x'", `${location.id}x`],
      ]) {
        expect({ variant, status: await statusFor(id) }).toEqual({ variant, status: 404 });
      }
    }
  );
});

describe('W2 routes: files', () => {
  test('an attached photo is served to its owner with its type and nosniff, 404 to anyone else', async () => {
    const {
      items: [item],
    } = await newItem('Camera');
    const { file, changeId } = await agent.ok<{ changeId: string; file: FileOut }>('attach_file', {
      itemId: item.id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    });
    expect(typeof changeId).toBe('string');
    expect(pathOf(file.url)).toBe(`/api/files/${file.id}`);

    const get = await user.fetch(pathOf(file.url));
    expect(get.status).toBe(200);
    expect(get.headers.get('content-type')).toMatch(/^image\/png/);
    expect(get.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await get.arrayBuffer()).equals(PNG)).toBe(true);

    const other = await Session.newUser();
    expect((await other.fetch(pathOf(file.url))).status).toBe(404);
  });
});

describe('W2 routes: undo', () => {
  test("another user's change ID is 404 on undo; the owner can still undo it", async () => {
    const {
      items: [item],
      changeId,
    } = await newItem('Kettle');

    const other = await Session.newUser();
    const foreign = await other.fetch(`/api/changes/${changeId}/undo`, { method: 'POST' });
    expect(foreign.status).toBe(404);

    const undo = await user.fetch(`/api/changes/${changeId}/undo`, { method: 'POST' });
    // inferred: a successful undo is 200 with `{ data: { changeId } }`.
    expect(undo.status).toBe(200);
    expect(typeof (await body<{ changeId: string }>(undo)).data.changeId).toBe('string');
    expect((await user.fetch(`/api/items/${item.id}`)).status).toBe(404);
  });
});
