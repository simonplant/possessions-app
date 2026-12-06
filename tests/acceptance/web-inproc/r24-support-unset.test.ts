import { NextRequest } from 'next/server';
import { createElement, type FunctionComponent } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { APP } from '../../support/oauth-inproc';
import { setRequest } from '../../support/next-headers-fake';
import { pageText } from '../../support/web';

jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));

// R24 (intent/mcp-core/plan-w9.md, Public pages): SUPPORT_EMAIL absent → /support, /privacy and /terms
// say "Contact the operator of this server" and carry no mailto: link. The page server components are
// rendered in process by React's server renderer; the set case runs e2e
// (tests/acceptance/web/r24-public-pages.test.ts).

// Before any page module loads, so a read at module load sees it absent too.
delete process.env.SUPPORT_EMAIL;
process.env.NEXT_PUBLIC_APP_URL = APP;

// inferred: the pages live at src/app/(public)/<name>/page.tsx (plan-w9.md, Files).
type PageModule = { default: unknown };
const PAGES = {
  support: () => jest.requireActual<PageModule>('@/app/(public)/support/page'),
  privacy: () => jest.requireActual<PageModule>('@/app/(public)/privacy/page'),
  terms: () => jest.requireActual<PageModule>('@/app/(public)/terms/page'),
};

async function render(name: keyof typeof PAGES) {
  setRequest(new NextRequest(new URL(`/${name}`, APP)));
  const errors: unknown[] = [];
  const component = PAGES[name]().default as FunctionComponent<Record<string, unknown>>;
  const stream = await renderToReadableStream(
    createElement(component, { params: Promise.resolve({}), searchParams: Promise.resolve({}) }),
    { onError: (e) => void errors.push(e) }
  );
  await stream.allReady;
  const html = await new Response(stream).text();
  if (errors.length > 0) throw errors[0];
  return { html, text: pageText(html) };
}

test.each(['support', 'privacy', 'terms'] as const)(
  'R24 SUPPORT_EMAIL unset → /%s shows the operator sentence and no mailto:',
  async (name) => {
    const p = await render(name);
    expect({
      operator: /contact the operator of this server/i.test(p.text),
      mailto: /mailto:/i.test(p.html),
    }).toEqual({ operator: true, mailto: false });
  }
);
