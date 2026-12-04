export default async function globalTeardown() {
  const e2e = globalThis.__E2E__;
  if (!e2e) return;
  e2e.server.kill('SIGTERM');
  await e2e.fake.close();
}
