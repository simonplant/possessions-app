'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import {
  getActiveSession,
  markStepStart,
  markStepComplete,
  logDropOff,
} from '@/lib/onboarding-performance';

export default function NewBuildingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [isOnboarding, setIsOnboarding] = useState(false);

  // ONBOARD-001: Track building creation step
  useEffect(() => {
    const session = getActiveSession();
    if (session) {
      setIsOnboarding(true);
      markStepStart('building_started');
    }

    // Track if user navigates away during onboarding
    const handleBeforeUnload = () => {
      if (getActiveSession()) {
        logDropOff('building_abandoned');
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const [formData, setFormData] = useState({
    name: '',
    type: 'home',
    address: '',
    notes: '',
    monthlyCost: '',
    costStartDate: '',
    // Storage unit specific fields (A3-001)
    facilityName: '',
    unitNumber: '',
    accessCode: '',
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch('/api/buildings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          monthlyCost: formData.monthlyCost ? formData.monthlyCost : undefined,
          costStartDate: formData.costStartDate || undefined,
          // Only include storage-specific fields for storage units
          facilityName: formData.type === 'storage_unit' && formData.facilityName ? formData.facilityName : undefined,
          unitNumber: formData.type === 'storage_unit' && formData.unitNumber ? formData.unitNumber : undefined,
          accessCode: formData.type === 'storage_unit' && formData.accessCode ? formData.accessCode : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create building');
      }

      const { data } = await response.json();

      // ONBOARD-001: Mark building creation complete
      if (isOnboarding) {
        markStepComplete('building_started');
        markStepStart('building_created');
        markStepComplete('building_created');
      }

      router.push(`/buildings/${data.id}`);
    } catch (err) {
      alert('Failed to create building');
      logError(err, { route: '/buildings/new', userAction: 'createBuilding' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4">
            <Link href="/buildings" className="p-2 hover:bg-muted rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-foreground">New Building</h1>
              <p className="mt-1 text-muted-foreground">Add a home, storage unit, or other building</p>
            </div>
          </div>
        </div>
      </div>

      {/* Form */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit} className="bg-background rounded-lg border border-border p-6">
          {/* Building Name */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-muted-foreground mb-2">Building Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              placeholder="e.g., Main Home, Storage Unit #12, Office"
            />
          </div>

          {/* Building Type */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-muted-foreground mb-2">Building Type *</label>
            <select
              required
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
            >
              <option value="home">Home</option>
              <option value="storage_unit">Storage Unit</option>
              <option value="office">Office</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Address */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-muted-foreground mb-2">Address</label>
            <textarea
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              rows={3}
              className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              placeholder="Street address, city, state, zip"
            />
          </div>

          {/* Storage Unit Specific Fields (A3-001) */}
          {formData.type === 'storage_unit' && (
            <>
              {/* Facility Info */}
              <div className="mb-6 grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Facility Name
                  </label>
                  <input
                    type="text"
                    value={formData.facilityName}
                    onChange={(e) => setFormData({ ...formData, facilityName: e.target.value })}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
                    placeholder="e.g., Public Storage, Extra Space"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Unit Number
                  </label>
                  <input
                    type="text"
                    value={formData.unitNumber}
                    onChange={(e) => setFormData({ ...formData, unitNumber: e.target.value })}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
                    placeholder="e.g., A-123, Unit 45"
                  />
                </div>
              </div>

              {/* Access Code */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Access Code
                </label>
                <input
                  type="text"
                  value={formData.accessCode}
                  onChange={(e) => setFormData({ ...formData, accessCode: e.target.value })}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
                  placeholder="Gate or door access code"
                />
              </div>

              {/* Cost Info */}
              <div className="mb-6 grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">Monthly Cost</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.monthlyCost}
                      onChange={(e) => setFormData({ ...formData, monthlyCost: e.target.value })}
                      className="w-full pl-8 pr-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Cost Start Date
                  </label>
                  <input
                    type="date"
                    value={formData.costStartDate}
                    onChange={(e) => setFormData({ ...formData, costStartDate: e.target.value })}
                    className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
                  />
                </div>
              </div>
            </>
          )}

          {/* Notes */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-muted-foreground mb-2">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={4}
              className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              placeholder="Additional notes about this building..."
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Link
              href="/buildings"
              className="px-4 py-2 text-muted-foreground hover:bg-muted rounded-lg transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating...' : 'Create Building'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
