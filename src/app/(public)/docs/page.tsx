import { appUrl } from '@/mcp/present';
import type { ToolDef } from '@/mcp/tool';
import { ASSIST_TOOLS } from '@/mcp/tools/assist';
import { LINK_TOOLS } from '@/mcp/tools/links';
import { READ_TOOLS } from '@/mcp/tools/read';
import { WRITE_TOOLS } from '@/mcp/tools/write';
import { PublicPage } from '../public-page';

export const metadata = { title: 'Docs' };
// The connector URL is the running server's APP_URL, not the build's.
export const dynamic = 'force-dynamic';

const GROUPS: Array<{ title: string; tools: ToolDef[] }> = [
  { title: 'Read', tools: READ_TOOLS },
  { title: 'Write', tools: WRITE_TOOLS },
  { title: 'Photos', tools: ASSIST_TOOLS },
  { title: 'Links and captures', tools: LINK_TOOLS },
];

/** A tool description's first sentence. */
const firstSentence = (s: string) => s.split(/(?<=\.)\s/)[0];

export default function DocsPage() {
  const mcpUrl = `${appUrl()}/api/mcp`;
  return (
    <PublicPage
      title="Docs"
      lead="Connect your AI assistant to your inventory. It finds, adds, moves and updates things; you check them on the web."
    >
      <h2>Connect</h2>
      <p>The server URL for every client:</p>
      <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-sm">
        {mcpUrl}
      </pre>
      <ul>
        <li>
          Claude (web and desktop): Customize → Connectors → Add custom connector, paste the URL,
          then sign in and approve.
        </li>
        <li>
          ChatGPT: Settings → Apps → Advanced → developer mode, then create a connector with the
          URL.
        </li>
        <li>
          Claude Code: <code>{`claude mcp add --transport http possessions ${mcpUrl}`}</code>, then{' '}
          <code>/mcp</code> to sign in.
        </li>
        <li>
          Any client with an API key: create one in <a href="/settings">Settings</a> and send it as{' '}
          <code>Authorization: Bearer pos_…</code>. A self-hosted checkout also serves the same
          tools over stdio with <code>npm run mcp:server</code> and <code>POSSESSIONS_API_KEY</code>
          .
        </li>
      </ul>
      <p>
        On the consent page you choose read only, or read and write. Settings lists every connection
        and revokes it.
      </p>

      <h2>Tools</h2>
      {GROUPS.map((g) => (
        <section key={g.title} className="space-y-2 pt-2">
          <h3 className="font-medium">{g.title}</h3>
          <ul className="!list-none !pl-0">
            {g.tools.map((t) => (
              <li key={t.name} className="rounded-md border px-3 py-2">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{t.title}</span>
                  <code className="text-xs">{t.name}</code>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {t.write ? 'write' : 'read'}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{firstSentence(t.description)}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <h2>See it on the web</h2>
      <p>
        Every item and place in a result carries a link to its page here. Ask for a view link to
        share one place, item, search or the recent activity read-only without sign-in, and for a
        capture link to take photos on a phone straight into an item or a place.
      </p>

      <h2>Undo</h2>
      <p>
        Every write returns a change id. Ask the assistant to undo it, or undo it on the{' '}
        <a href="/activity">Activity</a> page; a change whose items or places changed again since is
        refused.
      </p>
    </PublicPage>
  );
}
