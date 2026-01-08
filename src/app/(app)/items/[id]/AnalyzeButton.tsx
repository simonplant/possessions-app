'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function AnalyzeButton({ itemId, hasImages }: { itemId: string; hasImages: boolean }) {
  const router = useRouter();
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(`/api/items/${itemId}/analyze`, {
        method: 'POST',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to analyze images');
      }

      const data = await response.json();
      setSuccess(data.message);

      // Refresh the page after a delay to show updated AI data
      setTimeout(() => {
        router.refresh();
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setAnalyzing(false);
    }
  };

  if (!hasImages) {
    return null;
  }

  return (
    <div className="space-y-2">
      <button
        onClick={handleAnalyze}
        disabled={analyzing}
        className="px-4 py-2 border border-transparent rounded-md text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50"
      >
        {analyzing ? '🤖 Analyzing...' : '🤖 Analyze with AI'}
      </button>

      {success && (
        <p className="text-sm text-green-600">
          ✓ {success}. Refreshing in 3 seconds...
        </p>
      )}

      {error && (
        <p className="text-sm text-red-600">
          ✗ {error}
        </p>
      )}
    </div>
  );
}
