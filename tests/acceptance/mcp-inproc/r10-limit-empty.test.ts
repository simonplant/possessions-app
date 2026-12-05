import { boot } from '../../support/inproc-mcp';
import { probeLimit } from '../../support/rate-limit';

// R10: MCP_RATE_LIMIT_PER_MINUTE set but empty is unset: the default of 120 applies (plan-w3.md, Rate
// limit; Owner decisions).

beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '',
  });
});

test('R10 MCP_RATE_LIMIT_PER_MINUTE empty: the 120th call passes, the 121st is RATE_LIMITED', async () => {
  expect(await probeLimit(120)).toEqual({ atLimit: false, over: true });
});
