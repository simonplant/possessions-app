import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { homes, items } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { DeleteHomeButton } from './DeleteHomeButton';
import { RoomsList } from './RoomsList';

export default async function HomeDetailPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const session = await auth();
  const userId = session!.user!.id;

  const { id } = await params;

  const home = await db.query.homes.findFirst({
    where: and(eq(homes.id, id), eq(homes.userId, userId)),
    with: {
      rooms: {
        orderBy: (rooms, { asc }) => [asc(rooms.name)],
      },
    },
  });

  if (!home) {
    notFound();
  }

  // Count items in this home (across all rooms)
  const homeItems = await db.query.items.findMany({
    where: and(
      eq(items.userId, userId),
      eq(items.roomId, home.rooms[0]?.id || '')
    ),
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <Link
          href="/homes"
          className="text-sm text-blue-600 hover:text-blue-500 flex items-center"
        >
          ← Back to homes
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{home.name}</h1>
            <p className="mt-1 text-sm text-gray-500 capitalize">
              {home.type}
              {home.address && ` • ${home.address}`}
            </p>
          </div>
          <div className="flex space-x-3">
            <Link
              href={`/homes/${home.id}/edit`}
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Edit
            </Link>
            <DeleteHomeButton homeId={home.id} homeName={home.name} />
          </div>
        </div>

        {/* Details */}
        <div className="px-6 py-4">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            {home.address && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Address</dt>
                <dd className="mt-1 text-sm text-gray-900">{home.address}</dd>
              </div>
            )}

            {home.notes && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Notes</dt>
                <dd className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">
                  {home.notes}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Rooms Section */}
        <div className="px-6 py-4 border-t border-gray-200">
          <RoomsList homeId={home.id} initialRooms={home.rooms} />
        </div>

        {/* Metadata */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 text-xs text-gray-500">
            <div>
              <dt className="inline">Created: </dt>
              <dd className="inline">{new Date(home.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="inline">Updated: </dt>
              <dd className="inline">{new Date(home.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
