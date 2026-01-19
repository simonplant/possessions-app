import Link from 'next/link';
import { Truck, Plus, Calendar, MapPin } from 'lucide-react';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * Moving Projects List Page
 * PHASE 2: View all moving projects with status and progress
 */
export default async function MovesPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  const factory = ServiceFactory.getInstance();
  const movingService = factory.getMovingService();

  const projects = await movingService.getUserProjects(userId, false);

  const statusLabels = {
    planning: 'Planning',
    packing: 'Packing',
    in_transit: 'In Transit',
    unpacking: 'Unpacking',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };

  const statusColors = {
    planning: 'bg-blue-100 text-blue-800',
    packing: 'bg-yellow-100 text-yellow-800',
    in_transit: 'bg-purple-100 text-purple-800',
    unpacking: 'bg-orange-100 text-orange-800',
    completed: 'bg-green-100 text-green-800',
    cancelled: 'bg-gray-100 text-gray-800',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Moving Projects</h1>
          <p className="mt-1 text-muted-foreground">Track and manage your moves</p>
          <p className="text-sm text-muted-foreground mt-1">
            {projects.length} active project{projects.length !== 1 ? 's' : ''}
          </p>
        </div>

        <Link
          href="/moves/new"
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium shadow"
        >
          <Plus className="w-5 h-5" />
          New Move
        </Link>
      </div>

      {/* Projects Grid */}
      {projects.length === 0 ? (
        <div className="text-center py-16 bg-card rounded-lg border-2 border-dashed">
          <Truck className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">No moving projects yet</h2>
          <p className="text-muted-foreground mb-6">Create a project to start planning your move</p>
          <Link
            href="/moves/new"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium"
          >
            <Plus className="w-5 h-5" />
            Create Moving Project
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project) => {
            const completedTasks = project.tasks?.filter((t) => t.isCompleted).length || 0;
            const totalTasks = project.tasks?.length || 0;
            const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

            return (
              <Link
                key={project.id}
                href={`/moves/${project.id}`}
                className="block bg-card rounded-lg border hover:border-primary/50 hover:shadow-md transition-all"
              >
                {/* Card Header */}
                <div className="p-6 border-b">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg">{project.name}</h3>
                      <span
                        className={`inline-block px-2 py-1 text-xs rounded-full mt-2 ${
                          statusColors[project.status as keyof typeof statusColors]
                        }`}
                      >
                        {statusLabels[project.status as keyof typeof statusLabels]}
                      </span>
                    </div>
                    <Truck className="w-6 h-6 text-primary" />
                  </div>

                  {project.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2">{project.description}</p>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-6 space-y-4">
                  {/* Locations */}
                  <div className="space-y-2 text-sm">
                    {project.fromBuilding && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <MapPin className="w-4 h-4 flex-shrink-0" />
                        <span className="truncate">From: {project.fromBuilding.name}</span>
                      </div>
                    )}
                    {project.toBuilding && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <MapPin className="w-4 h-4 flex-shrink-0" />
                        <span className="truncate">To: {project.toBuilding.name}</span>
                      </div>
                    )}
                  </div>

                  {/* Move Date */}
                  {project.moveDate && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="w-4 h-4" />
                      <span>Move Date: {new Date(project.moveDate).toLocaleDateString()}</span>
                    </div>
                  )}

                  {/* Progress */}
                  {totalTasks > 0 && (
                    <div>
                      <div className="flex items-center justify-between text-sm mb-2">
                        <span className="text-muted-foreground">Progress</span>
                        <span className="font-medium">{progress}%</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div
                          className="bg-primary h-2 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {completedTasks} of {totalTasks} tasks completed
                      </p>
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
