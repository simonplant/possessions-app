'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function DeleteHomeButton({ homeId, homeName }: { homeId: string; homeName: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);

    try {
      const response = await fetch(`/api/homes/${homeId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete home');
      }

      router.push('/homes');
      router.refresh();
    } catch (error) {
      console.error('Delete error:', error);
      setDeleting(false);
      setShowConfirm(false);
      alert('Failed to delete home');
    }
  };

  if (showConfirm) {
    return (
      <div className="flex items-center space-x-2">
        <span className="text-sm text-gray-700">Delete "{homeName}"?</span>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="px-3 py-1 border border-transparent rounded text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
        >
          {deleting ? 'Deleting...' : 'Confirm'}
        </button>
        <button
          onClick={() => setShowConfirm(false)}
          disabled={deleting}
          className="px-3 py-1 border border-gray-300 rounded text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setShowConfirm(true)}
      className="px-4 py-2 border border-red-300 rounded-md text-sm font-medium text-red-700 hover:bg-red-50"
    >
      Delete
    </button>
  );
}
