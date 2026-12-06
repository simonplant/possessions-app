import type { ToolAnnotations } from '@modelcontextprotocol/server';
import type { z } from 'zod';
import type { Actor } from '@/domain/types';
import type { Principal } from './principal';

export type ToolContext = {
  principal: Principal;
  actor: Actor;
  /** Sends a progress notification when the client asked for progress (R8); otherwise does nothing. */
  progress: (progress: number, total: number, message: string) => Promise<void>;
};

export type ToolDef<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> = {
  name: string;
  title: string;
  description: string;
  annotations: Required<
    Pick<ToolAnnotations, 'readOnlyHint' | 'destructiveHint' | 'idempotentHint' | 'openWorldHint'>
  >;
  /** Needs inventory:write (R2a). */
  write: boolean;
  /** The ui:// view rendering this tool's result (R18). */
  ui?: string;
  input: I;
  output: O;
  /** `meta` becomes the result `_meta`: data for the view, outside what the model reads. */
  run: (
    args: z.infer<I>,
    ctx: ToolContext
  ) => Promise<{ data: z.infer<O>; text: string; meta?: Record<string, unknown> }>;
};

export const defineTool = <I extends z.ZodType, O extends z.ZodType>(d: ToolDef<I, O>) =>
  d as unknown as ToolDef;

// CONTRACT "Tools": all four annotations, explicitly.
export const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
export const CREATES = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};
export const FETCHES = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const DESTRUCTIVE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
};
