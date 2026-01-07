import Link from 'next/link';
import { Package, Plus, Camera } from 'lucide-react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * Containers List Page
 * PHASE 1: View all containers with quick-create access
 */
export default async function ContainersPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect('/auth/signin');
  }

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const containers = await inventoryService.getUserContainers(session.user.id);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Containers</h1>
              <p className="mt-1 text-gray-600">
                {containers.length} container{containers.length !== 1 ? 's' : ''}
              </p>
            </div>

            <div className="flex gap-3">
              <Link
                href="/containers/quick-create"
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium shadow"
              >
                <Camera className="w-5 h-5" />
                Quick Create
              </Link>

              <Link
                href="/containers/new"
                className="flex items-center gap-2 px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
              >
                <Plus className="w-5 h-5" />
                New Container
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Containers Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {containers.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-lg border-2 border-dashed border-gray-300">
            <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              No containers yet
            </h2>
            <p className="text-gray-600 mb-6">
              Start by creating a container with quick photo capture
            </p>
            <Link
              href="/containers/quick-create"
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              <Camera className="w-5 h-5" />
              Quick Create Container
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {containers.map((container) => (
              <Link
                key={container.id}
                href={`/containers/${container.id}`}
                className="block bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-md transition-all p-6"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <Package className="w-6 h-6 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        {container.name}
                      </h3>
                      <p className="text-sm text-gray-600 capitalize">
                        {container.type || 'Container'}
                      </p>
                    </div>
                  </div>

                  {container.isSealed && (
                    <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded font-medium">
                      Sealed
                    </span>
                  )}
                </div>

                {container.description && (
                  <p className="text-sm text-gray-600 mb-4 line-clamp-2">
                    {container.description}
                  </p>
                )}

                <div className="flex items-center gap-4 text-sm text-gray-600">
                  {container.currentProperty?.name && (
                    <span className="flex items-center gap-1">
                      <span className="font-medium">Location:</span>
                      {container.currentProperty.name}
                      {container.currentLocation && ` → ${container.currentLocation.name}`}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
