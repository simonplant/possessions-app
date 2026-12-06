import { LocalTime } from '@/components/LocalTime';
import { notFound } from 'next/navigation';
import { Camera } from 'lucide-react';
import { cleanText, NAME_MAX, TEXT_MAX } from '@/mcp/present';
import { captureLinkTarget, resolveCaptureLink } from '@/services/links';
import { CaptureForm } from '@/components/capture/CaptureForm';

export const metadata = { title: 'Add photos', robots: { index: false, follow: false } };

/**
 * R13 R17 Capture screen: opened from a phone by the capture link alone. Photos go to the item, or
 * wait on the place as captures for the assistant. Unknown and expired tokens are the same 404.
 */
export default async function CapturePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await resolveCaptureLink(token);
  if (!link) notFound();
  const target = await captureLinkTarget(link);
  if (!target) notFound();
  const name = cleanText(target.name, NAME_MAX);
  const path = cleanText(target.path, TEXT_MAX);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-6">
      <header className="space-y-2">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Camera className="size-4" aria-hidden="true" />
          Add photos {target.kind === 'item' ? 'of this item' : 'of what is in this place'}
        </p>
        <h1 className="text-2xl font-semibold break-words">{name}</h1>
        {path && path !== name && (
          <p className="text-sm text-muted-foreground break-words">{path}</p>
        )}
      </header>
      <CaptureForm token={token} kind={target.kind} />
      <p className="text-xs text-muted-foreground">
        This link works until <LocalTime value={link.expiresAt} />. Photos up to 10 MB each: JPEG,
        PNG, WebP or HEIC.
      </p>
    </main>
  );
}
