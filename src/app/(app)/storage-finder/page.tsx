import { Search } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { StorageFinderClient } from './StorageFinderClient';

export default async function StorageFinderPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const factory = ServiceFactory.getInstance();
  const storageFinderService = factory.getStorageFinderService();

  // Get initial recommendation based on user's inventory
  const recommendation = await storageFinderService.getStorageSizeRecommendation(session.user.id);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Search className="h-5 w-5 text-primary" />
          </div>
          <h1 className="page-title">Find Storage</h1>
        </div>
        <p className="text-muted-foreground">
          Search and compare self-storage facilities near you based on your inventory size
        </p>
      </div>

      <StorageFinderClient initialRecommendation={recommendation} />
    </div>
  );
}
