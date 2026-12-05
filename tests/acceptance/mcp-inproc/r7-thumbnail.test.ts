import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { InprocAgent, boot } from '../../support/inproc-mcp';
import { PDF_B64, PNG_B64, type FileOut, type ItemDetail, type ItemOut } from '../../support/mcp';

// attach_file photos get a thumbnail (CONTRACT, attach_file); file URLs are `/api/files/<id>`, served
// only to the owner (plan-w2.md, ItemFile and Web routes). The files route's GET export is called in
// process with an Auth.js session cookie for the owner, and for another user.

// Outside `next start` there is no request store, so Auth.js's `headers()` / `cookies()` read the
// request being handled.
let current = new Headers();
jest.mock('next/headers', () => {
  const actual = jest.requireActual('next/headers');
  const cookieJar = () => {
    const pairs = (current.get('cookie') ?? '')
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)] as const);
    return {
      get: (name: string) => {
        const hit = pairs.find(([k]) => k === name);
        return hit ? { name, value: hit[1] } : undefined;
      },
      getAll: () => pairs.map(([name, value]) => ({ name, value })),
      has: (name: string) => pairs.some(([k]) => k === name),
      set: () => undefined,
      delete: () => undefined,
    };
  };
  return { ...actual, headers: async () => current, cookies: async () => cookieJar() };
});

const APP = 'https://inventory.inproc.example';
const SECRET = 'inproc-thumbnail-secret-0123456789abcdef';

type Route = { GET: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response> };
let files: Route;
let agent: InprocAgent;
let itemId: string;

beforeAll(async () => {
  process.env.AUTH_SECRET = SECRET;
  await boot({ NEXT_PUBLIC_APP_URL: APP, MCP_RATE_LIMIT_PER_MINUTE: '100000' });
  files = (await import('@/app/api/files/[id]/route')) as unknown as Route;
  agent = await InprocAgent.connect();
  itemId = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: 'Snapped' }] }))
    .items[0].id;
});
afterAll(async () => {
  await agent?.close();
});

/** An Auth.js session cookie for `userId`, under both the plain and the __Secure- cookie names. */
async function cookieFor(userId: string) {
  const token = { sub: userId, id: userId, email: `${userId}@example.test`, name: 'Inproc' };
  const parts: string[] = [];
  for (const name of ['authjs.session-token', '__Secure-authjs.session-token']) {
    parts.push(`${name}=${await encode({ token, secret: SECRET, salt: name })}`);
  }
  return parts.join('; ');
}

/** GET the file route for a URL as returned in a tool result. */
async function get(url: string, userId: string) {
  const u = new URL(url, APP);
  const id = /^\/api\/files\/([^/?#]+)/.exec(u.pathname)?.[1] ?? '';
  const req = new NextRequest(u, { headers: { cookie: await cookieFor(userId) } });
  current = new Headers(req.headers);
  return files.GET(req, { params: Promise.resolve({ id }) });
}

const thumbnailOf = async (fileId: string) => {
  const item = await agent.ok<ItemDetail>('get_item', { itemId });
  return [...item.photos, ...item.documents].find((f) => f.id === fileId) as FileOut;
};

describe('R7 photo thumbnails', () => {
  let photo: FileOut;
  beforeAll(async () => {
    photo = (
      await agent.ok<{ file: FileOut }>('attach_file', {
        itemId,
        kind: 'photo',
        base64: PNG_B64,
        mimeType: 'image/png',
      })
    ).file;
  });

  test('R7 the file url is /api/files/<id>', () => {
    expect(new URL(photo.url, APP).pathname).toBe(`/api/files/${photo.id}`);
  });

  // inferred: the thumbnail is served by the same owner-only files route as the original, as its
  // own URL (plan-w2.md names the route, not the thumbnail's URL).
  test('R7 thumbnailUrl is a files-route URL for this file, distinct from url, the same on read', async () => {
    expect(typeof photo.thumbnailUrl).toBe('string');
    const t = new URL(photo.thumbnailUrl as string, APP);
    expect(t.pathname.startsWith(`/api/files/${photo.id}`)).toBe(true);
    expect(photo.thumbnailUrl).not.toBe(photo.url);
    expect((await thumbnailOf(photo.id)).thumbnailUrl).toBe(photo.thumbnailUrl);
  });

  test('R7 the owner gets the original bytes at url and an image at thumbnailUrl', async () => {
    const original = await get(photo.url, agent.userId);
    expect(original.status).toBe(200);
    expect(Buffer.from(await original.arrayBuffer())).toEqual(Buffer.from(PNG_B64, 'base64'));

    const thumb = await get(photo.thumbnailUrl as string, agent.userId);
    expect(thumb.status).toBe(200);
    expect(thumb.headers.get('content-type')).toMatch(/^image\//);
    const bytes = Buffer.from(await thumb.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(0);
    // docs/ARCHITECTURE.md: a WebP thumbnail ("RIFF"…"WEBP").
    expect([bytes.subarray(0, 4).toString('latin1'), bytes.subarray(8, 12).toString('latin1')]).toEqual(
      ['RIFF', 'WEBP']
    );
  });

  test('R2 another user gets 404 for the thumbnail', async () => {
    const other = await InprocAgent.connect();
    const res = await get(photo.thumbnailUrl as string, other.userId);
    expect(res.status).toBe(404);
    await other.close();
  });

  test('R7 a PDF has no thumbnailUrl', async () => {
    const { file } = await agent.ok<{ file: FileOut }>('attach_file', {
      itemId,
      kind: 'manual',
      base64: PDF_B64,
      mimeType: 'application/pdf',
    });
    expect(file.thumbnailUrl ?? null).toBeNull();
  });
});
