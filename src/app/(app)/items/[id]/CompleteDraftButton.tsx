'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { CheckCircle, Loader2 } from 'lucide-react';
import { logError } from '@/lib/error-logger';

interface CompleteDraftButtonProps {
  itemId: string;
  itemName: string;
}

export function CompleteDraftButton({ itemId, itemName }: CompleteDraftButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isUnlabeled = !itemName || itemName === 'Unlabeled item';

  const handleComplete = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/items/${itemId}/complete-draft`, {
        method: 'POST',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to complete draft');
      }

      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to complete draft';
      setError(message);
      logError(err, { componentName: 'CompleteDraftButton', userAction: 'completeDraft' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        onClick={handleComplete}
        disabled={loading || isUnlabeled}
        className="bg-green-600 hover:bg-green-700"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <CheckCircle className="h-4 w-4 mr-2" />
        )}
        Complete Draft
      </Button>
      {isUnlabeled && (
        <p className="text-xs text-amber-600">
          Add a name to this item before completing the draft
        </p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
