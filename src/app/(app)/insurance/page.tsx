import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { Shield, AlertTriangle, DollarSign, FileText, TrendingUp } from 'lucide-react';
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
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Insurance</h1>
              <p className="mt-1 text-gray-600">Manage policies and track coverage</p>
            </div>
            <Link
              href="/insurance/report"
              className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              <FileText className="w-5 h-5" />
              Generate Report
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Coverage Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {/* Total Value */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Total Value</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  ${replacementCost.total.toLocaleString()}
                </p>
              </div>
              <div className="p-3 bg-blue-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-blue-600" />
              </div>
            </div>
          </div>

          {/* Covered */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Covered</p>
                <p className="text-2xl font-bold text-green-600 mt-1">
                  ${replacementCost.covered.toLocaleString()}
                </p>
              </div>
              <div className="p-3 bg-green-100 rounded-lg">
                <Shield className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </div>

          {/* Uncovered */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Uncovered</p>
                <p className="text-2xl font-bold text-red-600 mt-1">
                  ${replacementCost.uncovered.toLocaleString()}
                </p>
              </div>
              <div className="p-3 bg-red-100 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-red-600" />
              </div>
            </div>
          </div>

          {/* Coverage % */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Coverage</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {replacementCost.coveragePercent}%
                </p>
              </div>
              <div className="p-3 bg-purple-100 rounded-lg">
                <TrendingUp className="w-6 h-6 text-purple-600" />
              </div>
            </div>
            <div className="mt-3">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-green-500 h-2 rounded-full transition-all"
                  style={{ width: `${Math.min(replacementCost.coveragePercent, 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Coverage Gaps Alert */}
        {coverageGaps.length > 0 && <CoverageGapsAlert items={coverageGaps} />}

        {/* Coverage by Building */}
        {Object.keys(replacementCost.byBuilding).length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Coverage by Building</h2>
            <div className="space-y-4">
              {Object.entries(replacementCost.byBuilding).map(([building, data]: [string, { total: number; covered: number }]) => {
                const coveragePercent = data.total > 0 ? (data.covered / data.total) * 100 : 0;
                return (
                  <div key={building}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="font-medium text-gray-900">{building}</span>
                      <span className="text-gray-500">
                        ${data.covered.toLocaleString()} / ${data.total.toLocaleString()}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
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
    </div>
  );
}
