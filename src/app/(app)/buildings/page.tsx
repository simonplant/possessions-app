import Link from 'next/link';
import { Home, Building2, Plus, MapPin, Warehouse } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default async function BuildingsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const buildings = await inventoryService.getUserBuildings(userId);

  const buildingTypeIcons = {
    home: Home,
    storage_unit: Warehouse,
    office: Building2,
    other: MapPin,
  };

  const buildingTypeLabels = {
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
          <h1 className="text-3xl font-bold tracking-tight">Buildings</h1>
          <p className="text-muted-foreground mt-1">
            {buildings.length} building{buildings.length !== 1 ? 's' : ''} managed
          </p>
        </div>
        <Button asChild>
          <Link href="/buildings/new">
            <Plus className="h-4 w-4 mr-2" />
            New Building
          </Link>
        </Button>
      </div>

      {/* Buildings Grid */}
      {buildings.length === 0 ? (
        <Card className="p-12">
          <div className="text-center">
            <Home className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No buildings yet</h3>
            <p className="text-muted-foreground mb-6">
              Add your first building to start organizing your possessions
            </p>
            <Button asChild>
              <Link href="/buildings/new">
                <Plus className="h-4 w-4 mr-2" />
                Add Building
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {buildings.map((building) => {
            const Icon =
              buildingTypeIcons[building.type as keyof typeof buildingTypeIcons] || MapPin;
            const typeLabel =
              buildingTypeLabels[building.type as keyof typeof buildingTypeLabels] || building.type;

            return (
              <Link key={building.id} href={`/buildings/${building.id}`}>
                <Card className="h-full hover:bg-accent/50 transition-colors cursor-pointer">
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <Icon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">{building.name}</h3>
                        <p className="text-sm text-muted-foreground">{typeLabel}</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {building.address && (
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {building.address}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {building.locations?.length || 0} location
                          {building.locations?.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      {building.monthlyCost && (
                        <span className="font-medium">${building.monthlyCost}/mo</span>
                      )}
                    </div>

                    {building.locations && building.locations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {building.locations.slice(0, 3).map((loc) => (
                          <Badge key={loc.id} variant="secondary" className="text-xs">
                            {loc.name}
                          </Badge>
                        ))}
                        {building.locations.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{building.locations.length - 3}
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
