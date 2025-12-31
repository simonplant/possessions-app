import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { homes } from '@/db/schema';
import { eq } from 'drizzle-orm';
import Link from 'next/link';

export default async function HomesPage() {
  const session = await auth();
  const userId = session!.user!.id;

  const userHomes = await db.query.homes.findMany({
    where: eq(homes.userId, userId),
    orderBy: (homes, { desc }) => [desc(homes.createdAt)],
    with: {
      rooms: true,
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Homes</h1>
          <p className="mt-2 text-gray-600">{userHomes.length} home(s)</p>
        </div>
        <Link
          href="/homes/new"
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
        >
          + Add Home
        </Link>
      </div>

      {userHomes.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {userHomes.map((home) => (
            <Link
              key={home.id}
              href={`/homes/${home.id}`}
              className="block bg-white shadow rounded-lg hover:shadow-md transition-shadow"
            >
              <div className="p-6">
                <div className="flex items-center space-x-3 mb-4">
                  <span className="text-3xl">🏠</span>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-semibold text-gray-900 truncate">
                      {home.name}
                    </h2>
                    <p className="text-sm text-gray-500 capitalize">
                      {home.type}
                    </p>
                  </div>
                </div>

                {home.address && (
                  <p className="text-sm text-gray-600 mb-3 truncate">
                    📍 {home.address}
                  </p>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                  <span className="text-sm text-gray-500">
                    {home.rooms.length} room{home.rooms.length !== 1 ? 's' : ''}
                  </span>
                  <svg
                    className="h-5 w-5 text-gray-400"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">🏠</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No homes yet</h3>
          <p className="text-gray-500 mb-6">
            Get started by adding your first home
          </p>
          <Link
            href="/homes/new"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            + Add Home
          </Link>
        </div>
      )}
    </div>
  );
}
