'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

type Property = {
  id: string;
  name: string;
  type: string;
};

export default function NewMovePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [properties, setProperties] = useState<Property[]>([]);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    fromPropertyId: '',
    toPropertyId: '',
    moveDate: '',
    startDate: '',
    withDefaultTasks: true,
  });

  useEffect(() => {
    loadBuildings();
  }, []);

  async function loadBuildings() {
    try {
      const response = await fetch('/api/buildings');
      if (!response.ok) throw new Error('Failed to load properties');
      const data = await response.json();
      setProperties(data.data || []);
    } catch (err) {
      logError(err, { route: '/moves/new', userAction: 'loadBuildings' });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch('/api/moves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          fromPropertyId: formData.fromPropertyId || undefined,
          toPropertyId: formData.toPropertyId || undefined,
          moveDate: formData.moveDate || undefined,
          startDate: formData.startDate || undefined,
        }),
      });

      if (!response.ok) throw new Error('Failed to create project');

      const { data } = await response.json();
      router.push(`/moves/${data.id}`);
    } catch (err) {
      alert('Failed to create moving project');
      logError(err, { route: '/moves/new' });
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
            <Link href="/moves" className="p-2 hover:bg-muted rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-foreground">New Moving Project</h1>
              <p className="mt-1 text-muted-foreground">Plan and track your move</p>
            </div>
          </div>
        </div>
      </div>

      {/* Form */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit} className="bg-background rounded-lg border border-border p-6">
          {/* Project Name */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-muted-foreground mb-2">Project Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              placeholder="e.g., Move to Seattle, Summer 2024"
            />
          </div>

          {/* Description */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-muted-foreground mb-2">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={4}
              className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              placeholder="Notes about this move..."
            />
          </div>

          {/* From/To Properties */}
          <div className="mb-6 grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">From Property</label>
              <select
                value={formData.fromPropertyId}
                onChange={(e) => setFormData({ ...formData, fromPropertyId: e.target.value })}
                className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              >
                <option value="">Select property...</option>
                {properties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">To Property</label>
              <select
                value={formData.toPropertyId}
                onChange={(e) => setFormData({ ...formData, toPropertyId: e.target.value })}
                className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              >
                <option value="">Select property...</option>
                {properties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dates */}
          <div className="mb-6 grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Start Date</label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Move Date</label>
              <input
                type="date"
                value={formData.moveDate}
                onChange={(e) => setFormData({ ...formData, moveDate: e.target.value })}
                className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-ring focus:border-transparent"
              />
            </div>
          </div>

          {/* Default Tasks Option */}
          <div className="mb-6">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.withDefaultTasks}
                onChange={(e) => setFormData({ ...formData, withDefaultTasks: e.target.checked })}
                className="mt-1 w-4 h-4 text-primary border-border rounded focus:ring-ring"
              />
              <div>
                <div className="text-sm font-medium text-foreground">Create with default tasks</div>
                <div className="text-sm text-muted-foreground mt-1">
                  Includes 14 common moving tasks (packing, logistics, utilities, cleaning)
                </div>
              </div>
            </label>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Link
              href="/moves"
              className="px-4 py-2 text-muted-foreground hover:bg-muted rounded-lg transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
