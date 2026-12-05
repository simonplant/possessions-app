import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import type { CallToolResult, Tool } from '@modelcontextprotocol/client';
import { Session } from '../../support/client';
import { TEST_DATABASE_URL } from '../../support/test-db';
import {
  Agent,
  allHistory,
  appUrl,
  createKey,
  type ApiKey,
  type PlaceOut,
} from '../../support/mcp';

// R14: `tsx src/mcp/stdio.ts` serves the same tool set over stdio, authenticated by POSSESSIONS_API_KEY
// resolved as in R1, against the same database as the HTTP server.

const env = (key: string): Record<string, string> => ({
  PATH: process.env.PATH ?? '',
  HOME: process.env.HOME ?? '',
  NODE_ENV: 'production',
  DATABASE_URL: TEST_DATABASE_URL,
  POSSESSIONS_API_KEY: key,
  AUTH_SECRET: 'e2e-auth-secret-at-least-32-characters-long',
  NEXT_PUBLIC_APP_URL: appUrl(),
  ANTHROPIC_API_KEY: 'fake-key',
  ANTHROPIC_BASE_URL: process.env.FAKE_ANTHROPIC_URL ?? '',
  STORAGE_PROVIDER: 'local',
  LOCAL_STORAGE_PATH: mkdtempSync(join(tmpdir(), 'possessions-stdio-')),
  MCP_RATE_LIMIT_PER_MINUTE: '5',
});

async function stdioClient(key: string): Promise<Client> {
  const client = new Client({ name: 'possessions-e2e-stdio', version: '1.0.0' });
  await client.connect(
    new StdioClientTransport({
      command: join(process.cwd(), 'node_modules/.bin/tsx'),
      args: ['src/mcp/stdio.ts'],
      cwd: process.cwd(),
      env: env(key),
      stderr: 'pipe',
    })
  );
  return client;
}

let owner: Session;
let key: ApiKey;
let stdio: Client;
let http: Agent;

beforeAll(async () => {
  owner = await Session.newUser();
  key = await createKey(owner);
  stdio = await stdioClient(key.key);
  http = await Agent.connect(owner);
}, 60_000);
afterAll(async () => {
  await stdio?.close();
  await http?.close();
});

describe('R14 stdio server', () => {
  test('R14 tools/list over stdio equals tools/list over HTTP', async () => {
    const overStdio = (await stdio.listTools()).tools as Tool[];
    const overHttp = await http.listTools();
    expect(overStdio).toEqual(overHttp);
  });

  test('R14 a write over stdio reads back over HTTP and over stdio, attributed to the key', async () => {
    const created = (await stdio.callTool({
      name: 'create_place',
      arguments: { kind: 'location', name: 'Stdio storage unit' },
    })) as CallToolResult;
    expect(created.isError ?? false).toBe(false);
    const { changeId, place } = created.structuredContent as { changeId: string; place: PlaceOut };

    const viaHttp = await http.ok<{ place: PlaceOut }>('get_place', { placeId: place.id });
    expect(viaHttp.place).toMatchObject({
      id: place.id,
      name: 'Stdio storage unit',
      kind: 'location',
    });

    const viaStdio = (await stdio.callTool({
      name: 'get_place',
      arguments: { placeId: place.id },
    })) as CallToolResult;
    expect(viaStdio.isError ?? false).toBe(false);
    expect((viaStdio.structuredContent as { place: PlaceOut }).place.name).toBe(
      'Stdio storage unit'
    );

    const change = (await allHistory(http)).find((c) => c.changeId === changeId);
    expect(change).toMatchObject({
      actorType: 'agent',
      principalId: `key:${key.id}`,
      clientName: key.name,
    });
  });

  test('R14 R1 an unknown POSSESSIONS_API_KEY serves no tool call', async () => {
    // inferred: the process either refuses to start or answers every call with an error.
    const attempt = async () => {
      const client = await stdioClient(`pos_${'Z'.repeat(32)}`);
      try {
        const res = (await client.callTool({
          name: 'list_places',
          arguments: {},
        })) as CallToolResult;
        if (!res.isError) throw new Error('an unknown key was served list_places');
        return 'tool error';
      } finally {
        await client.close();
      }
    };
    const outcome = await attempt().then(
      (v) => v,
      (e: Error) => (e.message.includes('unknown key was served') ? 'served' : 'refused')
    );
    expect(['tool error', 'refused']).toContain(outcome);
  }, 60_000);
});
