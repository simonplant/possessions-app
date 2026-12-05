import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { principalFromApiKey } from './principal';
import { createMcpServer } from './server';

/**
 * R14: the same tools over stdio, for local MCP clients. POSSESSIONS_API_KEY is resolved as an HTTP
 * bearer token is (R1); an absent or unusable key stops the process before it serves anything.
 */
async function main() {
  const key = process.env.POSSESSIONS_API_KEY ?? '';
  const principal = key ? await principalFromApiKey(key) : null;
  if (!principal) {
    process.stderr.write('POSSESSIONS_API_KEY is missing, unknown, revoked or expired\n');
    process.exit(1);
  }
  serveStdio(() => createMcpServer(principal));
}

main().catch((e: unknown) => {
  process.stderr.write(`possessions MCP server failed to start: ${(e as Error).name}\n`);
  process.exit(1);
});
