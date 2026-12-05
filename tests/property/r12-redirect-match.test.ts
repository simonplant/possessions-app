import fc from 'fast-check';
import { APP, authorize, authorizeParams, bootOAuth, pkce, registerDcr } from '../support/oauth-inproc';

jest.mock('next/headers', () => jest.requireActual('../support/next-headers-fake'));

// R12 redirect matching (plan-w4.md, Interface → Authorization 2; Tests → R12 redirects), through the
// authorization endpoint in process: a loopback URI (host 127.0.0.1 or localhost) matches its
// registration on any port and nothing else; any other URI matches only itself. A match answers 302 to
// the consent page; a mismatch is the 400 page with no Location.

beforeAll(async () => {
  await bootOAuth();
});

const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost'] as const;
const segment = fc.stringMatching(/^[a-z0-9]{1,8}$/);
const port = fc.integer({ min: 1, max: 65535 });
const optionalPort = fc.option(port, { nil: undefined });
const withPort = (host: string, p: number | undefined) => (p === undefined ? host : `${host}:${p}`);

async function outcome(clientId: string, redirect: string): Promise<'consent' | 'page' | string> {
  const res = await authorize(authorizeParams(clientId, redirect, pkce().challenge));
  const loc = res.headers.get('location');
  if (res.status === 302 && loc && new URL(loc, APP).pathname === '/oauth/consent') return 'consent';
  if (res.status === 400 && loc === null) return 'page';
  return `${res.status} ${loc ?? ''}`;
}

test('R12 a loopback registration matches the same scheme, host and path on any port', async () => {
  await fc.assert(
    fc.asyncProperty(fc.constantFrom(...LOOPBACK_HOSTS), optionalPort, segment, port, async (host, regPort, path, reqPort) => {
      const registered = `http://${withPort(host, regPort)}/${path}`;
      const { client_id } = await registerDcr({ redirect_uris: [registered] });
      return (await outcome(client_id, `http://${host}:${reqPort}/${path}`)) === 'consent';
    }),
    { numRuns: 25 }
  );
});

test('R12 a loopback registration matches nothing with another host, scheme or path', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom(...LOOPBACK_HOSTS),
      optionalPort,
      segment,
      port,
      fc.constantFrom('host', 'scheme', 'path', 'query') ,
      async (host, regPort, path, reqPort, change) => {
        const registered = `http://${withPort(host, regPort)}/${path}`;
        const { client_id } = await registerDcr({ redirect_uris: [registered] });
        const otherHost = host === 'localhost' ? '127.0.0.1' : 'localhost';
        const request = {
          host: `http://${otherHost}:${reqPort}/${path}`,
          scheme: `https://${host}:${reqPort}/${path}`,
          path: `http://${host}:${reqPort}/${path}x`,
          query: `http://${host}:${reqPort}/${path}?x=1`,
        }[change];
        return (await outcome(client_id, request)) === 'page';
      }
    ),
    { numRuns: 25 }
  );
});

test('R12 a non-loopback registration matches only itself', async () => {
  await fc.assert(
    fc.asyncProperty(
      segment,
      segment,
      fc.constantFrom('exact', 'port', 'path', 'trailing-slash', 'case', 'query', 'scheme'),
      async (sub, path, change) => {
        const registered = `https://${sub}.agent.example/${path}`;
        const { client_id } = await registerDcr({ redirect_uris: [registered] });
        const request = {
          exact: registered,
          port: `https://${sub}.agent.example:8443/${path}`,
          path: `https://${sub}.agent.example/${path}/x`,
          'trailing-slash': `${registered}/`,
          case: `https://${sub}.agent.example/${path.toUpperCase()}Z`,
          query: `${registered}?x=1`,
          scheme: `http://${sub}.agent.example/${path}`,
        }[change];
        return (await outcome(client_id, request)) === (change === 'exact' ? 'consent' : 'page');
      }
    ),
    { numRuns: 30 }
  );
});
