import Link from 'next/link';
import { Home, Building2, Plus, MapPin } from 'lucide-react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * Properties List Page
 * Phase 0: New unified Property schema (replaces homes + storage)
 *
 * Shows all properties (homes, storage units, offices) with their locations
 */
export default async function PropertiesPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect('/auth/signin');
  }

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const properties = await inventoryService.getUserProperties(session.user.id);

  const propertyTypeIcons = {
    home: Home,
    storage_unit: Building2,
    office: Building2,
    other: MapPin,
  };

  const propertyTypeLabels = {
    home: 'Home',
    storage_unit: 'Storage Unit',
    office: 'Office',
    other: 'Other',
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Properties</h1>
              <p className="mt-1 text-gray-600">
                Manage your homes, storage units, and locations
              </p>
              <p className="text-sm text-gray-500 mt-1">
                {properties.length} propert{properties.length !== 1 ? 'ies' : 'y'}
              </p>
            </div>

            <Link
              href="/properties/new"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium shadow"
            >
              <Plus className="w-5 h-5" />
              New Property
            </Link>
          </div>
        </div>
      </div>

      {/* Properties Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {properties.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-lg border-2 border-dashed border-gray-300">
            <Home className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              No properties yet
            </h2>
            <p className="text-gray-600 mb-6">
              Add your first property to start organizing your possessions
            </p>
            <Link
              href="/properties/new"
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              <Plus className="w-5 h-5" />
              Add Property
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {properties.map((property) => {
              const Icon = propertyTypeIcons[property.type as keyof typeof propertyTypeIcons] || MapPin;
              const typeLabel = propertyTypeLabels[property.type as keyof typeof propertyTypeLabels] || property.type;

              return (
                <Link
                  key={property.id}
                  href={`/properties/${property.id}`}
                  className="block bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-md transition-all"
                >
                  {/* Card Header */}
                  <div className="p-6 border-b border-gray-100">
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-blue-100 rounded-lg">
                        <Icon className="w-6 h-6 text-blue-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-gray-900 text-lg truncate">
                          {property.name}
                        </h3>
                        <p className="text-sm text-gray-600 mt-1">
                          {typeLabel}
                        </p>
                      </div>
                    </div>

                    {property.address && (
                      <p className="text-sm text-gray-600 mt-3 line-clamp-2">
                        {property.address}
                      </p>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-6">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 text-gray-600">
                        <MapPin className="w-4 h-4" />
                        <span>
                          {property.locations?.length || 0} location{property.locations?.length !== 1 ? 's' : ''}
                        </span>
                      </div>

                      {property.monthlyCost && (
                        <div className="text-gray-900 font-medium">
                          ${property.monthlyCost}/mo
                        </div>
                      )}
                    </div>

                    {property.locations && property.locations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {property.locations.slice(0, 3).map((loc) => (
                          <span
                            key={loc.id}
                            className="inline-block px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded"
                          >
                            {loc.name}
                          </span>
                        ))}
                        {property.locations.length > 3 && (
                          <span className="inline-block px-2 py-1 bg-gray-100 text-gray-500 text-xs rounded">
                            +{property.locations.length - 3} more
                          </span>
                        )}
                      </div>
                    )}

                    {property.notes && (
                      <p className="mt-3 text-sm text-gray-600 line-clamp-2">
                        {property.notes}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
