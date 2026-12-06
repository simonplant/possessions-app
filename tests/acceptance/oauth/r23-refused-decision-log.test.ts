import { readFileSync } from 'node:fs';
import { Session, baseUrl } from '../../support/client';
import {
  authorizeParams,
  consentPage,
  formBody,
  freshIp,
  parseForm,
  pkce,
  postDecision,
  registerClient,
  startAuthorization,
} from '../../support/oauth';

// R23 (plan-w4.md, Interface → Logging: one line per decision; client ID, grant ID, grant type, outcome).
// A decision refused for a foreign Origin or a csrf field that differs from the cookie logs no line.
// The same check in process: tests/acceptance/oauth-inproc/token-errors.test.ts (approve, deny, replay log).
// inferred: a decision line reads `oauth decision client=<id> … outcome=<word>` (observed for approve and
// replay); a refusal's outcome is neither `approved` nor `denied`.

const readLog = () => {
  const path = process.env.E2E_SERVER_LOG;
  if (!path) throw new Error('E2E_SERVER_LOG unset: run through jest.e2e.config.mjs');
  return readFileSync(path, 'utf8');
};
async function refusalLines(clientId: string, timeoutMs = 3000): Promise<string[]> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const lines = readLog()
      .split('\n')
      .filter((l) => l.includes('oauth decision') && l.includes(`client=${clientId}`))
      .filter((l) => /outcome=/.test(l) && !/outcome=(approved|denied)/.test(l));
    if (lines.length > 0 || Date.now() > deadline) return lines;
    await new Promise((r) => setTimeout(r, 100));
  }
}

test.each([
  ['a foreign Origin', { origin: 'https://evil.example' }, {}],
  ['a csrf field that differs from the cookie', { origin: new URL(baseUrl()).origin }, { csrf: 'not-the-cookie' }],
] as Array<[string, Record<string, string>, Record<string, string>]>)(
  'R23 a decision refused for %s → 400 and one outcome line',
  async (label, headers, override) => {
    const browser = await Session.newUser();
    const client = await registerClient(freshIp());
    const pending = await startAuthorization(browser, authorizeParams(client, pkce().challenge));
    const page = await consentPage(browser, pending);
    const res = await postDecision(browser, formBody(parseForm(page.html), 'approve', { override }), headers);
    expect({ label, status: res.status, lines: (await refusalLines(client.client_id)).length }).toEqual({
      label,
      status: 400,
      lines: 1,
    });
  }
);
