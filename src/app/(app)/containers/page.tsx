import Link from 'next/link';
import { Package, Plus, MapPin } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { listPlaces } from '@/domain';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { QRScanButton } from '@/components/QRScanButton';
import { EmptyState } from '@/components/EmptyState';
import { PATH_SEPARATOR } from '@/domain/model';

export default async function ContainersPage() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const tree = await listPlaces(session.user.id);
  const containers = tree.flatMap((l) => l.children.flatMap((a) => a.children));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Containers</h1>
          <p className="text-muted-foreground mt-1">
            {containers.length} container{containers.length !== 1 ? 's' : ''} tracked
          </p>
        </div>
        <div className="flex gap-2">
          <QRScanButton />
          <Button asChild>
            <Link href="/containers/new">
              <Plus className="h-4 w-4 mr-2" />
              New Container
            </Link>
          </Button>
        </div>
      </div>

      {containers.length === 0 ? (
        <Card className="animate-fade-slide-up">
          <EmptyState
            icon="package"
            title="No containers yet"
            description="Create containers to organize items in boxes, bins, or storage units."
            action={{ label: 'New Container', href: '/containers/new', icon: 'plus' }}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {containers.map((container) => (
            <Link key={container.id} href={`/containers/${container.id}`}>
              <Card className="h-full hover:bg-accent/50 transition-colors cursor-pointer">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <Package className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold">{container.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {container.label ? `${container.label} · ` : ''}
                        {container.itemCount} item{container.itemCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {container.description && (
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {container.description}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>
                      {container.path.split(PATH_SEPARATOR).slice(0, -1).join(PATH_SEPARATOR)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
