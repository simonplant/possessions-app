import { baseUrl } from '../support/client';

describe('e2e harness: real server, real database', () => {
  test('health reports the migrated test database healthy', async () => {
    const res = await fetch(`${baseUrl()}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.checks).toEqual([expect.objectContaining({ name: 'database', status: 'healthy' })]);
  });
});
