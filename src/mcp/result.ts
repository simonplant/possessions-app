import type { CallToolResult } from '@modelcontextprotocol/server';
import type { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { logError } from '@/lib/error-logger';
import { FetchRefused } from '@/lib/safe-fetch';
import { TEXT_MAX, cleanText, quoteKey } from './present';

/** R9 error codes. */
export const ERROR_CODES = [
  'INVALID_INPUT',
  'NOT_FOUND',
  'FORBIDDEN',
  'CONFLICT',
  'RATE_LIMITED',
  'UPSTREAM_ERROR',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** A tool failure the agent can act on. Messages name the field and the fix, never user data (R21). */
export class ToolError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly field?: string,
    readonly extra: { retryAfterSeconds?: number; meta?: Record<string, unknown> } = {}
  ) {
    super(field && !message.includes(field) ? `${field}: ${message}` : message);
    this.name = 'ToolError';
  }
}

export type ErrorOut = {
  code: ErrorCode;
  message: string;
  field?: string;
  retryAfterSeconds?: number;
};

/** The error shape every outputSchema admits next to its success shape. */
export const ERROR_JSON_SCHEMA = {
  type: 'object',
  properties: {
    code: { type: 'string', enum: [...ERROR_CODES] },
    message: { type: 'string' },
    field: { type: 'string' },
    retryAfterSeconds: { type: 'integer', minimum: 1 },
  },
  required: ['code', 'message'],
  additionalProperties: false,
} as const;

export function ok(
  structured: Record<string, unknown>,
  text: string,
  meta?: Record<string, unknown>
): CallToolResult {
  const result: CallToolResult = {
    structuredContent: structured,
    content: [{ type: 'text', text }],
  };
  if (meta) result._meta = meta;
  return result;
}

/** Messages and fields may quote agent input (an unknown key), so both are cleaned (R21). */
export function fail(e: ToolError): CallToolResult {
  const out: ErrorOut = { code: e.code, message: cleanText(e.message, TEXT_MAX) };
  if (e.field !== undefined) out.field = cleanText(e.field, TEXT_MAX);
  if (e.extra.retryAfterSeconds !== undefined) out.retryAfterSeconds = e.extra.retryAfterSeconds;
  const text = `${e.code}: ${out.message}${out.field !== undefined ? ` (field: ${out.field})` : ''}`;
  const result: CallToolResult = {
    isError: true,
    structuredContent: out,
    content: [{ type: 'text', text }],
  };
  if (e.extra.meta) result._meta = e.extra.meta;
  return result;
}

/** The object shape reached by `path` through objects, arrays and optional/nullable/default; null if none. */
function objectAt(schema: z.ZodType, path: PropertyKey[]): Record<string, z.ZodType> | null {
  let node = schema;
  let i = 0;
  for (;;) {
    const def = node._zod.def as {
      type: string;
      shape?: Record<string, z.ZodType>;
      element?: z.ZodType;
      innerType?: z.ZodType;
    };
    if (def.innerType) node = def.innerType;
    else if (i === path.length) return def.shape ?? null;
    else if (def.shape && Object.hasOwn(def.shape, String(path[i])))
      node = def.shape[String(path[i++])];
    else if (def.element) [node, i] = [def.element, i + 1];
    else return null;
  }
}

/**
 * The first schema issue as INVALID_INPUT naming the field (`items.1.name`, or an unknown key). An
 * unknown key is quoted cleaned and capped (R21), with the arguments `schema` accepts there.
 */
export function inputError(error: z.ZodError, schema: z.ZodType): ToolError {
  const issue = error.issues[0];
  const path = issue.path.map(String);
  if (issue.code === 'unrecognized_keys') {
    const field = [...path, quoteKey(issue.keys[0])].join('.');
    const accepted = Object.keys(objectAt(schema, issue.path) ?? {}).join(', ');
    return new ToolError(
      'INVALID_INPUT',
      `${field} is not an accepted argument; remove it (allowed: ${accepted})`,
      field
    );
  }
  const field = path.join('.');
  if (!field) return new ToolError('INVALID_INPUT', `arguments: ${issue.message}`);
  return new ToolError('INVALID_INPUT', `${field}: ${issue.message}`, field);
}

/** Any thrown value as a ToolError: domain codes map one to one; the unexpected is INTERNAL and logged. */
export function toToolError(e: unknown, tool: string): ToolError {
  if (e instanceof ToolError) return e;
  if (e instanceof DomainError) return new ToolError(e.code, e.message, e.field);
  if (e instanceof FetchRefused) {
    return new ToolError(
      e.kind === 'refused' ? 'INVALID_INPUT' : 'UPSTREAM_ERROR',
      e.message,
      'url'
    );
  }
  logError(e, { componentName: 'mcp', userAction: tool });
  return new ToolError('INTERNAL', 'the server failed to complete the call; try again later');
}
