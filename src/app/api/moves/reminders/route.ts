import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';
import { buildMoveReminderPrompt } from '@/lib/move-reminder';

const factory = ServiceFactory.getInstance();
const movingService = factory.getMovingService();

export interface MoveReminderResponse {
  projectId: string;
  projectName: string;
  prompt: ReturnType<typeof buildMoveReminderPrompt>;
}

// GET /api/moves/reminders - Get move reminder prompts for the current user
export const GET = withAuth(async (_request, { userId }) => {
  const projectsNeedingReminders = await movingService.getProjectsNeedingReminders(userId);

  const reminders: MoveReminderResponse[] = [];

  for (const project of projectsNeedingReminders) {
    if (!project.moveDate) continue;

    const prompt = buildMoveReminderPrompt(project.moveDate);
    if (prompt) {
      reminders.push({
        projectId: project.id,
        projectName: project.name,
        prompt,
      });
    }
  }

  // Sort by days until move (most urgent first)
  reminders.sort((a, b) => {
    const daysA = a.prompt?.daysUntilMove ?? Infinity;
    const daysB = b.prompt?.daysUntilMove ?? Infinity;
    return daysA - daysB;
  });

  return NextResponse.json({ data: reminders });
});
