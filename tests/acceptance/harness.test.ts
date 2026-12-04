import { Session, baseUrl, fakeAnthropic } from '../support/client';

// 1×1 transparent PNG
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('e2e harness: real server, real database, fake Claude API', () => {
  test('health reports the migrated test database healthy', async () => {
    const res = await fetch(`${baseUrl()}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.checks).toEqual([expect.objectContaining({ name: 'database', status: 'healthy' })]);
  });

  test('photo capture goes through the vision service to the Claude API boundary and back', async () => {
    const user = await Session.newUser();
    await fakeAnthropic.reply(
      '{"name":"Cordless drill","category":"Tools","estimatedValue":120,"confidence":0.9}'
    );

    const res = await user.json('/api/vision/analyze-sync', 'POST', {
      imageData: PNG,
      mode: 'single',
    });

    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toEqual([
      expect.objectContaining({ name: 'Cordless drill', category: 'Tools', estimatedValue: 120 }),
    ]);
    const [sent] = (await fakeAnthropic.requests()).slice(-1) as Array<{
      messages: Array<{ content: Array<{ type: string; source?: { data: string } }> }>;
    }>;
    expect(sent.messages[0].content.find((c) => c.type === 'image')?.source?.data).toBe(PNG);
  });

  test('photo capture without a session is refused', async () => {
    const res = await fetch(`${baseUrl()}/api/vision/analyze-sync`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imageData: PNG, mode: 'single' }),
    });
    expect(res.status).toBe(401);
  });
});
