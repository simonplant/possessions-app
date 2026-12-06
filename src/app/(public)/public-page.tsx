import type { ReactNode } from 'react';

/** The operator's contact address (R24), read per request; absent or blank → null. */
export const supportEmail = () => process.env.SUPPORT_EMAIL?.trim() || null;

/** One sentence naming how to reach the operator of this server. */
export function Contact() {
  const email = supportEmail();
  if (!email) return <>Contact the operator of this server.</>;
  return (
    <>
      Email <a href={`mailto:${email}`}>{email}</a>.
    </>
  );
}

/** A public page's card: title, lead and body, in the sign-in page's visual language. */
export function PublicPage({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <article className="rounded-lg border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted-foreground">{lead}</p>
      <div className="mt-6 space-y-3 text-sm/6 sm:text-base/7 [&_a]:text-primary [&_a]:underline-offset-4 [&_a:hover]:underline [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em] [&_code]:break-all [&_h2]:pt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-1 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </article>
  );
}
