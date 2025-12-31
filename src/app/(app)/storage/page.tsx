import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { storageUnits } from '@/db/schema';
import { eq } from 'drizzle-orm';
import Link from 'next/link';

export default async function StoragePage() {
  const session = await auth();
  const userId = session!.user!.id;

  const units = await db.query.storageUnits.findMany({
    where: eq(storageUnits.userId, userId),
    orderBy: (storageUnits, { desc }) => [desc(storageUnits.createdAt)],
    with: {
      boxes: true,
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Storage Units</h1>
          <p className="mt-2 text-gray-600">{units.length} storage unit(s)</p>
        </div>
        <Link
          href="/storage/new"
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
        >
          + Add Storage Unit
        </Link>
      </div>

      {units.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {units.map((unit) => (
            <Link
              key={unit.id}
              href={`/storage/${unit.id}`}
              className="block bg-white shadow rounded-lg hover:shadow-md transition-shadow"
            >
              <div className="p-6">
                <div className="flex items-center space-x-3 mb-4">
                  <span className="text-3xl">🗄️</span>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-semibold text-gray-900 truncate">
                      {unit.name}
                    </h2>
                    {unit.facility && (
                      <p className="text-sm text-gray-500 truncate">
                        {unit.facility}
                      </p>
                    )}
                  </div>
                </div>

                {unit.unitNumber && (
                  <p className="text-sm text-gray-600 mb-2">
                    Unit #{unit.unitNumber}
                  </p>
                )}

                {unit.address && (
                  <p className="text-sm text-gray-600 mb-3 truncate">
                    📍 {unit.address}
                  </p>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                  <span className="text-sm text-gray-500">
                    {unit.boxes.length} box{unit.boxes.length !== 1 ? 'es' : ''}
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
          <span className="text-6xl mb-4 block">🗄️</span>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No storage units yet</h3>
          <p className="text-gray-500 mb-6">
            Get started by adding your first storage unit
          </p>
          <Link
            href="/storage/new"
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            + Add Storage Unit
          </Link>
        </div>
      )}
    </div>
  );
}
