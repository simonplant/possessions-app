import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startFakeAnthropic, type FakeAnthropic } from './fake-anthropic';
import { resetTestDatabase, TEST_DATABASE_URL } from './test-db';

/**
 * Boots the real path: a migrated `_test` database, the fake Claude API, and the
 * production Next server (`next start`, so run `next build` first) on E2E_PORT.
 * Workers read E2E_BASE_URL and FAKE_ANTHROPIC_URL.
 */
declare global {
  var __E2E__: { server: ChildProcess; fake: FakeAnthropic } | undefined;
}

async function waitForHealthy(url: string, server: ChildProcess, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`next start exited with code ${server.exitCode}`);
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // server not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${url}/api/health not healthy within ${timeoutMs} ms`);
}

export default async function globalSetup() {
  await resetTestDatabase();
  const fake = await startFakeAnthropic();
  const port = process.env.E2E_PORT ?? '3100';
  const baseUrl = `http://127.0.0.1:${port}`;

  const server = spawn('node_modules/.bin/next', ['start', '-p', port, '-H', '127.0.0.1'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: TEST_DATABASE_URL,
      AUTH_SECRET: 'e2e-auth-secret-at-least-32-characters-long',
      AUTH_URL: baseUrl,
      AUTH_TRUST_HOST: 'true',
      NEXT_PUBLIC_APP_URL: baseUrl,
      ANTHROPIC_API_KEY: 'fake-key',
      ANTHROPIC_BASE_URL: fake.url,
      STORAGE_PROVIDER: 'local',
      LOCAL_STORAGE_PATH: mkdtempSync(join(tmpdir(), 'possessions-e2e-')),
      SENTRY_DSN: '',
      NEXT_PUBLIC_SENTRY_DSN: '',
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });

  globalThis.__E2E__ = { server, fake };
  await waitForHealthy(baseUrl, server, 60_000);
  process.env.E2E_BASE_URL = baseUrl;
  process.env.FAKE_ANTHROPIC_URL = fake.url;
}
