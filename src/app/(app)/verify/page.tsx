import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { CheckCircle } from 'lucide-react';
import { DataCurrencyService } from '@/services/data-currency';
import { VerificationQueue } from './VerificationQueue';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/EmptyState';

export default async function VerifyPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const dataCurrencyService = new DataCurrencyService(db);

  const itemsToVerify = await dataCurrencyService.getItemsNeedingVerification(session.user.id, {
    limit: 50,
    minStaleness: 20,
  });

  const qualityScore = await dataCurrencyService.getDataQualityScore(session.user.id);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Verification Queue</h1>
          <p className="mt-2 text-muted-foreground">Verify your items are still where you think they are</p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-primary">{qualityScore.score}</div>
          <div className="text-sm text-muted-foreground">Data Quality Score</div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold">{qualityScore.totalItems}</div>
          <div className="text-sm text-muted-foreground">Total Items</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">{qualityScore.verifiedRecently}</div>
          <div className="text-sm text-muted-foreground">Verified Recently</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold text-yellow-600">{qualityScore.staleItems}</div>
          <div className="text-sm text-muted-foreground">Need Verification</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold text-destructive">{qualityScore.unknownItems}</div>
          <div className="text-sm text-muted-foreground">Unknown Location</div>
        </div>
      </div>

      {/* Verification Queue */}
      {itemsToVerify.length > 0 ? (
        <VerificationQueue items={itemsToVerify} />
      ) : (
        <Card className="animate-fade-slide-up">
          <EmptyState
            icon={CheckCircle}
            title="All caught up!"
            description="No items need verification right now. Great job keeping your inventory current!"
            variant="success"
          />
        </Card>
      )}
    </div>
  );
}
