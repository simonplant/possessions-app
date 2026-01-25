/**
 * Siri Shortcuts API
 *
 * Handles shortcut intent requests from iOS and returns responses
 * that can be spoken by Siri.
 *
 * AGENT-004: Siri Shortcuts - iOS automation integration
 */

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import type { ShortcutIntentRequest } from '@/services/siri-shortcuts';

/**
 * POST /api/shortcuts
 * Handle a shortcut intent request
 *
 * Body: ShortcutIntentRequest
 * Returns: ShortcutIntentResponse
 */
export const POST = withAuth(async (req, { userId }) => {
  const body = (await req.json()) as Partial<ShortcutIntentRequest>;

  if (!body.intentType) {
    return NextResponse.json(
      { error: 'Missing intentType', speakableText: 'Invalid shortcut request.' },
      { status: 400 }
    );
  }

  const factory = ServiceFactory.getInstance();
  const siriService = factory.getSiriShortcutsService();

  const response = await siriService.handleIntent({
    intentType: body.intentType,
    parameters: body.parameters ?? {},
    userId,
  });

  if (!response.success) {
    return NextResponse.json(response, { status: 400 });
  }

  return NextResponse.json(response);
});

/**
 * GET /api/shortcuts
 * Get available shortcut templates for donation
 *
 * Returns: { templates: ShortcutTemplate[] }
 */
export const GET = withAuth(async () => {
  const factory = ServiceFactory.getInstance();
  const siriService = factory.getSiriShortcutsService();

  const templates = siriService.getAvailableTemplates();

  return NextResponse.json({ data: templates });
});
