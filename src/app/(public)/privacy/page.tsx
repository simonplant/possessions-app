import { Contact, PublicPage } from '../public-page';

export const metadata = { title: 'Privacy' };
// SUPPORT_EMAIL is the running server's, not the build's.
export const dynamic = 'force-dynamic';

export default function PrivacyPage() {
  return (
    <PublicPage
      title="Privacy"
      lead="What this server stores, where it goes, and how to remove it."
    >
      <h2>What is stored</h2>
      <ul>
        <li>
          Your account: email, name, and your password as a bcrypt hash. With Google or Apple
          sign-in: the name, email and picture they share, your account id with them and the tokens
          they return.
        </li>
        <li>
          Your inventory: places, items and their fields, states, loan notes, counterparties and due
          dates.
        </li>
        <li>
          Photos and documents attached by you, your assistant or a capture link, with a thumbnail
          of each image.
        </li>
        <li>
          History: every change, the rows it touched before and after, whether you or an assistant
          made it, and the client&apos;s name.
        </li>
        <li>
          Connections: the assistants you approved and the scopes you granted. API keys, the OAuth
          codes and tokens this server issues, view and capture link tokens, and password reset
          tokens are stored only as hashes.
        </li>
        <li>A sign-in cookie that expires after 24 hours of inactivity.</li>
      </ul>

      <h2>What is not stored</h2>
      <p>
        Your conversations with an assistant never reach this server; it sees only the tool calls
        the assistant makes. Logs record each call&apos;s tool, client name, outcome and duration,
        never its arguments, results, item text or tokens. There is no advertising or analytics
        tracking.
      </p>

      <h2>Where it goes</h2>
      <ul>
        <li>
          Anthropic: a photo you or your assistant ask to identify (the <code>analyze_photo</code>{' '}
          tool) is sent to the Claude API. Nothing else is.
        </li>
        <li>
          Sentry, when the operator enables it: error reports and performance traces with your user
          id. Reports drop query strings, request bodies, cookies and authorization headers; link
          tokens are redacted from every report.
        </li>
        <li>Resend, when configured: your email address and a reset link when you ask for one.</li>
        <li>Google or Apple, when you choose to sign in with them.</li>
        <li>
          File bytes live on the server&apos;s disk or in the operator&apos;s cloud storage bucket.
        </li>
        <li>
          Anyone holding a view link you or your assistant created can open that one view,
          read-only, until it expires or you revoke it in Settings.
        </li>
        <li>
          Anyone holding a capture link your assistant created sees the name and place path of its
          item or place and can upload photos to it until the link expires (one hour by default).
        </li>
      </ul>

      <h2>Retention and deletion</h2>
      <p>
        Data stays until you delete it. A deleted item or place is hidden and kept, so undo can
        restore it. Deleting your account in Settings removes the account, every inventory row,
        history, connection and link, and the stored files. Copies in backups the operator keeps are
        outside that process.
      </p>

      <h2>Export</h2>
      <p>
        Settings exports your items, with their fields and places, as JSON or CSV at any time.
        Photos, documents and history are not in the export.
      </p>

      <h2>Contact</h2>
      <p>
        <Contact />
      </p>
    </PublicPage>
  );
}
