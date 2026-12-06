import type { Tool } from '@modelcontextprotocol/client';
import { Session } from '../../support/client';
import { Agent, appUrl } from '../../support/mcp';
import { appNav, hrefs, linksTo, page } from '../../support/web';

// R24 (intent/mcp-core/plan-w9.md, Public pages; Tests that prove R24): /privacy, /terms, /support and
// /docs open without a session, outside the app nav, linked from the sign-in page. The e2e server runs
// SUPPORT_EMAIL=support@example.test (tests/support/global-setup.ts); the unset case is
// tests/acceptance/web-inproc/r24-support-unset.test.ts.

const SUPPORT_EMAIL = 'support@example.test';
const PUBLIC = ['/privacy', '/terms', '/support', '/docs'] as const;

// inferred: each page's metadata title names the page ("Privacy", "Terms", "Support", "Docs" /
// "Documentation").
const TITLE: Record<(typeof PUBLIC)[number], RegExp> = {
  '/privacy': /privacy/i,
  '/terms': /terms/i,
  '/support': /support/i,
  '/docs': /doc/i,
};
const titleOf = (html: string) => /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '';

describe('R24 public pages, anonymous', () => {
  test.each(PUBLIC)('R24 anonymous GET %s → 200 with its title and no app nav', async (path) => {
    const p = await page(null, path);
    expect({
      status: p.status,
      location: p.location,
      titled: TITLE[path].test(titleOf(p.html)),
      nav: appNav(p.html) ?? null,
    }).toEqual({ status: 200, location: null, titled: true, nav: null });
  });

  test('R24 the app nav probe finds the nav on a signed-in screen (control)', async () => {
    const s = await Session.newUser();
    const settings = await page(s, '/settings');
    expect({ status: settings.status, nav: appNav(settings.html) !== undefined }).toEqual({
      status: 200,
      nav: true,
    });
  });

  test('R24 the sign-in page links to all four', async () => {
    const signin = await page(null, '/auth/signin');
    expect({
      status: signin.status,
      links: Object.fromEntries(PUBLIC.map((p) => [p, linksTo(signin.html, p)])),
    }).toEqual({ status: 200, links: Object.fromEntries(PUBLIC.map((p) => [p, true])) });
  });
});

describe('R24 SUPPORT_EMAIL set → the operator contact is a mailto: link', () => {
  test.each(['/support', '/privacy', '/terms'])('R24 %s links mailto:SUPPORT_EMAIL', async (path) => {
    const p = await page(null, path);
    // inferred: the link may carry a query (subject); its address is SUPPORT_EMAIL.
    const mailto = hrefs(p.html).some((h) => h.split('?')[0] === `mailto:${SUPPORT_EMAIL}`);
    expect({ status: p.status, mailto }).toEqual({ status: 200, mailto: true });
  });
});

describe('R24 /docs lists the tools tools/list returns', () => {
  test('R24 every tool by name and title, and the connector URL <APP_URL>/api/mcp', async () => {
    const agent = await Agent.connect(await Session.newUser(), { scope: 'read' });
    const tools = await agent.listTools();
    await agent.close();
    const docs = await page(null, '/docs');
    // inferred: a tool's title is `title`, else `annotations.title` (both are MCP title fields).
    const titleOfTool = (t: Tool) => t.title ?? t.annotations?.title;
    const missing = tools.flatMap((t) => [
      ...(docs.text.includes(t.name) ? [] : [`name ${t.name}`]),
      ...(titleOfTool(t) && !docs.text.includes(titleOfTool(t) as string) ? [`title ${titleOfTool(t)}`] : []),
    ]);
    expect({
      status: docs.status,
      tools: tools.length,
      untitled: tools.filter((t) => !titleOfTool(t)).map((t) => t.name),
      missing,
      connector: docs.text.includes(`${appUrl()}/api/mcp`),
    }).toEqual({ status: 200, tools: 20, untitled: [], missing: [], connector: true });
  });
});
