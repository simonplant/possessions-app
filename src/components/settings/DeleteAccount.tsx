'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Deletes the account and all its data: typed DELETE, plus the password unless OAuth-only. */
export function DeleteAccount({ needsPassword }: { needsPassword: boolean }) {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = confirmation === 'DELETE' && (!needsPassword || password.length > 0);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/delete-account', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmation, ...(needsPassword && { password }) }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? 'Could not delete the account');
        return;
      }
      router.replace('/auth/signin');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={remove} className="space-y-3" aria-describedby="delete-warning">
      <p id="delete-warning" className="text-sm text-muted-foreground">
        Deletes your account, every item, photo and document, your API keys and connected
        assistants. This cannot be undone; download an export first.
      </p>
      {needsPassword && (
        <div className="space-y-1.5">
          <Label htmlFor="delete-password">Password</Label>
          <Input
            id="delete-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
        <Input
          id="delete-confirm"
          autoComplete="off"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="destructive" className="h-11" disabled={!ready || busy}>
        <Trash2 aria-hidden="true" />
        {busy ? 'Deleting…' : 'Delete account'}
      </Button>
    </form>
  );
}
