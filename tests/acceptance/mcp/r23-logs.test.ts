import { readFileSync } from 'node:fs';
import { Session } from '../../support/client';
import { Agent, PNG_B64, createKey, rawMcp } from '../../support/mcp';

// R23: the server log never contains tokens, Authorization values or item text. plan-w3.md (Logging):
// one line per tools/call with principalId, clientName, tool, outcome code and latency.

const readLog = () => {
  const path = process.env.E2E_SERVER_LOG;
  if (!path) throw new Error('E2E_SERVER_LOG unset: run through jest.e2e.config.mjs');
  return readFileSync(path, 'utf8');
};

/** Waits for the server's piped output to reach the log file. */
async function logContaining(needle: string, timeoutMs = 5000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const log = readLog();
    if (log.includes(needle) || Date.now() > deadline) return log;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('R23 server log', () => {
  test('R23 after reads, writes, errors and rejected keys, the log holds tool lines but no key, Authorization value or item text', async () => {
    const owner = await Session.newUser();
    const itemName = `Grandmother's ring ${crypto.randomUUID()}`;
    const description = `kept in the blue box ${crypto.randomUUID()}`;
    const agent = await Agent.connect(owner);
    const keys = [agent.currentKey];

    const { items } = await agent.ok<{ items: Array<{ id: string }> }>('add_items', {
      items: [{ name: itemName, description }],
    });
    await agent.ok('get_item', { itemId: items[0].id });
    await agent.ok('search_items', { query: itemName });
    await agent.ok('attach_file', {
      itemId: items[0].id,
      kind: 'photo',
      base64: PNG_B64,
      mimeType: 'image/png',
    });
    await agent.err('set_item_state', {
      itemId: items[0].id,
      state: 'LOANED',
      dueDate: `never ${itemName}`,
    });
    keys.push(agent.currentKey);
    await agent.ok('get_history', { itemId: items[0].id });
    keys.push(agent.currentKey);
    await agent.close();

    const revoked = await createKey(owner);
    await owner.fetch(`/api/api-keys/${revoked.id}`, { method: 'DELETE' });
    await rawMcp({ authorization: `Bearer ${revoked.key}` });
    await rawMcp({ authorization: `Bearer oat_${crypto.randomUUID()}` });
    keys.push(revoked);

    // The tool lines must be there, or the absence checks below prove nothing.
    const principal = `key:${keys[0].id}`;
    const log = await logContaining(principal);
    const toolLines = log.split('\n').filter((l) => l.includes(principal));
    expect(toolLines.some((l) => l.includes('add_items'))).toBe(true);
    expect(toolLines.some((l) => l.includes('get_item'))).toBe(true);
    // inferred: the outcome code of a failed call is its R9 code.
    const errorLog = await logContaining('INVALID_INPUT');
    expect(
      errorLog.split('\n').some((l) => l.includes('set_item_state') && l.includes('INVALID_INPUT'))
    ).toBe(true);

    const final = readLog();
    for (const k of keys)
      expect({ key: k.id, leaked: final.includes(k.key) }).toEqual({ key: k.id, leaked: false });
    expect({
      bearer: /bearer\s+(pos|oat)_/i.test(final),
      itemName: final.includes(itemName),
      description: final.includes(description),
      fileBytes: final.includes(PNG_B64),
    }).toEqual({ bearer: false, itemName: false, description: false, fileBytes: false });
  });
});
