import { Contact, PublicPage } from '../public-page';

export const metadata = { title: 'Terms' };
// SUPPORT_EMAIL is the running server's, not the build's.
export const dynamic = 'force-dynamic';

export default function TermsPage() {
  return (
    <PublicPage title="Terms" lead="The terms for using Possessions on this server.">
      <h2>The service</h2>
      <p>
        Possessions keeps an inventory of your things that your AI assistant reads and writes over
        MCP, and that you view and correct on the web. It is provided as is, without warranty, and
        may change or stop.
      </p>

      <h2>Your data</h2>
      <p>
        You own what you put in. The <a href="/privacy">privacy page</a> says what is stored and
        where it goes. Settings exports all of it as JSON or CSV.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Record things you have the right to record.</li>
        <li>
          Do not try to reach other users&apos; data, overload the server, or get around its limits.
        </li>
        <li>Do not upload unlawful content.</li>
      </ul>

      <h2>Assistants</h2>
      <p>
        An assistant acts on your instruction, with the access you approved: read only, or read and
        write. Every change it makes is recorded with its name, and undo reverses a change unless a
        later change touched the same items or places. You revoke an assistant in Settings.
      </p>

      <h2>Ending</h2>
      <p>
        You can delete your account in Settings at any time; that removes your data. Access that
        breaks these terms may be ended.
      </p>

      <h2>Contact</h2>
      <p>
        <Contact />
      </p>
    </PublicPage>
  );
}
