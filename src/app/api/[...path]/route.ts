import { NextResponse } from 'next/server';

/**
 * Any `/api` path no route serves: JSON 404. Without it Next answers an unmatched multipart POST as a
 * Server Action (409) and other methods with the HTML not-found page.
 */
const notFound = () =>
  NextResponse.json({ error: 'Not found', code: 'NOT_FOUND' }, { status: 404 });

export const GET = notFound;
export const HEAD = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
