'use client';
import { logError } from '@/lib/error-logger';

import { useState } from 'react';
import { Shield, Plus, Edit, Trash2 } from 'lucide-react';
import Link from 'next/link';

interface Policy {
  id: string;
  name: string;
  provider: string | null;
  policyNumber: string | null;
  coverageAmount: string | null;
  deductible: string | null;
  premiumMonthly: string | null;
  startDate: string | null;
  renewalDate: string | null;
  notes: string | null;
  createdAt: Date | string;
}

interface InsurancePoliciesListProps {
  initialPolicies: Policy[];
}

export function InsurancePoliciesList({ initialPolicies }: InsurancePoliciesListProps) {
  const [policies, setPolicies] = useState<Policy[]>(initialPolicies);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<Policy | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    provider: '',
    policyNumber: '',
    coverageAmount: '',
    deductible: '',
    premiumMonthly: '',
    startDate: '',
    renewalDate: '',
    notes: '',
  });

  const resetForm = () => {
    setFormData({
      name: '',
      provider: '',
      policyNumber: '',
      coverageAmount: '',
      deductible: '',
      premiumMonthly: '',
      startDate: '',
      renewalDate: '',
      notes: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    setSubmitting(true);
    try {
      const url = editingPolicy
        ? `/api/insurance/policies/${editingPolicy.id}`
        : '/api/insurance/policies';
      const method = editingPolicy ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        const data = await res.json();
        if (editingPolicy) {
          setPolicies(policies.map((p) => (p.id === editingPolicy.id ? data.policy : p)));
        } else {
          setPolicies([...policies, data.policy]);
        }
        setShowAddForm(false);
        setEditingPolicy(null);
        resetForm();
      }
    } catch (error) {
      logError(error, { componentName: 'InsurancePoliciesList', userAction: 'savePolicy' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (policy: Policy) => {
    setEditingPolicy(policy);
    setFormData({
      name: policy.name,
      provider: policy.provider || '',
      policyNumber: policy.policyNumber || '',
      coverageAmount: policy.coverageAmount || '',
      deductible: policy.deductible || '',
      premiumMonthly: policy.premiumMonthly || '',
      startDate: policy.startDate || '',
      renewalDate: policy.renewalDate || '',
      notes: policy.notes || '',
    });
    setShowAddForm(true);
  };

  const handleDelete = async (policyId: string) => {
    if (!confirm('Are you sure you want to delete this policy?')) return;

    try {
      const res = await fetch(`/api/insurance/policies/${policyId}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        setPolicies(policies.filter((p) => p.id !== policyId));
      }
    } catch (error) {
      logError(error, { componentName: 'InsurancePoliciesList', userAction: 'deletePolicy' });
    }
  };

  const formatCurrency = (value: string | null) => {
    if (!value) return '-';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(parseFloat(value));
  };

  return (
    <div className="bg-background rounded-lg border border-border">
      <div className="px-6 py-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <Shield className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold text-foreground">Insurance Policies</h2>
          <span className="text-sm text-muted-foreground">({policies.length})</span>
        </div>
        <button
          onClick={() => {
            setEditingPolicy(null);
            resetForm();
            setShowAddForm(!showAddForm);
          }}
          className="inline-flex items-center px-3 py-1.5 bg-primary text-white rounded-md text-sm font-medium hover:bg-primary/90"
        >
          <Plus className="h-4 w-4 mr-1" />
          Add Policy
        </button>
      </div>

      {/* Add/Edit Form */}
      {showAddForm && (
        <form onSubmit={handleSubmit} className="p-6 border-b border-border bg-muted">
          <h3 className="text-sm font-medium text-foreground mb-4">
            {editingPolicy ? 'Edit Policy' : 'New Policy'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-muted-foreground">Policy Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                placeholder="e.g., Homeowners Insurance"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Provider</label>
              <input
                type="text"
                value={formData.provider}
                onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                placeholder="e.g., State Farm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Policy Number</label>
              <input
                type="text"
                value={formData.policyNumber}
                onChange={(e) => setFormData({ ...formData, policyNumber: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                placeholder="Policy #"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Coverage Amount</label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-muted-foreground sm:text-sm">$</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  value={formData.coverageAmount}
                  onChange={(e) => setFormData({ ...formData, coverageAmount: e.target.value })}
                  className="block w-full pl-7 pr-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Deductible</label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-muted-foreground sm:text-sm">$</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  value={formData.deductible}
                  onChange={(e) => setFormData({ ...formData, deductible: e.target.value })}
                  className="block w-full pl-7 pr-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Monthly Premium</label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-muted-foreground sm:text-sm">$</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  value={formData.premiumMonthly}
                  onChange={(e) => setFormData({ ...formData, premiumMonthly: e.target.value })}
                  className="block w-full pl-7 pr-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Start Date</label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground">Renewal Date</label>
              <input
                type="date"
                value={formData.renewalDate}
                onChange={(e) => setFormData({ ...formData, renewalDate: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-sm font-medium text-muted-foreground">Notes</label>
              <textarea
                rows={2}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                placeholder="Any additional notes..."
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end space-x-3">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingPolicy(null);
                resetForm();
              }}
              className="px-4 py-2 border border-border rounded-md text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-primary border border-transparent rounded-md text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingPolicy ? 'Update Policy' : 'Create Policy'}
            </button>
          </div>
        </form>
      )}

      {/* Policies Grid */}
      <div className="p-6">
        {policies.length === 0 ? (
          <div className="text-center py-12">
            <Shield className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-sm text-muted-foreground">No insurance policies yet</p>
            <p className="text-xs text-muted-foreground">
              Add your first policy to start tracking coverage
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {policies.map((policy) => (
              <div
                key={policy.id}
                className="border border-border rounded-lg p-4 hover:border-blue-300 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <Shield className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-medium text-foreground">{policy.name}</h3>
                      {policy.provider && (
                        <p className="text-sm text-muted-foreground">{policy.provider}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex space-x-1">
                    <button
                      onClick={() => handleEdit(policy)}
                      className="p-1 text-muted-foreground hover:text-muted-foreground"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(policy.id)}
                      className="p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-sm">
                  {policy.coverageAmount && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Coverage</span>
                      <span className="font-medium text-foreground">
                        {formatCurrency(policy.coverageAmount)}
                      </span>
                    </div>
                  )}
                  {policy.deductible && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Deductible</span>
                      <span className="text-foreground">{formatCurrency(policy.deductible)}</span>
                    </div>
                  )}
                  {policy.premiumMonthly && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Premium</span>
                      <span className="text-foreground">
                        {formatCurrency(policy.premiumMonthly)}/mo
                      </span>
                    </div>
                  )}
                  {policy.renewalDate && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Renews</span>
                      <span className="text-foreground">
                        {new Date(policy.renewalDate).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-border">
                  <Link
                    href={`/insurance/policies/${policy.id}`}
                    className="text-sm text-primary hover:text-primary font-medium"
                  >
                    View covered items →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
