import { InprocAgent, appOrigin, boot, challenge, rawPost } from '../../support/inproc-mcp';
import { seed, type Seed } from '../../support/mcp';

// R15 with NEXT_PUBLIC_APP_URL ending in "/". inferred: the plan writes webUrl as `<APP_URL>/items/<id>`
// and the challenge as `<APP_URL>/.well-known/…`; a trailing slash on APP_URL names the same origin,
// so every URL is built on the origin with exactly one slash.

let agent: InprocAgent;
let s: Seed;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example/',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  s = await seed(agent, ' slash');
});
afterAll(async () => {
  await agent?.close();
});

test('R15 every webUrl shape is <origin>/<path> with no double slash', async () => {
  const o = appOrigin();
  const expected: Record<string, string> = {
    [s.home.id]: `${o}/locations/${s.home.id}`,
    [s.garage.id]: `${o}/locations/${s.home.id}/areas/${s.garage.id}`,
    [s.bin3.id]: `${o}/containers/${s.bin3.id}`,
    [s.drill.id]: `${o}/items/${s.drill.id}`,
  };
  const seen: Record<string, unknown> = {
    [s.home.id]: (await agent.ok<{ place: { webUrl: string } }>('get_place', { placeId: s.home.id }))
      .place.webUrl,
    [s.garage.id]: (
      await agent.ok<{ place: { webUrl: string } }>('get_place', { placeId: s.garage.id })
    ).place.webUrl,
    [s.bin3.id]: (await agent.ok<{ place: { webUrl: string } }>('get_place', { placeId: s.bin3.id }))
      .place.webUrl,
    [s.drill.id]: (await agent.ok<{ webUrl: string }>('get_item', { itemId: s.drill.id })).webUrl,
  };
  expect(seen).toEqual(expected);
});

test('R1 the 401 challenge names resource_metadata with no double slash', async () => {
  const res = await rawPost({});
  expect({ status: res.status, challenge: res.headers.get('www-authenticate') }).toEqual({
    status: 401,
    challenge: challenge(),
  });
});
