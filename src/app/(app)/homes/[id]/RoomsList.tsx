'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Room = {
  id: string;
  name: string;
  floor: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export function RoomsList({ homeId, initialRooms }: { homeId: string; initialRooms: Room[] }) {
  const router = useRouter();
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAddRoom = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name'),
      floor: formData.get('floor'),
      notes: formData.get('notes'),
    };

    try {
      const response = await fetch(`/api/homes/${homeId}/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to add room');
      }

      setShowAddForm(false);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRoom = async (roomId: string, roomName: string) => {
    if (!confirm(`Delete room "${roomName}"?`)) return;

    try {
      const response = await fetch(`/api/rooms/${roomId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete room');
      }

      router.refresh();
    } catch (error) {
      console.error('Delete error:', error);
      alert('Failed to delete room');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">
          Rooms ({initialRooms.length})
        </h2>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="text-sm text-blue-600 hover:text-blue-500"
        >
          {showAddForm ? 'Cancel' : '+ Add Room'}
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddRoom} className="bg-gray-50 p-4 rounded-lg space-y-3">
          {error && (
            <div className="text-sm text-red-600">{error}</div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                Room Name *
              </label>
              <input
                type="text"
                name="name"
                id="name"
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g., Living Room, Bedroom 1"
              />
            </div>

            <div>
              <label htmlFor="floor" className="block text-sm font-medium text-gray-700 mb-1">
                Floor
              </label>
              <input
                type="text"
                name="floor"
                id="floor"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g., 1, 2, Basement"
              />
            </div>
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
            {loading ? 'Adding...' : 'Add Room'}
          </button>
        </form>
      )}

      {initialRooms.length > 0 ? (
        <div className="space-y-2">
          {initialRooms.map((room) => (
            <div
              key={room.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100"
            >
              <div className="flex-1">
                <div className="flex items-center space-x-2">
                  <span className="font-medium text-gray-900">{room.name}</span>
                  {room.floor && (
                    <span className="text-sm text-gray-500">Floor {room.floor}</span>
                  )}
                </div>
                {room.notes && (
                  <p className="text-sm text-gray-600 mt-1">{room.notes}</p>
                )}
              </div>
              <button
                onClick={() => handleDeleteRoom(room.id, room.name)}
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
            No rooms yet. Add your first room to organize items.
          </p>
        )
      )}
    </div>
  );
}
