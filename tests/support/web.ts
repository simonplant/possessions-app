import { Session, baseUrl } from './client';
import { pageText } from './oauth';
import { withTestSql } from './sql';

/**
 * Web-app e2e helpers (intent/mcp-core/plan-w5.md). Screens are read as fetched HTML: links, visible
 * text, status. No browser runs, so client components are judged by the HTML the server sends.
 */
export { pageText };

export const appOrigin = () => new URL(baseUrl()).origin;
export const FOREIGN_ORIGINS = ['https://evil.example', 'http://127.0.0.1:1', 'null'] as const;

export type Page = { status: number; html: string; text: string; location: string | null };

export async function page(s: Session | null, path: string): Promise<Page> {
  const res = s ? await s.fetch(path) : await fetch(`${baseUrl()}${path}`, { redirect: 'manual' });
  const html = await res.text();
  return { status: res.status, html, text: pageText(html), location: res.headers.get('location') };
}

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** Every `href` on the page, entity-decoded. */
export const hrefs = (html: string) =>
  [...html.matchAll(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((m) => decode(m[1] ?? m[2]));

/** Path + query of an href, resolved against the app (absolute hrefs to this server included). */
export const pathOf = (href: string) => {
  const u = new URL(href, baseUrl());
  return `${u.pathname}${u.search}`;
};

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** IDs of the items the page links to (`/items/<id>`). */
// inferred: every grid tile and search result links to its item page.
export const itemLinks = (html: string) =>
  new Set(
    hrefs(html)
      .map((h) => new RegExp(`^/items/(${UUID})$`).exec(new URL(h, baseUrl()).pathname)?.[1])
      .filter((x): x is string => !!x)
  );

export const linksTo = (html: string, path: string) => hrefs(html).some((h) => pathOf(h) === path);

/** Item paths are "A › B › C"; spacing around the separator is the renderer's. */
export const squash = (s: string) => s.replace(/\s*›\s*/g, '›');
export const hasPath = (text: string, path: string) => squash(text).includes(squash(path));

// inferred: the app nav is the `<nav>` element that links to /activity.
export function appNav(html: string): string | undefined {
  return [...html.matchAll(/<nav\b[\s\S]*?<\/nav>/gi)].map((m) => m[0]).find((n) => /href="\/activity"/.test(n));
}

// inferred: each change on the Activity page is one `<li>`, `<tr>` or `<article>`; the smallest such
// element around an occurrence of `needle` (raw HTML) is its row. One row per occurrence.
export function rowsOf(html: string, needle: string): string[] {
  const rows: string[] = [];
  for (let at = html.indexOf(needle); at >= 0; at = html.indexOf(needle, at + needle.length)) {
    let best: string | undefined;
    for (const tag of ['li', 'tr', 'article']) {
      const opens = [...html.slice(0, at).matchAll(new RegExp(`<${tag}[\\s>]`, 'g'))];
      const open = opens.at(-1)?.index;
      const close = html.indexOf(`</${tag}>`, at);
      if (open === undefined || close < 0) continue;
      const row = html.slice(open, close + tag.length + 3);
      if (!best || row.length < best.length) best = row;
    }
    if (best) rows.push(best);
  }
  return rows;
}
export const rowOf = (html: string, needle: string) => rowsOf(html, needle)[0];

/** HTML-escapes text the way React's server renderer writes element content. */
export const escapeHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');

/** The `next` link of a paged screen: the href carrying `cursor=`. */
export const nextLink = (html: string) => hrefs(html).find((h) => /[?&]cursor=/.test(h));

export const userIdOf = (email: string) =>
  withTestSql(async (sql) => {
    const [row] = await sql<{ id: string }[]>`select id from users where email = ${email}`;
    return row?.id;
  });

/** Live rows the account still owns: items, api keys, unrevoked grants, and the user row itself. */
export const ownedRows = (userId: string) =>
  withTestSql(async (sql) => {
    const [r] = await sql<{ users: number; items: number; keys: number; grants: number }[]>`
      select
        (select count(*)::int from users where id = ${userId}) as users,
        (select count(*)::int from items where user_id = ${userId} and deleted_at is null) as items,
        (select count(*)::int from api_keys where user_id = ${userId} and is_active) as keys,
        (select count(*)::int from oauth_grants where user_id = ${userId} and revoked_at is null) as grants`;
    return r;
  });

/**
 * Whether the session still opens a signed-in screen: `/settings` → 200, versus a redirect to sign-in.
 * (Not `/api/auth/session`: `/api/auth/*` is limited to 5 requests a minute per address, and sign-up
 * spends 4.)
 */
export async function signedIn(s: Session): Promise<boolean> {
  const res = await s.fetch('/settings');
  await res.arrayBuffer();
  if (res.status === 200) return true;
  const loc = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && loc && new URL(loc, baseUrl()).pathname === '/auth/signin') {
    return false;
  }
  throw new Error(`/settings answered ${res.status} ${loc ?? ''}`);
}
