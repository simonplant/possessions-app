import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { DomainError } from '@/domain/errors';

/** The signed-in user's id; the proxy already sent anonymous visitors to sign-in. */
export async function screenUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/signin');
  return session.user.id;
}

/** A domain read for a screen URL: NOT_FOUND (missing, deleted, foreign or malformed) → 404 (R2). */
export async function found<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (e) {
    if (e instanceof DomainError && e.code === 'NOT_FOUND') notFound();
    throw e;
  }
}

/** A paged domain read; a refused cursor is the page's message, not a 500. */
export async function paged<T>(read: Promise<T>): Promise<{ data: T } | { error: string }> {
  try {
    return { data: await read };
  } catch (e) {
    if (e instanceof DomainError && e.code === 'INVALID_INPUT' && e.field === 'cursor') {
      return { error: 'That page link is no longer valid. Start again from the first page.' };
    }
    throw e;
  }
}

/** A search param as one string. */
export const param = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) || undefined;

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
