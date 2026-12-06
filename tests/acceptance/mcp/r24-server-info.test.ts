import { Session } from '../../support/client';
import { appUrl, createKey, rawMcp } from '../../support/mcp';

// R24 (intent/mcp-core/plan-w9.md, MCP server identity): the 2025-11-25 `initialize` result's
// serverInfo carries `websiteUrl: <APP_URL>/docs` and an icon under <APP_URL>/icons/ that the server
// serves as image/png.

type Implementation = {
  name?: string;
  websiteUrl?: string;
  icons?: Array<{ src?: string; mimeType?: string; sizes?: string[] }>;
};

/** The JSON-RPC result of a response sent as JSON or as one SSE `data:` message. */
async function rpcResult(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  const body = (res.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .find((l) => l.length > 0)
    : text;
  const msg = JSON.parse(body ?? '{}') as { result?: Record<string, unknown> };
  return msg.result ?? {};
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test('R24 initialize → serverInfo.websiteUrl is <APP_URL>/docs; icons[0] is a PNG the server serves', async () => {
  const key = await createKey(await Session.newUser(), 'read');
  const res = await rawMcp({ authorization: `Bearer ${key.key}` });
  const info = ((await rpcResult(res)).serverInfo ?? {}) as Implementation;
  const icon = info.icons?.[0];
  const src = icon?.src ?? '';
  const underIcons = src.startsWith(`${appUrl()}/icons/`) && src.endsWith('.png');
  const served = underIcons ? await fetch(src) : undefined;
  const bytes = served ? new Uint8Array(await served.arrayBuffer()) : new Uint8Array();
  expect({
    status: res.status,
    websiteUrl: info.websiteUrl,
    underIcons,
    mimeType: icon?.mimeType,
    iconStatus: served?.status,
    iconType: served?.headers.get('content-type')?.split(';')[0],
    png: PNG_MAGIC.every((b, i) => bytes[i] === b),
  }).toEqual({
    status: 200,
    websiteUrl: `${appUrl()}/docs`,
    underIcons: true,
    mimeType: 'image/png',
    iconStatus: 200,
    iconType: 'image/png',
    png: true,
  });
});
