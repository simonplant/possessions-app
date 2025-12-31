'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Box = {
  id: string;
  label: string;
  description: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export function BoxesList({ unitId, initialBoxes }: { unitId: string; initialBoxes: Box[] }) {
  const router = useRouter();
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAddBox = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      label: formData.get('label'),
      description: formData.get('description'),
      notes: formData.get('notes'),
    };

    try {
      const response = await fetch(`/api/storage/${unitId}/boxes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to add box');
      }

      setShowAddForm(false);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBox = async (boxId: string, boxLabel: string) => {
    if (!confirm(`Delete box "${boxLabel}"?`)) return;

    try {
      const response = await fetch(`/api/boxes/${boxId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete box');
      }

      router.refresh();
    } catch (error) {
      console.error('Delete error:', error);
      alert('Failed to delete box');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">
          Boxes ({initialBoxes.length})
        </h2>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="text-sm text-blue-600 hover:text-blue-500"
        >
          {showAddForm ? 'Cancel' : '+ Add Box'}
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddBox} className="bg-gray-50 p-4 rounded-lg space-y-3">
          {error && (
            <div className="text-sm text-red-600">{error}</div>
          )}

          <div>
            <label htmlFor="label" className="block text-sm font-medium text-gray-700 mb-1">
              Label *
            </label>
            <input
              type="text"
              name="label"
              id="label"
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="e.g., Box #1, Kitchen Items, Winter Clothes"
            />
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <input
              type="text"
              name="description"
              id="description"
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Brief description of contents"
            />
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <textarea
              name="notes"
              id="notes"
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Additional notes..."
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full px-4 py-2 border border-transparent rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Adding...' : 'Add Box'}
          </button>
        </form>
      )}

      {initialBoxes.length > 0 ? (
        <div className="space-y-2">
          {initialBoxes.map((box) => (
            <div
              key={box.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100"
            >
              <div className="flex-1">
                <div className="flex items-center space-x-2">
                  <span className="text-lg">📦</span>
                  <div>
                    <span className="font-medium text-gray-900">{box.label}</span>
                    {box.description && (
                      <p className="text-sm text-gray-600">{box.description}</p>
                    )}
                  </div>
                </div>
                {box.notes && (
                  <p className="text-sm text-gray-600 mt-1 ml-7">{box.notes}</p>
                )}
              </div>
              <button
                onClick={() => handleDeleteBox(box.id, box.label)}
                className="ml-3 text-sm text-red-600 hover:text-red-500"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      ) : (
        !showAddForm && (
          <p className="text-sm text-gray-500 text-center py-4">
            No boxes yet. Add your first box to organize items.
          </p>
        )
      )}
    </div>
  );
}
