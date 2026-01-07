import Link from 'next/link';
import { Truck, Plus, Calendar, MapPin, CheckCircle2 } from 'lucide-react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * Moving Projects List Page
 * PHASE 2: View all moving projects with status and progress
 */
export default async function MovesPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect('/auth/signin');
  }

  const factory = ServiceFactory.getInstance();
  const movingService = factory.getMovingService();

  const projects = await movingService.getUserProjects(session.user.id, false);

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
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Moving Projects</h1>
              <p className="mt-1 text-gray-600">
                Track and manage your moves
              </p>
              <p className="text-sm text-gray-500 mt-1">
                {projects.length} active project{projects.length !== 1 ? 's' : ''}
              </p>
            </div>

            <Link
              href="/moves/new"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium shadow"
            >
              <Plus className="w-5 h-5" />
              New Move
            </Link>
          </div>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {projects.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-lg border-2 border-dashed border-gray-300">
            <Truck className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              No moving projects yet
            </h2>
            <p className="text-gray-600 mb-6">
              Create a project to start planning your move
            </p>
            <Link
              href="/moves/new"
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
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
                  className="block bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-md transition-all"
                >
                  {/* Card Header */}
                  <div className="p-6 border-b border-gray-100">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-900 text-lg">
                          {project.name}
                        </h3>
                        <span
                          className={`inline-block px-2 py-1 text-xs rounded-full mt-2 ${
                            statusColors[project.status as keyof typeof statusColors]
                          }`}
                        >
                          {statusLabels[project.status as keyof typeof statusLabels]}
                        </span>
                      </div>
                      <Truck className="w-6 h-6 text-blue-600" />
                    </div>

                    {project.description && (
                      <p className="text-sm text-gray-600 line-clamp-2">
                        {project.description}
                      </p>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-6 space-y-4">
                    {/* Locations */}
                    <div className="space-y-2 text-sm">
                      {project.fromProperty && (
                        <div className="flex items-center gap-2 text-gray-600">
                          <MapPin className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">From: {project.fromProperty.name}</span>
                        </div>
                      )}
                      {project.toProperty && (
                        <div className="flex items-center gap-2 text-gray-600">
                          <MapPin className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">To: {project.toProperty.name}</span>
                        </div>
                      )}
                    </div>

                    {/* Move Date */}
                    {project.moveDate && (
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Calendar className="w-4 h-4" />
                        <span>
                          Move Date: {new Date(project.moveDate).toLocaleDateString()}
                        </span>
                      </div>
                    )}

                    {/* Progress */}
                    {totalTasks > 0 && (
                      <div>
                        <div className="flex items-center justify-between text-sm mb-2">
                          <span className="text-gray-600">Progress</span>
                          <span className="font-medium text-gray-900">{progress}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-blue-600 h-2 rounded-full transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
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
    </div>
  );
}
