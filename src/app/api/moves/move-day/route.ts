import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const checklistService = factory.getMoveDayChecklistService();

/**
 * GET /api/moves/move-day - Get projects with move day today
 *
 * Returns list of projects that have their move date set to today.
 * Used for triggering move day notifications/alerts.
 */
export const GET = withAuth(async (_request, { userId }) => {
  const projects = await checklistService.getMoveDayProjects(userId);

  return NextResponse.json({
    data: {
      isMoveDay: projects.length > 0,
      projects,
      message:
        projects.length > 0
          ? `Today is move day for ${projects.length} project(s)!`
          : 'No moves scheduled for today',
    },
  });
});
