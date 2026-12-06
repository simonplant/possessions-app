import {
  McpServer,
  type CallToolResult,
  type ServerContext,
  type StandardSchemaWithJSON,
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import { consumeRateLimit, mcpRateLimitPerMinute } from '@/lib/pg-rate-limit';
import { registerApps, toolUiMeta } from './apps';
import { INSTRUCTIONS } from './instructions';
import { NAME_MAX, appUrl, cleanText } from './present';
import { agentActor, type Principal } from './principal';
import { ERROR_JSON_SCHEMA, ToolError, fail, inputError, ok, toToolError } from './result';
import { WRITE_SCOPE, insufficientScopeChallenge } from './scopes';
import type { ToolContext, ToolDef } from './tool';
import { ASSIST_TOOLS } from './tools/assist';
import { READ_TOOLS } from './tools/read';
import { LINK_TOOLS } from './tools/links';
import { WRITE_TOOLS } from './tools/write';

/** The twenty tools, in the order tools/list returns them whatever the scopes (R6–R8, R16, R17). */
export const TOOLS: ToolDef[] = [...READ_TOOLS, ...WRITE_TOOLS, ...ASSIST_TOOLS, ...LINK_TOOLS];

function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): Record<string, unknown> {
  const { $schema: _drop, ...json } = z.toJSONSchema(schema, { io, target: 'draft-7' });
  return json;
}

/**
 * The SDK sees schemas that advertise the real JSON Schema. Input passes through unvalidated so the
 * tool answers a bad argument with an in-band INVALID_INPUT naming the field (R9); output admits the
 * R9 error shape next to the success shape, since 2025-11-25 clients validate error results too.
 */
function sdkSchemas(def: ToolDef): {
  input: StandardSchemaWithJSON;
  output: StandardSchemaWithJSON;
} {
  const input = jsonSchema(def.input, 'input');
  const output = { type: 'object', anyOf: [jsonSchema(def.output, 'output'), ERROR_JSON_SCHEMA] };
  const standard = (json: Record<string, unknown>, validate: (v: unknown) => unknown) =>
    ({
      '~standard': {
        version: 1,
        vendor: 'possessions',
        validate,
        jsonSchema: { input: () => json, output: () => json },
      },
    }) as unknown as StandardSchemaWithJSON;
  return {
    input: standard(input, (value) => ({ value })),
    output: standard(output, (value) => {
      const r = def.output.safeParse(value);
      return r.success
        ? { value }
        : { issues: r.error.issues.map((i) => ({ message: i.message, path: i.path })) };
    }),
  };
}

const SCHEMAS = new Map(TOOLS.map((t) => [t.name, sdkSchemas(t)]));

/** R23: one line per tools/call, on stderr (stdout is the stdio transport). Never arguments or results. */
function logCall(p: Principal, tool: string, outcome: string, ms: number) {
  const client = JSON.stringify(cleanText(p.clientName, NAME_MAX).replace(/\s+/g, ' '));
  process.stderr.write(
    `mcp tools/call principal=${p.principalId} client=${client} tool=${tool} outcome=${outcome} ms=${ms}\n`
  );
}

async function callTool(
  def: ToolDef,
  p: Principal,
  args: unknown,
  ctx: ServerContext
): Promise<CallToolResult> {
  const started = performance.now();
  let result: CallToolResult;
  let outcome = 'OK';
  try {
    const limit = mcpRateLimitPerMinute();
    const rl = await consumeRateLimit(p.principalId, limit);
    if (!rl.allowed) {
      throw new ToolError(
        'RATE_LIMITED',
        `more than ${limit} tool calls this minute; retry in ${rl.retryAfterSeconds} s`,
        undefined,
        { retryAfterSeconds: rl.retryAfterSeconds }
      );
    }
    if (def.write && !p.scopes.includes(WRITE_SCOPE)) {
      throw new ToolError(
        'FORBIDDEN',
        `${def.name} needs the ${WRITE_SCOPE} scope; use an API key with write access`,
        undefined,
        { meta: { 'mcp/www_authenticate': insufficientScopeChallenge() } }
      );
    }
    const parsed = def.input.safeParse(args ?? {});
    if (!parsed.success) throw inputError(parsed.error, def.input);
    const progressToken = ctx.mcpReq._meta?.progressToken;
    const toolCtx: ToolContext = {
      principal: p,
      actor: agentActor(p),
      progress: async (progress, total, message) => {
        if (progressToken === undefined) return;
        await ctx.mcpReq.notify({
          method: 'notifications/progress',
          params: { progressToken, progress, total, message },
        });
      },
    };
    const { data, text, meta } = await def.run(parsed.data, toolCtx);
    result = ok(data as Record<string, unknown>, text, meta);
  } catch (e) {
    const err = toToolError(e, def.name);
    outcome = err.code;
    result = fail(err);
  }
  logCall(p, def.name, outcome, Math.round(performance.now() - started));
  return result;
}

/** One server instance for one principal: HTTP builds one per request, stdio one per process. */
export function createMcpServer(principal: Principal): McpServer {
  const server = new McpServer(
    {
      name: 'possessions',
      title: 'Possessions',
      version: '1.0.0',
      websiteUrl: `${appUrl()}/docs`,
      icons: [{ src: `${appUrl()}/icons/icon-512.png`, mimeType: 'image/png', sizes: ['512x512'] }],
    },
    { instructions: INSTRUCTIONS }
  );
  for (const def of TOOLS) {
    const schemas = SCHEMAS.get(def.name) as ReturnType<typeof sdkSchemas>;
    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: schemas.input,
        outputSchema: schemas.output,
        annotations: def.annotations,
        ...(def.ui ? { _meta: toolUiMeta(def.ui) } : {}),
      },
      (args: unknown, ctx: ServerContext) => callTool(def, principal, args, ctx)
    );
  }
  registerApps(server);
  return server;
}
