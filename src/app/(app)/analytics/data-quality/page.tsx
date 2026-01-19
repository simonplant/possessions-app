import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { DataCurrencyService } from '@/services/data-currency';
import { DuplicateDetectionService } from '@/services/duplicate-detection';
import Link from 'next/link';
import { DuplicatesList } from './DuplicatesList';

export default async function DataQualityPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const dataCurrencyService = new DataCurrencyService(db);
  const duplicateDetectionService = new DuplicateDetectionService(db);

  const qualityScore = await dataCurrencyService.getDataQualityScore(session.user.id);
  const duplicateResult = await duplicateDetectionService.detectDuplicates(session.user.id);
  const duplicatePairs = duplicateResult.pairs;

  // Determine score color
  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-destructive';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Needs Attention';
    return 'Poor';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Data Quality</h1>
          <p className="mt-2 text-muted-foreground">Monitor and improve the accuracy of your inventory</p>
        </div>
        <Link
          href="/verify"
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary/90"
        >
          Start Verification
        </Link>
      </div>

      {/* Overall Score Card */}
      <div className="bg-background shadow rounded-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium text-foreground">Overall Data Quality Score</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Based on verification status, completeness, and accuracy
            </p>
          </div>
          <div className="text-right">
            <div className={`text-5xl font-bold ${getScoreColor(qualityScore.score)}`}>
              {qualityScore.score}
            </div>
            <div className={`text-sm font-medium ${getScoreColor(qualityScore.score)}`}>
              {getScoreLabel(qualityScore.score)}
            </div>
          </div>
        </div>

        {/* Score Breakdown */}
        <div className="mt-6 grid grid-cols-3 gap-4">
          <div className="bg-muted rounded-lg p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Verification</span>
              <span
                className={`font-bold ${getScoreColor(qualityScore.breakdown.verificationScore)}`}
              >
                {qualityScore.breakdown.verificationScore}%
              </span>
            </div>
            <div className="mt-2 w-full bg-muted rounded-full h-2">
              <div
                className={`h-2 rounded-full ${qualityScore.breakdown.verificationScore >= 80 ? 'bg-green-600' : qualityScore.breakdown.verificationScore >= 60 ? 'bg-yellow-600' : 'bg-destructive'}`}
                style={{ width: `${qualityScore.breakdown.verificationScore}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Items verified recently</p>
          </div>

          <div className="bg-muted rounded-lg p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Completeness</span>
              <span
                className={`font-bold ${getScoreColor(qualityScore.breakdown.completenessScore)}`}
              >
                {qualityScore.breakdown.completenessScore}%
              </span>
            </div>
            <div className="mt-2 w-full bg-muted rounded-full h-2">
              <div
                className={`h-2 rounded-full ${qualityScore.breakdown.completenessScore >= 80 ? 'bg-green-600' : qualityScore.breakdown.completenessScore >= 60 ? 'bg-yellow-600' : 'bg-destructive'}`}
                style={{ width: `${qualityScore.breakdown.completenessScore}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Photos, values, categories</p>
          </div>

          <div className="bg-muted rounded-lg p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Accuracy</span>
              <span className={`font-bold ${getScoreColor(qualityScore.breakdown.accuracyScore)}`}>
                {qualityScore.breakdown.accuracyScore}%
              </span>
            </div>
            <div className="mt-2 w-full bg-muted rounded-full h-2">
              <div
                className={`h-2 rounded-full ${qualityScore.breakdown.accuracyScore >= 80 ? 'bg-green-600' : qualityScore.breakdown.accuracyScore >= 60 ? 'bg-yellow-600' : 'bg-destructive'}`}
                style={{ width: `${qualityScore.breakdown.accuracyScore}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">No unknowns or duplicates</p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-background shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-foreground">{qualityScore.totalItems}</div>
          <div className="text-sm text-muted-foreground">Total Items</div>
        </div>
        <div className="bg-background shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">{qualityScore.verifiedRecently}</div>
          <div className="text-sm text-muted-foreground">Verified (30 days)</div>
        </div>
        <div className="bg-background shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-yellow-600">{qualityScore.staleItems}</div>
          <div className="text-sm text-muted-foreground">Stale (90+ days)</div>
        </div>
        <div className="bg-background shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-destructive">{qualityScore.unknownItems}</div>
          <div className="text-sm text-muted-foreground">Unknown Location</div>
        </div>
        <div className="bg-background shadow rounded-lg p-4">
          <div className="text-2xl font-bold text-orange-600">{qualityScore.duplicateSuspects}</div>
          <div className="text-sm text-muted-foreground">Possible Duplicates</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-background shadow rounded-lg p-6">
        <h2 className="text-lg font-medium text-foreground mb-4">Improve Your Score</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {qualityScore.staleItems > 0 && (
            <Link
              href="/verify"
              className="flex items-center p-4 border-2 border-yellow-200 rounded-lg hover:border-yellow-400 transition-colors"
            >
              <div className="flex-shrink-0 w-10 h-10 bg-yellow-100 rounded-full flex items-center justify-center">
                <span className="text-xl">🔍</span>
              </div>
              <div className="ml-4">
                <div className="font-medium text-foreground">Verify Stale Items</div>
                <div className="text-sm text-muted-foreground">
                  {qualityScore.staleItems} items need checking
                </div>
              </div>
            </Link>
          )}

          {qualityScore.unknownItems > 0 && (
            <Link
              href="/items?state=UNKNOWN"
              className="flex items-center p-4 border-2 border-red-200 rounded-lg hover:border-red-400 transition-colors"
            >
              <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <span className="text-xl">❓</span>
              </div>
              <div className="ml-4">
                <div className="font-medium text-foreground">Find Lost Items</div>
                <div className="text-sm text-muted-foreground">
                  {qualityScore.unknownItems} items missing
                </div>
              </div>
            </Link>
          )}

          {duplicatePairs.length > 0 && (
            <a
              href="#duplicates-section"
              className="flex items-center p-4 border-2 border-orange-200 rounded-lg hover:border-orange-400 transition-colors text-left"
            >
              <div className="flex-shrink-0 w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
                <span className="text-xl">👯</span>
              </div>
              <div className="ml-4">
                <div className="font-medium text-foreground">Review Duplicates</div>
                <div className="text-sm text-muted-foreground">{duplicatePairs.length} potential pairs</div>
              </div>
            </a>
          )}
        </div>
      </div>

      {/* Duplicates Section */}
      {duplicatePairs.length > 0 && (
        <div id="duplicates-section" className="bg-background shadow rounded-lg p-6">
          <h2 className="text-lg font-medium text-foreground mb-4">Potential Duplicates</h2>
          <p className="text-sm text-muted-foreground mb-4">
            These items have similar names and might be duplicates.
          </p>
          <DuplicatesList duplicatePairs={duplicatePairs} />
        </div>
      )}
    </div>
  );
}
