import { invalid, notFound } from './errors';
import type { Actor } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A string ID that cannot name a row is an absent ID (R2): NOT_FOUND, never a database error. */
export function idOrNotFound(id: unknown, field: string): string {
  if (typeof id !== 'string' || !UUID.test(id)) throw notFound(field);
  return id.toLowerCase();
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function record(v: unknown, field: string): Record<string, unknown> {
  if (!isRecord(v)) throw invalid(field, `${field} must be an object`);
  return v;
}

export function onlyKeys(v: Record<string, unknown>, allowed: readonly string[], field: string) {
  for (const k of Object.keys(v)) {
    if (!allowed.includes(k)) {
      throw invalid(
        field ? `${field}.${k}` : k,
        `${k} is not accepted here; allowed: ${allowed.join(', ')}`
      );
    }
  }
}

/** Postgres cannot store U+0000. */
export function noNul(s: string, field: string) {
  if (s.includes('\u0000')) throw invalid(field, `${field} must not contain U+0000`);
}

export function name(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim())
    throw invalid(field, `${field} must be a non-empty string`);
  noNul(v, field);
  const s = v.trim();
  if (s.length > 255) throw invalid(field, `${field} must be at most 255 characters`);
  return s;
}

/** Optional text: undefined keeps, null or empty clears. */
export function text(v: unknown, field: string, max = 10_000): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== 'string') throw invalid(field, `${field} must be a string or null`);
  if (v.length > max) throw invalid(field, `${field} must be at most ${max} characters`);
  noNul(v, field);
  return v.trim() === '' ? null : v;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function calendarDate(v: unknown, field: string): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== 'string' || !DATE.test(v)) throw invalid(field, `${field} must be YYYY-MM-DD`);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw invalid(field, `${field} is not a calendar date`);
  }
  return v;
}

export function quantity(v: unknown, field: string): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 1_000_000) {
    throw invalid(field, `${field} must be an integer from 1 to 1000000`);
  }
  return v;
}

/** USD amount: null clears; non-negative, at most 2 decimals' precision is stored. */
export function money(v: unknown, field: string): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v >= 1e10) {
    throw invalid(field, `${field} must be a non-negative USD amount below 10000000000`);
  }
  return v.toFixed(2);
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T {
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    throw invalid(field, `${field} must be one of ${allowed.join(', ')}`);
  }
  return v as T;
}

export function actor(a: unknown): Actor {
  if (
    !isRecord(a) ||
    typeof a.userId !== 'string' ||
    !a.userId ||
    (a.actorType !== 'user' && a.actorType !== 'agent') ||
    typeof a.principalId !== 'string' ||
    !a.principalId ||
    typeof a.clientName !== 'string' ||
    !a.clientName
  ) {
    throw invalid('actor', 'actor must carry userId, actorType, principalId and clientName');
  }
  return a as Actor;
}
