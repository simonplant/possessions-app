import { boot } from '../../support/inproc-mcp';
import { probeLimit } from '../../support/rate-limit';

// R10: MCP_RATE_LIMIT_PER_MINUTE that is not a number falls back to the default of 120 (plan-w3.md,
// Rate limit; Owner decisions).
// inferred: an unparseable value is treated as unset.

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: 'abc',
  });
});

test('R10 MCP_RATE_LIMIT_PER_MINUTE=abc: the 120th call passes, the 121st is RATE_LIMITED', async () => {
  expect(await probeLimit(120)).toEqual({ atLimit: false, over: true });
});
