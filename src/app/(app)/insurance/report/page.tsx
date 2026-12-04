'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import { FileText, Download, Filter, Loader2, ArrowLeft, Image as ImageIcon } from 'lucide-react';
import Link from 'next/link';

interface Location {
  id: string;
  name: string;
}

interface ReportItem {
  name: string;
  description: string | null;
  category: string | null;
  value: number;
  purchaseDate: string | null;
  purchasePrice: number | null;
  condition: string | null;
  location: string;
  images: string[];
  serialNumber: string | null;
  insuranceStatus: 'covered' | 'uncovered';
}

interface Report {
  generatedAt: string;
  totalItems: number;
  totalValue: number;
  items: ReportItem[];
  summary: {
    byCategory: Record<string, { count: number; value: number }>;
    byLocation: Record<string, { count: number; value: number }>;
  };
}

export default function InsuranceReportPage() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [filters, setFilters] = useState({
    locationId: '',
    category: '',
    minValue: '',
  });
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchLocations = async () => {
    try {
      const res = await fetch('/api/locations');
      if (res.ok) {
        const data = await res.json();
        setLocations(data.data || []);
      }
    } catch (error) {
      logError(error, { route: '/insurance/report', userAction: 'fetchLocations' });
    }
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  const generateReport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.locationId) params.set('locationId', filters.locationId);
      if (filters.category) params.set('category', filters.category);
      if (filters.minValue) params.set('minValue', filters.minValue);

      const res = await fetch(`/api/insurance/report?${params}`);
      if (res.ok) {
        const data = await res.json();
        setReport(data.report);
      }
    } catch (error) {
      logError(error, { route: '/insurance/report', userAction: 'generateReport' });
    } finally {
      setLoading(false);
    }
  };

  const downloadCSV = () => {
    if (!report) return;

    const headers = [
      'Name',
      'Category',
      'Value',
      'Location',
      'Purchase Date',
      'Purchase Price',
      'Condition',
      'Serial Number',
      'Insurance Status',
    ];
    const rows = report.items.map((item) => [
      item.name,
      item.category || '',
      item.value.toString(),
      item.location,
      item.purchaseDate || '',
      item.purchasePrice?.toString() || '',
      item.condition || '',
      item.serialNumber || '',
      item.insuranceStatus,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `insurance-inventory-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  return (
    <div className="min-h-screen bg-muted">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center space-x-4">
            <Link href="/insurance" className="text-muted-foreground hover:text-muted-foreground">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-foreground">Insurance Report</h1>
              <p className="mt-1 text-muted-foreground">
                Generate inventory reports for insurance purposes
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Filters */}
        <div className="bg-background rounded-lg border border-border p-6 mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <Filter className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-semibold text-foreground">Report Filters</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground">Location</label>
              <select
                value={filters.locationId}
                onChange={(e) => setFilters({ ...filters, locationId: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
              >
                <option value="">All Locations</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Category</label>
              <input
                type="text"
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                placeholder="e.g., Electronics"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">
                Minimum Value
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-muted-foreground sm:text-sm">$</span>
                </div>
                <input
                  type="number"
                  value={filters.minValue}
                  onChange={(e) => setFilters({ ...filters, minValue: e.target.value })}
                  className="block w-full pl-7 pr-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                  placeholder="0"
                />
              </div>
            </div>

            <div className="flex items-end">
              <button
                onClick={generateReport}
                disabled={loading}
                className="w-full px-4 py-2 bg-primary text-white rounded-md font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <FileText className="h-5 w-5 mr-2" />
                    Generate Report
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Report Results */}
        {report && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <div className="bg-background rounded-lg border border-border p-6">
                <p className="text-sm font-medium text-muted-foreground">Total Items</p>
                <p className="text-3xl font-bold text-foreground mt-1">{report.totalItems}</p>
              </div>
              <div className="bg-background rounded-lg border border-border p-6">
                <p className="text-sm font-medium text-muted-foreground">Total Value</p>
                <p className="text-3xl font-bold text-foreground mt-1">
                  {formatCurrency(report.totalValue)}
                </p>
              </div>
              <div className="bg-background rounded-lg border border-border p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Generated</p>
                  <p className="text-lg font-medium text-foreground mt-1">
                    {new Date(report.generatedAt).toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={downloadCSV}
                  className="p-2 text-primary hover:bg-blue-50 rounded-lg"
                  title="Download CSV"
                >
                  <Download className="h-6 w-6" />
                </button>
              </div>
            </div>

            {/* Category Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="bg-background rounded-lg border border-border p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">By Category</h3>
                <div className="space-y-3">
                  {Object.entries(report.summary.byCategory)
                    .sort((a, b) => b[1].value - a[1].value)
                    .map(([category, data]) => (
                      <div key={category} className="flex items-center justify-between">
                        <div>
                          <span className="text-sm font-medium text-foreground">{category}</span>
                          <span className="text-sm text-muted-foreground ml-2">
                            ({data.count} items)
                          </span>
                        </div>
                        <span className="text-sm font-medium text-foreground">
                          {formatCurrency(data.value)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-background rounded-lg border border-border p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">By Location</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {Object.entries(report.summary.byLocation)
                    .sort((a, b) => b[1].value - a[1].value)
                    .map(([location, data]) => (
                      <div key={location} className="flex items-center justify-between">
                        <div className="truncate mr-4">
                          <span className="text-sm font-medium text-foreground">{location}</span>
                          <span className="text-sm text-muted-foreground ml-2">({data.count})</span>
                        </div>
                        <span className="text-sm font-medium text-foreground whitespace-nowrap">
                          {formatCurrency(data.value)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div className="bg-background rounded-lg border border-border overflow-hidden">
              <div className="px-6 py-4 border-b border-border">
                <h3 className="text-lg font-semibold text-foreground">Item Details</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Item
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Category
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Value
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Location
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Photos
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background divide-y divide-gray-200">
                    {report.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-muted">
                        <td className="px-6 py-4">
                          <div className="text-sm font-medium text-foreground">{item.name}</div>
                          {item.description && (
                            <div className="text-sm text-muted-foreground truncate max-w-xs">
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm text-muted-foreground">
                          {item.category || '-'}
                        </td>
                        <td className="px-6 py-4 text-sm font-medium text-foreground">
                          {formatCurrency(item.value)}
                        </td>
                        <td className="px-6 py-4 text-sm text-muted-foreground max-w-xs truncate">
                          {item.location}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                              item.insuranceStatus === 'covered'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {item.insuranceStatus}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {item.images.length > 0 ? (
                            <div className="flex items-center text-sm text-muted-foreground">
                              <ImageIcon className="h-4 w-4 mr-1" />
                              {item.images.length}
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
