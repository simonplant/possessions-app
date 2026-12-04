import { Session } from '../support/client';

// intent/mcp-core/plan-w2.md, "Web routes over the domain", through the real server and a real session.

let user: Session;
beforeAll(async () => {
  user = await Session.newUser();
});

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
