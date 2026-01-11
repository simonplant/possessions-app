import Link from 'next/link';
import { Warehouse, Plus, MapPin } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default async function StorageUnitsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const storageUnitService = factory.getStorageUnitService();

  const storageUnits = await storageUnitService.getUserStorageUnits(userId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Storage Units</h1>
          <p className="text-muted-foreground mt-1">
            {storageUnits.length} storage unit{storageUnits.length !== 1 ? 's' : ''} managed
          </p>
        </div>
        <Button asChild>
          <Link href="/buildings/new">
            <Plus className="h-4 w-4 mr-2" />
            New Storage Unit
          </Link>
        </Button>
      </div>

      {/* Storage Units Grid */}
      {storageUnits.length === 0 ? (
        <Card className="p-12">
          <div className="text-center">
            <Warehouse className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No storage units yet</h3>
            <p className="text-muted-foreground mb-6">
              Add your first storage unit to track items in external storage
            </p>
            <Button asChild>
              <Link href="/buildings/new">
                <Plus className="h-4 w-4 mr-2" />
                Add Storage Unit
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {storageUnits.map((unit) => (
            <Link key={unit.id} href={`/storage-units/${unit.id}`}>
              <Card className="h-full hover:bg-accent/50 transition-colors cursor-pointer">
                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <Warehouse className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold truncate">{unit.name}</h3>
                      {unit.facilityName && (
                        <p className="text-sm text-muted-foreground">{unit.facilityName}</p>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {unit.address && (
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{unit.address}</p>
                  )}

                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {unit.locations?.length || 0} zone{unit.locations?.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    {unit.monthlyCost && (
                      <span className="font-medium">${unit.monthlyCost}/mo</span>
                    )}
                  </div>

                  {unit.locations && unit.locations.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {unit.locations.slice(0, 3).map((loc) => (
                        <Badge key={loc.id} variant="secondary" className="text-xs">
                          {loc.name}
                        </Badge>
                      ))}
                      {unit.locations.length > 3 && (
                        <Badge variant="outline" className="text-xs">
                          +{unit.locations.length - 3}
                        </Badge>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
