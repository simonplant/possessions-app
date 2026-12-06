'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type Fields = { name: string; category: string; description: string; value: string };

/** R13 light edits (name, category, description, value) through `PATCH /api/items/:id`. */
export function ItemEditForm({ itemId, initial }: { itemId: string; initial: Fields }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Button type="button" variant="outline" className="h-11" onClick={() => setOpen(true)}>
        <Pencil aria-hidden="true" />
        Edit
      </Button>
    );
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const patch: Record<string, string | number | null> = {};
    if (fields.name !== initial.name) patch.name = fields.name;
    if (fields.category !== initial.category) patch.category = fields.category.trim() || null;
    if (fields.description !== initial.description) patch.description = fields.description || null;
    if (fields.value !== initial.value) {
      const v = fields.value.trim();
      if (v && !Number.isFinite(Number(v))) {
        setError('Value must be a number');
        return;
      }
      patch.value = v ? Number(v) : null;
    }
    if (!Object.keys(patch).length) {
      setOpen(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? 'Could not save');
        return;
      }
      toast.success('Saved');
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-lg border p-4" aria-label="Edit item">
      <div className="space-y-1.5">
        <Label htmlFor="edit-name">Name</Label>
        <Input id="edit-name" value={fields.name} onChange={set('name')} required maxLength={255} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="edit-category">Category</Label>
        <Input id="edit-category" value={fields.category} onChange={set('category')} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="edit-description">Description</Label>
        <Textarea
          id="edit-description"
          value={fields.description}
          onChange={set('description')}
          rows={3}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="edit-value">Value</Label>
        <Input
          id="edit-value"
          inputMode="decimal"
          value={fields.value}
          onChange={set('value')}
          aria-describedby="edit-value-hint"
        />
        <p id="edit-value-hint" className="text-xs text-muted-foreground">
          Leave empty for no value.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="h-11" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() => {
            setFields(initial);
            setError(null);
            setOpen(false);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
