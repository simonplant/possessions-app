import { boot } from '../../support/inproc-mcp';
import { probeLimit } from '../../support/rate-limit';

// R10: MCP_RATE_LIMIT_PER_MINUTE=0 falls back to the default of 120 (plan-w3.md, Rate limit; Owner
// decisions).
// inferred: 0 is not a usable limit (it would refuse every call), so it is treated as unset.

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '0',
  });
});

test('R10 MCP_RATE_LIMIT_PER_MINUTE=0: the 120th call passes, the 121st is RATE_LIMITED', async () => {
  expect(await probeLimit(120)).toEqual({ atLimit: false, over: true });
});
