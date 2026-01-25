import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { HighValueVerificationService } from '@/services/high-value-verification';
import { withAuth } from '@/lib/api';

const highValueVerificationService = new HighValueVerificationService(db);

/**
 * GET /api/items/high-value-verification
 *
 * Get high-value items that need periodic verification.
 * Respects user's high-value threshold setting (default $500) and
 * max prompts per week setting (default 3) to prevent fatigue.
 */
export const GET = withAuth(async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const limitParam = searchParams.get('limit');
  const limit = limitParam ? parseInt(limitParam, 10) : undefined;

  // Check if user can see more prompts this week
  const canShowMore = await highValueVerificationService.canShowMorePrompts(userId);

  if (!canShowMore) {
    return NextResponse.json({
      data: [],
      meta: {
        total: 0,
        maxReached: true,
        message: 'Maximum high-value verification prompts reached for this week',
      },
    });
  }

  const items = await highValueVerificationService.getItemsNeedingVerification(userId, {
    limit,
  });

  const counts = await highValueVerificationService.getHighValueItemCount(userId);
  const settings = await highValueVerificationService.getSettings(userId);
  const promptsShownThisWeek =
    await highValueVerificationService.getPromptsShownThisWeek(userId);

  return NextResponse.json({
    data: items,
    meta: {
      total: items.length,
      highValueItemCount: counts.total,
      needingVerificationCount: counts.needingVerification,
      threshold: settings.threshold,
      maxPromptsPerWeek: settings.maxPromptsPerWeek,
      promptsShownThisWeek,
      remainingPrompts: Math.max(0, settings.maxPromptsPerWeek - promptsShownThisWeek),
    },
  });
});
