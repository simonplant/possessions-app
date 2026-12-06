/**
 * Agent eval (W8): each task runs on a fresh user against the real app (`next start` on the test
 * database) over Streamable HTTP. Claude drives the MCP tools in a client-side loop; the outcome is
 * graded by reading the inventory back. Results: evals/results/agent-<model>-<stamp>.json.
 *
 *   npm run build && npm run eval:agent -- --model claude-sonnet-5-5 --trials 1 [--task move-item]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { TEST_DATABASE_URL, assertTestDatabase } from '../../tests/support/test-db';
import { TASKS, type Call, type Out } from './tasks';

const { values: opts } = parseArgs({
  options: {
    model: { type: 'string', multiple: true, default: ['claude-sonnet-5-5'] },
    trials: { type: 'string', default: '1' },
    task: { type: 'string', multiple: true },
    port: { type: 'string', default: '3300' },
  },
});

/** USD per million tokens (input, output). */
const PRICES: Record<string, [number, number]> = {
  'claude-sonnet-5-5': [2, 10],
  'claude-opus-5-5': [4, 20],
  'claude-haiku-5-5': [1, 5],
};
const MAX_TURNS = 12;
const SYSTEM =
  "You are a personal assistant with access to the user's home inventory through tools. Act on the request; do not ask questions unless the request is impossible.";

const TEST_DB = TEST_DATABASE_URL;
assertTestDatabase(TEST_DB);

async function startServer(port: string) {
  const base = `http://127.0.0.1:${port}`;
  const server = spawn('node_modules/.bin/next', ['start', '-p', port, '-H', '127.0.0.1'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: TEST_DB,
      AUTH_SECRET: 'eval-auth-secret-at-least-32-characters-long',
      AUTH_URL: base,
      AUTH_TRUST_HOST: 'true',
      NEXT_PUBLIC_APP_URL: base,
      STORAGE_PROVIDER: 'local',
      LOCAL_STORAGE_PATH: mkdtempSync(join(tmpdir(), 'possessions-eval-')),
      NEXT_PUBLIC_SENTRY_DSN: '',
      MCP_RATE_LIMIT_PER_MINUTE: '1000',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return { base, stop: () => server.kill() };
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  server.kill();
  throw new Error('server did not become healthy');
}

/** A fresh user with a read-write key, made through the same services the web app uses. */
async function freshKey(): Promise<string> {
  process.env.DATABASE_URL = TEST_DB;
  const { db } = await import('@/db/client');
  const { users } = await import('@/db/schema');
  const { ApiKeyService } = await import('@/services/api-key');
  const userId = crypto.randomUUID();
  await db.insert(users).values({ id: userId, email: `eval-${userId}@example.test`, name: 'Eval' });
  const k = await new ApiKeyService(db).generateKey({
    userId,
    name: 'Eval agent',
    scope: 'read_write',
  });
  return k.key;
}

async function connect(base: string, key: string) {
  const client = new Client({ name: 'possessions-eval', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
    })
  );
  return client;
}

type Outcome = {
  task: string;
  model: string;
  trial: number;
  pass: boolean;
  turns: number;
  toolCalls: string[];
  answer: string;
  inputTokens: number;
  outputTokens: number;
  error?: string;
};

async function runTask(
  base: string,
  model: string,
  task: (typeof TASKS)[number],
  trial: number
): Promise<Outcome> {
  const mcp = await connect(base, await freshKey());
  const call: Call = async (name, args) => {
    const r = await mcp.callTool({ name, arguments: args });
    if (r.isError) throw new Error(`${name}: ${JSON.stringify(r.structuredContent)}`);
    return r.structuredContent as Out;
  };
  const out: Outcome = {
    task: task.id,
    model,
    trial,
    pass: false,
    turns: 0,
    toolCalls: [],
    answer: '',
    inputTokens: 0,
    outputTokens: 0,
  };
  try {
    const ids = await task.seed(call);
    const { tools } = await mcp.listTools();
    const anthropicTools: Anthropic.Tool[] = tools.map((t) => ({
      name: t.name,
      description: t.description ?? '',
      input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
    }));
    const instructions = mcp.getInstructions();
    const claude = new Anthropic();
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: task.prompt }];
    for (; out.turns < MAX_TURNS; out.turns++) {
      const res = await claude.messages.create({
        model,
        max_tokens: 16000,
        system: instructions ? `${SYSTEM}\n\n${instructions}` : SYSTEM,
        tools: anthropicTools,
        messages,
      });
      out.inputTokens += res.usage.input_tokens;
      out.outputTokens += res.usage.output_tokens;
      messages.push({ role: 'assistant', content: res.content });
      const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
      if (res.stop_reason !== 'tool_use' || !uses.length) {
        out.answer = res.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('\n');
        break;
      }
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const u of uses) {
        out.toolCalls.push(u.name);
        const r = await mcp.callTool({
          name: u.name,
          arguments: u.input as Record<string, unknown>,
        });
        const text = (r.content as { type: string; text?: string }[])
          .filter((c) => c.type === 'text')
          .map((c) => c.text)
          .join('\n');
        results.push({
          type: 'tool_result',
          tool_use_id: u.id,
          content: text || '(no text)',
          is_error: !!r.isError,
        });
      }
      messages.push({ role: 'user', content: results });
    }
    out.pass = await task.check(call, ids, out.answer);
  } catch (e) {
    out.error = e instanceof Error ? e.message : String(e);
  } finally {
    await mcp.close();
  }
  return out;
}

async function main() {
  const tasks = opts.task?.length ? TASKS.filter((t) => opts.task!.includes(t.id)) : TASKS;
  const trials = Number(opts.trials);
  const server = await startServer(opts.port!);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  mkdirSync('evals/results', { recursive: true });
  try {
    for (const model of opts.model!) {
      const outcomes: Outcome[] = [];
      for (let trial = 1; trial <= trials; trial++) {
        for (const task of tasks) {
          const o = await runTask(server.base, model, task, trial);
          outcomes.push(o);
          console.log(
            `${model} ${task.id} #${trial}: ${o.pass ? 'PASS' : 'FAIL'} turns=${o.turns} tools=${o.toolCalls.join(',')}${o.error ? ` error=${o.error}` : ''}`
          );
        }
      }
      const [pin, pout] = PRICES[model] ?? [0, 0];
      const input = outcomes.reduce((a, o) => a + o.inputTokens, 0);
      const output = outcomes.reduce((a, o) => a + o.outputTokens, 0);
      const summary = {
        model,
        trials,
        cases: tasks.length,
        n: outcomes.length,
        passed: outcomes.filter((o) => o.pass).length,
        costUsd: Number(((input * pin + output * pout) / 1e6).toFixed(4)),
      };
      const file = `evals/results/agent-${model}-${stamp}.json`;
      writeFileSync(file, JSON.stringify({ summary, outcomes }, null, 2));
      console.log(`${model}: ${summary.passed}/${summary.n} passed, $${summary.costUsd} → ${file}`);
    }
  } finally {
    server.stop();
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
