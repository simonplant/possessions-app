'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** `DELETE url` after a confirm, then re-renders the screen. */
export function RevokeButton({
  url,
  what,
  label = 'Revoke',
}: {
  url: string;
  what: string;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function revoke() {
    if (!window.confirm(`Revoke ${what}? Anything using it stops working.`)) return;
    setBusy(true);
    try {
      const res = await fetch(url, { method: 'DELETE' });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? 'Could not revoke');
        return;
      }
      toast.success('Revoked');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-9 text-destructive hover:text-destructive"
      onClick={revoke}
      disabled={busy}
      aria-label={`Revoke ${what}`}
    >
      {label}
    </Button>
  );
}
