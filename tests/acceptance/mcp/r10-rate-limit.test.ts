import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { CallToolResult } from '@modelcontextprotocol/client';
import { Session } from '../../support/client';
import { MODERN, createKey, mcpUrl, type ApiKey } from '../../support/mcp';

// R10: tools/call is counted per principal per one-minute window in Postgres; above
// MCP_RATE_LIMIT_PER_MINUTE (5 on the test server, tests/support/global-setup.ts) the tool returns
// RATE_LIMITED with retryAfterSeconds ≥ 1. Another key is unaffected.

const LIMIT = 5;

/** A client bound to one key, with no rotation (tests/support/mcp.ts rotates; this test must not). */
async function connect(key: ApiKey): Promise<Client> {
  const client = new Client(
    { name: 'possessions-e2e-r10', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: MODERN } } }
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpUrl()), {
      requestInit: { headers: { authorization: `Bearer ${key.key}` } },
    })
  );
  return client;
}

const summary = (c: Client) =>
  c.callTool({ name: 'inventory_summary', arguments: {} }) as Promise<CallToolResult>;

let owner: Session;
beforeAll(async () => {
  owner = await Session.newUser();
});

/** LIMIT + 1 calls on a fresh key; the window is fixed, so a run straddling a minute boundary retries once. */
async function overrun(): Promise<{ key: ApiKey; results: CallToolResult[] }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const key = await createKey(owner, 'read');
    const client = await connect(key);
    const results: CallToolResult[] = [];
    for (let i = 0; i <= LIMIT; i++) results.push(await summary(client));
    await client.close();
    if (results[LIMIT].isError || attempt === 1) return { key, results };
  }
  throw new Error('unreachable');
}

describe('R10 per-principal rate limit', () => {
  test('R10 the sixth call in a minute → RATE_LIMITED with retryAfterSeconds ≥ 1; another key is unaffected', async () => {
    const { results } = await overrun();
    expect(results.slice(0, LIMIT).map((r) => r.isError ?? false)).toEqual(
      Array(LIMIT).fill(false)
    );
    const sixth = results[LIMIT];
    const e = sixth.structuredContent as { code?: string; retryAfterSeconds?: number };
    expect({ isError: sixth.isError, code: e?.code }).toEqual({
      isError: true,
      code: 'RATE_LIMITED',
    });
    expect(typeof e.retryAfterSeconds).toBe('number');
    expect(e.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(e.retryAfterSeconds).toBeLessThanOrEqual(60);

    const other = await connect(await createKey(owner, 'read'));
    const res = await summary(other);
    await other.close();
    expect(res.isError ?? false).toBe(false);
  });

  test('R10 listing tools does not consume the budget; only tools/call does', async () => {
    const key = await createKey(owner, 'read');
    const client = await connect(key);
    for (let i = 0; i < LIMIT + 2; i++) await client.listTools(undefined, { cacheMode: 'bypass' });
    const res = await summary(client);
    await client.close();
    expect(res.isError ?? false).toBe(false);
  });
});
