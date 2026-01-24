/**
 * POST /api/user/onboarding-complete
 *
 * UX-001: Marks the user's onboarding as complete
 * Stores the completion timestamp in the user profile
 */

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { db } from '@/db/client';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

/**
 * POST /api/user/onboarding-complete
 * Marks onboarding as completed for the authenticated user
 */
export const POST = withAuth(async (_request, { userId }) => {
  await db
    .update(users)
    .set({
      onboardingCompletedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  return NextResponse.json({ success: true });
});

/**
 * GET /api/user/onboarding-complete
 * Checks if the user has completed onboarding
 */
export const GET = withAuth(async (_request, { userId }) => {
  const [user] = await db
    .select({ onboardingCompletedAt: users.onboardingCompletedAt })
    .from(users)
    .where(eq(users.id, userId));

  return NextResponse.json({
    completed: !!user?.onboardingCompletedAt,
    completedAt: user?.onboardingCompletedAt,
  });
});
