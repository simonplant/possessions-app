import type { Change } from '@/domain/types';
import { presentChange } from '@/mcp/present';
import { formatDateTime } from '@/lib/screen';
import { Badge } from '@/components/ui/badge';
import { UndoButton } from '@/components/UndoButton';

/**
 * Changes newest first: summary, time, actor ("You" for the web app, else the client), undone state,
 * and undo unless `readOnly` (a view link).
 */
export function History({ changes, readOnly = false }: { changes: Change[]; readOnly?: boolean }) {
  return (
    <ol className="divide-y rounded-lg border">
      {changes.map((raw) => {
        const c = presentChange(raw);
        return (
          <li key={c.changeId} className="flex items-start gap-3 p-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm break-words">{c.summary}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <time dateTime={c.createdAt}>{formatDateTime(c.createdAt)}</time>
                <span aria-hidden="true">·</span>
                <span>{c.principalId === 'web' ? (readOnly ? 'Owner' : 'You') : c.clientName}</span>
                {c.undoneBy && <Badge variant="secondary">Undone</Badge>}
              </p>
            </div>
            {!readOnly && !c.undoneBy && <UndoButton changeId={c.changeId} label={c.summary} />}
          </li>
        );
      })}
    </ol>
  );
}
