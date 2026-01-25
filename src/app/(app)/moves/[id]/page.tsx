'use client';
import { logError } from '@/lib/error-logger';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Trash2,
  Calendar,
  MapPin,
  CheckCircle2,
  Circle,
  Plus,
  Clock,
  ClipboardList,
  Mail,
} from 'lucide-react';
import { SupplyList } from '@/components/SupplyList';
import { TruckRentalQuotesCard } from '@/components/TruckRentalQuotesCard';
import { LaborHelpersCard } from '@/components/LaborHelpersCard';
import { MovingInsuranceCard } from '@/components/MovingInsuranceCard';

type MovingProject = {
  id: string;
  name: string;
  description?: string;
  status: string;
  moveDate?: string;
  startDate?: string;
  completionDate?: string;
  fromLocation?: { id: string; name: string };
  toLocation?: { id: string; name: string };
  tasks?: MovingTask[];
  progress?: number;
};

type MovingTask = {
  id: string;
  title: string;
  description?: string;
  category?: string;
  isCompleted: boolean;
  dueDate?: string;
  priority?: string;
};

export default function MoveDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [project, setProject] = useState<MovingProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadProject() {
    try {
      const response = await fetch(`/api/moves/${params.id}`);
      if (!response.ok) throw new Error('Failed to load project');
      const data = await response.json();
      setProject(data.data);
    } catch (err) {
      setError('Failed to load project');
      logError(err, { route: '/moves/[id]' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this moving project?')) return;

    try {
      const response = await fetch(`/api/moves/${params.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to delete project');
      router.push('/moves');
    } catch (err) {
      alert('Failed to delete project');
      logError(err, { route: '/moves/[id]' });
    }
  }

  async function toggleTask(taskId: string, isCompleted: boolean) {
    try {
      const url = `/api/tasks/${taskId}/complete`;
      const response = await fetch(url, {
        method: isCompleted ? 'DELETE' : 'POST',
      });
      if (!response.ok) throw new Error('Failed to toggle task');
      await loadProject();
    } catch (err) {
      alert('Failed to update task');
      logError(err, { route: '/moves/[id]' });
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-destructive">{error || 'Project not found'}</div>
      </div>
    );
  }

  const statusLabels = {
    planning: 'Planning',
    packing: 'Packing',
    in_transit: 'In Transit',
    unpacking: 'Unpacking',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };

  const tasksByCategory = project.tasks?.reduce(
    (acc, task) => {
      const cat = task.category || 'other';
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(task);
      return acc;
    },
    {} as Record<string, MovingTask[]>
  );

  return (
    <div className="min-h-screen bg-muted">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-4">
            <Link href="/moves" className="p-2 hover:bg-muted rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-foreground">{project.name}</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Status: {statusLabels[project.status as keyof typeof statusLabels]}
              </p>
            </div>

            <div className="flex gap-2">
              <Link
                href={`/moves/${params.id}/address-changes`}
                className="flex items-center gap-2 px-4 py-2 bg-blue-100 text-blue-800 rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium"
              >
                <Mail className="w-4 h-4" />
                Address Changes
              </Link>
              <Link
                href={`/moves/${params.id}/move-day`}
                className="flex items-center gap-2 px-4 py-2 bg-amber-100 text-amber-800 rounded-lg hover:bg-amber-200 transition-colors text-sm font-medium"
              >
                <ClipboardList className="w-4 h-4" />
                Move Day Checklist
              </Link>
              <button
                onClick={handleDelete}
                className="p-2 text-destructive hover:bg-red-50 rounded-lg transition-colors"
                title="Delete project"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          {project.progress !== undefined && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted-foreground font-medium">Overall Progress</span>
                <span className="text-foreground font-bold">{project.progress}%</span>
              </div>
              <div className="w-full bg-muted rounded-full h-3">
                <div
                  className="bg-primary h-3 rounded-full transition-all"
                  style={{ width: `${project.progress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Details */}
          <div className="lg:col-span-1 space-y-6">
            {/* Move Details Card */}
            <div className="bg-background rounded-lg border border-border p-6">
              <h2 className="text-lg font-bold text-foreground mb-4">Move Details</h2>

              <div className="space-y-4">
                {project.fromLocation && (
                  <div>
                    <div className="text-sm text-muted-foreground mb-1">From</div>
                    <div className="flex items-center gap-2 text-foreground">
                      <MapPin className="w-4 h-4" />
                      <span>{project.fromLocation.name}</span>
                    </div>
                  </div>
                )}

                {project.toLocation && (
                  <div>
                    <div className="text-sm text-muted-foreground mb-1">To</div>
                    <div className="flex items-center gap-2 text-foreground">
                      <MapPin className="w-4 h-4" />
                      <span>{project.toLocation.name}</span>
                    </div>
                  </div>
                )}

                {project.moveDate && (
                  <div>
                    <div className="text-sm text-muted-foreground mb-1">Move Date</div>
                    <div className="flex items-center gap-2 text-foreground">
                      <Calendar className="w-4 h-4" />
                      <span>{new Date(project.moveDate).toLocaleDateString()}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            {project.description && (
              <div className="bg-background rounded-lg border border-border p-6">
                <h2 className="text-lg font-bold text-foreground mb-3">Description</h2>
                <p className="text-muted-foreground whitespace-pre-wrap">{project.description}</p>
              </div>
            )}

            {/* Truck Rental Quotes */}
            <TruckRentalQuotesCard projectId={project.id} moveDate={project.moveDate} />

            {/* Labor Helpers */}
            <LaborHelpersCard projectId={project.id} moveDate={project.moveDate} />

            {/* Moving Insurance */}
            <MovingInsuranceCard projectId={project.id} moveDate={project.moveDate} />

            {/* Supply List */}
            <SupplyList projectId={project.id} />
          </div>

          {/* Right Column - Tasks */}
          <div className="lg:col-span-2">
            <div className="bg-background rounded-lg border border-border p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-foreground">Tasks</h2>
                <button className="flex items-center gap-2 px-4 py-2 text-primary border border-blue-600 rounded-lg hover:bg-blue-50 transition-colors text-sm">
                  <Plus className="w-4 h-4" />
                  Add Task
                </button>
              </div>

              {!project.tasks || project.tasks.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  No tasks yet. Add your first task to get started.
                </div>
              ) : (
                <div className="space-y-6">
                  {Object.entries(tasksByCategory || {}).map(([category, tasks]) => (
                    <div key={category}>
                      <h3 className="text-sm font-semibold text-muted-foreground uppercase mb-3 capitalize">
                        {category}
                      </h3>
                      <div className="space-y-2">
                        {tasks.map((task) => (
                          <div
                            key={task.id}
                            className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                              task.isCompleted
                                ? 'bg-green-50 border-green-200'
                                : 'bg-background border-border hover:border-border'
                            }`}
                          >
                            <button
                              onClick={() => toggleTask(task.id, task.isCompleted)}
                              className="mt-0.5 flex-shrink-0"
                            >
                              {task.isCompleted ? (
                                <CheckCircle2 className="w-5 h-5 text-green-600" />
                              ) : (
                                <Circle className="w-5 h-5 text-muted-foreground hover:text-muted-foreground" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0">
                              <div
                                className={`font-medium ${
                                  task.isCompleted ? 'text-muted-foreground line-through' : 'text-foreground'
                                }`}
                              >
                                {task.title}
                              </div>
                              {task.description && (
                                <div className="text-sm text-muted-foreground mt-1">{task.description}</div>
                              )}
                              <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                                {task.dueDate && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    {new Date(task.dueDate).toLocaleDateString()}
                                  </span>
                                )}
                                {task.priority && task.priority !== 'medium' && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                      task.priority === 'high'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-muted text-muted-foreground'
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
