import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import {
  Shield,
  AlertTriangle,
  Camera,
  Receipt,
  Hash,
  FileDown,
  TrendingUp,
  AlertCircle,
  CalendarDays,
  FileText,
} from 'lucide-react';
import Link from 'next/link';
import { CoverageGapsList } from './CoverageGapsList';

export default async function CoverageGapsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const coverageGapService = factory.getCoverageGapService();

  const report = await coverageGapService.getCoverageGaps(userId);

  const { summary, gaps } = report;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Coverage Gap Report</h1>
          <p className="mt-1 text-muted-foreground">
            High-value items missing critical documentation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/insurance/coverage-gap-report/pdf`}
            download
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-accent/50 transition-colors font-medium"
          >
            <FileText className="w-5 h-5" />
            PDF Checklist
          </a>
          <a
            href={`/api/insurance/coverage-gap-report/export?format=csv`}
            download
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium"
          >
            <FileDown className="w-5 h-5" />
            Export CSV
          </a>
        </div>
      </div>

      {/* Insurance Readiness Score - Prominent */}
      <div className="bg-card rounded-lg border p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Insurance Readiness Score</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Based on documentation completeness across all high-value items
            </p>
          </div>
          <div className="text-right">
            <p className={`text-4xl font-bold ${
              summary.insuranceReadinessScore >= 80 ? 'text-green-600' :
              summary.insuranceReadinessScore >= 50 ? 'text-amber-600' : 'text-red-600'
            }`}>
              {summary.insuranceReadinessScore}%
            </p>
            <p className="text-sm text-muted-foreground">
              {summary.insuranceReadinessScore >= 80 ? 'Excellent' :
               summary.insuranceReadinessScore >= 50 ? 'Needs Improvement' : 'At Risk'}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <div className="w-full bg-muted rounded-full h-3">
            <div
              className={`h-3 rounded-full transition-all ${
                summary.insuranceReadinessScore >= 80 ? 'bg-green-500' :
                summary.insuranceReadinessScore >= 50 ? 'bg-amber-500' : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(summary.insuranceReadinessScore, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* High-Value Items */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">High-Value Items</p>
              <p className="text-2xl font-bold mt-1">{summary.totalHighValueItems}</p>
            </div>
            <div className="p-3 bg-primary/10 rounded-lg">
              <Shield className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        {/* Items with Gaps */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Items with Gaps</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{summary.itemsWithGaps}</p>
            </div>
            <div className="p-3 bg-amber-100 dark:bg-amber-900/30 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-amber-600" />
            </div>
          </div>
        </div>

        {/* Total Exposure */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Exposure</p>
              <p className="text-2xl font-bold text-destructive mt-1">
                ${summary.totalExposure.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg">
              <AlertCircle className="w-6 h-6 text-destructive" />
            </div>
          </div>
        </div>

        {/* Gap Closure Rate */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Fully Documented</p>
              <p className="text-2xl font-bold mt-1">{summary.gapClosureRate}%</p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
              <TrendingUp className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="mt-3">
            <div className="w-full bg-muted rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full transition-all"
                style={{ width: `${Math.min(summary.gapClosureRate, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Missing Documentation Summary */}
      <div className="bg-card rounded-lg border p-6">
        <h2 className="text-lg font-semibold mb-4">Missing Documentation Summary</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
            <Receipt className="w-8 h-8 text-amber-600" />
            <div>
              <p className="text-2xl font-bold">{summary.itemsNeedingReceipts}</p>
              <p className="text-sm text-muted-foreground">Need Receipt</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
            <Camera className="w-8 h-8 text-blue-600" />
            <div>
              <p className="text-2xl font-bold">{summary.itemsNeedingPhotos}</p>
              <p className="text-sm text-muted-foreground">Need Photo</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
            <Hash className="w-8 h-8 text-purple-600" />
            <div>
              <p className="text-2xl font-bold">{summary.itemsNeedingSerialNumbers}</p>
              <p className="text-sm text-muted-foreground">Need Serial #</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
            <CalendarDays className="w-8 h-8 text-cyan-600" />
            <div>
              <p className="text-2xl font-bold">{summary.itemsNeedingPurchaseDate}</p>
              <p className="text-sm text-muted-foreground">Need Date</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
            <Shield className="w-8 h-8 text-green-600" />
            <div>
              <p className="text-2xl font-bold">{summary.itemsNeedingInsurance}</p>
              <p className="text-sm text-muted-foreground">Need Insurance</p>
            </div>
          </div>
        </div>
      </div>

      {/* Risk Breakdown */}
      <div className="bg-card rounded-lg border p-6">
        <h2 className="text-lg font-semibold mb-4">Risk Breakdown</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Object.entries(summary.byRiskLevel).map(([level, data]) => {
            const colors: Record<string, { bg: string; text: string; border: string }> = {
              critical: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-600', border: 'border-red-200' },
              high: { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-600', border: 'border-orange-200' },
              medium: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-600', border: 'border-yellow-200' },
              low: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600', border: 'border-green-200' },
            };
            const color = colors[level] || colors.low;

            return (
              <div key={level} className={`p-4 rounded-lg border ${color.bg} ${color.border}`}>
                <p className={`text-sm font-medium ${color.text} uppercase`}>{level}</p>
                <p className="text-2xl font-bold mt-1">{data.count} items</p>
                <p className="text-sm text-muted-foreground">${data.value.toLocaleString()} at risk</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gaps List */}
      {gaps.length > 0 ? (
        <CoverageGapsList gaps={gaps} />
      ) : (
        <div className="bg-card rounded-lg border p-12 text-center">
          <Shield className="w-16 h-16 mx-auto text-green-500 mb-4" />
          <h2 className="text-xl font-semibold mb-2">All Items Documented</h2>
          <p className="text-muted-foreground max-w-md mx-auto">
            All your high-value items have complete documentation. Great job keeping your inventory
            protected!
          </p>
          <Link
            href="/insurance"
            className="inline-flex mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
          >
            Back to Insurance
          </Link>
        </div>
      )}
    </div>
  );
}
