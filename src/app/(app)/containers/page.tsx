import Link from 'next/link';
import { Package, Plus, Camera, MapPin } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { QRScanButton } from '@/components/QRScanButton';
import { NfcScanButton } from '@/components/NfcScanButton';

export default async function ContainersPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const containers = await inventoryService.getUserContainers(userId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Containers</h1>
          <p className="text-muted-foreground mt-1">
            {containers.length} container{containers.length !== 1 ? 's' : ''} tracked
          </p>
        </div>
        <div className="flex gap-2">
          <NfcScanButton />
          <QRScanButton />
          <Button asChild>
            <Link href="/containers/quick-create">
              <Camera className="h-4 w-4 mr-2" />
              Quick Create
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/containers/new">
              <Plus className="h-4 w-4 mr-2" />
              New Container
            </Link>
          </Button>
        </div>
      </div>

      {/* Containers Grid */}
      {containers.length === 0 ? (
        <Card className="p-12">
          <div className="text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No containers yet</h3>
            <p className="text-muted-foreground mb-6">
              Start by creating a container with quick photo capture
            </p>
            <Button asChild>
              <Link href="/containers/quick-create">
                <Camera className="h-4 w-4 mr-2" />
                Quick Create Container
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {containers.map((container) => (
            <Link key={container.id} href={`/containers/${container.id}`}>
              <Card className="h-full hover:bg-accent/50 transition-colors cursor-pointer">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg">
                        <Package className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <h3 className="font-semibold">{container.name}</h3>
                        <p className="text-sm text-muted-foreground capitalize">
                          {container.type || 'Container'}
                        </p>
                      </div>
                    </div>
                    {container.isSealed && (
                      <Badge
                        variant="outline"
                        className="bg-yellow-50 text-yellow-700 border-yellow-200"
                      >
                        Sealed
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {container.description && (
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {container.description}
                    </p>
                  )}

                  {container.currentBuilding?.name && (
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>
                        {container.currentBuilding.name}
                        {container.currentLocation && ` → ${container.currentLocation.name}`}
                      </span>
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
