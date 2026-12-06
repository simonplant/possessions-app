'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Creates an API key; its secret is shown here once and never again. */
export function CreateApiKey() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [scope, setScope] = useState('read');
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/api-keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, scope }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        data?: { key: string };
        error?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.error ?? 'Could not create the key');
        return;
      }
      setSecret(body.data.key);
      setName('');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!secret) return;
    await navigator.clipboard.writeText(secret);
    toast.success('Key copied');
  }

  return (
    <div className="space-y-3">
      {secret && (
        <div
          role="status"
          className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3"
        >
          <p className="text-sm font-medium">Copy this key now. It is not shown again.</p>
          <div className="flex gap-2">
            <Input readOnly value={secret} aria-label="New API key" className="font-mono" />
            <Button type="button" variant="outline" onClick={copy} aria-label="Copy key">
              <Copy aria-hidden="true" />
            </Button>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSecret(null)}>
            Done
          </Button>
        </div>
      )}
      <form onSubmit={create} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="key-name">New key name</Label>
          <Input
            id="key-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
            placeholder="Home Assistant"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="key-scope">Access</Label>
          <select
            id="key-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <option value="read">Read</option>
            <option value="read_write">Read and write</option>
          </select>
        </div>
        <Button type="submit" disabled={busy || !name.trim()}>
          <KeyRound aria-hidden="true" />
          Create key
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
