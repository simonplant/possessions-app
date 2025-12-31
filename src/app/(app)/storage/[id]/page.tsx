import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { storageUnits } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { DeleteStorageButton } from './DeleteStorageButton';
import { BoxesList } from './BoxesList';

export default async function StorageUnitDetailPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const session = await auth();
  const userId = session!.user!.id;

  const { id } = await params;

  const unit = await db.query.storageUnits.findFirst({
    where: and(eq(storageUnits.id, id), eq(storageUnits.userId, userId)),
    with: {
      boxes: {
        orderBy: (boxes, { asc }) => [asc(boxes.label)],
      },
    },
  });

  if (!unit) {
    notFound();
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <Link
          href="/storage"
          className="text-sm text-blue-600 hover:text-blue-500 flex items-center"
        >
          ← Back to storage units
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{unit.name}</h1>
            <p className="mt-1 text-sm text-gray-500">
              {unit.facility && `${unit.facility}`}
              {unit.unitNumber && ` • Unit #${unit.unitNumber}`}
            </p>
          </div>
          <div className="flex space-x-3">
            <Link
              href={`/storage/${unit.id}/edit`}
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Edit
            </Link>
            <DeleteStorageButton unitId={unit.id} unitName={unit.name} />
          </div>
        </div>

        {/* Details */}
        <div className="px-6 py-4">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            {unit.address && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Address</dt>
                <dd className="mt-1 text-sm text-gray-900">{unit.address}</dd>
              </div>
            )}

            {unit.notes && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Notes</dt>
                <dd className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">
                  {unit.notes}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Boxes Section */}
        <div className="px-6 py-4 border-t border-gray-200">
          <BoxesList unitId={unit.id} initialBoxes={unit.boxes} />
        </div>

        {/* Metadata */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 text-xs text-gray-500">
            <div>
              <dt className="inline">Created: </dt>
              <dd className="inline">{new Date(unit.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="inline">Updated: </dt>
              <dd className="inline">{new Date(unit.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
