import { Session } from '../support/client';

// intent/mcp-core/plan-w2.md, "Web routes over the domain", through the real server and a real session.

let user: Session;
beforeAll(async () => {
  user = await Session.newUser();
});

type ItemFile = { id: string; url: string };
type Envelope<T> = { data: T; meta: { changeId: string } };
const body = async <T>(res: Response) => (await res.json()) as Envelope<T>;

// A valid 1×1 PNG.
const PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64'
  )
);

async function newItem(s: Session, name: string) {
  const res = await s.json('/api/items', 'POST', { name });
  expect(res.status).toBe(201);
  return body<{ id: string }>(res);
}

function upload(s: Session, itemId: string, bytes: Uint8Array<ArrayBuffer>, filename: string) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'image/png' }), filename);
  form.append('kind', 'photo');
  return s.fetch(`/api/items/${itemId}/documents`, { method: 'POST', body: form });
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
});

describe('W2 routes: files', () => {
  test('an uploaded photo is served to its owner with its type and nosniff, 404 to anyone else', async () => {
    const { data: item } = await newItem(user, 'Camera');
    const res = await upload(user, item.id, PNG, 'dot.png');
    expect(res.status).toBe(201);
    const { data: file, meta } = await body<ItemFile>(res);
    expect(typeof meta.changeId).toBe('string');
    expect(file.url).toBe(`/api/files/${file.id}`);

    const get = await user.fetch(file.url);
    expect(get.status).toBe(200);
    expect(get.headers.get('content-type')).toMatch(/^image\/png/);
    expect(get.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await get.arrayBuffer()).equals(Buffer.from(PNG))).toBe(true);

    const other = await Session.newUser();
    expect((await other.fetch(file.url)).status).toBe(404);
  });

  test('a body over 10 MB is 413 and writes nothing', async () => {
    const { data: item } = await newItem(user, 'Big scan');
    const list = async () => {
      const res = await user.fetch(`/api/items/${item.id}/documents`);
      expect(res.status).toBe(200);
      return (await body<ItemFile[]>(res)).data;
    };
    const before = await list();

    // PNG magic bytes, padded past the limit.
    const big = new Uint8Array(10 * 1024 * 1024 + 1024);
    big.set(PNG);
    expect((await upload(user, item.id, big, 'big.png')).status).toBe(413);

    expect(await list()).toEqual(before);
  });
});

describe('W2 routes: bulk and undo', () => {
  test('bulk delete with a repeated ID acts once', async () => {
    const { data: a } = await newItem(user, 'Lamp');
    const res = await user.json('/api/items/bulk', 'POST', {
      action: 'delete',
      itemIds: [a.id, a.id],
    });
    expect(res.ok).toBe(true);
    // inferred: `{ deleted, changeIds }` sits under `data`, as every other route's payload does.
    const { data } = await body<{ changeIds: string[] }>(res);
    expect(data.changeIds).toHaveLength(1);
    expect((await user.fetch(`/api/items/${a.id}`)).status).toBe(404);
  });

  test("another user's change ID is 404 on undo; the owner can still undo it", async () => {
    const { data: item, meta } = await newItem(user, 'Kettle');

    const other = await Session.newUser();
    const foreign = await other.fetch(`/api/changes/${meta.changeId}/undo`, { method: 'POST' });
    expect(foreign.status).toBe(404);

    const undo = await user.fetch(`/api/changes/${meta.changeId}/undo`, { method: 'POST' });
    // inferred: a successful undo is 200 with `{ data: { changeId } }`.
    expect(undo.status).toBe(200);
    expect(typeof (await body<{ changeId: string }>(undo)).data.changeId).toBe('string');
    expect((await user.fetch(`/api/items/${item.id}`)).status).toBe(404);
  });
});
