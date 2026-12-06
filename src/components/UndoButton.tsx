'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** Undoes one change (R4) through `POST /api/changes/:id/undo`, then re-renders the screen. */
export function UndoButton({ changeId, label }: { changeId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function undo() {
    setBusy(true);
    try {
      const res = await fetch(`/api/changes/${changeId}/undo`, { method: 'POST' });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(body.error ?? 'Could not undo that change');
        return;
      }
      toast.success('Change undone');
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
      className="min-h-9 shrink-0"
      onClick={undo}
      disabled={busy}
      aria-label={`Undo: ${label}`}
    >
      <Undo2 aria-hidden="true" />
      Undo
    </Button>
  );
}
