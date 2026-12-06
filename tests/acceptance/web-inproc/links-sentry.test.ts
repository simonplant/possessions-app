import { redactTokens, redactTransaction } from '@/lib/token-headers';
import { unknownToken } from '../../support/links';

// R23 "logs never contain tokens or signed URLs": Sentry transactions are logs. `redactTransaction` is
// the `beforeSendTransaction` hook on server, edge and browser; it sees the event Sentry builds for a
// token route, with the token in the request URL, the transaction name, trace context data and spans.

type Event = Record<string, unknown>;
const run = (e: Event) =>
  redactTransaction(e as Parameters<typeof redactTransaction>[0]) as unknown as Event | null;

const UUID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';
const HOST = 'https://possessions.example';
const TOKEN_TEXT = /\b(vl|cl)_[A-Za-z0-9_-]{8,}/;

/** A transaction event as Sentry's Next.js SDK shapes it for `method path?query`. */
function transaction(method: string, path: string, query: string): Event {
  const url = `${HOST}${path}${query ? `?${query}` : ''}`;
  const target = `${path}${query ? `?${query}` : ''}`;
  return {
    type: 'transaction',
    transaction: `${method} ${path}`,
    request: { url, method, query_string: query, headers: { 'user-agent': 'Mobile Safari' } },
    contexts: {
      trace: {
        op: 'http.server',
        trace_id: 'a'.repeat(32),
        span_id: 'b'.repeat(16),
        data: {
          'http.target': target,
          'url.full': url,
          'http.url': url,
          'http.method': method,
          'http.status_code': 200,
          'http.response_content_length': 1234,
          'sentry.sample_rate': 1,
          'next.rsc': false,
        },
      },
    },
    spans: [
      {
        op: 'http.server',
        description: `${method} ${path}`,
        span_id: 'c'.repeat(16),
        data: { 'http.target': target, 'http.status_code': 200, 'http.request.body.size': 0, cached: true },
      },
      { op: 'db', description: 'select 1', span_id: 'd'.repeat(16), data: { 'db.rows': 1 } },
    ],
  };
}

const CASES: Array<[string, (t: { vl: string; cl: string }) => [string, string, string], string]> = [
  ['the view page', ({ vl }) => ['GET', `/v/${vl}`, ''], '/v/[token]'],
  ['a view file thumbnail', ({ vl }) => ['GET', `/api/v/${vl}/files/${UUID}`, 'thumbnail=1'], `/api/v/[token]/files/${UUID}`],
  // inferred: the capture route keeps its shape as '/api/capture/[token]', like the two view paths.
  ['a capture upload', ({ cl }) => ['POST', `/api/capture/${cl}`, ''], '/api/capture/[token]'],
];

describe('R23 redactTransaction removes link tokens from Sentry transactions', () => {
  test.each(CASES)('R23 %s: no token anywhere; shape kept; query dropped from request.url', (label, make, shape) => {
    const [method, path, query] = make({ vl: unknownToken('vl_'), cl: unknownToken('cl_') });
    const out = run(transaction(method, path, query)) as Event & {
      transaction: string;
      request: { url: string };
      contexts: { trace: { data: Record<string, unknown> } };
      spans: Array<{ description: string; data: Record<string, unknown> }>;
    };
    const text = JSON.stringify(out);
    const url = new URL(out.request.url);
    expect({
      label,
      leaked: text.match(TOKEN_TEXT)?.[0] ?? null,
      search: url.search,
      urlPath: url.pathname,
      name: out.transaction,
      spanDescription: out.spans[0].description,
      // inferred: redacted targets keep the path shape (a query, when kept, follows it).
      target: String(out.contexts.trace.data['http.target']).split('?')[0],
      spanTarget: String(out.spans[0].data['http.target']).split('?')[0],
      fullUrl: new URL(String(out.contexts.trace.data['url.full'])).pathname,
      httpUrl: new URL(String(out.contexts.trace.data['http.url'])).pathname,
      nonStrings: [
        out.contexts.trace.data['http.status_code'],
        out.contexts.trace.data['http.response_content_length'],
        out.contexts.trace.data['sentry.sample_rate'],
        out.contexts.trace.data['next.rsc'],
        out.spans[0].data['http.status_code'],
        out.spans[0].data['http.request.body.size'],
        out.spans[0].data.cached,
        out.spans[1].data['db.rows'],
      ],
      dbSpan: out.spans[1].description,
    }).toEqual({
      label,
      leaked: null,
      search: '',
      urlPath: shape,
      name: `${method} ${shape}`,
      spanDescription: `${method} ${shape}`,
      target: shape,
      spanTarget: shape,
      fullUrl: shape,
      httpUrl: shape,
      nonStrings: [200, 1234, 1, false, 200, 0, true, 1],
      dbSpan: 'select 1',
    });
  });

  test('R23 an event without spans or contexts passes through with its URL redacted', () => {
    const vl = unknownToken('vl_');
    const out = run({ type: 'transaction', transaction: `GET /v/${vl}`, request: { url: `${HOST}/v/${vl}`, method: 'GET' } });
    expect({
      leaked: JSON.stringify(out).match(TOKEN_TEXT)?.[0] ?? null,
      out,
    }).toEqual({
      leaked: null,
      out: { type: 'transaction', transaction: 'GET /v/[token]', request: { url: `${HOST}/v/[token]`, method: 'GET' } },
    });
  });

  // inferred: on a non-token route only request.url changes (its query dropped); names, data, spans kept.
  test('R23 a transaction for a non-token route keeps everything but the request query', () => {
    const e = transaction('GET', `/api/files/${UUID}`, 'thumbnail=1');
    const out = run(structuredClone(e)) as Event & { request: { url: string } };
    const { request: outReq, ...outRest } = out;
    const { request: inReq, ...inRest } = e as Event & { request: Record<string, unknown> };
    expect({ url: outReq.url, rest: outRest, req: { ...outReq, url: null } }).toEqual({
      url: `${HOST}/api/files/${UUID}`,
      rest: inRest,
      req: { ...inReq, url: null },
    });
  });

  // inferred: '/capture/[token]' by the same shape rule; non-token URLs keep their query.
  test('R23 redactTokens: token paths keep their shape; other URLs untouched', () => {
    const vl = unknownToken('vl_');
    const cl = unknownToken('cl_');
    expect([
      redactTokens(`${HOST}/v/${vl}`),
      redactTokens(`/api/v/${vl}/files/${UUID}?thumbnail=1`).split('?')[0],
      redactTokens(`/capture/${cl}`),
      redactTokens(`/api/capture/${cl}`),
      redactTokens(`${HOST}/items/${UUID}?q=drill`),
    ]).toEqual([
      `${HOST}/v/[token]`,
      `/api/v/[token]/files/${UUID}`,
      '/capture/[token]',
      '/api/capture/[token]',
      `${HOST}/items/${UUID}?q=drill`,
    ]);
  });
});
