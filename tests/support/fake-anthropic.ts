import http from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Local stand-in for the Claude Messages API. The app reaches it through
 * ANTHROPIC_BASE_URL. Tests queue replies and read recorded requests over HTTP:
 *   POST /__fake/replies   body: { text } | { status, body }   (FIFO)
 *   GET  /__fake/requests  recorded /v1/messages bodies
 *   POST /__fake/reset
 * With no reply queued, /v1/messages returns 500 so an unplanned call fails loudly.
 */
type Reply = { text: string } | { status: number; body: unknown };

export interface FakeAnthropic {
  url: string;
  close(): Promise<void>;
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

export async function startFakeAnthropic(): Promise<FakeAnthropic> {
  const replies: Reply[] = [];
  const requests: unknown[] = [];

  const server = http.createServer(async (req, res) => {
    const raw = await readBody(req);
    const path = (req.url ?? '').split('?')[0];

    if (req.method === 'POST' && path === '/__fake/replies') {
      replies.push(JSON.parse(raw) as Reply);
      return send(res, 204, {});
    }
    if (req.method === 'GET' && path === '/__fake/requests') return send(res, 200, requests);
    if (req.method === 'POST' && path === '/__fake/reset') {
      replies.length = 0;
      requests.length = 0;
      return send(res, 204, {});
    }
    if (req.method === 'POST' && path === '/v1/messages') {
      const body = JSON.parse(raw) as { model?: string };
      requests.push(body);
      const reply = replies.shift();
      if (!reply) {
        return send(res, 500, {
          type: 'error',
          error: { type: 'api_error', message: 'fake-anthropic: no reply queued' },
        });
      }
      if ('status' in reply) return send(res, reply.status, reply.body);
      return send(res, 200, {
        id: `msg_fake_${requests.length}`,
        type: 'message',
        role: 'assistant',
        model: body.model ?? 'fake',
        content: [{ type: 'text', text: reply.text }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    }
    send(res, 404, { type: 'error', error: { type: 'not_found_error', message: path } });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
