'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, Loader2, XCircle } from 'lucide-react';

type Status = 'waiting' | 'uploading' | 'done' | 'failed';
type Upload = {
  key: string;
  name: string;
  preview: string;
  status: Status;
  progress: number;
  error?: string;
};

const EXPIRED = 'This link has expired or was replaced. Ask your assistant for a new one.';

/** POSTs one photo with upload progress; resolves to an error message, or null on success. */
function send(
  token: string,
  file: File,
  onProgress: (fraction: number) => void
): Promise<string | null> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/capture/${encodeURIComponent(token)}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status === 200 || xhr.status === 201) return resolve(null);
      if (xhr.status === 404) return resolve(EXPIRED);
      if (xhr.status === 413) return resolve('This photo is larger than 10 MB.');
      if (xhr.status === 429)
        return resolve('Too many uploads at once. Wait a minute and try again.');
      try {
        const body = JSON.parse(xhr.responseText) as { error?: string };
        resolve(body.error ?? 'The upload failed. Try again.');
      } catch {
        resolve('The upload failed. Try again.');
      }
    };
    xhr.onerror = () => resolve('No connection. Check your signal and try again.');
    const form = new FormData();
    form.append('photo', file, file.name);
    xhr.send(form);
  });
}

/**
 * R17 Capture screen controls, mobile first: a large camera button and a library button, then each
 * photo's progress and outcome. Photos upload one per request, so each stays under the body limit.
 */
export function CaptureForm({ token, kind }: { token: string; kind: 'item' | 'place' }) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const previews = useRef<string[]>([]);

  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const patch = (key: string, p: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...p } : u)));

  async function upload(files: File[]) {
    if (!files.length) return;
    const batch = files.map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      return { file, key: crypto.randomUUID(), name: file.name || 'Photo', preview };
    });
    setUploads((all) => [
      ...batch.map((b) => ({
        key: b.key,
        name: b.name,
        preview: b.preview,
        status: 'waiting' as Status,
        progress: 0,
      })),
      ...all,
    ]);
    setBusy(true);
    for (const b of batch) {
      patch(b.key, { status: 'uploading' });
      const error = await send(token, b.file, (progress) => patch(b.key, { progress }));
      patch(b.key, error ? { status: 'failed', error } : { status: 'done', progress: 1 });
    }
    setBusy(false);
  }

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    void upload(files);
  };

  const done = uploads.filter((u) => u.status === 'done').length;
  const failed = uploads.filter((u) => u.status === 'failed').length;
  const button =
    'flex min-h-16 w-full cursor-pointer items-center justify-center gap-3 rounded-xl px-6 text-lg font-medium outline-none transition-colors focus-within:ring-[3px] focus-within:ring-ring/50 has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50';

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <label className={`${button} bg-primary text-primary-foreground active:bg-primary/90`}>
          <Camera className="size-6" aria-hidden="true" />
          Take photos
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            multiple
            className="sr-only"
            onChange={pick}
            disabled={busy}
          />
        </label>
        <label className={`${button} border bg-background active:bg-accent`}>
          <ImagePlus className="size-6" aria-hidden="true" />
          Choose from library
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={pick}
            disabled={busy}
          />
        </label>
      </div>

      <p role="status" aria-live="polite" className="min-h-6 text-center text-base">
        {busy
          ? `Uploading… ${done} of ${uploads.length} sent`
          : done
            ? `${done} photo${done === 1 ? '' : 's'} added${kind === 'place' ? '; your assistant can now sort them into items' : ''}.`
            : ''}
        {!busy && failed > 0 && ` ${failed} failed.`}
      </p>

      {uploads.length > 0 && (
        <ul className="space-y-2" aria-label="Photos">
          {uploads.map((u) => (
            <li key={u.key} className="flex items-center gap-3 rounded-lg border p-2">
              <img
                src={u.preview}
                alt=""
                className="size-14 shrink-0 rounded-md bg-muted object-cover"
                onError={(e) => {
                  e.currentTarget.style.visibility = 'hidden';
                }}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm">{u.name}</p>
                {u.status === 'failed' ? (
                  <p className="text-sm text-destructive">{u.error}</p>
                ) : (
                  <div
                    className="h-2 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label={`${u.name} upload`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(u.progress * 100)}
                  >
                    <div
                      className="h-full bg-primary transition-[width]"
                      style={{ width: `${Math.round(u.progress * 100)}%` }}
                    />
                  </div>
                )}
              </div>
              {u.status === 'uploading' && (
                <Loader2
                  className="size-6 animate-spin text-muted-foreground"
                  aria-label="Uploading"
                />
              )}
              {u.status === 'done' && (
                <CheckCircle2 className="size-6 text-green-600" aria-label="Added" />
              )}
              {u.status === 'failed' && (
                <XCircle className="size-6 text-destructive" aria-label="Failed" />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
