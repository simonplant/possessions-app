import { ServiceFactory } from '@/lib/service-factory';
import { cleanText, NAME_MAX, TEXT_MAX } from '@/mcp/present';
import { screenUserId } from '@/lib/screen';
import { listViewLinks } from '@/services/links';
import { ViewLinks } from '@/components/settings/ViewLinks';
import { Grants } from '@/components/settings/Grants';
import { ApiKeys } from '@/components/settings/ApiKeys';
import { Export } from '@/components/settings/Export';
import { DeleteAccount } from '@/components/settings/DeleteAccount';

export const metadata = { title: 'Settings' };

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-medium">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** R13 Connections and account: OAuth grants, API keys, view links, export, delete account. */
export default async function SettingsPage() {
  const userId = await screenUserId();
  const factory = ServiceFactory.getInstance();
  const [grants, keys, oauthOnly, viewLinks] = await Promise.all([
    factory.getOAuthService().listGrants(userId),
    factory.getApiKeyService().getUserKeys(userId),
    factory.getAccountDeletionService().isOAuthUser(userId),
    listViewLinks(userId),
  ]);

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <Section id="grants-heading" title="Connected assistants">
        <Grants
          grants={grants.map((g) => ({
            id: g.id,
            clientName: cleanText(g.clientName, NAME_MAX),
            scopes: g.scopes,
            createdAt: g.createdAt,
            lastUsedAt: g.lastUsedAt,
          }))}
        />
      </Section>
      <Section id="keys-heading" title="API keys">
        <ApiKeys
          keys={keys
            .filter((k) => k.isActive)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((k) => ({
              id: k.id,
              name: cleanText(k.name, NAME_MAX),
              keyPrefix: k.keyPrefix,
              scope: k.scope,
              createdAt: k.createdAt,
              lastUsedAt: k.lastUsedAt,
              expiresAt: k.expiresAt,
            }))}
        />
      </Section>
      <Section id="view-links-heading" title="View links">
        <ViewLinks
          links={viewLinks.map((l) => ({
            ...l,
            target: cleanText(l.target, TEXT_MAX),
            clientName: cleanText(l.clientName, NAME_MAX),
          }))}
        />
      </Section>
      <Section id="export-heading" title="Export">
        <Export />
      </Section>
      <Section id="delete-heading" title="Delete account">
        <DeleteAccount needsPassword={!oauthOnly} />
      </Section>
    </div>
  );
}
