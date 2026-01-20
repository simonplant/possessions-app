import Link from 'next/link';
import { Home, Building2, Plus, MapPin, Warehouse } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/EmptyState';

export default async function LocationsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const locations = await inventoryService.getUserLocations(userId);

  const locationTypeIcons = {
    home: Home,
    storage_unit: Warehouse,
    office: Building2,
    other: MapPin,
  };

  const locationTypeLabels = {
    home: 'Home',
    storage_unit: 'Storage Unit',
    office: 'Office',
    other: 'Other',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Locations</h1>
          <p className="text-muted-foreground mt-1">
            {locations.length} location{locations.length !== 1 ? 's' : ''} managed
          </p>
        </div>
        <Button asChild>
          <Link href="/locations/new">
            <Plus className="h-4 w-4 mr-2" />
            New Location
          </Link>
        </Button>
      </div>

      {/* Locations Grid */}
      {locations.length === 0 ? (
        <Card className="animate-fade-slide-up">
          <EmptyState
            icon="home"
            title="No locations yet"
            description="Add your first location to start organizing your possessions by area."
            action={{
              label: 'Add Location',
              href: '/locations/new',
              icon: 'plus',
            }}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {locations.map((location) => {
            const Icon =
              locationTypeIcons[location.type as keyof typeof locationTypeIcons] || MapPin;
            const typeLabel =
              locationTypeLabels[location.type as keyof typeof locationTypeLabels] || location.type;

            return (
              <Link key={location.id} href={`/locations/${location.id}`}>
                <Card className="h-full hover:bg-accent/50 transition-colors cursor-pointer">
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <Icon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">{location.name}</h3>
                        <p className="text-sm text-muted-foreground">{typeLabel}</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {location.address && (
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {location.address}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {location.areas?.length || 0} area
                          {location.areas?.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      {location.monthlyCost && (
                        <span className="font-medium">${location.monthlyCost}/mo</span>
                      )}
                    </div>

                    {location.areas && location.areas.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {location.areas.slice(0, 3).map((area) => (
                          <Badge key={area.id} variant="secondary" className="text-xs">
                            {area.name}
                          </Badge>
                        ))}
                        {location.areas.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{location.areas.length - 3}
                          </Badge>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
