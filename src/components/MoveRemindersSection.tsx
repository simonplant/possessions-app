'use client';

import * as React from 'react';
import { MoveReminderPrompt } from '@/components/MoveReminderPrompt';
import type { MoveReminderPrompt as MoveReminderPromptType } from '@/lib/move-reminder';

interface MoveReminderData {
  projectId: string;
  projectName: string;
  prompt: MoveReminderPromptType;
}

interface MoveRemindersSectionProps {
  initialReminders: MoveReminderData[];
}

export function MoveRemindersSection({ initialReminders }: MoveRemindersSectionProps) {
  const [reminders, setReminders] = React.useState<MoveReminderData[]>(initialReminders);

  const handleSnooze = async (projectId: string) => {
    const response = await fetch(`/api/moves/${projectId}/reminder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'snooze' }),
    });

    if (response.ok) {
      setReminders((prev) => prev.filter((r) => r.projectId !== projectId));
    }
  };

  const handleDismiss = async (projectId: string) => {
    const response = await fetch(`/api/moves/${projectId}/reminder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'dismiss' }),
    });

    if (response.ok) {
      setReminders((prev) => prev.filter((r) => r.projectId !== projectId));
    }
  };

  if (reminders.length === 0) {
    return null;
  }

  return (
    <section aria-label="Move reminders" className="space-y-4">
      {reminders.map((reminder) => (
        <MoveReminderPrompt
          key={reminder.projectId}
          projectId={reminder.projectId}
          projectName={reminder.projectName}
          prompt={reminder.prompt}
          onSnooze={handleSnooze}
          onDismiss={handleDismiss}
        />
      ))}
    </section>
  );
}

MoveRemindersSection.displayName = 'MoveRemindersSection';
