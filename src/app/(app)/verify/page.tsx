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
          <h1 className="text-3xl font-bold text-gray-900">Verification Queue</h1>
          <p className="mt-2 text-gray-600">Verify your items are still where you think they are</p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-blue-600">{qualityScore.score}</div>
          <div className="text-sm text-gray-500">Data Quality Score</div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-gray-900">{qualityScore.totalItems}</div>
          <div className="text-sm text-gray-500">Total Items</div>
        </div>
        <div className="bg-white shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">{qualityScore.verifiedRecently}</div>
          <div className="text-sm text-gray-500">Verified Recently</div>
        </div>
        <div className="bg-white shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-yellow-600">{qualityScore.staleItems}</div>
          <div className="text-sm text-gray-500">Need Verification</div>
        </div>
        <div className="bg-white shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-red-600">{qualityScore.unknownItems}</div>
          <div className="text-sm text-gray-500">Unknown Location</div>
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
