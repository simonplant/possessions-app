import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { ReconciliationService } from '@/services/reconciliation';
import { ReconciliationQueue } from './ReconciliationQueue';

export default async function ReconcilePage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const reconciliationService = new ReconciliationService(db);

  const [itemsToReconcile, totalCount] = await Promise.all([
    reconciliationService.getItemsWithUnknownLocation(session.user.id, { limit: 50 }),
    reconciliationService.getUnknownLocationCount(session.user.id),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Unknown Locations</h1>
          <p className="mt-2 text-muted-foreground">
            Help us find where these items belong
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-orange-600">{totalCount}</div>
          <div className="text-sm text-muted-foreground">Items to reconcile</div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold">{totalCount}</div>
          <div className="text-sm text-muted-foreground">Need Location</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">0</div>
          <div className="text-sm text-muted-foreground">Reconciled This Session</div>
        </div>
      </div>

      {/* Reconciliation Queue */}
      {itemsToReconcile.length > 0 ? (
        <ReconciliationQueue items={itemsToReconcile} totalCount={totalCount} />
      ) : (
        <div className="bg-card border rounded-lg p-12 text-center">
          <span className="text-6xl mb-4 block">✅</span>
          <h3 className="text-lg font-medium mb-2">All items have locations!</h3>
          <p className="text-muted-foreground">
            No items need reconciliation right now. Great job keeping your inventory organized!
          </p>
        </div>
      )}
    </div>
  );
}
