import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Shield, AlertTriangle, DollarSign, FileText, TrendingUp, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { InsurancePoliciesList } from './InsurancePoliciesList';
import { CoverageGapsAlert } from './CoverageGapsAlert';

export default async function InsurancePage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const insuranceService = factory.getInsuranceService();

  const [policies, replacementCost, coverageGaps] = await Promise.all([
    insuranceService.getUserPolicies(userId),
    insuranceService.calculateReplacementCost(userId),
    insuranceService.getCoverageGaps(userId, { minValue: 100 }),
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Insurance</h1>
          <p className="mt-1 text-muted-foreground">Manage policies and track coverage</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/insurance/quotes"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium"
          >
            <Sparkles className="w-5 h-5" />
            Get Quotes
          </Link>
          <Link
            href="/insurance/report"
            className="flex items-center gap-2 px-4 py-2 border text-foreground rounded-lg hover:bg-accent transition-colors font-medium"
          >
            <FileText className="w-5 h-5" />
            Generate Report
          </Link>
        </div>
      </div>

      {/* Coverage Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* Total Value */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Value</p>
              <p className="text-2xl font-bold mt-1">
                ${replacementCost.total.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-primary/10 rounded-lg">
              <DollarSign className="w-6 h-6 text-primary" />
            </div>
          </div>
        </div>

        {/* Covered */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Covered</p>
              <p className="text-2xl font-bold text-green-600 mt-1">
                ${replacementCost.covered.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
              <Shield className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        {/* Uncovered */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Uncovered</p>
              <p className="text-2xl font-bold text-destructive mt-1">
                ${replacementCost.uncovered.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-destructive" />
            </div>
          </div>
        </div>

        {/* Coverage % */}
        <div className="bg-card rounded-lg border p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Coverage</p>
              <p className="text-2xl font-bold mt-1">
                {replacementCost.coveragePercent}%
              </p>
            </div>
            <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
              <TrendingUp className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="mt-3">
            <div className="w-full bg-muted rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full transition-all"
                style={{ width: `${Math.min(replacementCost.coveragePercent, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Coverage Gaps Alert */}
      {coverageGaps.length > 0 && (
        <>
          <CoverageGapsAlert items={coverageGaps} />
          <div className="flex justify-end -mt-4 mb-4">
            <Link
              href="/insurance/coverage-gaps"
              className="text-sm text-primary hover:underline"
            >
              View detailed coverage gap report →
            </Link>
          </div>
        </>
      )}

      {/* Coverage by Location */}
      {Object.keys(replacementCost.byLocation).length > 0 && (
        <div className="bg-card rounded-lg border p-6">
          <h2 className="text-lg font-semibold mb-4">Coverage by Location</h2>
          <div className="space-y-4">
            {Object.entries(replacementCost.byLocation).map(([location, data]: [string, { total: number; covered: number }]) => {
              const coveragePercent = data.total > 0 ? (data.covered / data.total) * 100 : 0;
              return (
                <div key={location}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="font-medium">{location}</span>
                    <span className="text-muted-foreground">
                      ${data.covered.toLocaleString()} / ${data.total.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        coveragePercent >= 80
                          ? 'bg-green-500'
                          : coveragePercent >= 50
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.min(coveragePercent, 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Policies List */}
      <InsurancePoliciesList initialPolicies={policies} />
    </div>
  );
}
