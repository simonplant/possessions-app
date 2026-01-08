import Link from 'next/link';
import { Home, Building2, Plus, MapPin } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default async function PropertiesPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const properties = await inventoryService.getUserProperties(userId);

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Properties</h1>
          <p className="text-muted-foreground mt-1">
            {properties.length} propert{properties.length !== 1 ? 'ies' : 'y'} managed
          </p>
        </div>
        <Button asChild>
          <Link href="/properties/new">
            <Plus className="h-4 w-4 mr-2" />
            New Property
          </Link>
        </Button>
      </div>

      {/* Properties Grid */}
      {properties.length === 0 ? (
        <Card className="p-12">
          <div className="text-center">
            <Home className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No properties yet</h3>
            <p className="text-muted-foreground mb-6">
              Add your first property to start organizing your possessions
            </p>
            <Button asChild>
              <Link href="/properties/new">
                <Plus className="h-4 w-4 mr-2" />
                Add Property
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {properties.map((property) => {
            const Icon =
              propertyTypeIcons[property.type as keyof typeof propertyTypeIcons] || MapPin;
            const typeLabel =
              propertyTypeLabels[property.type as keyof typeof propertyTypeLabels] ||
              property.type;

            return (
              <Link key={property.id} href={`/properties/${property.id}`}>
                <Card className="h-full hover:bg-accent/50 transition-colors cursor-pointer">
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <Icon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">{property.name}</h3>
                        <p className="text-sm text-muted-foreground">{typeLabel}</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {property.address && (
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {property.address}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {property.locations?.length || 0} location
                          {property.locations?.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      {property.monthlyCost && (
                        <span className="font-medium">${property.monthlyCost}/mo</span>
                      )}
                    </div>

                    {property.locations && property.locations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {property.locations.slice(0, 3).map((loc) => (
                          <Badge key={loc.id} variant="secondary" className="text-xs">
                            {loc.name}
                          </Badge>
                        ))}
                        {property.locations.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{property.locations.length - 3}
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
