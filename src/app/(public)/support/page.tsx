import { Contact, PublicPage } from '../public-page';

export const metadata = { title: 'Support' };
// SUPPORT_EMAIL is the running server's, not the build's.
export const dynamic = 'force-dynamic';

export default function SupportPage() {
  return (
    <PublicPage
      title="Support"
      lead="Help with connecting an assistant, your data and your account."
    >
      <h2>Contact</h2>
      <p>
        <Contact />
      </p>

      <h2>Connecting an assistant</h2>
      <p>
        The <a href="/docs">documentation</a> covers adding Possessions to Claude, ChatGPT and
        Claude Code, and lists every tool.
      </p>

      <h2>Your data and account</h2>
      <ul>
        <li>
          <a href="/settings">Settings</a> lists connected assistants and API keys and revokes any
          of them, and revokes view links.
        </li>
        <li>Settings exports your items, with their fields and places, as JSON or CSV.</li>
        <li>Settings deletes your account and all of its data.</li>
        <li>
          <a href="/activity">Activity</a> shows every change and undoes it.
        </li>
      </ul>
    </PublicPage>
  );
}
